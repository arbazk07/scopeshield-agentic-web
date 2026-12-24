# ScopeShield + PayRail Oracle

Two-origin Open Agentic Web application (**MVP Profile 0.3**) for privacy-first freelance contract risk auditing and deterministic cross-border payout fee comparison.

## Live Production Origins

| Site | Origin | Live URL | Published Network URL |
|---|---|---|---|
| **ScopeShield** (Private Contract & Redline Desk) | Origin A (GitHub Pages) | https://arbazk07.github.io/scopeshield-agentic-web/ | `https://arbazk07.github.io/scopeshield-agentic-web/scopeshield_desk` |
| **PayRail Oracle** (Public FX & Payout Fee Peer) | Origin B (Vercel) | https://payrail-oracle.vercel.app/ | `https://payrail-oracle.vercel.app/payrail_oracle` |

## Why Two Origins?

Freelance developers regularly lose money in two ways: predatory contract clauses (IP transfer before full payment, unlimited revisions, Net-60 windows, missing kill fees) and hidden cross-border FX + platform fees (often 6%–15% lost across Upwork, PayPal, Payoneer, or SWIFT wires).

- **ScopeShield (Origin A)** keeps sensitive client contracts, names, emails, phone numbers, and IBANs strictly inside the browser (`sly_data` deny-by-default). Its deterministic 12-rule engine runs with **zero AI key required**, quoting exact verbatim clauses and redacting PII automatically before any model or peer call.
- **PayRail Oracle (Origin B)** is an independent public fee & live FX oracle (Frankfurter ECB live feed + dated fallback) callable by **any** Open Agentic Website (`callerOrigins: ["*"]`). When ScopeShield needs net payout numbers, the browser shows an explicit **Consent Card** and sends *only* anonymized `{amountUsd, targetCurrency}` across origins—never the contract or client identity.
- **Irreversible Confirmation & SHA-256 Receipts:** Sealing a negotiation brief on ScopeShield is marked `irreversible`, validates state version + PII egress before opening a confirmation dialog, and produces a Web Crypto SHA-256 hash-chained receipt with 1-byte tamper detection.

## Reusable Community Building Blocks (`packages/core/`)

- `packages/core/sly-redactor.js` — Zero-dependency browser PII redactor and outbound egress guard.
- `packages/core/contract-rules.js` — Deterministic 12-rule freelance contract risk scanner.
- `packages/core/payout-math.js` — 7-rail cross-border fee & live Frankfurter FX comparator.
- `packages/core/receipt-crypto.js` — Web Crypto canonical JSON + SHA-256 hash-chained receipt verifier.
- `sites/payrail-oracle/js/payrail-quote-element.js` — Drop-in `<payrail-quote amount="4500" currency="PKR">` Web Component.

## Local Development & Verification

Requires **Node.js 22+**.

```bash
npm run build
npm test
```

Serve both sites on separate local hostnames (keeping BYOK local cookies isolated):

```bash
npm run serve:scopeshield   # http://127.0.0.1:8080/
npm run serve:payrail       # http://localhost:8081/
```

Run the official Open Agentic Web Stage 1 conformance checker against the live HTTPS deployments:

```bash
node ../open-agentic-web-ref/conformance/check_site.mjs https://payrail-oracle.vercel.app/
node ../open-agentic-web-ref/conformance/check_site.mjs https://arbazk07.github.io/scopeshield-agentic-web/
```

## License

MIT — see [LICENSE](./LICENSE).
