// Deterministic cross-border freelance payout rail & live FX calculator.
// Uses Frankfurter public CORS API (ECB reference rates) with a dated bundled fallback.

export const FALLBACK_FX_DATE = "2026-12-23";

// Units of target currency per 1 USD (indicative fallback snapshot when offline or non-ECB currency).
export const FALLBACK_RATES_PER_USD = {
  USD: 1.0,
  EUR: 0.92,
  GBP: 0.79,
  CAD: 1.38,
  AUD: 1.53,
  AED: 3.6725,
  PKR: 278.5,
  INR: 84.6,
  PHP: 58.2,
  BRL: 5.85,
  NGN: 1580.0,
};

// Currencies directly served by Frankfurter (European Central Bank reference feed).
export const FRANKFURTER_SUPPORTED = new Set(["USD", "EUR", "GBP", "CAD", "AUD", "INR", "PHP", "BRL"]);

export const PAYOUT_RAILS = [
  {
    id: "wise",
    name: "Wise Transfer",
    category: "Bank / Multi-currency",
    eta: "Instant – 1 business day",
    platformFeePct: 0.55,
    fixedFeeUsd: 1.2,
    fxSpreadPct: 0.0,
    sourceNote: "Wise published mid-market FX (0% markup) + ~0.55% + $1.20 variable corridor fee",
  },
  {
    id: "usdc_base",
    name: "USDC (Base / Solana)",
    category: "Stablecoin Rail",
    eta: "2 – 15 minutes",
    platformFeePct: 0.0,
    fixedFeeUsd: 0.02,
    fxSpreadPct: 0.35,
    sourceNote: "L2/Solana on-chain transfer (~$0.02) + ~0.35% typical local off-ramp spread",
  },
  {
    id: "payoneer",
    name: "Payoneer → Local Bank",
    category: "Global Receiving Account",
    eta: "1 – 2 business days",
    platformFeePct: 1.0,
    fixedFeeUsd: 0.0,
    fxSpreadPct: 2.0,
    sourceNote: "1% receiving fee (where applicable) + standard 2% FX withdrawal margin",
  },
  {
    id: "stripe_cross_border",
    name: "Stripe Cross-Border",
    category: "Card / Payment Link",
    eta: "2 – 5 business days",
    platformFeePct: 3.9,
    fixedFeeUsd: 0.3,
    fxSpreadPct: 1.5,
    sourceNote: "2.9% + $0.30 card + 1.0% international card + 1.5% currency conversion",
  },
  {
    id: "swift_wire",
    name: "International SWIFT Wire",
    category: "Traditional Bank Wire",
    eta: "2 – 5 business days",
    platformFeePct: 0.0,
    fixedFeeUsd: 30.0,
    fxSpreadPct: 2.5,
    sourceNote: "$30 typical sender/intermediary wire fee + ~2.5% receiving bank FX spread",
  },
  {
    id: "paypal_commercial",
    name: "PayPal Commercial",
    category: "Digital Wallet",
    eta: "Instant – 2 business days",
    platformFeePct: 4.4,
    fixedFeeUsd: 0.3,
    fxSpreadPct: 3.5,
    sourceNote: "4.4% + $0.30 international commercial fee + ~3.5% FX conversion spread",
  },
  {
    id: "upwork_fixed",
    name: "Upwork Fixed-Price → Local Bank",
    category: "Freelance Marketplace",
    eta: "5-day hold + 1–2 days",
    platformFeePct: 10.0,
    fixedFeeUsd: 0.99,
    fxSpreadPct: 1.5,
    sourceNote: "10% Upwork freelancer service fee + $0.99 withdrawal + ~1.5% FX spread",
  },
];

export const SUPPORTED_CURRENCIES = Object.keys(FALLBACK_RATES_PER_USD);

/**
 * Fetch live mid-market FX rate from Frankfurter (CORS-enabled, no API key) with safe fallback.
 *
 * @param {string} targetCurrency
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<{ base: string, target: string, rate: number, rateDate: string, rateSource: string }>}
 */
export async function getLiveFxRate(targetCurrency, fetchImpl = globalThis.fetch) {
  const target = String(targetCurrency || "USD").trim().toUpperCase();
  if (!Object.hasOwn(FALLBACK_RATES_PER_USD, target)) {
    throw new Error(`Unsupported target currency "${target}". Supported: ${SUPPORTED_CURRENCIES.join(", ")}`);
  }
  if (target === "USD") {
    return {
      base: "USD",
      target: "USD",
      rate: 1.0,
      rateDate: FALLBACK_FX_DATE,
      rateSource: "exact-par",
    };
  }

  if (FRANKFURTER_SUPPORTED.has(target) && typeof fetchImpl === "function") {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const url = `https://api.frankfurter.dev/v1/latest?base=USD&symbols=${encodeURIComponent(target)}`;
      const res = await fetchImpl(url, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const rate = data?.rates?.[target];
        if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) {
          return {
            base: "USD",
            target,
            rate,
            rateDate: String(data.date || FALLBACK_FX_DATE),
            rateSource: "live-frankfurter-ecb",
          };
        }
      }
    } catch {
      // Fall through cleanly to bundled snapshot
    }
  }

  return {
    base: "USD",
    target,
    rate: FALLBACK_RATES_PER_USD[target],
    rateDate: FALLBACK_FX_DATE,
    rateSource: "bundled-fallback-snapshot",
  };
}

/**
 * Deterministically compute net take-home payout across all 7 rails.
 *
 * @param {number} amountUsd
 * @param {string} targetCurrency
 * @param {{ rate: number, rateDate: string, rateSource: string }} fxInfo
 * @param {string[]} [railFilter]
 */
export function comparePayoutRails(amountUsd, targetCurrency, fxInfo, railFilter = null) {
  const grossUsd = Number(amountUsd);
  if (!Number.isFinite(grossUsd) || grossUsd <= 0 || grossUsd > 1_000_000) {
    throw new Error("amountUsd must be a positive number up to 1,000,000.");
  }
  const target = String(targetCurrency || "USD").trim().toUpperCase();
  const midRate = Number(fxInfo.rate);
  if (!Number.isFinite(midRate) || midRate <= 0) {
    throw new Error("Valid FX rate is required.");
  }

  const sameCurrency = target === "USD";
  const selectedRails = Array.isArray(railFilter) && railFilter.length
    ? PAYOUT_RAILS.filter((r) => railFilter.includes(r.id))
    : PAYOUT_RAILS;

  const quotes = selectedRails.map((rail) => {
    const platformFeeUsd = round2((grossUsd * rail.platformFeePct) / 100);
    const fixedFeeUsd = Math.min(grossUsd, rail.fixedFeeUsd);
    const usdBeforeFx = Math.max(0, grossUsd - platformFeeUsd - fixedFeeUsd);
    const appliedSpreadPct = sameCurrency ? 0 : rail.fxSpreadPct;
    const effectiveRate = midRate * (1 - appliedSpreadPct / 100);
    const fxLossUsd = round2((usdBeforeFx * appliedSpreadPct) / 100);
    const netUsdEquivalent = round2(Math.max(0, usdBeforeFx - fxLossUsd));
    const totalFeeUsd = round2(grossUsd - netUsdEquivalent);
    const totalFeePct = round2((totalFeeUsd / grossUsd) * 100);
    const netLocalAmount = round2(usdBeforeFx * effectiveRate);

    return {
      railId: rail.id,
      name: rail.name,
      category: rail.category,
      eta: rail.eta,
      grossUsd: round2(grossUsd),
      platformFeeUsd,
      fixedFeeUsd: round2(fixedFeeUsd),
      fxSpreadPct: appliedSpreadPct,
      fxLossUsd,
      totalFeeUsd,
      totalFeePct,
      netUsdEquivalent,
      targetCurrency: target,
      midMarketRate: round4(midRate),
      effectiveRate: round4(effectiveRate),
      netLocalAmount,
      sourceNote: rail.sourceNote,
    };
  });

  quotes.sort((a, b) => b.netUsdEquivalent - a.netUsdEquivalent);

  const best = quotes[0] || null;
  const worst = quotes[quotes.length - 1] || null;
  const maxSavingsUsd = best && worst ? round2(best.netUsdEquivalent - worst.netUsdEquivalent) : 0;

  return {
    grossUsd: round2(grossUsd),
    targetCurrency: target,
    midMarketRate: round4(midRate),
    rateDate: fxInfo.rateDate,
    rateSource: fxInfo.rateSource,
    bestRailId: best ? best.railId : null,
    worstRailId: worst ? worst.railId : null,
    maxSavingsUsd,
    quotes,
  };
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n) {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}
