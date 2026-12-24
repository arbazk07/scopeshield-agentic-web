# Open Agentic Web Challenge — Master Execution Plan

**Project:** **ScopeShield + PayRail Oracle**
**Hackathon:** [The Open Agentic Web Challenge (Devpost)](https://cognizant-agenticweb.devpost.com/)
**Organizers:** Cognizant AI Lab, MIT Media Lab NANDA, Mozilla Otari, AWS
**Deadline:** **January 11, 2027 at 16:00 UTC (21:00 PKT / 8:00 AM PST)**
**Target Submission Date:** **January 9, 2027** (48-hour safety buffer before deadline)
**Local Reference Repo:** `D:\github\open-agentic-web-ref` (`cognizant-ai-labs/agentic-web`)
**Project Workspace:** `D:\github\scopeshield-agentic-web`

---

## 1. Verified Rules, Prizes & Judging Criteria

### Prizes
- **1st Place:** $5,000 USD + $1,500 Mozilla Otari credits + Swag + Social Promotion
- **2nd Place:** $3,000 USD + $750 Mozilla Otari credits + Swag + Social Promotion
- **3rd Place:** $2,000 USD + $500 Mozilla Otari credits + Swag + Social Promotion

### Eligibility
- Open worldwide to individuals/teams above legal age of majority (Pakistan & UAE eligible; excludes Quebec + OFAC-sanctioned jurisdictions).
- **Action needed tomorrow:** Register on [cognizant-agenticweb.devpost.com](https://cognizant-agenticweb.devpost.com/) and claim free **Mozilla Otari** credits (`https://otari.ai`, first 100 registrants voucher from Devpost email) so we can run live end-to-end real-model tests!

### Stage One — Automated Conformance Screening (STRICT PASS/FAIL)
Judges run `node conformance/check_site.mjs https://<your-site>/` (same script we already verified locally in `D:\github\open-agentic-web-ref\conformance\check_site.mjs`):
- **S1/S2 (`site.url`, `site.https`):** Public HTTPS site exposing `agent-manifest.json` cleanly.
- **M1–M5 (`manifest.*`):** Valid JSON manifest with `networks`, `front_man`, `hocon`, `llm_router`, `peer_policy: "closed"` + explicit `allowed_peers`, AND `Access-Control-Allow-Origin: *` (`M2 manifest.cors`).
- **N1–N11 (`network.*`):** Valid data-only `.network.json` with CORS (`N2`), no unresolved `${...}` substitutions (`N4`), valid front agent with instructions (`N5–N7`), all referenced tools resolvable (`N8`), valid HTTPS partner URLs (`N9`), grounded capabilities (`N10`), and **explicit field-level `sly_data` allow rules** (`N11` — NEVER `true` or `"*"`).
- **F1 (`files.secrets`):** ZERO API keys or tokens anywhere in published files.
- **P1–P6 (`page.*` — Headless Chrome live checks):**
  - `P1`: Page runs the published network in the browser (not a server-side chat).
  - `P2`: Real model accepts the page's request (test with `CONFORMANCE_OTARI_API_KEY`).
  - `P3`: Agent invokes at least one grounded `website_*` capability cleanly.
  - `P4`: **Every `irreversible` action MUST open a confirmation dialog showing exact details and MUST do nothing when the user declines (Escape/Decline).**
  - `P5`: Calling a partner origin MUST show a Consent Card naming the partner origin + request before contacting it, and send NOTHING if declined.
  - `P6`: Visitor BYOK API key goes ONLY to the selected LLM router — never leaked to partner origins, URLs, or prompts.

### Stage Two — Scored Judging (4 Equally Weighted Criteria, 25% Each)
1. **Technological Implementation:** Clean adherence to MVP Profile 0.3, rock-solid browser execution, deterministic validation ("code decides, model explains"), zero-dependency modular architecture, real tests.
2. **Design:** Complete, polished real-world web product — usable immediately **even without an AI key** (deterministic workbench), plus seamless BYOK assistant + clean Consent Card & Confirmation Dialog styling.
3. **Potential Impact:** Solves a real high-stakes problem for millions of global remote developers/freelancers AND shares reusable open-source community building blocks (`PayRail Oracle` public bridge with `callerOrigins: ["*"]` + reusable ESM library & Web Component).
4. **Quality of the Idea:** Non-obvious, uncrowded domain (0 direct competitors across the 93 existing entries in `docs/agentic_websites.md`!) where **two-origin separation + `sly_data` privacy is architecturally necessary**.

### Devpost Submission Checklist (Every Item Mandatory)
- [ ] **Working public HTTPS URL** for Site 1 (`ScopeShield`) AND live HTTPS URL for Site 2 (`PayRail Oracle`) on a **second distinct origin** (e.g. GitHub Pages + Cloudflare Pages).
- [ ] `Result: PASS` from `node conformance/check_site.mjs` (WITH real model key) on **both** live HTTPS URLs.
- [ ] **Public GitHub repository** (`MIT` license) with clean README, architecture diagram, and reproducible test suite (`npm test`).
- [ ] **PR submitted to `cognizant-ai-labs/agentic-web`** adding `ScopeShield` + `PayRail Oracle` to `docs/agentic_websites.md`.
- [ ] **Demo Video (< 2 minutes!)** uploaded publicly on YouTube:
  - Must show the live app running in a real browser.
  - **Must have YOUR human voice** explaining the project (no purely AI-generated narration!).
  - Strict hard cap: **1:45 – 1:55** (judges stop watching at 2:00!).
- [ ] **Clear Screenshots** (workbench zero-key audit, live Consent Card calling PayRail Oracle, net payout comparison chart, confirmation dialog + signed SHA-256 receipt).
- [ ] **Project Description** written in plain, direct human prose on Devpost.

---

## 2. Project Architecture: ScopeShield + PayRail Oracle

### Why Two Independent Origins?
- **Origin A (`ScopeShield` — Private Freelance Contract & Scope Risk Desk):**
  - Holds sensitive visitor data strictly inside the browser (`sly_data` deny-by-default): raw freelance contract/SOW text, client name, client email, contractor home country, target hourly rate.
  - Runs a **12-rule deterministic contract risk engine** in-browser with **zero AI key needed** (flags missing kill-fee, IP transfer before full payment, unlimited revisions, >30-day payment terms, missing late-payment interest, broad non-compete, uncapped liability, unilateral termination without milestone payment, auto-renewal traps, scope ambiguity, hidden expense pass-throughs, jurisdiction/arbitration red flags) — every finding quotes the **verbatim clause** from the pasted contract.
  - Runs an **automatic deterministic PII redactor** (`sly-redactor.js`) replacing emails, names, phone numbers, IBANs, and client company names with `[REDACTED_*]` tokens before anything touches an LLM or peer network.
  - **Agents (`scopeshield_desk.hocon`):**
    - `scopeshield_advisor` (front agent): coordinates contract review, scope redlines, and delegates cross-border payout questions to `PayRail Oracle` (partner URL) after Consent Card.
    - `redline_specialist` (sub-agent): drafts concrete counter-proposal clauses grounded only in detected risk rules + contract excerpts.
  - **Local Site Actions (`site-actions.js`):**
    - `get_desk_state` (`read`): returns current redacted contract summary, detected risk flags, active redlines, state `version`, and saved receipt hashes.
    - `audit_contract_text` (`write`): runs the 12-rule deterministic engine on provided contract text and updates the visual workbench.
    - `stage_redline_clause` (`write`): attaches a proposed redline replacement to a specific risk rule ID.
    - `seal_negotiation_brief` (`irreversible`, version-checked + explicit confirmation dialog!): locks the final Redline Negotiation Brief + PayRail net-payout snapshot with a **Web Crypto SHA-256 hash-chained receipt** and triggers local JSON/Markdown export.
- **Origin B (`PayRail Oracle` — Public Cross-Border Payout & Live FX Fee Peer):**
  - Completely independent public open-agentic utility callable by **ANY** agentic website (`callerOrigins: ["*"]`) — useful to freelancers, marketplaces, bounty boards, and global SaaS sites.
  - Fetches **live ECB FX rates** from the CORS-enabled public **Frankfurter API** (`https://api.frankfurter.dev/v1/latest`) with a dated bundled offline fallback snapshot so it never breaks even offline.
  - Computes exact deterministic net take-home payout across **7 real rails**: **Wise**, **Payoneer**, **Upwork (10% + withdrawal)**, **Stripe Cross-Border**, **PayPal Commercial**, **International SWIFT Wire**, and **USDC (Base/Solana)** — breaking down platform fee, FX spread %, fixed wire fee, arrival ETA, and exact net local currency received, plus a **Web Crypto SHA-256 quote digest**.
  - **Public Shared Bridge Actions (`bridge/bridge-actions.js`, `callerOrigins: ["*"]`):**
    - `compare_payout_rails` (`read`)
    - `get_live_fx_rate` (`read`)
    - `list_supported_rails` (`read`)
  - **Community Reusable Assets (`packages/core/`):**
    - `sly-redactor.js`: zero-dependency browser PII redactor for `sly_data` protection.
    - `contract-rules.js`: deterministic 12-rule freelance contract scanner.
    - `payout-math.js`: deterministic multi-rail FX + fee calculator.
    - `receipt-crypto.js`: Web Crypto SHA-256 hash-chained receipt generator & tamper verifier.
    - `payrail-quote-element.js`: 1-line drop-in `<payrail-quote>` Web Component for any website.

---

## 3. Environment & Skills Needed

### Already Verified Installed on This Machine
- **Node.js `v24.13.1`** & **npm `11.11.1`** (native `node --test`, ESM, Web Crypto, `fetch`).
- **Google Chrome** (`C:\Program Files\Google\Chrome\Application\chrome.exe`) — verified running official `conformance/check_site.mjs` locally.
- **Official reference repo** cloned at `D:\github\open-agentic-web-ref` (contains `build_network.mjs`, `serve_site.mjs`, `check_partner.mjs`, `conformance/check_site.mjs`, and `skills/agentify-website/SKILL.md`).
- **Official runtime** copied unchanged (36 files) into both `sites/scopeshield/runtime/` and `sites/payrail-oracle/runtime/`.
- **CORS configs** (`_headers` + `vercel.json`) pre-created for both sites.

### Skills / Knowledge Needed During Build
1. **Open Agentic Web MVP 0.3 & `agentify-website` workflow** — strictly follow `D:\github\open-agentic-web-ref\skills\agentify-website\SKILL.md` (never edit `runtime/` or generated `.network.json` / `bridge/action-bridge.html` by hand; always rebuild via `npm run build`).
2. **Modern Web UI (HTML5 / CSS3 / Vanilla ESM / SVG charts)** — clean, responsive, high-contrast UI, zero bundler complexity, works with zero AI key AND with embedded BYOK assistant.
3. **Web Crypto API (`crypto.subtle.digest`)** — deterministic SHA-256 receipt sealing & 1-byte tamper verification.
4. **Live CORS Fetch with Graceful Fallback** — Frankfurter ECB FX API (`https://api.frankfurter.dev/v1/latest`) with cached fallback rates + clear source/timestamp badge.
5. **Static Multi-Origin Deployment** — deploy `sites/scopeshield` to **GitHub Pages** (or Vercel) and `sites/payrail-oracle` to **Cloudflare Pages** (or Netlify) so the two sites run on **two genuinely separate HTTPS origins**.

---

## 4. Day-by-Day Build Roadmap (Dec 24, 2026 → Jan 9, 2027)

| Days | Milestone | Deliverables & Verification |
|---|---|---|
| **Day 1 (Dec 24)** | Register + Core Deterministic Engines | Register on Devpost + claim free Mozilla Otari credits. Build `packages/core/` (`sly-redactor.js`, `contract-rules.js`, `payout-math.js`, `receipt-crypto.js`) + full `node --test` unit test suite. |
| **Day 2–3 (Dec 25–26)** | Build Site 2 (`PayRail Oracle`) | Build clean UI + live Frankfurter FX fetch + interactive payout comparison SVG bar chart + `<payrail-quote>` Web Component + `site-actions.js` + `bridge/bridge-actions.js` (`callerOrigins: ["*"]`) + `payrail_oracle.hocon` + `agent-manifest.json`. Run `npm run build:payrail` & `npm run conformance:payrail` → `Result: PASS`. |
| **Day 4–6 (Dec 27–29)** | Build Site 1 (`ScopeShield`) | Build zero-key contract workbench (3 realistic sample contracts + paste custom contract + live PII redaction inspector + 12-rule risk breakdown + redline editor + receipt tamper verifier) + `site-actions.js` (including versioned `irreversible` `seal_negotiation_brief` dialog) + `scopeshield_desk.hocon` linking to `PayRail Oracle`. |
| **Day 7–8 (Dec 30–31)** | Cross-Origin Local Integration & Tests | Serve both sites on separate local hostnames (`127.0.0.1:8080` & `localhost:8081`). Test Consent Card, deny/allow flows, PII blocking, confirmation dialog decline/confirm, `check_partner.mjs`, and `conformance/check_site.mjs` with real Otari API key (`CONFORMANCE_OTARI_API_KEY`). |
| **Day 9–10 (Jan 1–2)** | Multi-Origin HTTPS Deploy + Live Conformance | Deploy `PayRail Oracle` (Cloudflare Pages) and `ScopeShield` (GitHub Pages / Vercel). Update partner URLs from `localhost` to production HTTPS, rebuild manifests, redeploy, and verify `Result: PASS` (with real model request!) on **both** live HTTPS URLs. |
| **Day 11–12 (Jan 3–4)** | Community PR + Polish | Open PR to `cognizant-ai-labs/agentic-web` listing `ScopeShield` + `PayRail Oracle` in `docs/agentic_websites.md`. Polish UI edge cases, mobile layout, accessibility, and README. |
| **Day 13–15 (Jan 5–7)** | Demo Video (< 2 min) & Devpost Assets | Record crisp 1:50 human-narrated browser demo showing: (1) zero-key contract scan & PII redaction, (2) Consent Card calling `PayRail Oracle` on Origin B for live FX net payout, (3) irreversible confirmation dialog & SHA-256 receipt tamper check, (4) `Result: PASS` conformance. Upload to YouTube & take clean screenshots. |
| **Day 16–17 (Jan 8–9)** | Final Re-Check & Submit Early | Re-run live `conformance/check_site.mjs` on both production URLs, double-check all Devpost fields, submit **48 hours before Jan 11 deadline**. |

---

## 5. Quick Command Reference

```powershell
# Build both networks & discovery artifacts
Set-Location D:\github\scopeshield-agentic-web
npm run build

# Check manifests & networks without writing
npm run check:payrail
npm run check:scopeshield

# Run unit & action tests
npm test

# Serve both origins locally (in 2 separate terminals so key cookies stay isolated)
npm run serve:scopeshield   # http://127.0.0.1:8080/
npm run serve:payrail       # http://localhost:8081/

# Run official Stage 1 conformance checker locally (with headless Chrome)
npm run conformance:scopeshield
npm run conformance:payrail

# Run official Stage 1 conformance checker on live HTTPS URLs with Otari key
$env:CONFORMANCE_OTARI_API_KEY="your-otari-key"
node D:\github\open-agentic-web-ref\conformance\check_site.mjs https://<your-live-url>/
Remove-Item Env:CONFORMANCE_OTARI_API_KEY
```
