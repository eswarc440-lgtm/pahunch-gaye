export const RISK_WEIGHTS = {
  weather: 30,
  gps: 20,
  delay: 25,
  route: 15,
  stationary: 10,
};

export function calculateJourneyRisk({
  visibilityM,
  gpsFreshMs,
  gpsAccuracyM,
  delayMs = 0,
  routeDeviationM,
  stationaryMs = 0,
  weights = RISK_WEIGHTS,
  demo = false,
}) {
  const factors = [];

  let weatherScore = 0;
  let visibilityLabel = "Not available";
  if (typeof visibilityM === "number") {
    if (visibilityM < 1000) {
      weatherScore = 30;
      visibilityLabel = "Very low visibility";
    } else if (visibilityM < 2000) {
      weatherScore = 22;
      visibilityLabel = "Low visibility";
    } else if (visibilityM < 5000) {
      weatherScore = 14;
      visibilityLabel = "Reduced visibility";
    } else {
      visibilityLabel = "Normal visibility";
    }
  }
  factors.push({ key: "Visibility", label: visibilityLabel,
    contribution: Math.round(weatherScore * (weights.weather / 30)) });

  let gpsScore = 0;
  let gpsLabel = "Not available";
  if (typeof gpsFreshMs === "number") {
    const freshLimit = demo ? 30000 : 20 * 60 * 1000;
    if (gpsFreshMs > freshLimit) {
      gpsScore = 20;
      gpsLabel = "Stale location";
    } else {
      gpsLabel = "Updated recently";
    }
    if (typeof gpsAccuracyM === "number" && gpsAccuracyM > 2000) {
      gpsScore = Math.max(gpsScore, 8);
      gpsLabel = gpsFreshMs > freshLimit ? "Stale location and poor accuracy" : "Poor GPS accuracy";
    }
  }
  factors.push({ key: "GPS", label: gpsLabel,
    contribution: Math.round(gpsScore * (weights.gps / 20)) });

  const delayLimit = demo ? 30000 : 15 * 60 * 1000;
  let delayScore = 0;
  let delayLabel = "Within expected range";
  if (typeof delayMs === "number" && delayMs > 0) {
    if (delayMs >= delayLimit * 2) {
      delayScore = 25;
      delayLabel = "Well past expected arrival";
    } else if (delayMs >= delayLimit) {
      delayScore = 15;
      delayLabel = "Past expected arrival";
    } else {
      delayScore = 8;
      delayLabel = "Arrival delay developing";
    }
  }
  factors.push({ key: "Delay", label: delayLabel,
    contribution: Math.round(delayScore * (weights.delay / 25)) });

  let routeScore = 0;
  let routeLabel = "Not detected";
  if (typeof routeDeviationM === "number") {
    if (routeDeviationM >= 1000) {
      routeScore = 15;
      routeLabel = "Far from the planned route";
    } else if (routeDeviationM >= 500) {
      routeScore = 8;
      routeLabel = "Away from the planned route";
    }
  }
  factors.push({ key: "Route deviation", label: routeLabel,
    contribution: Math.round(routeScore * (weights.route / 15)) });

  let stationaryScore = 0;
  let stationaryLabel = "Within expected range";
  if (typeof stationaryMs === "number" && stationaryMs > 0) {
    const stopLimit = demo ? 10000 : 10 * 60 * 1000;
    if (stationaryMs >= stopLimit * 2) {
      stationaryScore = 10;
      stationaryLabel = "Unusually long stationary period";
    } else if (stationaryMs >= stopLimit) {
      stationaryScore = 6;
      stationaryLabel = "Stationary period detected";
    }
  }
  factors.push({ key: "Stationary duration", label: stationaryLabel,
    contribution: Math.round(stationaryScore * (weights.stationary / 10)) });

  const score = Math.max(0, Math.min(100,
    factors.reduce((total, factor) => total + factor.contribution, 0)));
  const level = score >= 75 ? "CRITICAL ATTENTION"
    : score >= 50 ? "HIGH ATTENTION"
    : score >= 25 ? "CAUTION"
    : "NORMAL";

  return { score, level, factors };
}
