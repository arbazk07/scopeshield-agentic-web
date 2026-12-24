# ScopeShield + PayRail Oracle

Two-origin Open Agentic Web application (MVP Profile 0.3) for privacy-first freelance contract risk analysis and deterministic cross-border payout fee comparison.

- **`sites/scopeshield/`** — Private in-browser contract risk workbench & redline negotiation desk (zero-key deterministic mode + pluggable BYOK multi-agent assistant, `sly_data` PII firewall, and Web Crypto SHA-256 receipts).
- **`sites/payrail-oracle/`** — Independent public cross-border payout & live FX fee oracle callable by any peer Open Agentic Website (`callerOrigins: ["*"]`).
- **`packages/core/`** — Reusable zero-dependency ES modules (`sly-redactor`, `contract-rules`, `payout-math`, `receipt-crypto`) and `<payrail-quote>` Web Component.

See [PLAN.md](./PLAN.md) for the complete hackathon specification, architecture, daily roadmap, and conformance commands.
