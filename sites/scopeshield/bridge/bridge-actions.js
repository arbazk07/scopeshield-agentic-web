// Public read-only actions ScopeShield shares with other Open Agentic Websites.
// Never reads or exposes any visitor's private contract text or local sly_data.
import { CONTRACT_RULES } from "../js/contract-rules.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.readPublicCatalogAction());
  }

  static readPublicCatalogAction() {
    return {
      name: "get_desk_state",
      description:
        "Read ScopeShield's public catalog of 12 freelance contract risk rules and capabilities. Does not expose any visitor's private contract text.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: async () => ({
        siteName: "ScopeShield",
        privacy: {
          slyDataPolicy: "deny-by-default",
          note: "Visitor contract text and private terms never cross the origin boundary.",
        },
        allRuleCount: CONTRACT_RULES.length,
        rules: CONTRACT_RULES.map((r) => ({
          id: r.id,
          title: r.title,
          severity: r.severity,
          weight: r.weight,
        })),
        capabilitiesNote:
          "Public freelance contract risk rule catalog. For auditing a private contract or sealing a brief, visit ScopeShield directly.",
      }),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
