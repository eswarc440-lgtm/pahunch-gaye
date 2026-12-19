import test from "node:test";
import assert from "node:assert/strict";
import { calculateJourneyRisk } from "../frontend/src/riskEngine.js";

test("missing data does not create dangerous risk", () => {
  const result = calculateJourneyRisk({});
  assert.equal(result.score, 0);
  assert.equal(result.level, "NORMAL");
});

test("very low visibility contributes weather risk", () => {
  const result = calculateJourneyRisk({ visibilityM: 800 });
  assert.equal(result.factors.find((factor) => factor.key === "Visibility").contribution, 30);
  assert.equal(result.level, "CAUTION");
});

test("stale GPS and poor accuracy are reported separately", () => {
  const result = calculateJourneyRisk({ gpsFreshMs: 30 * 60 * 1000, gpsAccuracyM: 3000 });
  assert.equal(result.factors.find((factor) => factor.key === "GPS").label,
    "Stale location and poor accuracy");
  assert.equal(result.score, 20);
});

test("stationary duration and delay increase risk", () => {
  const result = calculateJourneyRisk({ delayMs: 30 * 60 * 1000, stationaryMs: 20 * 60 * 1000 });
  assert.equal(result.score, 35);
  assert.equal(result.level, "CAUTION");
});

test("route deviation is ignored when no reliable distance is known", () => {
  const result = calculateJourneyRisk({ routeDeviationM: null });
  assert.equal(result.factors.find((factor) => factor.key === "Route deviation").contribution, 0);
});
