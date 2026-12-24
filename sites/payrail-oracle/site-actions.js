// Registers PayRail Oracle's local actions with the Open Agentic Web browser runtime.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.compareRailsAction());
    actions.register(SiteActions.liveFxAction());
  }

  static readStateAction() {
    return {
      name: "get_oracle_state",
      description:
        "Read the supported currencies, published fee schedules for all 7 payout rails, and the latest comparison and SHA-256 quote hash shown on PayRail Oracle. Call before answering about supported currencies, rail fee formulas, or current results.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static compareRailsAction() {
    return {
      name: "compare_payout_rails",
      description:
        "Compute exact deterministic net take-home payouts across Wise, USDC, Payoneer, Stripe, SWIFT, PayPal, and Upwork for a gross USD invoice amount and target currency, using live ECB FX rates (or dated fallback) and returning a SHA-256 quote hash.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["amountUsd", "targetCurrency"],
        properties: {
          amountUsd: {
            type: "number",
            minimum: 1,
            maximum: 1000000,
            description: "Gross invoice or milestone amount in USD.",
          },
          targetCurrency: {
            type: "string",
            enum: App.page.supportedCurrencies(),
            description: "Three-letter target payout currency code (e.g. PKR, AED, EUR, GBP, INR, USD).",
          },
          railIds: {
            type: "array",
            items: {
              type: "string",
              enum: App.page.supportedRailIds(),
            },
            description: "Optional subset of rail IDs to compare; omit to compare all 7 rails.",
          },
        },
      },
      execute: (args) => App.page.runComparison(args),
    };
  }

  static liveFxAction() {
    return {
      name: "get_live_fx_rate",
      description:
        "Look up the current USD mid-market exchange rate for a supported target currency from Frankfurter ECB reference feed (with dated fallback snapshot when unavailable).",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["targetCurrency"],
        properties: {
          targetCurrency: {
            type: "string",
            enum: App.page.supportedCurrencies(),
            description: "Three-letter target currency code.",
          },
        },
      },
      execute: (args) => App.page.lookupFxRate(args.targetCurrency),
    };
  }
}

export const registerActions = SiteActions.registerActions;
