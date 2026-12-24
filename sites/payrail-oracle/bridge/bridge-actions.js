// Public read-only actions PayRail Oracle shares with ANY Open Agentic Website across origins.
import {
  PAYOUT_RAILS,
  SUPPORTED_CURRENCIES,
  getLiveFxRate,
  comparePayoutRails,
} from "../js/payout-math.js";
import { createSealedReceipt } from "../js/receipt-crypto.js";

class BridgeActions {
  // Public reference oracle: returns only public fee schedules and public FX math, zero visitor state.
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.compareRailsAction());
    actions.register(BridgeActions.liveFxAction());
  }

  static readStateAction() {
    return {
      name: "get_oracle_state",
      description:
        "Read the supported currencies and published fee schedules for all 7 cross-border payout rails on PayRail Oracle.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: async () => ({
        siteName: "PayRail Oracle",
        supportedCurrencies: [...SUPPORTED_CURRENCIES],
        rails: PAYOUT_RAILS.map((r) => ({ ...r })),
        capabilitiesNote:
          "Public deterministic payout rail fee and FX oracle. Does not initiate payments, collect user credentials, or provide tax advice.",
      }),
    };
  }

  static compareRailsAction() {
    return {
      name: "compare_payout_rails",
      description:
        "Compute exact deterministic net take-home payouts across Wise, USDC, Payoneer, Stripe, SWIFT, PayPal, and Upwork for a USD amount and target currency, with a SHA-256 quote digest.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["amountUsd", "targetCurrency"],
        properties: {
          amountUsd: {
            type: "number",
            minimum: 1,
            maximum: 1000000,
            description: "Gross invoice amount in USD.",
          },
          targetCurrency: {
            type: "string",
            enum: [...SUPPORTED_CURRENCIES],
            description: "Target payout currency code.",
          },
          railIds: {
            type: "array",
            items: {
              type: "string",
              enum: PAYOUT_RAILS.map((r) => r.id),
            },
            description: "Optional subset of rail IDs.",
          },
        },
      },
      execute: async (args) => {
        const fx = await getLiveFxRate(args.targetCurrency);
        const comparison = comparePayoutRails(args.amountUsd, args.targetCurrency, fx, args.railIds || null);
        const receipt = await createSealedReceipt({
          oracle: "payrail-oracle-bridge",
          grossUsd: comparison.grossUsd,
          targetCurrency: comparison.targetCurrency,
          midMarketRate: comparison.midMarketRate,
          rateDate: comparison.rateDate,
          rateSource: comparison.rateSource,
          bestRailId: comparison.bestRailId,
          maxSavingsUsd: comparison.maxSavingsUsd,
        });
        return {
          ok: true,
          quoteHash: receipt.sha256,
          comparison,
        };
      },
    };
  }

  static liveFxAction() {
    return {
      name: "get_live_fx_rate",
      description:
        "Look up the current USD mid-market FX rate for a supported target currency (Frankfurter ECB live feed with dated fallback).",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["targetCurrency"],
        properties: {
          targetCurrency: {
            type: "string",
            enum: [...SUPPORTED_CURRENCIES],
            description: "Target currency code.",
          },
        },
      },
      execute: async (args) => ({
        ok: true,
        ...(await getLiveFxRate(args.targetCurrency)),
      }),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
