// Reusable zero-dependency <payrail-quote> Web Component (Shadow DOM open mode).
// Drop into any web page: <payrail-quote amount="3000" currency="PKR"></payrail-quote>
import { getLiveFxRate, comparePayoutRails } from "./payout-math.js";

const STYLES = `
  :host {
    display: block;
    font-family: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    color: #0c1a1d;
    --pr-accent: #0f766e;
    --pr-border: #c5d6d8;
    --pr-bg: #f6fafa;
    --pr-card: #ffffff;
    --pr-card-border: #dce7e8;
    --pr-best-bg: #ecfdf8;
    --pr-muted: #52676c;
  }
  @media (prefers-color-scheme: dark) {
    :host {
      color: #f0f9fa;
      --pr-accent: #14b8a6;
      --pr-border: #2a474f;
      --pr-bg: #0f1e22;
      --pr-card: #15282d;
      --pr-card-border: #223b42;
      --pr-best-bg: #0d2e2c;
      --pr-muted: #93aab0;
    }
  }
  .widget {
    border: 1px solid var(--pr-border);
    border-radius: 14px;
    background: var(--pr-bg);
    padding: 18px;
  }
  .head {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 14px;
  }
  .title-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .title {
    font-size: 0.98rem;
    font-weight: 800;
    letter-spacing: -0.01em;
    margin: 0;
  }
  .savings-pill {
    font-family: ui-monospace, Consolas, monospace;
    font-size: 0.72rem;
    font-weight: 700;
    padding: 3px 9px;
    border-radius: 999px;
    background: var(--pr-accent);
    color: #ffffff;
  }
  .meta {
    font-size: 0.78rem;
    color: var(--pr-muted);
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
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--pr-card);
    border: 1px solid var(--pr-card-border);
    font-size: 0.875rem;
  }
  li.best {
    border-color: var(--pr-accent);
    background: var(--pr-best-bg);
  }
  .name { font-weight: 700; }
  .val { font-variant-numeric: tabular-nums; font-weight: 800; color: var(--pr-accent); text-align: right; }
  .fee { font-size: 0.77rem; color: var(--pr-muted); margin-top: 2px; }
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
                <div class="name">${escapeHtml(q.name)}${idx === 0 ? " · #1 Best Net" : ""}</div>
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
            <div class="title-row">
              <h3 class="title">PayRail Live Quote: $${result.grossUsd.toLocaleString()} USD → ${escapeHtml(result.targetCurrency)}</h3>
              <span class="savings-pill">Save up to $${result.maxSavingsUsd.toFixed(2)}</span>
            </div>
            <span class="meta">1 USD = ${result.midMarketRate} ${escapeHtml(result.targetCurrency)} (${escapeHtml(result.rateSource)}, ${escapeHtml(result.rateDate)}) · vs ${escapeHtml(worst.name)}</span>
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
