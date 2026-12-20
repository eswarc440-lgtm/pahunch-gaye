import test from "node:test";
import assert from "node:assert/strict";
import { calculateJourneyRisk } from "../frontend/src/riskEngine.js";

test("missing data does not create dangerous risk", () => {
  const result = calculateJourneyRisk({});
  assert.equal(result.score, 0);
  assert.equal(result.level, "NORMAL");
  assert.ok(result.missing.includes("GPS"));
  assert.ok(result.missing.includes("Route deviation"));
});

test("very low visibility contributes weather risk", () => {
  const result = calculateJourneyRisk({ visibilityM: 800 });
  assert.equal(result.factors.find((factor) => factor.key === "Visibility").contribution, 15);
  assert.equal(result.level, "NORMAL");
});

test("precipitation and wind are scored as separate explainable signals", () => {
  const result = calculateJourneyRisk({ precipitationMm: 3, windSpeedKmh: 45 });
  assert.equal(result.factors.find((factor) => factor.key === "Precipitation").contribution, 5);
  assert.equal(result.factors.find((factor) => factor.key === "Wind").contribution, 5);
  assert.deepEqual(result.reasons, ["Heavy precipitation", "Strong winds"]);
});

test("stale GPS and poor accuracy are reported separately", () => {
  const result = calculateJourneyRisk({ gpsFreshMs: 30 * 60 * 1000, gpsAccuracyM: 3000 });
  assert.equal(result.factors.find((factor) => factor.key === "GPS").label,
    "Stale location and poor accuracy");
  assert.equal(result.score, 20);
});

test("stationary duration and delay increase risk", () => {
  const result = calculateJourneyRisk({ delayMs: 30 * 60 * 1000, stationaryMs: 20 * 60 * 1000 });
  assert.equal(result.score, 30);
  assert.equal(result.level, "CAUTION");
});

test("route deviation is ignored when no reliable distance is known", () => {
  const result = calculateJourneyRisk({ routeDeviationM: null });
  assert.equal(result.factors.find((factor) => factor.key === "Route deviation").contribution, 0);
  assert.ok(result.missing.includes("Route deviation"));
});

test("weather, stale GPS, delay and unanswered check-in produce explainable high attention", () => {
  const result = calculateJourneyRisk({
    visibilityM: 800,
    gpsFreshMs: 30 * 60 * 1000,
    delayMs: 30 * 60 * 1000,
    checkInRequestedAt: new Date().toISOString(),
  });
  assert.equal(result.score, 65);
  assert.equal(result.level, "HIGH ATTENTION");
  assert.ok(result.reasons.includes("Check-in unanswered"));
  assert.ok(result.recommendation.includes("not proof"));
});

test("a safe check-in clears the unanswered check-in contribution", () => {
  const result = calculateJourneyRisk({
    checkInRequestedAt: "2025-01-01T10:00:00Z",
    checkInAt: "2025-01-01T10:01:00Z",
    checkInStatus: "safe",
  });
  assert.equal(result.factors.find((factor) => factor.key === "Traveller check-in").contribution, 0);
});
