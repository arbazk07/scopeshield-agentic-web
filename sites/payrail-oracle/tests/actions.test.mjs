import test from "node:test";
import assert from "node:assert/strict";
import { registerActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";

function collectRegistry(regFn) {
  const map = new Map();
  regFn({
    register(def) {
      map.set(def.name, def);
    },
  });
  return map;
}

test("PayRail Oracle registers all 3 local actions and executes deterministic comparisons", async () => {
  const actions = collectRegistry(registerActions);
  assert.deepEqual([...actions.keys()], [
    "get_oracle_state",
    "compare_payout_rails",
    "get_live_fx_rate",
  ]);

  const state = actions.get("get_oracle_state").execute({});
  assert.equal(state.siteName, "PayRail Oracle");
  assert.equal(state.rails.length, 7);

  const comp = await actions.get("compare_payout_rails").execute({
    amountUsd: 3000,
    targetCurrency: "AED",
  });
  assert.equal(comp.ok, true);
  assert.equal(comp.quoteHash.length, 64);
  assert.equal(comp.comparison.quotes.length, 7);
});

test("PayRail Oracle bridge shares all 3 read-only actions with every calling origin (*)", async () => {
  const bridge = collectRegistry(registerBridgeActions);
  assert.deepEqual([...bridge.keys()], [
    "get_oracle_state",
    "compare_payout_rails",
    "get_live_fx_rate",
  ]);
  for (const def of bridge.values()) {
    assert.equal(def.effect, "read");
    assert.equal(def.availability, "bridge");
    assert.deepEqual(def.callerOrigins, ["*"]);
  }

  const res = await bridge.get("compare_payout_rails").execute({
    amountUsd: 2000,
    targetCurrency: "PKR",
  });
  assert.equal(res.ok, true);
  assert.equal(res.quoteHash.length, 64);
});
