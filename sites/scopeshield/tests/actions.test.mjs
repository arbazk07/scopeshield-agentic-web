import test from "node:test";
import assert from "node:assert/strict";
import { App } from "../script.js";
import { registerActions } from "../site-actions.js";
import { AssistantMount } from "../site.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";

function collectRegistry(regFn) {
  const map = new Map();
  regFn({
    register(def) {
      map.set(def.name, def);
    },
  });
  return map;
}

test("ScopeShield actions redact PII, stage redlines, reject stale versions, and seal verifiable SHA-256 briefs", async () => {
  const actions = collectRegistry(registerActions);
  assert.deepEqual([...actions.keys()], [
    "get_desk_state",
    "audit_contract_text",
    "stage_redline_clause",
    "seal_negotiation_brief",
  ]);
  assert.equal(actions.get("seal_negotiation_brief").effect, "irreversible");

  const state = actions.get("get_desk_state").execute({});
  assert.equal(state.grade, "F");
  // Raw client PII must NEVER leak into model-facing get_desk_state
  assert.equal(state.redactedContractExcerpt.includes("Northstar Digital LLC"), false);
  assert.equal(state.redactedContractExcerpt.includes("sarah.jenkins@northstardigital.example"), false);
  assert.equal(state.redactedContractExcerpt.includes("DE89370400440532013000"), false);

  // Stage a redline
  const staged = actions.get("stage_redline_clause").execute({
    ruleId: "ip_before_payment",
    clauseText: "IP transfers strictly upon receipt of full payment for the milestone.",
  });
  assert.equal(staged.ok, true);
  assert.equal(staged.version, state.version + 1);

  // Stale version must be refused before confirmation dialog even opens
  const staleDialog = AssistantMount.reviewDetails("seal_negotiation_brief", {
    briefLabel: "Counter v1",
    expectedVersion: state.version,
  });
  assert.ok(staleDialog.refusal);

  // PII in briefLabel must be refused by local egress firewall
  const piiDialog = AssistantMount.reviewDetails("seal_negotiation_brief", {
    briefLabel: "Proposal for Northstar Digital LLC",
    expectedVersion: staged.version,
  });
  assert.ok(piiDialog.refusal);

  // Valid seal with fresh version succeeds and produces verifiable SHA-256 receipt
  const validDialog = AssistantMount.reviewDetails("seal_negotiation_brief", {
    briefLabel: "SaaS SOW Counter-Proposal v1",
    expectedVersion: staged.version,
  });
  assert.equal(validDialog.refusal, undefined);
  assert.equal(validDialog["Brief label"], "SaaS SOW Counter-Proposal v1");

  const sealed = await actions.get("seal_negotiation_brief").execute({
    briefLabel: "SaaS SOW Counter-Proposal v1",
    expectedVersion: staged.version,
    preferredRailNote: "Wise saves $490 vs Upwork",
  });
  assert.equal(sealed.ok, true);
  assert.equal(sealed.sha256.length, 64);

  const vGood = await App.page.verifyLatestReceipt(false);
  assert.equal(vGood.valid, true);
  const vBad = await App.page.verifyLatestReceipt(true);
  assert.equal(vBad.valid, false);
});

test("ScopeShield bridge exposes only public rule catalog and never private visitor contracts", async () => {
  const bridge = collectRegistry(registerBridgeActions);
  assert.deepEqual([...bridge.keys()], ["get_desk_state"]);
  const def = bridge.get("get_desk_state");
  assert.equal(def.effect, "read");
  assert.deepEqual(def.callerOrigins, ["*"]);
  const out = await def.execute({});
  assert.equal(out.allRuleCount, 12);
  assert.equal("redactedContractExcerpt" in out, false);
});
