import test from "node:test";
import assert from "node:assert/strict";
import {
  redactSensitiveText,
  checkOutboundEgress,
  auditContract,
  SAMPLE_CONTRACTS,
  getLiveFxRate,
  comparePayoutRails,
  createSealedReceipt,
  verifySealedReceipt,
} from "../packages/core/index.js";

test("sly-redactor redacts private terms, emails, IBANs, phones, and query secrets", () => {
  const raw =
    "Client Northstar Digital LLC (sarah@northstar.example, +1-415-555-0192, IBAN DE89370400440532013000) sent https://api.test/x?api_key=sk_secret_123";
  const res = redactSensitiveText(raw, { privateTerms: ["Northstar Digital LLC"] });

  assert.equal(res.redactedText.includes("Northstar Digital LLC"), false);
  assert.equal(res.redactedText.includes("sarah@northstar.example"), false);
  assert.equal(res.redactedText.includes("DE89370400440532013000"), false);
  assert.equal(res.redactedText.includes("+1-415-555-0192"), false);
  assert.equal(res.redactedText.includes("sk_secret_123"), false);
  assert.equal(res.stats.total, 5);

  const safeCheck = checkOutboundEgress(res.redactedText, ["Northstar Digital LLC"]);
  assert.equal(safeCheck.safe, true);

  const leakCheck = checkOutboundEgress("Ask quote for Northstar Digital LLC sarah@x.com", ["Northstar Digital LLC"]);
  assert.equal(leakCheck.safe, false);
  assert.ok(leakCheck.violations.length >= 2);
});

test("contract-rules scores predatory SOW as high-risk (F) and balanced agreement as low-risk (A)", () => {
  const bad = auditContract(SAMPLE_CONTRACTS.predatory_agency_sow.text);
  assert.equal(bad.grade, "F");
  assert.ok(bad.riskScore >= 70);
  assert.equal(bad.counts.critical, 2);
  const ipFinding = bad.findings.find((f) => f.id === "ip_before_payment");
  assert.equal(ipFinding.status, "flagged");
  assert.ok(ipFinding.quote && ipFinding.quote.length > 10);
  assert.ok(ipFinding.suggestedRedline);

  const good = auditContract(SAMPLE_CONTRACTS.balanced_milestone.text);
  assert.equal(good.grade, "A");
  assert.equal(good.riskScore, 0);
  assert.equal(good.counts.ok, 12);
});

test("payout-math ranks rails accurately and handles live + fallback FX cleanly", async () => {
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({ date: "2026-12-24", rates: { EUR: 0.91 } }),
  });
  const liveEur = await getLiveFxRate("EUR", mockFetch);
  assert.equal(liveEur.rate, 0.91);
  assert.equal(liveEur.rateSource, "live-frankfurter-ecb");

  const offlinePkr = await getLiveFxRate("PKR", async () => {
    throw new Error("offline");
  });
  assert.equal(offlinePkr.rateSource, "bundled-fallback-snapshot");
  assert.ok(offlinePkr.rate > 200);

  const comparison = comparePayoutRails(4500, "PKR", offlinePkr);
  assert.equal(comparison.quotes.length, 7);
  assert.ok(comparison.maxSavingsUsd > 400);
  // Quotes must be sorted highest netUsdEquivalent first
  for (let i = 1; i < comparison.quotes.length; i += 1) {
    assert.ok(comparison.quotes[i - 1].netUsdEquivalent >= comparison.quotes[i].netUsdEquivalent);
  }
  const upwork = comparison.quotes.find((q) => q.railId === "upwork_fixed");
  assert.equal(upwork.platformFeeUsd, 450);
});

test("receipt-crypto creates verifiable SHA-256 receipts and catches 1-byte tampering", async () => {
  const r1 = await createSealedReceipt({ contractGrade: "F", amountUsd: 4500 });
  const v1 = await verifySealedReceipt(r1);
  assert.equal(v1.valid, true);
  assert.equal(r1.sha256.length, 64);

  const r2 = await createSealedReceipt({ contractGrade: "B", amountUsd: 4500 }, r1.sha256);
  assert.equal(r2.prevHash, r1.sha256);
  assert.equal((await verifySealedReceipt(r2)).valid, true);

  // 1-byte tamper must fail verification
  const tampered = structuredClone(r2);
  tampered.payload.amountUsd = 4501;
  const vt = await verifySealedReceipt(tampered);
  assert.equal(vt.valid, false);
});
