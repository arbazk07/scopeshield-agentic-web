// ScopeShield page state, deterministic 12-rule contract audit, local sly_data PII firewall,
// and Web Crypto SHA-256 receipt ledger. Shared between manual UI and site-actions.js.
import { redactSensitiveText, checkOutboundEgress } from "./js/sly-redactor.js";
import { CONTRACT_RULES, SAMPLE_CONTRACTS, auditContract } from "./js/contract-rules.js";
import { SUPPORTED_CURRENCIES } from "./js/payout-math.js";
import { createSealedReceipt, verifySealedReceipt } from "./js/receipt-crypto.js";

const PAYRAIL_PARTNER_URL = "https://payrail-oracle.vercel.app/payrail_oracle";
const PAYRAIL_PAGE_URL = "https://payrail-oracle.vercel.app/";

export class ScopeShieldPage {
  constructor() {
    this.version = 0;
    this.activeSampleId = "predatory_agency_sow";
    const initial = SAMPLE_CONTRACTS[this.activeSampleId];
    // Raw unredacted contract and privateTerms remain strictly browser-local (never returned to model tools).
    this._rawContractText = initial.text;
    this._privateTerms = [...initial.privateTerms];
    this.invoiceAmountUsd = initial.defaultAmountUsd;
    this.targetCurrency = initial.defaultCurrency;
    this.redaction = redactSensitiveText(this._rawContractText, { privateTerms: this._privateTerms });
    this.audit = auditContract(this.redaction.redactedText);
    this.stagedRedlines = {};
    this.sealedBriefs = [];
    this.version = 1;
  }

  ruleIds() {
    return CONTRACT_RULES.map((r) => r.id);
  }

  sampleIds() {
    return Object.keys(SAMPLE_CONTRACTS);
  }

  supportedCurrencies() {
    return [...SUPPORTED_CURRENCIES];
  }

  /**
   * Public/model-safe state reader: returns ONLY redacted text and structured findings.
   * Raw unredacted contract text and privateTerms never leave browser memory.
   */
  getState() {
    const flagged = this.audit.findings.filter((f) => f.status !== "ok");
    return {
      siteName: "ScopeShield",
      version: this.version,
      activeSampleId: this.activeSampleId,
      invoiceAmountUsd: this.invoiceAmountUsd,
      targetCurrency: this.targetCurrency,
      privacy: {
        slyDataPolicy: "deny-by-default",
        redactedTokenCount: this.redaction.stats.total,
        redactionsByKind: this.redaction.stats.byKind,
        privateTermsProtectedCount: this._privateTerms.length,
      },
      redactedContractExcerpt: this.redaction.redactedText.slice(0, 2200),
      riskScore: this.audit.riskScore,
      grade: this.audit.grade,
      counts: this.audit.counts,
      flaggedFindings: flagged,
      allRuleCount: CONTRACT_RULES.length,
      stagedRedlines: Object.entries(this.stagedRedlines).map(([ruleId, clause]) => ({
        ruleId,
        clause,
      })),
      sealedBriefCount: this.sealedBriefs.length,
      latestReceiptHash: this.sealedBriefs.length
        ? this.sealedBriefs[this.sealedBriefs.length - 1].sha256
        : null,
      partnerOracle: {
        name: "PayRail Oracle",
        networkUrl: PAYRAIL_PARTNER_URL,
        pageUrl: PAYRAIL_PAGE_URL,
        purpose: "Compares live cross-border payout rails and FX fees using anonymized amount and currency only.",
      },
      capabilitiesNote:
        "Audits freelance contracts deterministically in-browser, strips PII before LLM/peer calls, stages redlines, and seals SHA-256 negotiation briefs. Does not provide formal legal representation, e-signature binding, or money transfer execution.",
    };
  }

  loadSample(sampleId) {
    const sample = SAMPLE_CONTRACTS[sampleId];
    if (!sample) {
      return {
        ok: false,
        field: "sampleId",
        reason: `Unknown sample "${sampleId}". Available: ${this.sampleIds().join(", ")}.`,
      };
    }
    this.activeSampleId = sampleId;
    this._rawContractText = sample.text;
    this._privateTerms = [...sample.privateTerms];
    this.invoiceAmountUsd = sample.defaultAmountUsd;
    this.targetCurrency = sample.defaultCurrency;
    this.stagedRedlines = {};
    this.redaction = redactSensitiveText(this._rawContractText, { privateTerms: this._privateTerms });
    this.audit = auditContract(this.redaction.redactedText);
    this.version += 1;
    if (typeof document !== "undefined") this.render();
    return { ok: true, version: this.version, state: this.getState() };
  }

  auditNewContract({ contractText, privateTerms = null, invoiceAmountUsd = null, targetCurrency = null }) {
    const cleaned = String(contractText ?? "").trim();
    if (cleaned.length < 30) {
      return {
        ok: false,
        field: "contractText",
        reason: "Provide at least 30 characters of contract or statement-of-work text to audit.",
      };
    }
    if (invoiceAmountUsd !== null && invoiceAmountUsd !== undefined) {
      const amt = Number(invoiceAmountUsd);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1_000_000) {
        return {
          ok: false,
          field: "invoiceAmountUsd",
          reason: "invoiceAmountUsd must be a positive number up to 1,000,000.",
        };
      }
      this.invoiceAmountUsd = amt;
    }
    if (targetCurrency !== null && targetCurrency !== undefined) {
      const cur = String(targetCurrency).trim().toUpperCase();
      if (!SUPPORTED_CURRENCIES.includes(cur)) {
        return {
          ok: false,
          field: "targetCurrency",
          reason: `Unsupported currency "${cur}". Supported: ${SUPPORTED_CURRENCIES.join(", ")}.`,
        };
      }
      this.targetCurrency = cur;
    }
    if (Array.isArray(privateTerms)) {
      this._privateTerms = privateTerms.map((t) => String(t).trim()).filter(Boolean);
    }
    this.activeSampleId = "custom";
    this._rawContractText = cleaned;
    this.stagedRedlines = {};
    this.redaction = redactSensitiveText(this._rawContractText, { privateTerms: this._privateTerms });
    this.audit = auditContract(this.redaction.redactedText);
    this.version += 1;
    if (typeof document !== "undefined") this.render();
    return { ok: true, version: this.version, state: this.getState() };
  }

  stageRedline(ruleId, clauseText) {
    const rule = CONTRACT_RULES.find((r) => r.id === ruleId);
    if (!rule) {
      return {
        ok: false,
        field: "ruleId",
        reason: `Unknown risk rule "${ruleId}".`,
      };
    }
    const rawClause = String(clauseText ?? "").trim();
    if (rawClause.length < 15) {
      return {
        ok: false,
        field: "clauseText",
        reason: "Redline clause must be at least 15 characters.",
      };
    }
    // Redact any accidental PII before saving into the negotiation brief.
    const cleanClause = redactSensitiveText(rawClause, { privateTerms: this._privateTerms }).redactedText;
    this.stagedRedlines[ruleId] = cleanClause;
    this.version += 1;
    if (typeof document !== "undefined") this.render();
    return {
      ok: true,
      version: this.version,
      ruleId,
      clause: cleanClause,
      stagedCount: Object.keys(this.stagedRedlines).length,
    };
  }

  /**
   * Read-only pre-check shared by the confirmation dialog and sealNegotiationBrief().
   */
  checkSealBrief(args) {
    const expectedVersion = Number(args?.expectedVersion);
    if (!Number.isInteger(expectedVersion) || expectedVersion !== this.version) {
      return {
        ok: false,
        field: "expectedVersion",
        reason: `The desk state changed (expected version ${this.version}, got ${args?.expectedVersion}). Read website_get_desk_state again before sealing.`,
      };
    }
    const label = String(args?.briefLabel ?? "").trim();
    if (label.length < 2 || label.length > 80) {
      return {
        ok: false,
        field: "briefLabel",
        reason: "Provide a briefLabel between 2 and 80 characters (without client PII).",
      };
    }
    const egress = checkOutboundEgress(label, this._privateTerms);
    if (!egress.safe) {
      return {
        ok: false,
        field: "briefLabel",
        reason: `briefLabel was blocked by the local PII firewall (${egress.violations.join("; ")}). Remove personal or client identifiers and try again.`,
      };
    }
    const flaggedCount = this.audit.findings.filter((f) => f.status !== "ok").length;
    return {
      ok: true,
      briefLabel: label,
      grade: this.audit.grade,
      riskScore: this.audit.riskScore,
      flaggedCount,
      stagedRedlinesCount: Object.keys(this.stagedRedlines).length,
      invoiceSummary: `$${this.invoiceAmountUsd.toLocaleString()} USD → ${this.targetCurrency}`,
      redactedTokensProtected: this.redaction.stats.total,
      preferredRailNote: String(args?.preferredRailNote ?? "Not yet quoted via PayRail Oracle").slice(0, 140),
    };
  }

  async sealNegotiationBrief(args) {
    const check = this.checkSealBrief(args);
    if (!check.ok) {
      return check;
    }
    const prevHash = this.sealedBriefs.length
      ? this.sealedBriefs[this.sealedBriefs.length - 1].sha256
      : null;

    const payload = {
      desk: "ScopeShield",
      briefLabel: check.briefLabel,
      riskScore: this.audit.riskScore,
      grade: this.audit.grade,
      flaggedRuleIds: this.audit.findings.filter((f) => f.status !== "ok").map((f) => f.id),
      stagedRedlines: { ...this.stagedRedlines },
      invoiceAmountUsd: this.invoiceAmountUsd,
      targetCurrency: this.targetCurrency,
      preferredRailNote: check.preferredRailNote,
      redactedTokensProtected: this.redaction.stats.total,
    };

    const receipt = await createSealedReceipt(payload, prevHash);
    this.sealedBriefs.push(receipt);
    this.version += 1;

    if (typeof document !== "undefined") {
      this.render();
    }

    return {
      ok: true,
      version: this.version,
      receiptId: `BRIEF-${this.sealedBriefs.length}`,
      sha256: receipt.sha256,
      prevHash: receipt.prevHash,
      sealedAt: receipt.sealedAt,
      briefLabel: check.briefLabel,
      stagedRedlinesCount: Object.keys(this.stagedRedlines).length,
    };
  }

  async verifyLatestReceipt(tamper = false) {
    if (!this.sealedBriefs.length) {
      return { ok: false, reason: "No negotiation brief has been sealed yet." };
    }
    const candidate = structuredClone(this.sealedBriefs[this.sealedBriefs.length - 1]);
    if (tamper) {
      candidate.payload.riskScore = (candidate.payload.riskScore + 1) % 101;
    }
    const result = await verifySealedReceipt(candidate);
    return { ok: true, tampered: tamper, ...result };
  }

  exportLatestMarkdown() {
    if (!this.sealedBriefs.length) return null;
    const r = this.sealedBriefs[this.sealedBriefs.length - 1];
    const lines = [
      `# ScopeShield Redline Negotiation Brief — ${r.payload.briefLabel}`,
      "",
      `- **Sealed At:** ${r.sealedAt}`,
      `- **SHA-256 Digest:** \`${r.sha256}\``,
      `- **Previous Chain Hash:** \`${r.prevHash || "GENESIS"}\``,
      `- **Risk Grade:** ${r.payload.grade} (${r.payload.riskScore}/100)`,
      `- **Invoice Scope:** $${r.payload.invoiceAmountUsd} USD → ${r.payload.targetCurrency}`,
      `- **Payout Rail Note:** ${r.payload.preferredRailNote}`,
      `- **PII Tokens Kept Local:** ${r.payload.redactedTokensProtected}`,
      "",
      "## Staged Redline Clauses",
    ];
    const entries = Object.entries(r.payload.stagedRedlines);
    if (!entries.length) {
      lines.push("_No custom redlines staged yet._");
    } else {
      for (const [id, clause] of entries) {
        lines.push(`- **${id}:** ${clause}`);
      }
    }
    return lines.join("\n");
  }

  mountDom() {
    if (typeof document === "undefined") return;
    const sampleSelect = document.querySelector("#sample-select");
    const currencySelect = document.querySelector("#invoice-currency");
    const amountInput = document.querySelector("#invoice-amount");
    const privateInput = document.querySelector("#private-terms");
    const contractTextarea = document.querySelector("#contract-input");
    const auditBtn = document.querySelector("#run-audit-btn");
    const stageAllBtn = document.querySelector("#stage-all-btn");
    const sealBtn = document.querySelector("#seal-brief-btn");
    const verifyBtn = document.querySelector("#verify-brief-btn");
    const tamperBtn = document.querySelector("#tamper-brief-btn");
    const downloadBtn = document.querySelector("#download-brief-btn");

    if (sampleSelect && !sampleSelect.options.length) {
      for (const s of Object.values(SAMPLE_CONTRACTS)) {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = s.label;
        sampleSelect.append(opt);
      }
      sampleSelect.value = this.activeSampleId;
    }

    if (currencySelect && !currencySelect.options.length) {
      for (const cur of SUPPORTED_CURRENCIES) {
        const opt = document.createElement("option");
        opt.value = cur;
        opt.textContent = cur;
        currencySelect.append(opt);
      }
      currencySelect.value = this.targetCurrency;
    }

    sampleSelect?.addEventListener("change", () => {
      this.loadSample(sampleSelect.value);
    });

    auditBtn?.addEventListener("click", () => {
      const terms = (privateInput?.value || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      this.auditNewContract({
        contractText: contractTextarea?.value || "",
        privateTerms: terms,
        invoiceAmountUsd: Number(amountInput?.value || this.invoiceAmountUsd),
        targetCurrency: currencySelect?.value || this.targetCurrency,
      });
    });

    stageAllBtn?.addEventListener("click", () => {
      for (const f of this.audit.findings) {
        if (f.status !== "ok" && f.suggestedRedline) {
          this.stageRedline(f.id, f.suggestedRedline);
        }
      }
    });

    sealBtn?.addEventListener("click", async () => {
      const labelInput = document.querySelector("#brief-label");
      const label = (labelInput?.value || "").trim() || `Negotiation Brief v${this.version}`;
      const res = await this.sealNegotiationBrief({
        briefLabel: label,
        expectedVersion: this.version,
        preferredRailNote: `Target $${this.invoiceAmountUsd} USD → ${this.targetCurrency}`,
      });
      const statusEl = document.querySelector("#seal-status");
      if (statusEl) {
        if (res.ok) {
          statusEl.textContent = `Sealed ${res.receiptId} — SHA-256: ${res.sha256.slice(0, 20)}…`;
          statusEl.className = "verify-status pass";
        } else {
          statusEl.textContent = res.reason;
          statusEl.className = "verify-status fail";
        }
      }
    });

    verifyBtn?.addEventListener("click", async () => {
      const res = await this.verifyLatestReceipt(false);
      this.renderVerifyStatus(res);
    });

    tamperBtn?.addEventListener("click", async () => {
      const res = await this.verifyLatestReceipt(true);
      this.renderVerifyStatus(res);
    });

    downloadBtn?.addEventListener("click", () => {
      const md = this.exportLatestMarkdown();
      if (!md) return;
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "scopeshield-negotiation-brief.md";
      a.click();
      URL.revokeObjectURL(url);
    });

    this.render();
  }

  renderVerifyStatus(res) {
    const el = document.querySelector("#seal-status");
    if (!el) return;
    if (!res.ok) {
      el.textContent = res.reason;
      el.className = "verify-status warn";
      return;
    }
    if (res.valid) {
      el.textContent = `VERIFIED — Receipt SHA-256 intact (${res.actual.slice(0, 18)}…).`;
      el.className = "verify-status pass";
    } else {
      el.textContent = `TAMPER DETECTED — expected ${res.expected.slice(0, 16)}…, stored ${res.actual.slice(0, 16)}….`;
      el.className = "verify-status fail";
    }
  }

  render() {
    const contractTextarea = document.querySelector("#contract-input");
    const privateInput = document.querySelector("#private-terms");
    const amountInput = document.querySelector("#invoice-amount");
    const currencySelect = document.querySelector("#invoice-currency");
    const redactedBox = document.querySelector("#redacted-preview");
    const summaryEl = document.querySelector("#audit-summary");
    const tbody = document.querySelector("#findings-tbody");
    const receiptsEl = document.querySelector("#receipt-list");
    const downloadBtn = document.querySelector("#download-brief-btn");

    if (contractTextarea && contractTextarea.value !== this._rawContractText) {
      contractTextarea.value = this._rawContractText;
    }
    if (privateInput) privateInput.value = this._privateTerms.join(", ");
    if (amountInput) amountInput.value = String(this.invoiceAmountUsd);
    if (currencySelect) currencySelect.value = this.targetCurrency;
    if (redactedBox) redactedBox.textContent = this.redaction.redactedText;

    if (summaryEl) {
      const stagedCount = Object.keys(this.stagedRedlines).length;
      const flaggedCount = this.audit.findings.filter((f) => f.status !== "ok").length;
      summaryEl.innerHTML = `
        <div class="stat-card grade-${this.audit.grade.toLowerCase()}">
          <span class="stat-label">Risk Grade</span>
          <strong class="stat-value">Grade ${this.audit.grade} (${this.audit.riskScore}/100)</strong>
          <span class="stat-sub">${this.audit.counts.critical} critical · ${this.audit.counts.high} high · ${this.audit.counts.medium} medium</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">PII Kept Local (sly_data)</span>
          <strong class="stat-value">${this.redaction.stats.total} tokens redacted</strong>
          <span class="stat-sub">${this._privateTerms.length} protected terms + emails / IBANs / phones</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">Negotiation Progress</span>
          <strong class="stat-value">${stagedCount} / ${flaggedCount} redlines staged</strong>
          <span class="stat-sub">Scope: $${this.invoiceAmountUsd.toLocaleString()} USD → ${this.targetCurrency} · v${this.version}</span>
        </div>`;
    }

    if (tbody) {
      tbody.innerHTML = this.audit.findings
        .map((f) => {
          const isFlagged = f.status !== "ok";
          const staged = this.stagedRedlines[f.id];
          const actionHtml = isFlagged
            ? `<button type="button" class="btn btn-sm ${staged ? "btn-staged" : "btn-secondary"}" data-stage-rule="${escapeHtml(f.id)}">${staged ? "Staged ✓" : "Stage Redline"}</button>`
            : `<span class="ok-badge">Clean</span>`;
          return `
            <tr class="${isFlagged ? `row-${f.severity}` : "row-ok"}">
              <th scope="row">
                <span class="sev sev-${isFlagged ? f.severity : "ok"}">${isFlagged ? f.severity.toUpperCase() : "OK"}</span>
                ${escapeHtml(f.title)}
              </th>
              <td>
                <div>${escapeHtml(f.summary)}</div>
                ${f.quote ? `<blockquote class="quote">“${escapeHtml(f.quote)}”</blockquote>` : ""}
              </td>
              <td>
                ${staged ? `<div class="staged-text">${escapeHtml(staged)}</div>` : f.suggestedRedline ? `<div class="suggested-text">${escapeHtml(f.suggestedRedline)}</div>` : "—"}
              </td>
              <td>${actionHtml}</td>
            </tr>`;
        })
        .join("");

      for (const btn of tbody.querySelectorAll("[data-stage-rule]")) {
        btn.addEventListener("click", () => {
          const ruleId = btn.getAttribute("data-stage-rule");
          const finding = this.audit.findings.find((f) => f.id === ruleId);
          if (finding?.suggestedRedline) {
            this.stageRedline(ruleId, finding.suggestedRedline);
          }
        });
      }
    }

    if (receiptsEl) {
      if (!this.sealedBriefs.length) {
        receiptsEl.innerHTML = `<li class="empty">No sealed briefs yet. Stage redlines and click "Seal Negotiation Brief" (or ask the assistant).</li>`;
      } else {
        receiptsEl.innerHTML = this.sealedBriefs
          .slice()
          .reverse()
          .map(
            (r, idx) => `
            <li class="receipt-item">
              <div><strong>${escapeHtml(r.payload.briefLabel)}</strong> · Grade ${escapeHtml(r.payload.grade)} · ${Object.keys(r.payload.stagedRedlines).length} redlines</div>
              <div class="receipt-hash">SHA-256: ${escapeHtml(r.sha256)}</div>
              <div class="receipt-meta">Prev: ${escapeHtml(r.prevHash ? r.prevHash.slice(0, 16) + "…" : "GENESIS")} · ${escapeHtml(r.sealedAt)}</div>
            </li>`
          )
          .join("");
      }
    }

    if (downloadBtn) {
      downloadBtn.disabled = this.sealedBriefs.length === 0;
    }
  }
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export const App = {
  page: new ScopeShieldPage(),
};

if (typeof document !== "undefined") {
  App.page.mountDom();
}
