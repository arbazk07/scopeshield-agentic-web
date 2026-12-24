// Registers ScopeShield's local site actions with the Open Agentic Web browser runtime.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.auditContractAction());
    actions.register(SiteActions.stageRedlineAction());
    actions.register(SiteActions.sealBriefAction());
  }

  static readStateAction() {
    return {
      name: "get_desk_state",
      description:
        "Read the current redacted contract audit (riskScore, grade, flaggedFindings with verbatim quotes, stagedRedlines, invoiceAmountUsd, targetCurrency, partnerOracle link, sealed receipt hashes, and current version). Never exposes unredacted local PII. Call before answering about the contract or sealing a brief.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static auditContractAction() {
    return {
      name: "audit_contract_text",
      description:
        "Run ScopeShield's deterministic 12-rule contract risk audit and local PII redactor on contract text (or switch to a built-in sample via sampleId). Updates the visible workbench and returns the redacted audit state and new version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          sampleId: {
            type: "string",
            enum: App.page.sampleIds(),
            description: "Optional built-in sample contract ID to load instead of custom contractText.",
          },
          contractText: {
            type: "string",
            minLength: 30,
            maxLength: 25000,
            description: "Contract or SOW text to redact and scan with all 12 deterministic rules.",
          },
          invoiceAmountUsd: {
            type: "number",
            minimum: 1,
            maximum: 1000000,
            description: "Optional invoice or contract amount in USD.",
          },
          targetCurrency: {
            type: "string",
            enum: App.page.supportedCurrencies(),
            description: "Optional destination payout currency code.",
          },
        },
      },
      execute: (args) => {
        if (args.sampleId) {
          return App.page.loadSample(args.sampleId);
        }
        return App.page.auditNewContract(args);
      },
    };
  }

  static stageRedlineAction() {
    return {
      name: "stage_redline_clause",
      description:
        "Stage a redline counter-clause for a specific risk rule ID on the ScopeShield workbench. Automatically strips any PII before storing. Returns updated version and staged count.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["ruleId", "clauseText"],
        properties: {
          ruleId: {
            type: "string",
            enum: App.page.ruleIds(),
            description: "Exact risk rule ID from website_get_desk_state flaggedFindings.",
          },
          clauseText: {
            type: "string",
            minLength: 15,
            maxLength: 1200,
            description: "Replacement counter-clause to stage in the negotiation brief.",
          },
        },
      },
      execute: (args) => App.page.stageRedline(args.ruleId, args.clauseText),
    };
  }

  static sealBriefAction() {
    return {
      name: "seal_negotiation_brief",
      description:
        "Permanently seal the current redacted audit, staged redlines, and payout rail note into a hash-chained Web Crypto SHA-256 negotiation brief receipt. In the same turn, first call website_get_desk_state to get the latest version. The browser opens a confirmation dialog before sealing. Refuses a stale expectedVersion or any briefLabel containing PII.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["briefLabel", "expectedVersion"],
        properties: {
          briefLabel: {
            type: "string",
            minLength: 2,
            maxLength: 80,
            description: "Short non-PII label for the sealed brief (e.g., 'SaaS SOW Counter-Proposal v1').",
          },
          expectedVersion: {
            type: "integer",
            minimum: 1,
            description: "Current desk version from website_get_desk_state or the latest write action in this turn.",
          },
          preferredRailNote: {
            type: "string",
            maxLength: 140,
            description: "Optional summary of the recommended payout rail from PayRail Oracle.",
          },
        },
      },
      execute: (args) => App.page.sealNegotiationBrief(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
