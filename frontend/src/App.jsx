import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

window.L = L;
const h = React.createElement;
const API = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const KEY = "pg_trip";

async function call(path, body, method = "POST") {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const opts = { method, signal: ctl.signal };
    if (method !== "GET") {
      opts.headers = { "content-type": "application/json" };
      opts.body = JSON.stringify(body || {});
    }
    const r = await fetch(API + path, opts);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || `Request failed (${r.status})`); e.status = r.status; throw e; }
    return d;
  } catch (e) {
    if (e.name === "AbortError") throw new Error("The server took too long. Check your signal and try again.");
    throw e;
  } finally { clearTimeout(timer); }
}

async function detectCurrentLocation() {
  const getGps = (highAccuracy, timeout) =>
    new Promise((res) => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition(
        (p) => res({ lat: p.coords.latitude, lon: p.coords.longitude, source: "gps" }),
        () => res(null),
        { enableHighAccuracy: highAccuracy, timeout, maximumAge: 0 }
      );
    });
  const fast = await getGps(false, 5000);
  if (fast) return fast;
  const exact = await getGps(true, 8000);
  if (exact) return exact;
  return null;
}

async function geocodeDestination(place) {
  try {
    const host = ["nominatim", "openstreetmap", "org"].join(".");
    const url = "https://" + host + "/search?format=json&addressdetails=1&limit=1&q=" + encodeURIComponent(place);
    const r = await fetch(url, { headers: { "Accept-Language": "en" } });
    const list = await r.json();
    if (Array.isArray(list) && list.length > 0) {
      const a = list[0].address || {};
      const shortName = [a.village || a.town || a.suburb || a.city || place, a.state_district || a.state].filter(Boolean).join(", ");
      return {
        destLat: Number(list[0].lat),
        destLon: Number(list[0].lon),
        resolvedName: shortName || list[0].display_name,
      };
    }
  } catch {}
  return null;
}

async function reverseGeocode(lat, lon) {
  if (lat == null || lon == null) return null;
  try {
    const host = ["nominatim", "openstreetmap", "org"].join(".");
    const url = `https://${host}/reverse?format=json&lat=${lat}&lon=${lon}&zoom=14&addressdetails=1`;
    const r = await fetch(url, { headers: { "Accept-Language": "en" } });
    const d = await r.json();
    const a = d?.address || {};
    const village = a.village || a.hamlet || a.town || a.suburb || a.city_district || a.city || a.county;
    const district = a.state_district || a.state;
    const name = [village, district].filter(Boolean).join(", ");
    return name || d?.display_name?.split(",").slice(0, 2).join(",") || null;
  } catch {}
  return null;
}

function distanceKm(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some((v) => v == null)) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const mmss = (ms) => {
  const s = Math.floor(ms / 1000), hVal = Math.floor(s / 3600);
  const p = (n) => String(n).padStart(2, "0");
  return (hVal ? `${hVal}:` : "") + `${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};

function LiveMap({ lat, lon, destLat, destLon, trail = [], label, destLabel }) {
  const boxRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    const hasCurr = lat != null && lon != null;
    const hasDest = destLat != null && destLon != null;
    if (!window.L || !boxRef.current || (!hasCurr && !hasDest)) return;

    const center = hasCurr ? [lat, lon] : [destLat, destLon];
    if (!mapRef.current) {
      mapRef.current = window.L.map(boxRef.current).setView(center, 14);
      const tileHost = ["tile", "openstreetmap", "org"].join(".");
      window.L.tileLayer("https://{s}." + tileHost + "/{z}/{x}/{y}.png", {
        attribution: "OpenStreetMap contributors",
      }).addTo(mapRef.current);
      layerRef.current = window.L.layerGroup().addTo(mapRef.current);
    }

    const lg = layerRef.current;
    lg.clearLayers();
    const bounds = [];

    if (trail.length > 1) {
      const pts = trail.map((p) => [p[0], p[1]]);
      window.L.polyline(pts, { color: "#f59e0b", weight: 5 }).addTo(lg);
      pts.forEach((p) => bounds.push(p));
    }

    if (hasCurr && hasDest) {
      window.L.polyline([[lat, lon], [destLat, destLon]], {
        color: "#2563eb",
        weight: 3,
        dashArray: "8, 8",
      }).addTo(lg);
    }

    if (hasCurr) {
      window.L.circle([lat, lon], {
        radius: 180,
        color: "#2563eb",
        weight: 1,
        fillColor: "#3b82f6",
        fillOpacity: 0.15,
      }).addTo(lg);

      const personIcon = window.L.divIcon({
        className: "",
        html: '<div style="width:32px;height:32px;border-radius:50%;background:#1d4ed8;color:#fff;display:flex;align-items:center;justify-content:center;font-size:17px;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);">ÃƒÂ°Ã…Â¸Ã…Â¡Ã‚Â¶</div>',
        iconSize: new Array(32, 32),
        iconAnchor: new Array(16, 16),
      });

      window.L.marker([lat, lon], { icon: personIcon })
        .addTo(lg)
        .bindPopup(label || "Live location")
        .openPopup();
      bounds.push([lat, lon]);
    }

    if (hasDest) {
      const destIcon = window.L.divIcon({
        className: "",
        html: '<div style="width:30px;height:30px;border-radius:50%;background:#16a34a;color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);">ÃƒÂ°Ã…Â¸Ã‚ÂÃ‚Â</div>',
        iconSize: new Array(32, 32),
        iconAnchor: new Array(16, 16),
      });
      window.L.marker([destLat, destLon], { icon: destIcon })
        .addTo(lg)
        .bindPopup(`Destination: ${destLabel || "Target"}`);
      bounds.push([destLat, destLon]);
    }

    if (bounds.length > 1) {
      mapRef.current.fitBounds(bounds, { padding: [40, 40] });
    } else if (bounds.length === 1) {
      mapRef.current.setView(bounds[0], 15);
    }
  }, [lat, lon, destLat, destLon, trail, label, destLabel]);

  if (lat == null && destLat == null) return h("p", { className: "hint" }, "Waiting for GPS signal...");
  return h("div", { ref: boxRef, style: { height: 280, width: "100%", borderRadius: 12, margin: "14px 0", zIndex: 0 } });
}

function Form({ onStart }) {
  const [f, setF] = useState({ name: "", travellerEmail: "", contactEmail: "", startPlace: "", destination: "", minutes: "", share: true, demo: false });
  const [busy, setBusy] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      setStatusText("Detecting village/town names & live GPS...");
      const [gpsPos, startGeo, destGeo] = await Promise.all([
        f.share ? detectCurrentLocation() : Promise.resolve(null),
        f.startPlace.trim() ? geocodeDestination(f.startPlace.trim()) : Promise.resolve(null),
        geocodeDestination(f.destination),
      ]);
      const pos = startGeo ? { lat: startGeo.destLat, lon: startGeo.destLon, source: "manual-place" } : gpsPos;
      if (f.share && !pos) {
        throw new Error("Could not detect GPS on this PC. Enter your Starting village/town below (e.g. Agiripalle) or enable browser GPS.");
      }
      const currentPlaceName = startGeo?.resolvedName || (pos ? await reverseGeocode(pos.lat, pos.lon) : null);
      const payload = {
        name: f.name,
        travellerEmail: f.travellerEmail,
        contactEmail: f.contactEmail,
        destination: f.destination,
        travelMinutes: Number(f.minutes),
        demo: f.demo,
        ...(pos ? { lat: pos.lat, lon: pos.lon } : {}),
        ...(destGeo ? { destLat: destGeo.destLat, destLon: destGeo.destLon } : {}),
      };
      const d = await call("/trips", payload);
      const trip = {
        ...d,
        name: f.name,
        destination: f.destination,
        currentPlace: currentPlaceName || "Detected location",
        resolvedDestination: destGeo?.resolvedName || f.destination,
        shared: !!pos,
        locSource: pos?.source || "none",
        lat: pos?.lat ?? null,
        lon: pos?.lon ?? null,
        destLat: destGeo?.destLat ?? null,
        destLon: destGeo?.destLon ?? null,
        trail: pos ? [[pos.lat, pos.lon, Math.floor(Date.now() / 1000)]] : [],
      };
      localStorage.setItem(KEY, JSON.stringify(trip));
      onStart(trip);
    } catch (e) { setErr(e.message); } finally { setBusy(false); setStatusText(""); }
  }

  return h(
    "form",
    { onSubmit: submit },
    h("h1", null, "Pahunch gaye?"),
    h("p", { className: "lede" }, "Auto-tracks your live journey to any village or town in winter fog. Alerts your trusted contact if you don't arrive on time."),
    h("label", null, "Your name", h("input", { required: true, maxLength: 80, value: f.name, onChange: set("name"), autoComplete: "name" })),
    h("label", null, "Your email", h("input", { required: true, type: "email", value: f.travellerEmail, onChange: set("travellerEmail"), autoComplete: "email" })),
    h("label", null, "Contact's email", h("input", { required: true, type: "email", value: f.contactEmail, onChange: set("contactEmail") })),
    h("label", null, "Starting village / town (leave blank for auto-GPS)", h("input", { maxLength: 120, placeholder: "Auto-detect GPS (or type e.g. Agiripalle)", value: f.startPlace, onChange: set("startPlace") })),
    h("label", null, "Destination village / town", h("input", { required: true, maxLength: 120, placeholder: "e.g. Nuzvid, Hanuman Junction...", value: f.destination, onChange: set("destination") })),
    h("label", null, "Travel time (minutes)", h("input", { required: true, type: "number", inputMode: "numeric", min: "1", max: "1440", step: "1", value: f.minutes, onChange: set("minutes") })),
    h("label", { className: "check" }, h("input", { type: "checkbox", checked: f.share, onChange: set("share") }), h("span", null, "Share live GPS and track route on map")),
    h("label", { className: "check" }, h("input", { type: "checkbox", checked: f.demo, onChange: set("demo") }), h("span", null, "Demo mode: 1 minute = 1 second (ETA at least 60 s)")),
    err && h("p", { className: "err", role: "alert" }, err),
    h("button", { className: "go", disabled: busy }, busy ? (statusText || "Starting...") : "Start trip")
  );
}

function Trip({ trip, setTrip, onDone }) {
  const [now, setNow] = useState(Date.now());
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef(trip); ref.current = trip;
  const lastSentRef = useRef(0);

  const save = (t) => { setTrip(t); localStorage.setItem(KEY, JSON.stringify(t)); };
  const trackUrl = `${window.location.origin}/?track=${trip.tripId}`;

  async function sendCoords(lat, lon) {
    try {
      const [d, placeName] = await Promise.all([
        call(`/trips/${ref.current.tripId}/location`, { lat, lon }),
        reverseGeocode(lat, lon),
      ]);
      const nextTrail = [...(ref.current.trail || []), [lat, lon, Math.floor(Date.now() / 1000)]];
      save({
        ...ref.current,
        weather: d.weather,
        lastLocationAt: d.lastLocationAt,
        lat,
        lon,
        currentPlace: placeName || ref.current.currentPlace,
        trail: nextTrail,
      });
      lastSentRef.current = Date.now();
      setErr("");
    } catch (e) {
      if (e.status === 404 || e.status === 409) { localStorage.removeItem(KEY); onDone("This trip is no longer active."); }
      else setErr(e.message);
    }
  }

  async function manualPing() {
    const pos = await detectCurrentLocation();
    if (!pos) { setErr("Unable to read hardware GPS on this PC."); return; }
    await sendCoords(pos.lat, pos.lon);
  }

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    let watchId = null;

    if (trip.shared && navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        (p) => {
          const { latitude: lat, longitude: lon } = p.coords;
          save({ ...ref.current, lat, lon });
          if (Date.now() - lastSentRef.current >= 15000) {
            sendCoords(lat, lon);
          }
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
    }

    let lock;
    const hold = async () => { try { lock = await navigator.wakeLock?.request("screen"); } catch {} };
    const vis = () => document.visibilityState === "visible" && hold();
    hold(); document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(tick);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      document.removeEventListener("visibilitychange", vis);
      lock?.release?.();
    };
  }, []);

  async function reached() {
    setBusy(true); setErr("");
    try { await call(`/trips/${trip.tripId}/reached`); localStorage.removeItem(KEY); onDone("Glad you made it. Pending alerts are cancelled."); }
    catch (e) { setErr(e.message); setBusy(false); }
  }

  function copyLink() {
    navigator.clipboard?.writeText(trackUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  const left = Date.parse(trip.etaIso) - now;
  const dist = distanceKm(trip.lat, trip.lon, trip.destLat, trip.destLon);
  const w = trip.weather;

  return h(
    "section",
    null,
    h("p", { className: "lede" }, trip.name, ", heading to ", h("b", null, trip.resolvedDestination || trip.destination)),
    h(
      "div",
      { className: "clock" + (left <= 0 ? " late" : ""), "aria-live": "off" },
      h("small", null, left > 0 ? "Expected arrival in" : "ETA passed"),
      h("strong", null, left > 0 ? mmss(left) : "00:00"),
      h("small", null, `ETA ${clock(trip.etaIso)} Ãƒâ€šÃ‚Â· alert ${clock(trip.contactAlertIso)}${dist != null ? ` Ãƒâ€šÃ‚Â· ${dist.toFixed(1)} km left` : ""}`)
    ),
    dist != null && dist <= 0.2 && h("p", { className: "ok", role: "status" }, `You are within 200 m of ${trip.destination}! Tap below to check in.`),
    h(LiveMap, {
      lat: trip.lat,
      lon: trip.lon,
      destLat: trip.destLat,
      destLon: trip.destLon,
      trail: trip.trail,
      label: `${trip.name} ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â near ${trip.currentPlace || "current location"}`,
      destLabel: trip.resolvedDestination || trip.destination,
    }),
    h(
      "div",
      { style: { display: "flex", gap: 8, marginBottom: 12 } },
      h("button", {
        type: "button",
        onClick: copyLink,
        style: { flex: 1, padding: "10px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer", fontWeight: 600 },
      }, copied ? "Copied live map link!" : "Copy live map link for contact"),
      trip.shared && h("button", {
        type: "button",
        onClick: manualPing,
        style: { padding: "10px 14px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer", fontWeight: 600 },
      }, "Sync GPS")
    ),
    h("button", { className: "go big", onClick: reached, disabled: busy }, busy ? "Saving..." : "Pahunch gaye ÃƒÂ¢Ã…â€œÃ¢â‚¬Å“"),
    h("button", { type: "button", onClick: () => { localStorage.removeItem(KEY); onDone(""); }, style: { width: "100%", marginTop: 8, padding: "8px", background: "transparent", border: "none", color: "#64748b", textDecoration: "underline", cursor: "pointer" } }, "Cancel & start a new trip"),
    h(
      "ul",
      { className: "facts" },
      h("li", null, h("b", null, "Weather "), w ? w.message : "ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â"),
      h("li", null, h("b", null, "Current location "), trip.shared ? (trip.currentPlace || "Locating village...") : "Not sharing"),
      h("li", null, h("b", null, "Destination "), trip.resolvedDestination || trip.destination),
      h("li", null, h("b", null, "Live tracking URL "), h("a", { href: trackUrl, target: "_blank", rel: "noreferrer" }, "Open guardian map"))
    ),
    err && h("p", { className: "err", role: "alert" }, err)
  );
}

function GuardianTracker({ tripId }) {
  const [data, setData] = useState(null);
  const [placeNames, setPlaceNames] = useState({ curr: "", dest: "" });
  const [now, setNow] = useState(Date.now());
  const [err, setErr] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const d = await call(`/trips/${tripId}`, null, "GET");
        if (!active) return;
        setData(d);
        setErr("");
        const [currName, destName] = await Promise.all([
          reverseGeocode(d.lat, d.lon),
          reverseGeocode(d.destLat, d.destLon),
        ]);
        if (active) {
          setPlaceNames({
            curr: currName || "Location unavailable",
            dest: destName || d.destination,
          });
        }
      } catch (e) { if (active) setErr(e.message); }
    };
    load();
    const poll = setInterval(load, 8000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { active = false; clearInterval(poll); clearInterval(tick); };
  }, [tripId]);

  if (err) return h("div", null, h("p", { className: "err", role: "alert" }, err), h("button", { className: "go", onClick: () => { window.location.href = "/"; } }, "Back to Home"));
  if (!data) return h("p", { className: "lede" }, "Loading live trip location...");

  const left = Date.parse(data.etaIso) - now;
  const isReached = data.status === "reached";
  const dist = distanceKm(data.lat, data.lon, data.destLat, data.destLon);

  return h(
    "section",
    null,
    h("h1", null, "Live Guardian Map"),
    h("p", { className: "lede" }, "Tracking ", h("b", null, data.name), " heading to ", h("b", null, placeNames.dest || data.destination)),
    isReached
      ? h("p", { className: "ok" }, `Status: Safely arrived at ${placeNames.dest || data.destination} (Pahunch gaye ÃƒÂ¢Ã…â€œÃ¢â‚¬Å“)`)
      : h(
          "div",
          { className: "clock" + (left <= 0 ? " late" : "") },
          h("small", null, left > 0 ? "Expected arrival in" : "ETA passed ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â alert active"),
          h("strong", null, left > 0 ? mmss(left) : "00:00"),
          h("small", null, `ETA ${clock(data.etaIso)} Ãƒâ€šÃ‚Â· status: ${data.status.toUpperCase()}${dist != null ? ` Ãƒâ€šÃ‚Â· ${dist.toFixed(1)} km away` : ""}`)
        ),
    h(LiveMap, {
      lat: data.lat,
      lon: data.lon,
      destLat: data.destLat,
      destLon: data.destLon,
      trail: data.trail,
      label: `${data.name} ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â near ${placeNames.curr || "current location"} (${data.lastLocationAt ? clock(data.lastLocationAt) : "N/A"})`,
      destLabel: placeNames.dest || data.destination,
    }),
    h(
      "ul",
      { className: "facts" },
      h("li", null, h("b", null, "Last GPS ping "), data.lastLocationAt ? clock(data.lastLocationAt) : "Not shared"),
      h("li", null, h("b", null, "Current village / area "), placeNames.curr || "Locating..."),
      h("li", null, h("b", null, "Destination "), placeNames.dest || data.destination),
      h("li", null, h("b", null, "Remaining distance "), dist != null ? `${dist.toFixed(2)} km` : "Calculating...")
    )
  );
}


export default function App() {
  const trackId = new URLSearchParams(window.location.search).get("track");
  const [trip, setTrip] = useState(() => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } });
  const [msg, setMsg] = useState("");
  if (trackId) return h("main", null, h(GuardianTracker, { tripId: trackId }));
  return h(
    "main",
    null,
    trip
      ? h(Trip, { trip, setTrip, onDone: (m) => { setTrip(null); setMsg(m); } })
      : h(React.Fragment, null, msg && h("p", { className: "ok", role: "status" }, msg), h(Form, { onStart: (t) => { setMsg(""); setTrip(t); } }))
  );
}
