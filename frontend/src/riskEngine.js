export const RISK_WEIGHTS = {
  weather: 25,
  gps: 20,
  delay: 20,
  route: 15,
  stationary: 10,
  checkIn: 10,
};

export function calculateJourneyRisk({
  visibilityM,
  gpsFreshMs,
  gpsAccuracyM,
  delayMs = 0,
  routeDeviationM,
  stationaryMs,
  precipitationMm,
  windSpeedKmh,
  checkInRequestedAt,
  checkInAt,
  checkInStatus,
  weights = RISK_WEIGHTS,
  demo = false,
}) {
  const factors = [];

  const weatherWeight = weights.weather / 25;
  let visibilityLabel = "Not available";
  let visibilityScore = 0;
  if (typeof visibilityM === "number") {
    if (visibilityM < 1000) {
      visibilityScore = 15;
      visibilityLabel = "Very low visibility";
    } else if (visibilityM < 2000) {
      visibilityScore = 10;
      visibilityLabel = "Low visibility";
    } else if (visibilityM < 5000) {
      visibilityScore = 6;
      visibilityLabel = "Reduced visibility";
    } else {
      visibilityLabel = "Normal visibility";
    }
  }
  factors.push({ key: "Visibility", label: visibilityLabel,
    contribution: Math.round(visibilityScore * weatherWeight) });
  const precipitationLabel = precipitationMm == null
    ? "Not available"
    : precipitationMm >= 2 ? "Heavy precipitation" : "No significant precipitation";
  const precipitationScore = typeof precipitationMm === "number" && precipitationMm >= 2 ? 5 : 0;
  factors.push({ key: "Precipitation", label: precipitationLabel,
    contribution: Math.round(precipitationScore * weatherWeight) });
  const windLabel = windSpeedKmh == null
    ? "Not available"
    : windSpeedKmh >= 40 ? "Strong winds" : "Wind within expected range";
  const windScore = typeof windSpeedKmh === "number" && windSpeedKmh >= 40 ? 5 : 0;
  factors.push({ key: "Wind", label: windLabel,
    contribution: Math.round(windScore * weatherWeight) });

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
      delayScore = 20;
      delayLabel = "Well past expected arrival";
    } else if (delayMs >= delayLimit) {
      delayScore = 12;
      delayLabel = "Past expected arrival";
    } else {
      delayScore = 8;
      delayLabel = "Arrival delay developing";
    }
  }
  factors.push({ key: "Delay", label: delayLabel,
    contribution: Math.round(delayScore * (weights.delay / 20)) });

  let routeScore = 0;
  let routeLabel = "Route data unavailable";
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
  let stationaryLabel = "Not available";
  if (typeof stationaryMs === "number") {
    stationaryLabel = "Within expected range";
  }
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

  let checkInScore = 0;
  let checkInLabel = "No check-in requested";
  if (checkInRequestedAt) {
    if (checkInAt && checkInStatus === "safe") {
      checkInLabel = "Traveller confirmed safe";
    } else if (checkInAt && checkInStatus === "assistance") {
      checkInScore = 10;
      checkInLabel = "Traveller requested assistance";
    } else if (checkInAt && checkInStatus === "difficulties") {
      checkInScore = 7;
      checkInLabel = "Traveller reported difficulties";
    } else if (checkInAt && checkInStatus === "break") {
      checkInLabel = "Traveller is taking a break";
    } else {
      checkInScore = 10;
      checkInLabel = "Check-in unanswered";
    }
  }
  factors.push({ key: "Traveller check-in", label: checkInLabel,
    contribution: Math.round(checkInScore * (weights.checkIn / 10)) });

  const score = Math.max(0, Math.min(100,
    factors.reduce((total, factor) => total + factor.contribution, 0)));
  const level = score >= 50 ? "HIGH ATTENTION"
    : score >= 25 ? "CAUTION"
    : "NORMAL";

  const reasons = factors.filter((factor) => factor.contribution > 0).map((factor) => factor.label);
  const missing = factors
    .filter((factor) => factor.label.toLowerCase().includes("unavailable") || factor.label === "Not available")
    .map((factor) => factor.key);
  const confidence = Math.round(((factors.length - missing.length) / factors.length) * 100);
  const recommendation = checkInLabel === "Traveller requested assistance"
    ? "Contact the traveller now."
    : checkInLabel === "Check-in unanswered"
      ? "Wait for the traveller response; non-response is not proof of an emergency."
      : factors.some((factor) => ["Visibility", "Precipitation", "Wind"].includes(factor.key) && factor.contribution > 0)
        ? "Allow extra travel time and follow local road guidance."
        : "Continue monitoring and check in if conditions change.";
  return { score, level, factors, reasons, missing, confidence, recommendation };
}
