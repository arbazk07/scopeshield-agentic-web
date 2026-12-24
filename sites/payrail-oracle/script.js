// PayRail Oracle page logic + exported App.page shared with site-actions.js.
import {
  PAYOUT_RAILS,
  SUPPORTED_CURRENCIES,
  getLiveFxRate,
  comparePayoutRails,
} from "./js/payout-math.js";
import { createSealedReceipt, verifySealedReceipt } from "./js/receipt-crypto.js";

export class PayRailPage {
  constructor() {
    this.version = 1;
    this.amountUsd = 4500;
    this.targetCurrency = "PKR";
    this.lastComparison = null;
    this.lastReceipt = null;
    this.fxCache = new Map();
  }

  supportedCurrencies() {
    return [...SUPPORTED_CURRENCIES];
  }

  supportedRailIds() {
    return PAYOUT_RAILS.map((r) => r.id);
  }

  listRails() {
    return PAYOUT_RAILS.map((r) => ({ ...r }));
  }

  getState() {
    return {
      siteName: "PayRail Oracle",
      version: this.version,
      amountUsd: this.amountUsd,
      targetCurrency: this.targetCurrency,
      supportedCurrencies: this.supportedCurrencies(),
      rails: this.listRails(),
      lastComparison: this.lastComparison,
      lastReceiptHash: this.lastReceipt ? this.lastReceipt.sha256 : null,
      capabilitiesNote:
        "Computes deterministic net take-home payouts across 7 cross-border rails using live Frankfurter ECB FX rates with dated fallback. Does not initiate transfers, hold funds, or provide tax advice.",
    };
  }

  async lookupFxRate(targetCurrency) {
    const code = String(targetCurrency || "USD").trim().toUpperCase();
    if (!SUPPORTED_CURRENCIES.includes(code)) {
      return {
        ok: false,
        field: "targetCurrency",
        reason: `Unsupported currency "${code}". Supported currencies: ${SUPPORTED_CURRENCIES.join(", ")}.`,
      };
    }
    const fx = await getLiveFxRate(code);
    this.fxCache.set(code, fx);
    return { ok: true, ...fx };
  }

  async runComparison({ amountUsd, targetCurrency, railIds = null }) {
    const amount = Number(amountUsd);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      return {
        ok: false,
        field: "amountUsd",
        reason: "Enter a positive USD amount between $1 and $1,000,000.",
      };
    }
    const code = String(targetCurrency || "USD").trim().toUpperCase();
    if (!SUPPORTED_CURRENCIES.includes(code)) {
      return {
        ok: false,
        field: "targetCurrency",
        reason: `Unsupported currency "${code}". Choose one of: ${SUPPORTED_CURRENCIES.join(", ")}.`,
      };
    }
    const fx = await getLiveFxRate(code);
    this.fxCache.set(code, fx);
    const comparison = comparePayoutRails(amount, code, fx, railIds);
    const receipt = await createSealedReceipt(
      {
        oracle: "payrail-oracle",
        grossUsd: comparison.grossUsd,
        targetCurrency: comparison.targetCurrency,
        midMarketRate: comparison.midMarketRate,
        rateDate: comparison.rateDate,
        rateSource: comparison.rateSource,
        bestRailId: comparison.bestRailId,
        maxSavingsUsd: comparison.maxSavingsUsd,
      },
      this.lastReceipt ? this.lastReceipt.sha256 : null
    );

    this.amountUsd = comparison.grossUsd;
    this.targetCurrency = comparison.targetCurrency;
    this.lastComparison = comparison;
    this.lastReceipt = receipt;
    this.version += 1;

    if (typeof document !== "undefined") {
      this.render();
    }

    return {
      ok: true,
      version: this.version,
      quoteHash: receipt.sha256,
      comparison,
    };
  }

  async verifyCurrentReceipt(tamper = false) {
    if (!this.lastReceipt) {
      return { ok: false, reason: "Run a payout comparison first to generate a quote receipt." };
    }
    const candidate = structuredClone(this.lastReceipt);
    if (tamper) {
      candidate.payload.grossUsd = Number(candidate.payload.grossUsd) + 1;
    }
    const check = await verifySealedReceipt(candidate);
    return { ok: true, tampered: tamper, ...check };
  }

  mountDom() {
    if (typeof document === "undefined") return;
    const form = document.querySelector("#oracle-form");
    const amountInput = document.querySelector("#amount-usd");
    const currencySelect = document.querySelector("#target-currency");
    const verifyBtn = document.querySelector("#verify-receipt-btn");
    const tamperBtn = document.querySelector("#tamper-receipt-btn");

    if (currencySelect && !currencySelect.options.length) {
      for (const cur of SUPPORTED_CURRENCIES) {
        const opt = document.createElement("option");
        opt.value = cur;
        opt.textContent = cur;
        if (cur === this.targetCurrency) opt.selected = true;
        currencySelect.append(opt);
      }
    }

    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const amountUsd = Number(amountInput?.value || this.amountUsd);
      const targetCurrency = currencySelect?.value || this.targetCurrency;
      await this.runComparison({ amountUsd, targetCurrency });
    });

    verifyBtn?.addEventListener("click", async () => {
      const res = await this.verifyCurrentReceipt(false);
      this.renderVerificationStatus(res);
    });

    tamperBtn?.addEventListener("click", async () => {
      const res = await this.verifyCurrentReceipt(true);
      this.renderVerificationStatus(res);
    });

    void this.runComparison({
      amountUsd: this.amountUsd,
      targetCurrency: this.targetCurrency,
    });
  }

  renderVerificationStatus(res) {
    const out = document.querySelector("#receipt-verify-status");
    if (!out) return;
    if (!res.ok) {
      out.textContent = res.reason;
      out.className = "verify-status warn";
      return;
    }
    if (res.valid) {
      out.textContent = `VERIFIED — SHA-256 matches canonical quote (${res.actual.slice(0, 16)}…).`;
      out.className = "verify-status pass";
    } else {
      out.textContent = `TAMPER DETECTED (+$1 edit) — expected ${res.expected.slice(0, 16)}…, receipt has ${res.actual.slice(0, 16)}….`;
      out.className = "verify-status fail";
    }
  }

  render() {
    const comp = this.lastComparison;
    if (!comp) return;

    const amountInput = document.querySelector("#amount-usd");
    const currencySelect = document.querySelector("#target-currency");
    if (amountInput) amountInput.value = String(comp.grossUsd);
    if (currencySelect) currencySelect.value = comp.targetCurrency;

    const best = comp.quotes[0];
    const worst = comp.quotes[comp.quotes.length - 1];

    const summaryEl = document.querySelector("#oracle-summary");
    if (summaryEl && best && worst) {
      summaryEl.innerHTML = `
        <div class="stat-card accent">
          <span class="stat-label">Best Net Rail</span>
          <strong class="stat-value">${escapeHtml(best.name)}</strong>
          <span class="stat-sub">${formatNum(best.netLocalAmount)} ${escapeHtml(comp.targetCurrency)} ($${best.netUsdEquivalent.toFixed(2)} eq.)</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">Max Savings vs Worst</span>
          <strong class="stat-value">$${comp.maxSavingsUsd.toFixed(2)}</strong>
          <span class="stat-sub">vs ${escapeHtml(worst.name)} (${worst.totalFeePct}% total drag)</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">FX Reference Rate</span>
          <strong class="stat-value">1 USD = ${comp.midMarketRate} ${escapeHtml(comp.targetCurrency)}</strong>
          <span class="stat-sub">${escapeHtml(comp.rateSource)} · ${escapeHtml(comp.rateDate)}</span>
        </div>`;
    }

    this.renderSvgChart(comp);
    this.renderTable(comp);

    const hashEl = document.querySelector("#receipt-hash");
    if (hashEl && this.lastReceipt) {
      hashEl.textContent = this.lastReceipt.sha256;
    }

    const demoWidget = document.querySelector("payrail-quote");
    if (demoWidget) {
      demoWidget.setAttribute("amount", String(comp.grossUsd));
      demoWidget.setAttribute("currency", comp.targetCurrency);
    }
  }

  renderSvgChart(comp) {
    const container = document.querySelector("#payout-chart");
    if (!container) return;
    const width = 760;
    const rowHeight = 38;
    const labelWidth = 230;
    const barMax = 410;
    const height = comp.quotes.length * rowHeight + 24;
    const maxVal = comp.grossUsd || 1;

    const bars = comp.quotes
      .map((q, idx) => {
        const y = 14 + idx * rowHeight;
        const barW = Math.max(8, Math.round((q.netUsdEquivalent / maxVal) * barMax));
        const fill = idx === 0 ? "#0f766e" : idx < 3 ? "#0284c7" : "#64748b";
        return `
          <g transform="translate(0, ${y})">
            <text x="${labelWidth - 12}" y="20" text-anchor="end" fill="#1e293b" font-size="13" font-weight="${idx === 0 ? "700" : "500"}">${escapeHtml(q.name)}</text>
            <rect x="${labelWidth}" y="6" width="${barMax}" height="20" rx="6" fill="#e2e8f0" />
            <rect x="${labelWidth}" y="6" width="${barW}" height="20" rx="6" fill="${fill}" />
            <text x="${labelWidth + barMax + 10}" y="20" fill="#0f172a" font-size="12.5" font-weight="600">$${q.netUsdEquivalent.toFixed(2)} (-${q.totalFeePct}%)</text>
          </g>`;
      })
      .join("");

    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Horizontal bar chart comparing net USD equivalent take-home across 7 payout rails" class="chart-svg">${bars}</svg>`;
  }

  renderTable(comp) {
    const tbody = document.querySelector("#rails-tbody");
    if (!tbody) return;
    tbody.innerHTML = comp.quotes
      .map(
        (q, idx) => `
        <tr class="${idx === 0 ? "best-row" : ""}">
          <th scope="row">${escapeHtml(q.name)}${idx === 0 ? ' <span class="pill">Best</span>' : ""}</th>
          <td>$${q.platformFeeUsd.toFixed(2)} + $${q.fixedFeeUsd.toFixed(2)}</td>
          <td>${q.fxSpreadPct.toFixed(2)}% ($${q.fxLossUsd.toFixed(2)})</td>
          <td><strong>$${q.totalFeeUsd.toFixed(2)}</strong> (${q.totalFeePct}%)</td>
          <td><strong>${formatNum(q.netLocalAmount)} ${escapeHtml(q.targetCurrency)}</strong></td>
          <td>${escapeHtml(q.eta)}</td>
        </tr>`
      )
      .join("");
  }
}

function formatNum(n) {
  return Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export const App = {
  page: new PayRailPage(),
};

if (typeof document !== "undefined") {
  App.page.mountDom();
}
