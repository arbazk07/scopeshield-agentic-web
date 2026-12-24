// Reusable zero-dependency <payrail-quote> Web Component (Shadow DOM open mode).
// Drop into any web page: <payrail-quote amount="3000" currency="PKR"></payrail-quote>
import { getLiveFxRate, comparePayoutRails } from "./payout-math.js";

const STYLES = `
  :host {
    display: block;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    color: #0f172a;
    --pr-accent: #0f766e;
    --pr-border: #cbd5e1;
    --pr-bg: #f8fafc;
  }
  .widget {
    border: 1px solid var(--pr-border);
    border-radius: 12px;
    background: var(--pr-bg);
    padding: 16px;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 12px;
  }
  .title {
    font-size: 0.95rem;
    font-weight: 700;
    margin: 0;
  }
  .meta {
    font-size: 0.8rem;
    color: #475569;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 8px 10px;
    border-radius: 8px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    font-size: 0.875rem;
  }
  li.best {
    border-color: var(--pr-accent);
    background: #f0fdfa;
  }
  .name { font-weight: 600; }
  .val { font-variant-numeric: tabular-nums; font-weight: 700; color: var(--pr-accent); }
  .fee { font-size: 0.78rem; color: #64748b; }
`;

export class PayRailQuoteElement extends HTMLElement {
  static observedAttributes = ["amount", "currency"];

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    void this.renderQuote();
  }

  attributeChangedCallback() {
    if (this.isConnected) {
      void this.renderQuote();
    }
  }

  async renderQuote() {
    const amount = Number(this.getAttribute("amount") || 2500);
    const currency = (this.getAttribute("currency") || "PKR").toUpperCase();
    const root = this.shadowRoot;
    if (!root) return;

    root.innerHTML = `<style>${STYLES}</style><div class="widget" role="status">Loading quote for $${amount.toLocaleString()} USD → ${currency}…</div>`;
    try {
      const fx = await getLiveFxRate(currency);
      const result = comparePayoutRails(amount, currency, fx);
      const topThree = result.quotes.slice(0, 3);
      const worst = result.quotes[result.quotes.length - 1];
      const rows = topThree
        .map(
          (q, idx) =>
            `<li class="${idx === 0 ? "best" : ""}">
              <div>
                <div class="name">${escapeHtml(q.name)}${idx === 0 ? " (Best net)" : ""}</div>
                <div class="fee">Total cost: $${q.totalFeeUsd.toFixed(2)} (${q.totalFeePct}%) · ${escapeHtml(q.eta)}</div>
              </div>
              <div class="val">${q.netLocalAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${escapeHtml(q.targetCurrency)}</div>
            </li>`
        )
        .join("");

      root.innerHTML = `
        <style>${STYLES}</style>
        <section class="widget" aria-label="PayRail live payout comparison">
          <div class="head">
            <h3 class="title">PayRail Live Quote: $${result.grossUsd.toLocaleString()} USD → ${escapeHtml(result.targetCurrency)}</h3>
            <span class="meta">Rate: 1 USD = ${result.midMarketRate} ${escapeHtml(result.targetCurrency)} (${escapeHtml(result.rateSource)}, ${escapeHtml(result.rateDate)}) · Save up to $${result.maxSavingsUsd.toFixed(2)} vs ${escapeHtml(worst.name)}</span>
          </div>
          <ul>${rows}</ul>
        </section>`;
    } catch (err) {
      root.innerHTML = `<style>${STYLES}</style><div class="widget" role="alert">Quote error: ${escapeHtml(err.message)}</div>`;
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

if (typeof customElements !== "undefined" && !customElements.get("payrail-quote")) {
  customElements.define("payrail-quote", PayRailQuoteElement);
}
