import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { calculateJourneyRisk } from "./riskEngine.js";
import {
  AlertTriangle, Bell, Check, CloudSun, History, House, MapPin,
  Navigation, Plus, ShieldCheck, UserRound,
} from "lucide-react";

window.L = L;
const h = React.createElement;
const API = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const KEY = "pg_trip";
const HISTORY_KEY = "pg_journey_history";
const LANG_KEY = "pg_lang";
const CONTACT_KEY = "pg_contact";
const DICT = {
  te: {
    "Language": "భాష", "English": "English", "Telugu": "తెలుగు", "Hindi": "हिन्दी",
    "Your name": "మీ పేరు", "Your email": "మీ ఇమెయిల్", "Contact's name": "పరిచయ వ్యక్తి పేరు",
    "Contact's email": "పరిచయ వ్యక్తి ఇమెయిల్", "Starting village / town (leave blank for auto-GPS)": "ప్రారంభ గ్రామం / పట్టణం (GPS కోసం ఖాళీగా ఉంచండి)",
    "Destination village / town": "గమ్య గ్రామం / పట్టణం", "Travel time (minutes)": "ప్రయాణ సమయం (నిమిషాలు)",
    "Share live GPS and track route on map": "లైవ్ GPS పంచుకుని మ్యాప్‌లో ప్రయాణాన్ని చూపండి",
    "Tell my contact when I arrive": "చేరుకున్నప్పుడు పరిచయ వ్యక్తికి చెప్పండి",
    "Demo mode: 1 minute = 1 second (ETA at least 60 s)": "డెమో: 1 నిమిషం = 1 సెకను (ETA కనీసం 60 సెకన్లు)",
    "Start trip": "ప్రయాణం ప్రారంభించండి", "Check fog before I leave": "వెళ్లే ముందు పొగమంచు చూడండి",
    "Checking fog...": "పొగమంచు చూస్తోంది...", "Pahunch gaye?": "చేరుకున్నారా?",
    "Expected arrival in": "చేరుకోవడానికి మిగిలిన సమయం", "ETA passed": "ETA దాటింది",
    "Stopped for fog? Pulled over?": "పొగమంచు వల్ల ఆగారా? పక్కకు ఆపారా?",
    "Emergency": "అత్యవసరం", "Confirm and send SOS": "నిర్ధారించి SOS పంపండి",
    "I have reached them": "వారు చేరుకున్నారు", "I am okay": "నేను బాగున్నాను",
    "I need help": "నాకు సహాయం కావాలి", "Are you okay?": "మీరు బాగున్నారా?",
    "Dismiss": "మూసివేయండి", "Weather": "వాతావరణం", "Visibility": "దృశ్యమానత",
    "Fog conditions": "పొగమంచు పరిస్థితి", "Time adjustment": "సమయ సవరణ",
    "Dense fog safety": "దట్టమైన పొగమంచు జాగ్రత్తలు", "Use low beam and fog lights.": "లో బీమ్ మరియు ఫాగ్ లైట్లు వాడండి.",
    "Keep a large gap.": "వాహనాల మధ్య ఎక్కువ దూరం ఉంచండి.", "Do not use high beam.": "హై బీమ్ వాడకండి.",
    "Pull over if you cannot see the road edge.": "రోడ్డు అంచు కనిపించకపోతే పక్కకు ఆపండి.",
    "Copy live map link": "లైవ్ మ్యాప్ లింక్ కాపీ చేయండి", "Sync GPS": "GPS నవీకరించండి",
    "Cancel & start a new trip": "రద్దు చేసి కొత్త ప్రయాణం ప్రారంభించండి",
    "Trip safety update": "ప్రయాణ భద్రత సమాచారం", "Trip in progress": "ప్రయాణం కొనసాగుతోంది",
    "Waiting for GPS": "GPS కోసం వేచి ఉంది", "Signal lost, will retry": "సిగ్నల్ లేదు, మళ్లీ ప్రయత్నిస్తుంది",
    "Keep this page open and the screen on for live tracking.": "లైవ్ ట్రాకింగ్ కోసం ఈ పేజీని తెరిచి, స్క్రీన్ ఆన్‌లో ఉంచండి.",
    "No location is shared. The server adds 25% time and the alert email says no location was shared.": "స్థానం పంచుకోలేదు. సర్వర్ 25% సమయం జోడిస్తుంది; హెచ్చరిక ఇమెయిల్‌లో స్థానం పంచుకోలేదని చెబుతుంది.",
    "This sends one urgent email to your contact and does not cancel scheduled alerts.": "ఇది మీ పరిచయ వ్యక్తికి ఒక అత్యవసర ఇమెయిల్ పంపుతుంది. షెడ్యూల్ హెచ్చరికలు రద్దు కావు.",
    "Send an emergency alert to your contact now?": "ఇప్పుడు మీ పరిచయ వ్యక్తికి అత్యవసర సమాచారం పంపాలా?",
    "Go back": "వెనక్కి వెళ్లండి", "Updating...": "నవీకరిస్తోంది...", "Reached": "చేరుకున్నారు",
    "Expected arrival": "అంచనా చేరుకునే సమయం", "Last update:": "చివరి నవీకరణ:",
    "No location was shared.": "స్థానం పంచుకోలేదు.", "Confirm cancel": "రద్దు నిర్ధారించండి",
    "Keep trip": "ప్రయాణం కొనసాగించండి", "Destination": "గమ్యం", "Current location": "ప్రస్తుత స్థానం",
    "Last GPS ping": "చివరి GPS సమాచారం", "Current village / area": "ప్రస్తుత గ్రామం / ప్రాంతం",
    "Remaining distance": "మిగిలిన దూరం", "Live Guardian Map": "లైవ్ గార్డియన్ మ్యాప్",
    "Tracking": "ట్రాకింగ్", "Location sharing is off": "స్థాన భాగస్వామ్యం ఆఫ్‌లో ఉంది",
    "Copied": "కాపీ అయింది",
    "Dense fog: drive very slowly": "దట్టమైన పొగమంచు: చాలా నెమ్మదిగా నడపండి",
    "Fog: reduce speed": "పొగమంచు: వేగం తగ్గించండి", "Clear enough": "దృశ్యమానత సరిపోతుంది",
    "Alert": "హెచ్చరిక", "km left": "కి.మీ. మిగిలింది", "Weather forecast": "వాతావరణ అంచనా",
    "Visibility dropped to": "దృశ్యమానత తగ్గింది", "Add": "జోడించండి", "minutes?": "నిమిషాలా?",
    "Add time to your trip safely. Up to 240 minutes total.": "ప్రయాణానికి సమయం జోడించండి. మొత్తం గరిష్ఠం 240 నిమిషాలు.",
    "New ETA": "కొత్త ETA", "Your contact will not be alerted before": "దీనికి ముందు మీ పరిచయ వ్యక్తికి సమాచారం వెళ్లదు",
    "Trip was reached": "ప్రయాణం చేరుకున్నதாக గుర్తించబడింది", "This page is read-only and updates every 30 seconds.": "ఈ పేజీ ప్రతి 30 సెకన్లకు నవీకరిస్తుంది.",
    "Fog likely until about": "పొగమంచు సుమారు ఈ సమయం వరకు ఉండవచ్చు",
    "No fog forecast in the next 12 hours.": "తదుపరి 12 గంటల్లో పొగమంచు అంచనా లేదు.",
    "Fog may persist through the next 12 hours.": "తదుపరి 12 గంటల పాటు పొగమంచు ఉండవచ్చు.",
    "Dense fog": "దట్టమైన పొగమంచు", "Fog": "పొగమంచు", "Clear": "స్పష్టం",
    "heading to": "వైపు ప్రయాణం", "Forecast unavailable": "వాతావరణ అంచనా అందుబాటులో లేదు",
    "No extra time.": "అదనపు సమయం లేదు.", "extra time.": "అదనపు సమయం.", "Not available": "అందుబాటులో లేదు",
  },
  hi: {
    "Language": "भाषा", "English": "English", "Telugu": "తెలుగు", "Hindi": "हिन्दी",
    "Your name": "आपका नाम", "Your email": "आपका ईमेल", "Contact's name": "संपर्क का नाम",
    "Contact's email": "संपर्क का ईमेल", "Starting village / town (leave blank for auto-GPS)": "शुरुआती गांव / शहर (GPS के लिए खाली छोड़ें)",
    "Destination village / town": "गंतव्य गांव / शहर", "Travel time (minutes)": "यात्रा का समय (मिनट)",
    "Share live GPS and track route on map": "लाइव GPS साझा करें और मानचित्र पर यात्रा दिखाएं",
    "Tell my contact when I arrive": "पहुंचने पर मेरे संपर्क को बताएं",
    "Demo mode: 1 minute = 1 second (ETA at least 60 s)": "डेमो: 1 मिनट = 1 सेकंड (ETA कम से कम 60 सेकंड)",
    "Start trip": "यात्रा शुरू करें", "Check fog before I leave": "निकलने से पहले कोहरा देखें",
    "Checking fog...": "कोहरा देख रहे हैं...", "Pahunch gaye?": "क्या पहुंच गए?",
    "Expected arrival in": "पहुंचने में बाकी समय", "ETA passed": "ETA बीत गया",
    "Stopped for fog? Pulled over?": "कोहरे में रुके? गाड़ी किनारे लगाई?",
    "Emergency": "आपातकाल", "Confirm and send SOS": "पुष्टि करें और SOS भेजें",
    "I have reached them": "वे पहुंच गए हैं", "I am okay": "मैं ठीक हूं",
    "I need help": "मुझे मदद चाहिए", "Are you okay?": "क्या आप ठीक हैं?",
    "Dismiss": "बंद करें", "Weather": "मौसम", "Visibility": "दृश्यता",
    "Fog conditions": "कोहरे की स्थिति", "Time adjustment": "समय में बदलाव",
    "Dense fog safety": "घने कोहरे में सुरक्षा", "Use low beam and fog lights.": "लो बीम और फॉग लाइट का उपयोग करें।",
    "Keep a large gap.": "वाहनों के बीच अधिक दूरी रखें।", "Do not use high beam.": "हाई बीम का उपयोग न करें।",
    "Pull over if you cannot see the road edge.": "सड़क का किनारा न दिखे तो गाड़ी किनारे लगाएं।",
    "Copy live map link": "लाइव मानचित्र लिंक कॉपी करें", "Sync GPS": "GPS अपडेट करें",
    "Cancel & start a new trip": "रद्द करें और नई यात्रा शुरू करें",
    "Trip safety update": "यात्रा सुरक्षा अपडेट", "Trip in progress": "यात्रा जारी है",
    "Waiting for GPS": "GPS की प्रतीक्षा", "Signal lost, will retry": "सिग्नल नहीं है, फिर कोशिश करेंगे",
    "Keep this page open and the screen on for live tracking.": "लाइव ट्रैकिंग के लिए यह पेज खुला और स्क्रीन चालू रखें।",
    "No location is shared. The server adds 25% time and the alert email says no location was shared.": "स्थान साझा नहीं हुआ। सर्वर 25% समय जोड़ता है और ईमेल में बताएगा कि स्थान साझा नहीं हुआ।",
    "This sends one urgent email to your contact and does not cancel scheduled alerts.": "यह आपके संपर्क को एक जरूरी ईमेल भेजेगा। तय अलर्ट रद्द नहीं होंगे।",
    "Send an emergency alert to your contact now?": "क्या अभी अपने संपर्क को आपातकालीन सूचना भेजें?",
    "Go back": "वापस जाएं", "Updating...": "अपडेट हो रहा है...", "Reached": "पहुंच गए",
    "Expected arrival": "पहुंचने का अनुमानित समय", "Last update:": "आखिरी अपडेट:",
    "No location was shared.": "स्थान साझा नहीं हुआ।", "Confirm cancel": "रद्द करने की पुष्टि",
    "Keep trip": "यात्रा जारी रखें", "Destination": "गंतव्य", "Current location": "वर्तमान स्थान",
    "Last GPS ping": "आखिरी GPS अपडेट", "Current village / area": "वर्तमान गांव / क्षेत्र",
    "Remaining distance": "बाकी दूरी", "Live Guardian Map": "लाइव गार्जियन मानचित्र",
    "Tracking": "ट्रैकिंग", "Location sharing is off": "स्थान साझा करना बंद है",
    "Copied": "कॉपी हुआ",
    "Dense fog: drive very slowly": "घना कोहरा: बहुत धीरे चलें",
    "Fog: reduce speed": "कोहरा: गति कम करें", "Clear enough": "दृश्यता ठीक है",
    "Alert": "अलर्ट", "km left": "किमी बाकी", "Weather forecast": "मौसम का अनुमान",
    "Visibility dropped to": "दृश्यता घटकर", "Add": "जोड़ें", "minutes?": "मिनट?",
    "Add time to your trip safely. Up to 240 minutes total.": "यात्रा के लिए समय जोड़ें। कुल अधिकतम 240 मिनट।",
    "New ETA": "नया ETA", "Your contact will not be alerted before": "इससे पहले आपके संपर्क को सूचना नहीं मिलेगी",
    "Trip was reached": "यात्रा पूरी हुई", "This page is read-only and updates every 30 seconds.": "यह पेज हर 30 सेकंड में अपडेट होता है।",
    "Fog likely until about": "कोहरा लगभग इस समय तक रह सकता है",
    "No fog forecast in the next 12 hours.": "अगले 12 घंटों में कोहरे का अनुमान नहीं है।",
    "Fog may persist through the next 12 hours.": "अगले 12 घंटे तक कोहरा रह सकता है।",
    "Dense fog": "घना कोहरा", "Fog": "कोहरा", "Clear": "साफ",
    "heading to": "की ओर जा रहे हैं", "Forecast unavailable": "मौसम का अनुमान उपलब्ध नहीं है",
    "No extra time.": "अतिरिक्त समय नहीं।", "extra time.": "अतिरिक्त समय।", "Not available": "उपलब्ध नहीं",
  },
};

function t(lang, text) {
  return DICT[lang]?.[text] || text;
}

function fogBand(visibilityM) {
  if (typeof visibilityM !== "number") return null;
  return visibilityM < 200 ? 2 : visibilityM < 1000 ? 1 : 0;
}

function fogLabel(visibilityM, lang = "en") {
  if (typeof visibilityM !== "number") return "Not available";
  if (visibilityM < 200) return t(lang, "Dense fog: drive very slowly");
  if (visibilityM < 1000) return t(lang, "Fog: reduce speed");
  return t(lang, "Clear enough");
}

function weatherCodeLabel(code) {
  if (code == null) return "Not available";
  if (code === 0) return "Clear";
  if ([1, 2, 3].includes(code)) return "Cloudy";
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Conditions available";
}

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
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({
        lat: p.coords.latitude,
        lon: p.coords.longitude,
        accuracy: p.coords.accuracy,
        timestamp: p.timestamp || Date.now(),
        source: "gps",
      }),
      (e) => resolve(e.code === 1 ? { permissionDenied: true } : null),
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 }
    );
  });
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

function recordJourneyHistory(trip, status) {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    const entry = {
      tripId: trip.tripId,
      name: trip.name,
      destination: trip.resolvedDestination || trip.destination,
      status,
      demo: !!trip.demo,
      closedAt: new Date().toISOString(),
      createdAt: trip.trackingStartedAt ? new Date(trip.trackingStartedAt).toISOString() : null,
    };
    const next = [entry, ...saved.filter((item) => item.tripId !== trip.tripId)].slice(0, 20);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {}
}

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
        className: "pg-marker-icon",
        html: '<div class="pg-marker pg-marker-start">Start</div>',
        iconSize: new Array(78, 78),
        iconAnchor: new Array(39, 39),
      });

      window.L.marker([lat, lon], { icon: personIcon })
        .addTo(lg)
        .bindPopup(label || "Live location")
        .openPopup();
      bounds.push([lat, lon]);
    }

    if (hasDest) {
      const destIcon = window.L.divIcon({
        className: "pg-marker-icon",
        html: '<div class="pg-marker pg-marker-destination">Destination</div>',
        iconSize: new Array(78, 78),
        iconAnchor: new Array(39, 39),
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
  return h("div", { ref: boxRef, className: "map", role: "region", "aria-label": "Live route map" });
}

function Brand({ compact = false }) {
  return h("a", { className: `brand${compact ? " brand-compact" : ""}`, href: "/", "aria-label": "Pahunch Gaye? home" },
    h("span", { className: "brand-mark", "aria-hidden": "true" },
      h("span", { className: "brand-pin" }),
      h("span", { className: "brand-spark" })
    ),
    h("span", { className: "brand-name" }, "Pahunch Gaye?")
  );
}

function decodePolyline6(encoded) {
  const coordinates = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;

  while (index < encoded.length) {
    const deltas = [];
    for (let axis = 0; axis < 2; axis += 1) {
      let result = 0;
      let shift = 0;
      let byte;
      do {
        if (index >= encoded.length) throw new Error("The routing service returned an incomplete route.");
        byte = encoded.charCodeAt(index) - 63;
        if (byte < 0 || byte > 63) throw new Error("The routing service returned an invalid route.");
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      deltas.push(result & 1 ? ~(result >> 1) : result >> 1);
    }
    latitude += deltas[0];
    longitude += deltas[1];
    coordinates.push([latitude / 1e6, longitude / 1e6]);
  }
  return coordinates;
}

function LandingRouteMap() {
  const mapElementRef = useRef(null);
  const [routeStatus, setRouteStatus] = useState("Loading road route...");

  useEffect(() => {
    if (!mapElementRef.current) return undefined;
    const start = [16.5062, 80.648];
    const destination = [16.79, 80.85];
    const map = L.map(mapElementRef.current, { scrollWheelZoom: false });
    const tileHost = ["tile", "openstreetmap", "org"].join(".");
    L.tileLayer(`https://{s}.${tileHost}/{z}/{x}/{y}.png`, {
      maxZoom: 19,
      attribution: "Map data OpenStreetMap contributors",
    }).addTo(map);
    const markers = L.featureGroup([
      L.marker(start, {
        icon: L.divIcon({
          className: "hero-map-marker-icon",
          html: '<span class="hero-map-marker"><span class="hero-map-dot hero-map-dot-start"></span>Vijayawada</span>',
          iconSize: [112, 34],
          iconAnchor: [56, 17],
        }),
      }).bindPopup("Vijayawada - demo start"),
      L.marker(destination, {
        icon: L.divIcon({
          className: "hero-map-marker-icon",
          html: '<span class="hero-map-marker"><span class="hero-map-dot hero-map-dot-destination"></span>Nuzvid</span>',
          iconSize: [88, 34],
          iconAnchor: [44, 17],
        }),
      }).bindPopup("Nuzvid - demo destination"),
    ]).addTo(map);
    map.fitBounds(markers.getBounds(), { padding: [44, 44] });

    const controller = new AbortController();
    const resizeObserver = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resizeObserver?.observe(mapElementRef.current);
    const request = {
      locations: [
        { lat: start[0], lon: start[1] },
        { lat: destination[0], lon: destination[1] },
      ],
      costing: "auto",
      shape_format: "polyline6",
      directions_options: { units: "kilometers" },
    };
    fetch(`https://valhalla1.openstreetmap.de/route?json=${encodeURIComponent(JSON.stringify(request))}`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error(`Routing service returned ${response.status}`);
        return response.json();
      })
      .then((result) => {
        const leg = result.trip?.legs?.[0];
        if (!leg?.shape || !result.trip?.summary) {
          throw new Error("No road route is available for this demo journey.");
        }
        const coordinates = decodePolyline6(leg.shape);
        if (coordinates.length < 2) throw new Error("The routing service returned an incomplete route.");
        const routeLine = L.polyline(coordinates, {
          color: "#2563eb",
          weight: 5,
          opacity: 0.9,
        }).addTo(map);
        map.fitBounds(routeLine.getBounds().extend(markers.getBounds()), { padding: [44, 44] });
        const kilometers = Number(result.trip.summary.length).toFixed(1);
        const totalMinutes = Math.round(Number(result.trip.summary.time) / 60);
        const duration = totalMinutes >= 60
          ? `${Math.floor(totalMinutes / 60)} hr ${totalMinutes % 60} min`
          : `${totalMinutes} min`;
        setRouteStatus(`Road route: ${kilometers} km | about ${duration}`);
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setRouteStatus(`Road route unavailable: ${error.message}`);
        }
      });

    return () => {
      controller.abort();
      resizeObserver?.disconnect();
      map.remove();
    };
  }, []);

  return h("section", { className: "hero-route-map", "aria-label": "Real road route preview" },
    h("div", { ref: mapElementRef, className: "hero-route-map-canvas", role: "region", "aria-label": "Map showing the route from Vijayawada to Nuzvid" }),
    h("div", { className: "hero-map-caption" },
      h("span", { role: "status", "aria-live": "polite" }, routeStatus),
      h("small", null, "Map data OpenStreetMap contributors | Routing via Valhalla")
    )
  );
}

function Landing() {
  function scrollTo(id) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("pg_theme", next);
  }
  const features = [
    ["Live GPS tracking", "Share location updates with a clear on-page tracking status."],
    ["Smart arrival monitoring", "Countdown and overdue status stay visible throughout the trip."],
    ["Trusted contact alerts", "A separate guardian link and email alerts keep family informed."],
    ["Winter weather awareness", "Visibility bands and fog-safe guidance use live forecasts."],
    ["Safe arrival confirmation", "Mark the journey reached and stop scheduled alerts."],
    ["Secure guardian sharing", "Random contact tokens provide read-only trip updates."],
  ];
  const steps = [
    ["1", "Enter journey details", "Add the traveller, destination and trusted contact."],
    ["2", "Start GPS tracking", "Consent to location sharing and begin live updates."],
    ["3", "Share safely", "Send the read-only guardian link to the trusted contact."],
    ["4", "Confirm arrival", "Close the trip when the traveller reaches the destination."],
  ];
  return h("div", { className: "site-shell" },
    h("header", { className: "site-header" },
      h("nav", { className: "site-nav", "aria-label": "Main navigation" },
        h(Brand),
        h("div", { className: "nav-links" },
          h("button", { type: "button", onClick: () => scrollTo("features") }, "Features"),
          h("button", { type: "button", onClick: () => scrollTo("how-it-works") }, "How It Works"),
          h("button", { type: "button", className: "theme-toggle", onClick: toggleTheme, "aria-label": "Toggle light and dark theme" }, "Theme"),
          h("a", { className: "nav-start", href: "/start-journey" }, "Start Journey")
        )
      )
    ),
    h("main", { className: "landing-main" },
      h("section", { className: "hero" },
        h("div", { className: "hero-grid" },
          h("div", { className: "hero-copy" },
            h("span", { className: "eyebrow" }, "Winter journey safety"),
            h("h1", null, "Every journey deserves a", h("span", null, " safe arrival.")),
            h("p", null, "Live GPS tracking, smart arrival monitoring, and trusted contact alerts for safer winter journeys."),
            h("div", { className: "hero-actions" },
              h("a", { className: "go hero-primary", href: "/start-journey" }, "Start Safe Journey"),
              h("a", { className: "secondary hero-secondary", href: "/start-journey?demo=1" }, "Try Live Demo")
            )
          ),
          h(LandingRouteMap)
        )
      ),
      h("section", { className: "home-safety-card", "aria-label": "Journey safety status" },
        h("div", null,
          h("span", { className: "eyebrow" }, "Journey safety status"),
          h("h2", null, "No active journey")
        ),
        h("div", { className: "home-safety-grid" },
          h("div", null, h("span", null, "Current conditions"), h("strong", null, "Available after start")),
          h("div", null, h("span", null, "Visibility"), h("strong", null, "Not retrieved")),
          h("div", null, h("span", null, "Journey risk"), h("strong", null, "Not evaluated"))
        )
      ),
      h("section", { className: "feature-section", id: "features" },
        h("div", { className: "section-heading" },
          h("span", { className: "eyebrow" }, "Built for winter roads"),
          h("h2", null, "Safety at every step")
        ),
        h("div", { className: "feature-grid" },
          features.map((feature, index) => h("article", { className: "feature-card", key: feature[0] },
            h("span", { className: "feature-number" }, String(index + 1).padStart(2, "0")),
            h("h3", null, feature[0]),
            h("p", null, feature[1])
          ))
        )
      ),
      h("section", { className: "timeline-section", id: "how-it-works" },
        h("div", { className: "section-heading" },
          h("span", { className: "eyebrow" }, "How it works"),
          h("h2", null, "One journey. Four clear steps.")
        ),
        h("div", { className: "timeline" },
          steps.map((step) => h("article", { className: "timeline-step", key: step[0] },
            h("span", { className: "timeline-number" }, step[0]),
            h("h3", null, step[1]),
            h("p", null, step[2])
          ))
        )
      )
    ),
    h("footer", { className: "site-footer" },
      h(Brand),
      h("p", null, "Location data is used only for journey safety. Browser tracking pauses when the page closes or the device restricts background activity."),
      h("div", { className: "footer-links" },
        h("span", null, "About the project"),
        h("span", null, "Privacy"),
        h("span", null, "AWS-powered")
      )
    )
  );
}

function DashboardHome({ trip }) {
  let history = [];
  try { history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch {}
  return h("div", { className: "app-dashboard" },
    h("div", { className: "dashboard-welcome" },
      h("div", null,
        h("span", { className: "eyebrow" }, "Journey dashboard"),
        h("h1", null, "Your journey overview")
      ),
      h("a", { className: "primary-action", href: "/start-journey" }, h(Plus, { size: 18 }), " Start New Journey")
    ),
    trip
      ? h("section", { className: "active-journey-card" },
          h("div", { className: "active-card-heading" },
            h("div", null,
              h("span", { className: "status-dot" }),
              h("span", null, "Active journey")
            ),
            h("span", { className: "status-pill" }, trip.demo ? "Demo" : "Live")
          ),
          h("h2", null, trip.resolvedDestination || trip.destination),
          h("p", null, `${trip.name} is travelling from ${trip.currentPlace || "your starting location"}.`),
          h("a", { className: "secondary-action", href: `/journey/${trip.tripId}` }, h(Navigation, { size: 18 }), " Open Journey")
        )
      : h("section", { className: "empty-state-card" },
          h("div", { className: "empty-icon" }, h(MapPin, { size: 24 })),
          h("div", null, h("h2", null, "No active journey"), h("p", null, "Start a journey to enable live GPS updates and trusted-contact alerts.")),
          h("a", { className: "secondary-action", href: "/start-journey" }, "Start journey")
        ),
    h("div", { className: "dashboard-grid" },
      h("section", { className: "dashboard-panel" },
        h("div", { className: "panel-heading" }, h("h2", null, "Journey history"), h(History, { size: 18 })),
        history.length
          ? h("div", { className: "history-list" }, history.slice(0, 5).map((item) =>
              h("article", { className: "history-item", key: item.tripId },
                h("div", null, h("strong", null, item.destination), h("span", null, item.closedAt ? new Date(item.closedAt).toLocaleString() : "Recent")),
                h("span", { className: `history-status ${item.status}` }, item.status)
              )
            ))
          : h("p", { className: "hint" }, "Completed and cancelled journeys will appear here.")
      ),
      h("section", { className: "dashboard-panel" },
        h("div", { className: "panel-heading" }, h("h2", null, "Safety tools"), h(ShieldCheck, { size: 18 })),
        h("div", { className: "safety-tool-list" },
          h("a", { href: "/start-journey" }, h(CloudSun, { size: 20 }), h("span", null, h("strong", null, "Weather safety"), h("small", null, "Check fog on the journey setup screen"))),
          h("a", { href: "/start-journey" }, h(AlertTriangle, { size: 20 }), h("span", null, h("strong", null, "Emergency contacts"), h("small", null, "Manage your trusted contact")))
        )
      )
    )
  );
}

function MobileNavigation({ trip }) {
  return h("nav", { className: "mobile-nav", "aria-label": "Mobile navigation" },
    h("a", { href: "/dashboard", className: "active" }, h(House, { size: 20 }), h("span", null, "Home")),
    h("a", { href: trip ? `/journey/${trip.tripId}` : "/start-journey" }, h(Navigation, { size: 20 }), h("span", null, "Journey")),
    h("a", { href: "/dashboard#history" }, h(History, { size: 20 }), h("span", null, "History")),
    h("button", { type: "button", onClick: () => { document.documentElement.dataset.theme = "dark"; } }, h(UserRound, { size: 20 }), h("span", null, "Profile"))
  );
}

function Form({ onStart }) {
  const [f, setF] = useState(() => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(CONTACT_KEY) || "{}"); } catch {}
    return {
      name: "", travellerEmail: "", contactName: saved.contactName || "", contactEmail: saved.contactEmail || "",
      startPlace: "", destination: "", minutes: "", share: true,
      demo: new URLSearchParams(window.location.search).get("demo") === "1",
      notifyContactOnArrival: false,
    };
  });
  const [step, setStep] = useState(1);
  const [lang, setLang] = useState(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return ["en", "te", "hi"].includes(saved) ? saved : "en";
  });
  const [busy, setBusy] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [err, setErr] = useState("");
  const [autoLocationStatus, setAutoLocationStatus] = useState("Finding a start location...");
  const [autoLocation, setAutoLocation] = useState(null);
  const [fogForecast, setFogForecast] = useState(null);
  const [fogForecastBusy, setFogForecastBusy] = useState(false);
  const initialLocationRef = useRef(null);
  const startPlaceEditedRef = useRef(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  function changeLanguage(e) {
    setLang(e.target.value);
    localStorage.setItem(LANG_KEY, e.target.value);
  }
  function forgetContactDetails() {
    localStorage.removeItem(CONTACT_KEY);
    setF((current) => ({ ...current, contactName: "", contactEmail: "" }));
  }

  useEffect(() => {
    let active = true;
    initialLocationRef.current = detectCurrentLocation().then(async (result) => {
      const position = result?.permissionDenied ? null : result;
      return {
        position,
        permissionDenied: !!result?.permissionDenied,
        place: position ? await reverseGeocode(position.lat, position.lon) : null,
      };
    });
    initialLocationRef.current.then(({ position, place, permissionDenied }) => {
      if (!active) return;
      setAutoLocation({ position, place, permissionDenied });
      if (position) {
        setF((current) => current.startPlace.trim()
          ? current
          : { ...current, startPlace: place || `${position.lat.toFixed(5)}, ${position.lon.toFixed(5)}` });
        setAutoLocationStatus("Starting point filled from GPS. You can edit it.");
      } else if (permissionDenied) {
        setAutoLocationStatus("Location permission denied. Re-enable location for this site in your browser settings. The trip can still start without location.");
      } else {
        setAutoLocationStatus("GPS unavailable. The trip can still start without location. Enter a starting point manually if needed.");
      }
    });
    return () => { active = false; };
  }, []);

  function setStartPlace(e) {
    startPlaceEditedRef.current = true;
    setF({ ...f, startPlace: e.target.value });
  }

  async function checkFogBeforeLeave() {
    if (!f.share) {
      setErr("Enable location sharing to check fog near you.");
      return;
    }
    setErr("");
    setFogForecastBusy(true);
    try {
      const position = autoLocation?.position || await detectCurrentLocation();
      if (!position || position.permissionDenied) throw new Error("GPS unavailable. Allow location for this site and try again.");
      const query = new URLSearchParams({
        latitude: String(position.lat),
        longitude: String(position.lon),
        hourly: "visibility",
        forecast_days: "2",
        timezone: "auto",
      });
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`);
      if (!response.ok) throw new Error(`Forecast unavailable (${response.status}).`);
      const result = await response.json();
      const now = Date.now();
      const hours = result.hourly.time.map((time, index) => ({
        time,
        visibilityM: result.hourly.visibility[index],
      })).filter((hour) => Date.parse(hour.time) >= now).slice(0, 12);
      if (!hours.length) throw new Error("No hourly visibility forecast is available.");
      const firstFog = hours.findIndex((hour) => fogBand(hour.visibilityM) > 0);
      const firstClear = firstFog >= 0
        ? hours.findIndex((hour, index) => index > firstFog && fogBand(hour.visibilityM) === 0)
        : -1;
      const fogUntil = firstClear > firstFog
        ? new Date(hours[firstClear].time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : null;
      setFogForecast({ hours, fogUntil, fogExpected: firstFog >= 0 });
    } catch (e) {
      setFogForecast(null);
      setErr(e.message || "Unable to check fog right now.");
    } finally {
      setFogForecastBusy(false);
    }
  }

  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      setStatusText("Detecting village/town names & live GPS...");
      const locationResult = f.share ? autoLocation : null;
      const [startGeo, destGeo] = await Promise.all([
        f.share && startPlaceEditedRef.current && f.startPlace.trim()
          ? geocodeDestination(f.startPlace.trim())
          : Promise.resolve(null),
        geocodeDestination(f.destination),
      ]);
      const gpsPos = locationResult?.position || null;
      const pos = f.share
        ? (startGeo ? { ...(gpsPos || {}), lat: startGeo.destLat, lon: startGeo.destLon, source: "manual-place" } : gpsPos)
        : null;
      const currentPlaceName = startGeo?.resolvedName || (pos ? locationResult?.place || `${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)}` : null);
      const payload = {
        name: f.name,
        travellerEmail: f.travellerEmail,
        contactEmail: f.contactEmail,
        destination: f.destination,
        travelMinutes: Number(f.minutes),
        demo: f.demo,
        notifyContactOnArrival: f.notifyContactOnArrival,
        lang,
        ...(pos ? { lat: pos.lat, lon: pos.lon } : {}),
        ...(destGeo ? { destLat: destGeo.destLat, destLon: destGeo.destLon } : {}),
      };
      const d = await call("/trips", payload);
      const trip = {
        ...d,
        name: f.name,
        lang,
        destination: f.destination,
        currentPlace: currentPlaceName || (pos ? "Detected location" : "Not sharing"),
        resolvedDestination: destGeo?.resolvedName || f.destination,
        shared: !!pos,
        locSource: pos?.source || "none",
        lat: pos?.lat ?? null,
        lon: pos?.lon ?? null,
        accuracy: pos?.accuracy ?? null,
        latestFix: pos ? { lat: pos.lat, lon: pos.lon, accuracy: pos.accuracy, timestamp: pos.timestamp || Date.now() } : null,
        lastSentLat: pos?.lat ?? null,
        lastSentLon: pos?.lon ?? null,
        lastLocationAt: d.lastLocationAt || null,
        trackingStartedAt: Date.now(),
        pendingLocation: false,
        startVisibilityM: d.weather?.visibilityM ?? null,
        permissionDeniedAtStart: !!(f.share && locationResult?.permissionDenied && !pos),
        destLat: destGeo?.destLat ?? null,
        destLon: destGeo?.destLon ?? null,
        trail: pos ? [[pos.lat, pos.lon, Math.floor(Date.now() / 1000)]] : [],
      };
      localStorage.setItem(CONTACT_KEY, JSON.stringify({ contactName: f.contactName.trim(), contactEmail: f.contactEmail.trim() }));
      localStorage.setItem(LANG_KEY, lang);
      localStorage.setItem(KEY, JSON.stringify(trip));
      onStart(trip);
    } catch (e) { setErr(e.message); } finally { setBusy(false); setStatusText(""); }
  }

  function validateStep(nextStep) {
    setErr("");
    if (step === 1) {
      if (!f.name.trim() || !f.travellerEmail.trim() || !f.contactEmail.trim()) {
        setErr("Enter the traveller and trusted contact details.");
        return;
      }
      if (f.travellerEmail.trim().toLowerCase() === f.contactEmail.trim().toLowerCase()) {
        setErr("Traveller and trusted contact emails must be different.");
        return;
      }
    }
    if (step === 2) {
      if (!f.destination.trim() || !f.minutes || Number(f.minutes) < 1) {
        setErr("Enter a destination and expected travel duration.");
        return;
      }
    }
    setStep(nextStep);
  }

  const progressSteps = ["Traveller", "Journey", "Safety"];
  return h("div", { className: "setup-shell" },
    h("header", { className: "setup-header" },
      h(Brand),
      h("a", { className: "text-link", href: "/" }, "Exit setup")
    ),
    h("main", { className: "setup-main" },
      h("section", { className: "wizard-card" },
        h("div", { className: "wizard-progress", "aria-label": "Journey setup progress" },
          progressSteps.map((label, index) => h("div", {
            key: label,
            className: `progress-step${step === index + 1 ? " active" : ""}${step > index + 1 ? " complete" : ""}`,
          },
            h("span", null, step > index + 1 ? "OK" : String(index + 1)),
            h("strong", null, label)
          ))
        ),
        h("form", { onSubmit: submit },
          h("div", { className: "wizard-heading" },
            h("label", { className: "language-select" }, t(lang, "Language"),
              h("select", { value: lang, onChange: changeLanguage },
                h("option", { value: "en" }, t(lang, "English")),
                h("option", { value: "te" }, t(lang, "Telugu")),
                h("option", { value: "hi" }, t(lang, "Hindi"))
              )
            ),
            h("span", { className: "eyebrow" }, `Step ${step} of 3`)
          ),
          step === 1 && h("section", { className: "wizard-step" },
            h("h1", null, "Who is travelling?"),
            h("p", { className: "lede" }, "Add the traveller and one trusted contact who should receive safety updates."),
            h("div", { className: "form-grid" },
              h("label", null, t(lang, "Your name"), h("input", { required: true, maxLength: 80, value: f.name, onChange: set("name"), autoComplete: "name" })),
              h("label", null, t(lang, "Your email"), h("input", { required: true, type: "email", value: f.travellerEmail, onChange: set("travellerEmail"), autoComplete: "email" })),
              h("label", null, t(lang, "Contact's name"), h("input", { maxLength: 80, value: f.contactName, onChange: set("contactName"), autoComplete: "name" })),
              h("label", null, t(lang, "Contact's email"), h("input", { required: true, type: "email", value: f.contactEmail, onChange: set("contactEmail"), autoComplete: "email" }))
            ),
            h("button", { type: "button", className: "text-button forget-details", onClick: forgetContactDetails }, "Forget saved details")
          ),
          step === 2 && h("section", { className: "wizard-step" },
            h("h1", null, "Plan the journey"),
            h("p", { className: "lede" }, "Use GPS for the starting point or enter both places manually."),
            h("div", { className: "form-grid" },
              h("label", null, t(lang, "Starting village / town"), h("input", { maxLength: 120, placeholder: "Auto-detect GPS or enter a place", value: f.startPlace, onChange: setStartPlace })),
              h("label", null, t(lang, "Destination village / town"), h("input", { required: true, maxLength: 120, placeholder: "Village or town", value: f.destination, onChange: set("destination") })),
              h("label", null, t(lang, "Travel time (minutes)"), h("input", { required: true, type: "number", inputMode: "numeric", min: "1", max: "1440", step: "1", value: f.minutes, onChange: set("minutes") }))
            ),
            h("p", { className: "hint", role: "status" }, autoLocationStatus),
            h("button", { type: "button", className: "text-button fog-check", onClick: checkFogBeforeLeave, disabled: fogForecastBusy }, t(lang, fogForecastBusy ? "Checking fog..." : "Check fog before I leave")),
            fogForecast && h("section", { className: "forecast-card", "aria-label": "Fog forecast for the next 12 hours" },
              h("div", { className: "forecast-bars" }, fogForecast.hours.map((hour) => h("div", {
                key: hour.time,
                className: `forecast-bar fog-band-${fogBand(hour.visibilityM)}`,
                title: `${new Date(hour.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}: ${hour.visibilityM} m`,
                "aria-label": `${new Date(hour.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}: ${fogLabel(hour.visibilityM, lang)}`,
              }))),
              h("div", { className: "forecast-legend" },
                h("span", null, t(lang, "Dense fog")),
                h("span", null, t(lang, "Fog")),
                h("span", null, t(lang, "Clear"))
              ),
              h("p", null, fogForecast.fogUntil
                ? `${t(lang, "Fog likely until about")} ${fogForecast.fogUntil}.`
                : fogForecast.fogExpected ? t(lang, "Fog may persist through the next 12 hours.") : t(lang, "No fog forecast in the next 12 hours."))
            )
          ),
          step === 3 && h("section", { className: "wizard-step" },
            h("h1", null, "Safety settings"),
            h("p", { className: "lede" }, "Choose what to share and review the journey before starting."),
            h("div", { className: "setting-list" },
              h("label", { className: "check setting-row" }, h("input", { type: "checkbox", checked: f.share, onChange: set("share") }), h("span", null, h("b", null, "Share live GPS"), h("small", null, "This sends location updates while this page remains open."))),
              h("label", { className: "check setting-row" }, h("input", { type: "checkbox", checked: f.notifyContactOnArrival, onChange: set("notifyContactOnArrival") }), h("span", null, h("b", null, "Arrival email"), h("small", null, "Email your trusted contact when you confirm arrival."))),
              h("label", { className: "check setting-row" }, h("input", { type: "checkbox", checked: f.demo, onChange: set("demo") }), h("span", null, h("b", null, "Demonstration mode"), h("small", null, "Use faster countdowns and alerts for a three-minute demo.")))
            ),
            h("section", { className: "journey-summary", "aria-label": "Journey summary" },
              h("h2", null, "Journey summary"),
              h("dl", null,
                h("div", null, h("dt", null, "Traveller"), h("dd", null, f.name || "Not entered")),
                h("div", null, h("dt", null, "Starting point"), h("dd", null, f.startPlace || "Auto-detect")),
                h("div", null, h("dt", null, "Destination"), h("dd", null, f.destination || "Not entered")),
                h("div", null, h("dt", null, "Expected duration"), h("dd", null, f.minutes ? `${f.minutes} minutes` : "Not entered")),
                h("div", null, h("dt", null, "Trusted contact"), h("dd", null, f.contactEmail || "Not entered"))
              )
            )
          ),
          err && h("p", { className: "err", role: "alert" }, err),
          h("div", { className: "wizard-actions" },
            step > 1
              ? h("button", { type: "button", className: "secondary", onClick: () => setStep(step - 1) }, "Back")
              : h("a", { className: "secondary", href: "/" }, "Cancel"),
            step < 3
              ? h("button", { type: "button", className: "go", onClick: () => validateStep(step + 1) }, "Continue")
              : h("button", { className: "go", disabled: busy }, busy ? (statusText || "Starting journey...") : "Start Journey")
          )
        )
      )
    )
  );
}

function Trip({ trip, setTrip, onDone }) {
  const [now, setNow] = useState(Date.now());
  const [err, setErr] = useState("");
  const [checkInStatus, setCheckInStatus] = useState(trip.checkInStatus || "");
  const [checkInRequestedAt, setCheckInRequestedAt] = useState(trip.checkInRequestedAt || "");
  const [checkInAt, setCheckInAt] = useState(trip.checkInAt || "");
  const [demoSignal, setDemoSignal] = useState("normal");
  const [demoEscalated, setDemoEscalated] = useState(false);
  const [demoJourneyStatus, setDemoJourneyStatus] = useState("active");
  const [safetyEvents, setSafetyEvents] = useState(trip.safetyEvents || []);
  const [whyOpen, setWhyOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [extensionBusy, setExtensionBusy] = useState(false);
  const [extensionMessage, setExtensionMessage] = useState("");
  const [emergencyConfirm, setEmergencyConfirm] = useState(false);
  const [sosBusy, setSosBusy] = useState(false);
  const [sosSent, setSosSent] = useState(Boolean(trip.sosSentAt));
  const [okayPrompt, setOkayPrompt] = useState(false);
  const sosSentRef = useRef(Boolean(trip.sosSentAt));
  const sosBusyRef = useRef(false);
  const okayPromptRef = useRef(false);
  const [trackingState, setTrackingState] = useState(
    trip.permissionDeniedAtStart ? "permission-denied" : (trip.shared ? "tracking" : "off")
  );
  const ref = useRef(trip);
  ref.current = trip;
  const checkInRequestRef = useRef(Boolean(trip.checkInRequestedAt));
  const lastSafetyStatusRef = useRef(null);
  const initialSentAt = Date.parse(trip.lastLocationAt || "");
  const lastSentAtRef = useRef(Number.isFinite(initialSentAt) ? initialSentAt : 0);
  const lastAttemptStartedAtRef = useRef(0);
  const lastSentPositionRef = useRef(
    trip.lastSentLat != null && trip.lastSentLon != null
      ? { lat: trip.lastSentLat, lon: trip.lastSentLon }
      : (trip.lastLocationAt && trip.lat != null && trip.lon != null ? { lat: trip.lat, lon: trip.lon } : null)
  );
  const latestFixRef = useRef(trip.latestFix || (
    trip.lat != null && trip.lon != null
      ? { lat: trip.lat, lon: trip.lon, accuracy: trip.accuracy ?? null, timestamp: Date.now() }
      : null
  ));
  const pendingPositionRef = useRef(
    trip.pendingLocation && latestFixRef.current ? latestFixRef.current : null
  );
  const sendingRef = useRef(false);
  const retryImmediatelyRef = useRef(false);
  const activeRef = useRef(true);
  const watchIdRef = useRef(null);
  const retryTimerRef = useRef(null);
  const retryAttemptRef = useRef(0);
  const copyTimerRef = useRef(null);
  const wakeLockRef = useRef(null);
  const stationaryAnchorRef = useRef(latestFixRef.current);
  const stationarySinceRef = useRef(Date.now());
  const noResponseTimerRef = useRef(null);
  const stationaryLimitMs = trip.demo ? 10000 : 10 * 60 * 1000;
  const responseLimitMs = trip.demo ? 5000 : 5 * 60 * 1000;
  const trackUrl = `${window.location.origin}/?track=${trip.tripId}`;

  const save = (nextTrip) => {
    ref.current = nextTrip;
    setTrip(nextTrip);
    localStorage.setItem(KEY, JSON.stringify(nextTrip));
  };

  function clearRetryTimer() {
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }

  function stopWatch() {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }

  function clearNoResponseTimer() {
    if (noResponseTimerRef.current !== null) {
      clearTimeout(noResponseTimerRef.current);
      noResponseTimerRef.current = null;
    }
  }

  function resetStationaryTimer(fix = latestFixRef.current) {
    stationaryAnchorRef.current = fix;
    stationarySinceRef.current = Date.now();
    clearNoResponseTimer();
    okayPromptRef.current = false;
    setOkayPrompt(false);
  }

  function notePositionForSafety(fix) {
    const anchor = stationaryAnchorRef.current;
    if (!anchor) {
      stationaryAnchorRef.current = fix;
      stationarySinceRef.current = Date.now();
      return;
    }
    const movedMeters = (distanceKm(anchor.lat, anchor.lon, fix.lat, fix.lon) || 0) * 1000;
    if (movedMeters >= 30) resetStationaryTimer(fix);
  }

  function scheduleRetry() {
    if (!activeRef.current || retryTimerRef.current !== null) return;
    const delays = [10000, 30000, 60000, 120000];
    const delay = delays[Math.min(retryAttemptRef.current, delays.length - 1)];
    retryAttemptRef.current += 1;
    setTrackingState("signal-lost");
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;
      flushPending();
    }, delay);
  }

  async function flushPending() {
    if (!activeRef.current || sendingRef.current || !pendingPositionRef.current) return;
    clearRetryTimer();
    const position = pendingPositionRef.current;
    pendingPositionRef.current = null;
    sendingRef.current = true;
    lastAttemptStartedAtRef.current = Date.now();
    let succeeded = false;
    try {
      const d = await call(`/trips/${ref.current.tripId}/location`, {
        lat: position.lat, lon: position.lon, accuracy: position.accuracy,
      });
      if (!activeRef.current) return;
      const sentAt = d.lastLocationAt || new Date().toISOString();
      const parsedSentAt = Date.parse(sentAt);
      lastSentAtRef.current = Number.isFinite(parsedSentAt) ? parsedSentAt : Date.now();
      lastSentPositionRef.current = { lat: position.lat, lon: position.lon };
      retryAttemptRef.current = 0;
      setTrackingState("tracking");
      setErr("");
      succeeded = true;
      save({
        ...ref.current,
        weather: d.weather ?? ref.current.weather,
        lastLocationAt: sentAt,
        lastSentLat: position.lat,
        lastSentLon: position.lon,
        pendingLocation: Boolean(pendingPositionRef.current),
      });
    } catch (e) {
      if (!activeRef.current) return;
      if (e.status === 404 || e.status === 409) {
        activeRef.current = false;
        stopWatch();
        clearRetryTimer();
        pendingPositionRef.current = null;
        localStorage.removeItem(KEY);
        onDone("Trip is no longer active");
        return;
      }
      const newestFix = latestFixRef.current;
      const newestFixIsAccurate = newestFix?.accuracy == null
        || newestFix.accuracy <= 2000
        || !lastSentAtRef.current
        || Date.now() - lastSentAtRef.current > 10 * 60 * 1000;
      pendingPositionRef.current = newestFixIsAccurate && newestFix ? newestFix : position;
      save({ ...ref.current, pendingLocation: true });
      setErr(`Location update failed: ${e.message}`);
      scheduleRetry();
    } finally {
      sendingRef.current = false;
      const retryImmediately = retryImmediatelyRef.current && pendingPositionRef.current;
      retryImmediatelyRef.current = false;
      if (activeRef.current && (retryImmediately || (succeeded && pendingPositionRef.current))) {
        clearRetryTimer();
        flushPending();
      }
    }
  }

  function queuePositionIfNeeded(fix, forceSend = false) {
    if (!trip.shared || !fix) return;
    const sentAt = lastSentAtRef.current;
    const intervalBase = sendingRef.current ? lastAttemptStartedAtRef.current : sentAt;
    const staleSend = !sentAt || Date.now() - sentAt > 10 * 60 * 1000;
    if (fix.accuracy != null && fix.accuracy > 2000 && !staleSend) return;

    if (pendingPositionRef.current) {
      if (fix.timestamp > pendingPositionRef.current.timestamp) {
        pendingPositionRef.current = fix;
        save({ ...ref.current, pendingLocation: true });
      }
      if (!sendingRef.current && retryTimerRef.current === null) flushPending();
      return;
    }
    const interval = trip.demo ? 10000 : 5 * 60 * 1000;
    const distanceThreshold = trip.demo ? 20 : 500;
    const movedMeters = lastSentPositionRef.current
      ? (distanceKm(lastSentPositionRef.current.lat, lastSentPositionRef.current.lon, fix.lat, fix.lon) || 0) * 1000
      : Infinity;
    if (forceSend || !intervalBase || Date.now() - intervalBase >= interval || movedMeters > distanceThreshold) {
      pendingPositionRef.current = fix;
      save({ ...ref.current, pendingLocation: true });
      if (retryTimerRef.current === null) flushPending();
    }
  }

  function acceptPosition(position, forceSend = false) {
    if (!activeRef.current || !position) return;
    const fix = {
      lat: position.lat,
      lon: position.lon,
      accuracy: position.accuracy ?? null,
      timestamp: position.timestamp || Date.now(),
    };
    latestFixRef.current = fix;
    notePositionForSafety(fix);
    const trail = [...(ref.current.trail || []), [fix.lat, fix.lon, Math.floor(fix.timestamp / 1000)]].slice(-500);
    save({
      ...ref.current,
      lat: fix.lat,
      lon: fix.lon,
      accuracy: fix.accuracy,
      latestFix: fix,
      pendingLocation: Boolean(pendingPositionRef.current),
      trail,
    });
    if (trip.shared && !pendingPositionRef.current && retryTimerRef.current === null) setTrackingState("tracking");
    queuePositionIfNeeded(fix, forceSend);
  }

  async function manualPing() {
    const pos = await detectCurrentLocation();
    if (!pos || pos.permissionDenied) {
      if (pos?.permissionDenied) setTrackingState("permission-denied");
      setErr("Unable to read GPS. Check this site's location permission and try again.");
      return;
    }
    acceptPosition(pos, true);
  }

  async function sendSos(reason) {
    if (sosSentRef.current || sosBusyRef.current) return;
    sosBusyRef.current = true;
    setSosBusy(true);
    setErr("");
    try {
      const result = await call(`/trips/${trip.tripId}/sos`, { reason });
      sosSentRef.current = true;
      setSosSent(true);
      save({ ...ref.current, sosSentAt: Date.now() });
      setEmergencyConfirm(false);
      setOkayPrompt(false);
      clearNoResponseTimer();
      setExtensionMessage(result.sent === false ? "An emergency alert was already sent." : "Emergency alert sent to your contact.");
    } catch (e) {
      setErr(e.message);
    } finally {
      sosBusyRef.current = false;
      setSosBusy(false);
    }
  }

  function respondOkay() {
    resetStationaryTimer(latestFixRef.current);
  }

  async function extendTrip(minutes, dismissBand = null) {
    setExtensionBusy(true);
    setErr("");
    setExtensionMessage("");
    try {
      const result = await call(`/trips/${trip.tripId}/extend`, { minutes });
      const next = {
        ...ref.current,
        etaIso: result.etaIso,
        contactAlertIso: result.contactAlertIso,
        extendedMinutes: result.extendedMinutes ?? ((ref.current.extendedMinutes || 0) + minutes),
        dismissedFogBands: dismissBand == null
          ? (ref.current.dismissedFogBands || [])
          : [...new Set([...(ref.current.dismissedFogBands || []), dismissBand])],
      };
      save(next);
      setExtensionMessage(`New ETA ${new Date(result.etaIso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. Your contact will not be alerted before ${new Date(result.contactAlertIso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`);
    } catch (e) {
      setErr(e.message);
    } finally {
      setExtensionBusy(false);
    }
  }

  function dismissFogPrompt(band) {
    save({
      ...ref.current,
      dismissedFogBands: [...new Set([...(ref.current.dismissedFogBands || []), band])],
    });
  }

  async function respondToSafetyCheck(value) {
    const response = value === "I'm Safe" ? "safe"
      : value === "Taking a Break" ? "break"
      : value === "Facing Travel Difficulties" ? "difficulties"
      : "assistance";
    try {
      if (!ref.current.demo) {
        await call(`/trips/${ref.current.tripId}/check-in`, { response });
      } else if (response === "assistance") {
        setDemoEscalated(true);
      }
      const checkedAt = new Date().toISOString();
      setCheckInStatus(response);
      setCheckInAt(checkedAt);
      save({ ...ref.current, checkInStatus: response, checkInAt: checkedAt });
      if (response === "assistance" && !ref.current.demo) {
        await call(`/trips/${ref.current.tripId}/sos`, { reason: "panic" });
      }
    } catch (e) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    const tick = setInterval(() => {
      const currentTime = Date.now();
      setNow(currentTime);
      if (!sendingRef.current && latestFixRef.current) queuePositionIfNeeded(latestFixRef.current);
      if (trip.shared && !sosSentRef.current && Date.parse(ref.current.etaIso) > currentTime && latestFixRef.current) {
        if (!stationaryAnchorRef.current) {
          stationaryAnchorRef.current = latestFixRef.current;
          stationarySinceRef.current = currentTime;
        }
        if (!okayPromptRef.current && currentTime - stationarySinceRef.current >= stationaryLimitMs) {
          okayPromptRef.current = true;
          setOkayPrompt(true);
          if (noResponseTimerRef.current === null) {
            noResponseTimerRef.current = setTimeout(() => {
              noResponseTimerRef.current = null;
              sendSos("no_response");
            }, responseLimitMs);
          }
        }
      } else if (Date.parse(ref.current.etaIso) <= currentTime) {
        clearNoResponseTimer();
        okayPromptRef.current = false;
        setOkayPrompt(false);
      }
    }, 1000);
    if (trip.shared && navigator.geolocation) {
      if (!latestFixRef.current) setTrackingState("waiting");
      watchIdRef.current = navigator.geolocation.watchPosition(
        (p) => acceptPosition({
          lat: p.coords.latitude,
          lon: p.coords.longitude,
          accuracy: p.coords.accuracy,
          timestamp: p.timestamp || Date.now(),
        }),
        (e) => {
          if (e.code === 1) setTrackingState("permission-denied");
          else setTrackingState("signal-lost");
        },
        { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 }
      );
    }

    const hold = async () => {
      if (!navigator.wakeLock || document.visibilityState !== "visible") return;
      if (wakeLockRef.current && !wakeLockRef.current.released) return;
      try {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
      } catch {
        wakeLockRef.current = null;
      }
    };
    const retryPending = () => {
      if (sendingRef.current) {
        retryImmediatelyRef.current = true;
        return;
      }
      if (pendingPositionRef.current) {
        clearRetryTimer();
        flushPending();
      }
    };
    const visibilityChanged = () => {
      if (document.visibilityState === "visible") {
        hold();
        retryPending();
      }
    };
    const cameOnline = () => retryPending();
    hold();
    if (trip.pendingLocation && pendingPositionRef.current) flushPending();
    window.addEventListener("online", cameOnline);
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      activeRef.current = false;
      clearInterval(tick);
      stopWatch();
      clearRetryTimer();
      clearNoResponseTimer();
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      window.removeEventListener("online", cameOnline);
      document.removeEventListener("visibilitychange", visibilityChanged);
      wakeLockRef.current?.release?.();
    };
  }, []);

  async function reached() {
    setBusy(true); setErr("");
    try {
      if (trip.demo) {
        recordJourneyHistory(trip, "arrived");
        activeRef.current = false;
        stopWatch();
        clearRetryTimer();
        clearNoResponseTimer();
        pendingPositionRef.current = null;
        localStorage.removeItem(KEY);
        onDone("Demo arrival confirmed. No email was sent.");
        return;
      }
      await call(`/trips/${trip.tripId}/reached`);
      let safetyHistorySaved = true;
      try {
        await call(`/trips/${trip.tripId}/safety-event`, {
          status: "ARRIVED", score: risk.score, factors: risk.factors,
          recommendation: risk.recommendation, confidence: risk.confidence, missing: risk.missing,
        });
      } catch {
        safetyHistorySaved = false;
      }
      activeRef.current = false;
      stopWatch();
      clearRetryTimer();
      clearNoResponseTimer();
      pendingPositionRef.current = null;
      recordJourneyHistory(trip, "arrived");
      localStorage.removeItem(KEY);
      onDone(safetyHistorySaved
        ? "Glad you made it. Pending alerts are cancelled."
        : "Arrived and pending alerts were cancelled, but the safety assessment history could not be saved.");
    } catch (e) {
      if (e.status === 404 || e.status === 409) {
        activeRef.current = false;
        stopWatch();
        clearRetryTimer();
        clearNoResponseTimer();
        pendingPositionRef.current = null;
        recordJourneyHistory(trip, "completed");
        localStorage.removeItem(KEY);
        onDone("Trip is no longer active");
        return;
      }
      setErr(e.message);
      setBusy(false);
    }
  }

  async function copyLink() {
    const fix = latestFixRef.current;
    if (!fix) {
      setErr("No GPS location is available to share yet.");
      return;
    }
    const url = `https://www.google.com/maps?q=${fix.lat},${fix.lon}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Pahunch Gaye live location", url });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error("Sharing is unavailable in this browser.");
      }
      setCopied(true);
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
    } catch (e) {
      if (e.name !== "AbortError") setErr(e.message || "Unable to share the live map link.");
    }
  }

  async function cancelTrip() {
    setBusy(true);
    setErr("");
    try {
      if (!trip.demo) await call(`/trips/${trip.tripId}/cancel`, {});
      let safetyHistorySaved = true;
      if (!trip.demo) {
        try {
          await call(`/trips/${trip.tripId}/safety-event`, {
            status: "CANCELLED", score: risk.score, factors: risk.factors,
            recommendation: risk.recommendation, confidence: risk.confidence, missing: risk.missing,
          });
        } catch {
          safetyHistorySaved = false;
        }
      }
      activeRef.current = false;
      stopWatch();
      clearRetryTimer();
      clearNoResponseTimer();
      pendingPositionRef.current = null;
      recordJourneyHistory(trip, "cancelled");
      localStorage.removeItem(KEY);
      onDone(safetyHistorySaved
        ? "Journey cancelled."
        : "Journey cancelled, but the safety assessment history could not be saved.");
    } catch (e) {
      setBusy(false);
      setErr(e.message);
    }
  }

  const lang = trip.lang || "en";
  const left = Date.parse(trip.etaIso) - now;
  const dist = distanceKm(trip.lat, trip.lon, trip.destLat, trip.destLon);
  const w = trip.weather;
  const currentFogBand = fogBand(w?.visibilityM);
  const startFogBand = fogBand(trip.startVisibilityM ?? trip.weather?.visibilityM);
  const dismissedFogBands = trip.dismissedFogBands || [];
  const showFogPrompt = currentFogBand != null && startFogBand != null
    && currentFogBand > startFogBand && !dismissedFogBands.includes(currentFogBand);
  const fogPromptMinutes = showFogPrompt
    ? Math.min(120, Math.max(5, Math.ceil((Math.max(0, left) / 60000) * (currentFogBand === 2 ? 0.5 : 0.25) / 5) * 5))
    : 0;
  const currentFix = latestFixRef.current;
  const sentLabel = lastSentAtRef.current
    ? new Date(lastSentAtRef.current).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "Never";
  const accuracyLabel = currentFix?.accuracy != null ? `${Math.round(currentFix.accuracy)} m` : "Unknown";
  const startedAt = typeof trip.trackingStartedAt === "number"
    ? trip.trackingStartedAt
    : Date.parse(trip.trackingStartedAt || "");
  const lastSuccessfulSend = lastSentAtRef.current || startedAt;
  const showTrackingWarning = trip.shared && Number.isFinite(lastSuccessfulSend) && now - lastSuccessfulSend > 20 * 60 * 1000;
  const risk = calculateJourneyRisk({
    visibilityM: ["fog", "escalated"].includes(demoSignal) ? 800 : w?.visibilityM,
    gpsFreshMs: ["gps-loss", "escalated"].includes(demoSignal) ? 40 * 60 * 1000 : (lastSuccessfulSend ? now - lastSuccessfulSend : null),
    gpsAccuracyM: currentFix?.accuracy,
    delayMs: ["delay", "escalated"].includes(demoSignal) ? 30 * 60 * 1000 : Math.max(0, now - Date.parse(trip.etaIso)),
    stationaryMs: ["stop", "escalated"].includes(demoSignal)
      ? (trip.demo ? 20000 : 20 * 60 * 1000)
      : (trip.shared && lastSuccessfulSend && now - lastSuccessfulSend < 20 * 60 * 1000
        ? now - stationarySinceRef.current
        : null),
    precipitationMm: w?.precipitationMm,
    windSpeedKmh: w?.windSpeedKmh,
    checkInRequestedAt: ["unanswered", "escalated"].includes(demoSignal) || checkInRequestedAt ? checkInRequestedAt || now : null,
    checkInAt,
    checkInStatus,
    demo: trip.demo,
  });
  const journeyStatus = demoJourneyStatus !== "active"
    ? demoJourneyStatus.toUpperCase()
    : trip.status === "reached" ? "ARRIVED"
      : trip.status === "cancelled" ? "CANCELLED"
        : demoEscalated ? "HIGH ATTENTION"
        : left <= 0 ? "OVERDUE" : risk.level;
  const weatherWarnings = [];
  if (typeof w?.visibilityM === "number" && w.visibilityM < 2000) weatherWarnings.push(`visibility ${w.visibilityM} m`);
  if (typeof w?.precipitationMm === "number" && w.precipitationMm >= 2) weatherWarnings.push(`precipitation ${w.precipitationMm} mm`);
  if (typeof w?.windSpeedKmh === "number" && w.windSpeedKmh >= 40) weatherWarnings.push(`wind ${w.windSpeedKmh} km/h`);

  useEffect(() => {
    if (risk.score < 40 || risk.reasons.length < 2 || checkInRequestRef.current || !trip.tripId || trip.status !== "active") return;
    checkInRequestRef.current = true;
    if (trip.demo) {
      const requestedAt = new Date().toISOString();
      setCheckInRequestedAt(requestedAt);
      setDemoSignal((current) => current === "normal" ? "unanswered" : current);
      return;
    }
    call(`/trips/${trip.tripId}/check-in-request`, {})
      .then((result) => {
        if (result.requestedAt) {
          setCheckInRequestedAt(result.requestedAt);
          save({ ...ref.current, checkInRequestedAt: result.requestedAt });
        }
      })
      .catch((error) => {
        checkInRequestRef.current = false;
        setErr(`Could not request a safety check-in: ${error.message}`);
      });
  }, [risk.score, trip.demo, trip.tripId, trip.status]);

  useEffect(() => {
    if (lastSafetyStatusRef.current === journeyStatus) return;
    lastSafetyStatusRef.current = journeyStatus;
    const event = {
      status: journeyStatus,
      score: risk.score,
      factors: risk.factors,
      recommendation: risk.recommendation,
      confidence: risk.confidence,
      missing: risk.missing,
    };
    if (trip.demo) {
      const localEvent = { ...event, reasons: risk.reasons, at: new Date().toISOString() };
      const nextEvents = [...safetyEvents, localEvent].slice(-20);
      setSafetyEvents(nextEvents);
      save({ ...ref.current, safetyEvents: nextEvents });
      return;
    }
    call(`/trips/${trip.tripId}/safety-event`, event)
      .then(({ status, event: storedEvent }) => {
        if (storedEvent && status === "recorded") {
          const nextEvents = [...safetyEvents, storedEvent].slice(-20);
          setSafetyEvents(nextEvents);
          save({ ...ref.current, safetyEvents: nextEvents });
        }
      })
      .catch((error) => setErr(`Could not save the safety status history: ${error.message}`));
  }, [journeyStatus, risk.score, risk.reasons, risk.factors, risk.recommendation, risk.confidence, risk.missing, trip.demo, trip.tripId]);

  return h(
    "section",
    null,
    h("p", { className: "lede" }, trip.name, `, ${t(lang, "heading to")} `, h("b", null, trip.resolvedDestination || trip.destination)),
    h(
      "div",
      { className: "clock" + (left <= 0 ? " late" : ""), "aria-live": "off" },
      h("small", null, t(lang, left > 0 ? "Expected arrival in" : "ETA passed")),
      h("strong", null, left > 0 ? mmss(left) : "00:00"),
      h("div", { className: "eta-details" },
        h("span", { className: "chip" }, `ETA ${clock(trip.etaIso)}`),
        h("span", { className: "chip" }, `Alert ${clock(trip.contactAlertIso)}`),
        dist != null && h("span", { className: "chip" }, `${dist.toFixed(1)} km left`)
      )
    ),
    dist != null && dist <= 0.2 && h("p", { className: "ok", role: "status" }, `You are within 200 m of ${trip.destination}! Tap below to check in.`),
    h(LiveMap, {
      lat: trip.lat,
      lon: trip.lon,
      destLat: trip.destLat,
      destLon: trip.destLon,
      trail: trip.trail,
      label: `${trip.name} - near ${trip.currentPlace || "current location"}`,
      destLabel: trip.resolvedDestination || trip.destination,
    }),
    h("div", { className: "tracking-panel", "aria-live": "polite" },
      h("p", { className: "tracking-line" }, trip.shared
        ? `${t(lang, "Tracking")}: on | Last sent ${sentLabel} | Accuracy ${accuracyLabel}`
        : `${t(lang, "Tracking")}: off | ${t(lang, "Location sharing is off")}`),
        trackingState === "waiting" && h("p", { className: "tracking-state" }, t(lang, "Waiting for GPS")),
        trackingState === "signal-lost" && h("p", { className: "tracking-state" }, t(lang, "Signal lost, will retry")),
      trackingState === "permission-denied" && h("div", { className: "tracking-state" },
        h("p", null, "Location permission denied. Re-enable location for this site in your browser settings."),
        trip.shared
          ? h("p", null, "The trip remains active, but no new GPS fixes are shared until permission is re-enabled.")
          : h("p", null, "No location was shared. The server adds 25% time and the alert email says no location was shared.")
      ),
      trackingState === "off" && h("p", { className: "tracking-state" }, t(lang, "No location is shared. The server adds 25% time and the alert email says no location was shared.")),
      h("p", { className: "tracking-note" }, t(lang, "Keep this page open and the screen on for live tracking."))
    ),
    h("section", { className: "risk-summary", "aria-label": "Journey risk report" },
      h("div", { className: "risk-heading" },
        h("div", null, h("span", { className: "eyebrow" }, "Adaptive journey safety"), h("h2", null, "Journey Safety Score")),
        h("div", { className: `risk-badge risk-${journeyStatus.toLowerCase().replaceAll(" ", "-")}` },
          h("strong", null, String(risk.score)), h("span", null, journeyStatus)
        )
      ),
      h("p", { className: "risk-recommendation" }, risk.recommendation),
      h("button", { type: "button", className: "text-button why-toggle", onClick: () => setWhyOpen((open) => !open), "aria-expanded": whyOpen },
        whyOpen ? "Hide details" : "Why this status?"
      ),
      whyOpen && h("div", { className: "why-status-panel" },
        h("h3", null, "Why this status?"),
        risk.reasons.length
          ? h("ul", null, risk.reasons.map((reason) => h("li", { key: reason }, reason)))
          : h("p", null, "No concerning signals are currently available."),
        h("p", null, `Data confidence: ${risk.confidence}%.`),
        risk.missing.length > 0 && h("p", null, `Unavailable data: ${risk.missing.join(", ")}. Missing data is not treated as an emergency.`)
      ),
      h("div", { className: "risk-factors" },
        risk.factors.map((factor) => h("div", { className: "risk-factor", key: factor.key },
          h("span", null, factor.key),
          h("strong", null, factor.label),
          h("small", null, `${factor.contribution} points`)
        ))
      ),
      h("p", { className: "risk-note" }, "Prototype attention score. Not a validated accident prediction or a safety guarantee.")
    ),
    h("section", { className: "checkin-card", "aria-label": "Safety check-in" },
      h("h2", null, "Are you safe?"),
      h("p", { className: "hint" }, checkInRequestedAt
        ? "Your journey is taking longer than expected. Are you safe?"
        : "Check in after an unusual delay, stop or weather warning. An unanswered check-in is not proof of an emergency."),
      h("div", { className: "checkin-actions" },
        [["I'm Safe", "safe"], ["Taking a Break", "break"], ["Facing Travel Difficulties", "difficulties"], ["Need Assistance", "assistance"]].map(([label, response]) =>
          h("button", { type: "button", key: label,
            className: checkInStatus === response ? "checkin-option selected" : "checkin-option",
            onClick: () => respondToSafetyCheck(label) }, label)
        )
      ),
      checkInStatus && h("p", { className: "extension-message", role: "status" }, `Check-in: ${checkInStatus}.`)
    ),
    h("section", { className: "event-timeline", "aria-label": "Journey event history" },
      h("h2", null, "Journey Event History"),
      safetyEvents.length
        ? h("ol", null, safetyEvents.slice().reverse().map((event, index) =>
          h("li", { key: `${event.at}-${index}` },
            h("strong", null, `${event.status} (${event.score}/100)`),
            h("time", { dateTime: event.at }, new Date(event.at).toLocaleString()),
            event.reasons?.length > 0 && h("span", null, event.reasons.join("; "))
          )
        ))
        : h("p", { className: "hint" }, "No status changes have been recorded.")
    ),
    trip.demo && h("section", { className: "demo-card", "aria-label": "Demo controls" },
      h("h2", null, "Demo controls"),
      h("p", { className: "hint" }, "Simulated information only. No real journey conditions or real email notifications are sent."),
      h("div", { className: "demo-actions" },
        [
          ["normal", "Reset"], ["fog", "Simulate fog"], ["gps-loss", "Simulate GPS loss"],
          ["delay", "Simulate delay"], ["stop", "Simulate stop"],
          ["unanswered", "Simulate unanswered check-in"], ["escalated", "Simulate guardian escalation"],
        ].map(([value, label]) => h("button", {
          type: "button", key: value,
          className: demoSignal === value ? "secondary selected" : "secondary",
          onClick: () => {
            setDemoSignal(value);
            if (value === "normal") {
              setDemoEscalated(false);
              setDemoJourneyStatus("active");
              setCheckInRequestedAt("");
              setCheckInAt("");
              setCheckInStatus("");
              checkInRequestRef.current = false;
              setSafetyEvents([]);
              lastSafetyStatusRef.current = null;
            } else if (value === "unanswered" || value === "escalated") {
              setCheckInRequestedAt(new Date().toISOString());
              setCheckInAt("");
              setCheckInStatus("");
              checkInRequestRef.current = true;
              if (value === "escalated") setDemoEscalated(true);
            }
          },
        }, label))
      ),
      h("button", { type: "button", className: "secondary", onClick: () => {
        setDemoJourneyStatus("arrived");
        setDemoEscalated(false);
      } }, "Simulate successful arrival"),
      demoEscalated && h("p", { className: "extension-message", role: "status" }, "Simulated guardian escalation. No real notification was sent.")
    ),
    h("section", { className: "extension-card", "aria-label": "Extend trip time" },
      h("h2", null, t(lang, "Stopped for fog? Pulled over?")),
      h("p", { className: "hint" }, t(lang, "Add time to your trip safely. Up to 240 minutes total.")),
      h("div", { className: "extension-actions" },
        [15, 30, 60].map((minutes) => h("button", {
          key: minutes,
          type: "button",
          className: "secondary",
          disabled: extensionBusy || (trip.extendedMinutes || 0) + minutes > 240,
          onClick: () => extendTrip(minutes),
        }, `+${minutes} min`))
      ),
      extensionBusy && h("p", { className: "hint", role: "status" }, "Updating your ETA..."),
      extensionMessage && h("p", { className: "extension-message", role: "status" }, extensionMessage)
    ),
    showTrackingWarning && h("p", { className: "warning-banner", role: "alert" }, "Location has not been sent for over 20 minutes. Check your connection and GPS signal."),
    showFogPrompt && h("section", { className: "fog-prompt", role: "alert" },
      h("p", null, `${t(lang, "Visibility dropped to")} ${w.visibilityM} m. ${t(lang, "Add")} ${fogPromptMinutes} ${t(lang, "minutes?")}`),
      h("div", { className: "fog-prompt-actions" },
        h("button", { type: "button", className: "go", disabled: extensionBusy, onClick: () => extendTrip(fogPromptMinutes, currentFogBand) }, `Add ${fogPromptMinutes} min`),
        h("button", { type: "button", className: "text-button", onClick: () => dismissFogPrompt(currentFogBand) }, "Dismiss")
      )
    ),
    trip.shared && h("section", { className: "emergency-card" },
      h("h2", null, t(lang, "Emergency")),
      h("p", { className: "hint" }, t(lang, "This sends one urgent email to your contact and does not cancel scheduled alerts.")),
      sosSent
        ? h("p", { className: "extension-message", role: "status" }, "Emergency alert sent.")
        : emergencyConfirm
          ? h("div", { className: "emergency-confirm", role: "alertdialog", "aria-label": "Confirm emergency alert" },
              h("p", null, t(lang, "Send an emergency alert to your contact now?")),
              h("button", { type: "button", className: "go", onClick: () => sendSos("panic"), disabled: sosBusy }, sosBusy ? "Sending..." : t(lang, "Confirm and send SOS")),
              h("button", { type: "button", className: "text-button", onClick: () => setEmergencyConfirm(false) }, t(lang, "Go back"))
            )
          : h("button", { type: "button", className: "emergency-button", onClick: () => setEmergencyConfirm(true) }, "Emergency")
    ),
    okayPrompt && h("div", { className: "okay-overlay" },
      h("section", { className: "okay-dialog", role: "alertdialog", "aria-label": "Safety check-in" },
        h("h2", null, t(lang, "Are you okay?")),
        h("p", null, trip.demo
          ? "You have not moved much for 10 seconds. Choose an option within 5 seconds."
          : "You have not moved much for 10 minutes. Choose an option within 5 minutes."),
        h("p", { className: "hint" }, "This check only works while this page is open."),
        h("div", { className: "okay-actions" },
          h("button", { type: "button", className: "secondary", onClick: respondOkay }, t(lang, "I am okay")),
          h("button", { type: "button", className: "go", onClick: () => sendSos("panic"), disabled: sosBusy }, t(lang, "I need help"))
        )
      )
    ),
    h(
      "div",
      { className: "secondary-actions" },
      h("button", {
        type: "button",
        className: "secondary",
        onClick: copyLink,
      }, copied ? t(lang, "Copied") : t(lang, "Copy live map link")),
      trip.shared && h("button", {
        type: "button",
        className: "secondary",
        onClick: manualPing,
      }, t(lang, "Sync GPS"))
    ),
    h("button", { type: "button", className: "go big", onClick: reached, disabled: busy }, busy ? "Saving..." : t(lang, "Pahunch gaye?")),
    confirmCancel
      ? h("div", { className: "cancel-confirm", role: "alertdialog", "aria-label": "Confirm trip cancellation" },
          h("p", null, "Cancel this trip and stop live tracking?"),
          h("button", { type: "button", className: "text-button", onClick: () => setConfirmCancel(false) }, t(lang, "Keep trip")),
          h("button", { type: "button", className: "text-button danger", onClick: cancelTrip }, t(lang, "Confirm cancel"))
        )
      : h("button", { type: "button", className: "text-button cancel-trip", onClick: () => setConfirmCancel(true) }, t(lang, "Cancel & start a new trip")),
    h(
      "ul",
      { className: "facts" },
      h("li", null, h("b", null, t(lang, "Current location")), trip.shared ? (trip.currentPlace || "Locating village...") : "Not sharing"),
      h("li", null, h("b", null, t(lang, "Destination")), trip.resolvedDestination || trip.destination),
      h("li", null, h("b", null, "Live tracking URL "), h("a", { href: trackUrl, target: "_blank", rel: "noreferrer" }, "Open guardian map"))
    ),
    h("section", { className: "weather-card", "aria-label": "Weather details" },
      h("h2", null, "Weather Awareness"),
      h("dl", null,
        h("div", null, h("dt", null, "Conditions"), h("dd", null, weatherCodeLabel(w?.weatherCode))),
        h("div", null, h("dt", null, "Temperature"), h("dd", null, w?.temperatureC != null ? `${w.temperatureC} C` : "Not available")),
        h("div", null, h("dt", null, t(lang, "Visibility")), h("dd", null, w?.visibilityM != null ? `${w.visibilityM} m` : "Not available")),
        h("div", null, h("dt", null, t(lang, "Fog conditions")), h("dd", null, fogLabel(w?.visibilityM, lang))),
        h("div", null, h("dt", null, "Precipitation"), h("dd", null, w?.precipitationMm != null ? `${w.precipitationMm} mm` : "Not available")),
        h("div", null, h("dt", null, "Wind"), h("dd", null, w?.windSpeedKmh != null ? `${w.windSpeedKmh} km/h` : "Not available")),
        h("div", null, h("dt", null, t(lang, "Time adjustment")), h("dd", null, w?.pct != null ? `${w.pct}%` : "Not available")),
        h("div", null, h("dt", null, "Last updated"), h("dd", null, w?.updatedAt ? new Date(w.updatedAt).toLocaleTimeString() : "Not available"),
        ),
        h("div", null, h("dt", null, t(lang, "Weather forecast")), h("dd", null,
          w?.visibilityM != null
            ? `${fogLabel(w.visibilityM, lang)}. ${w.pct ? `${w.pct}% ${t(lang, "extra time.")}` : t(lang, "No extra time.")}`
            : t(lang, "Forecast unavailable")
        ))
      ),
      weatherWarnings.length > 0 &&
        h("p", { className: "weather-warning" }, `Weather conditions may need attention: ${weatherWarnings.join(", ")}. Allow extra time and follow local road guidance; weather alone does not establish danger.`)
    ),
    typeof w?.visibilityM === "number" && w.visibilityM < 200 && h("section", { className: "safety-card" },
      h("h2", null, t(lang, "Dense fog safety")),
      h("ul", null,
        h("li", null, t(lang, "Use low beam and fog lights.")),
        h("li", null, t(lang, "Keep a large gap.")),
        h("li", null, t(lang, "Do not use high beam.")),
        h("li", null, t(lang, "Pull over if you cannot see the road edge."))
      )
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
  const weather = data.weather || {};
  const contactRisk = calculateJourneyRisk({
    visibilityM: weather.visibilityM,
    precipitationMm: weather.precipitationMm,
    windSpeedKmh: weather.windSpeedKmh,
    gpsFreshMs: data.lastLocationAt ? now - Date.parse(data.lastLocationAt) : null,
    gpsAccuracyM: data.lastAccuracy,
    delayMs: Math.max(0, now - Date.parse(data.etaIso)),
    checkInRequestedAt: data.checkInRequestedAt,
    checkInAt: data.checkInAt,
    checkInStatus: data.checkInStatus,
  });

  return h(
    "section",
    null,
    h("h1", null, "Live Guardian Map"),
    h("p", { className: "lede" }, "Tracking ", h("b", null, data.name), " heading to ", h("b", null, placeNames.dest || data.destination)),
    isReached
      ? h("p", { className: "ok" }, `Status: Safely arrived at ${placeNames.dest || data.destination} (Pahunch gaye)`)
      : h(
          "div",
          { className: "clock" + (left <= 0 ? " late" : "") },
          h("small", null, left > 0 ? "Expected arrival in" : "ETA passed - alert active"),
          h("strong", null, left > 0 ? mmss(left) : "00:00"),
          h("small", null, `ETA ${clock(data.etaIso)} | status: ${data.status.toUpperCase()}${dist != null ? ` | ${dist.toFixed(1)} km away` : ""}`)
        ),
    h(LiveMap, {
      lat: data.lat,
      lon: data.lon,
      destLat: data.destLat,
      destLon: data.destLon,
      trail: data.trail,
      label: `${data.name} - near ${placeNames.curr || "current location"} (${data.lastLocationAt ? clock(data.lastLocationAt) : "N/A"})`,
      destLabel: placeNames.dest || data.destination,
    }),
    h(
      "ul",
      { className: "facts" },
      h("li", null, h("b", null, "Last GPS ping "), data.lastLocationAt ? clock(data.lastLocationAt) : "Not shared"),
      h("li", null, h("b", null, "Current village / area "), placeNames.curr || "Locating..."),
      h("li", null, h("b", null, "Destination "), placeNames.dest || data.destination),
      h("li", null, h("b", null, "Remaining distance "), dist != null ? `${dist.toFixed(2)} km` : "Calculating...")
    ),
    h("section", { className: "risk-summary", "aria-label": "Journey safety explanation" },
      h("h2", null, "Journey Safety Score"),
      h("div", { className: `risk-badge risk-${(isReached ? "arrived" : data.status === "cancelled" ? "cancelled" : contactRisk.level).toLowerCase().replaceAll(" ", "-")}` },
        h("strong", null, String(contactRisk.score)),
        h("span", null, isReached ? "ARRIVED" : data.status === "cancelled" ? "CANCELLED" : contactRisk.level)
      ),
      h("h3", null, "Why this status?"),
      contactRisk.reasons.length
        ? h("ul", null, contactRisk.reasons.map((reason) => h("li", { key: reason }, reason)))
        : h("p", null, "No concerning signals are currently available."),
      h("p", null, `${contactRisk.recommendation} Data confidence: ${contactRisk.confidence}%.`),
      contactRisk.missing.length > 0 && h("p", { className: "hint" }, `Unavailable data: ${contactRisk.missing.join(", ")}. Missing data alone is not an emergency.`),
      h("p", { className: "risk-note" }, "Prototype attention score. Not a validated accident prediction or a safety guarantee.")
    ),
    h("section", { className: "weather-card", "aria-label": "Journey weather" },
      h("h2", null, "Weather Awareness"),
      h("dl", null,
        h("div", null, h("dt", null, "Conditions"), h("dd", null, weatherCodeLabel(weather.weatherCode))),
        h("div", null, h("dt", null, "Visibility"), h("dd", null, weather.visibilityM != null ? `${weather.visibilityM} m` : "Not available")),
        h("div", null, h("dt", null, "Temperature"), h("dd", null, weather.temperatureC != null ? `${weather.temperatureC} C` : "Not available")),
        h("div", null, h("dt", null, "Precipitation"), h("dd", null, weather.precipitationMm != null ? `${weather.precipitationMm} mm` : "Not available")),
        h("div", null, h("dt", null, "Wind"), h("dd", null, weather.windSpeedKmh != null ? `${weather.windSpeedKmh} km/h` : "Not available")),
        h("div", null, h("dt", null, "Last updated"), h("dd", null, weather.updatedAt ? new Date(weather.updatedAt).toLocaleString() : "Not available"))
      )
    ),
    h("section", { className: "event-timeline", "aria-label": "Guardian notification timeline" },
      h("h2", null, "Journey Event History"),
      Array.isArray(data.events) && data.events.length
        ? h("ol", null, data.events.slice().reverse().map((event, index) =>
          h("li", { key: `${event.at}-${index}` },
            h("strong", null, event.label),
            h("time", { dateTime: event.at }, new Date(event.at).toLocaleString())
          )
        ))
        : h("p", { className: "hint" }, "No journey events have been recorded yet."),
      Array.isArray(data.safetyEvents) && data.safetyEvents.length > 0 && h("div", { className: "safety-event-details" },
        h("h3", null, "Safety assessment history"),
        data.safetyEvents.slice().reverse().map((event, index) =>
          h("article", { key: `${event.at}-${index}` },
            h("strong", null, `${event.status} (${event.score}/100)`),
            h("time", { dateTime: event.at }, new Date(event.at).toLocaleString()),
            event.factors?.length > 0 && h("ul", null, event.factors.map((factor) =>
              h("li", { key: factor.key }, `${factor.key}: ${factor.label} (+${factor.contribution})`)
            )),
            event.missing?.length > 0 && h("p", { className: "hint" }, `Unavailable data: ${event.missing.join(", ")}.`),
            h("p", null, event.recommendation)
          )
        )
      ),
      data.checkInEscalatedAt && h("p", { className: "hint" }, `Guardian notified at ${new Date(data.checkInEscalatedAt).toLocaleString()}.`)
    )
  );
}

function ContactPage({ token, lang }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await call(`/contact/${encodeURIComponent(token)}`, null, "GET");
        if (active) {
          setData(result);
          setError("");
        }
      } catch (e) {
        if (active) setError(e.message);
      }
    }
    load();
    const poll = setInterval(load, 30000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [token]);

  async function confirmReached() {
    setBusy(true);
    setError("");
    try {
      await call(`/contact/${encodeURIComponent(token)}/confirm`, {});
      setConfirmed(true);
      setData((current) => current ? { ...current, status: "reached" } : current);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) return h("main", null,
    h("h1", null, "Contact trip page"),
    h("p", { className: "err", role: "alert" }, error),
    h("p", { className: "hint" }, "This link may have expired or is not valid.")
  );
  if (!data) return h("main", null, h("p", { className: "lede" }, "Loading trip update..."));
  const reachedStatus = data.status === "reached";
  return h("main", null,
    h("h1", null, t(lang, "Trip safety update")),
    h("p", { className: "lede" }, h("b", null, data.name), " is travelling to ", h("b", null, data.destination), "."),
    h("div", { className: "clock" },
      h("small", null, t(lang, "Expected arrival")),
      h("strong", null, clock(data.etaIso)),
      h("small", null, reachedStatus ? t(lang, "Reached") : t(lang, "Trip in progress"))
    ),
    h(LiveMap, {
      lat: data.lastLat,
      lon: data.lastLon,
      label: data.lastPlaceName || "Last shared location",
      destLabel: data.destination,
    }),
    h("p", { className: "tracking-panel" },
      data.lastLocationAt
        ? `${t(lang, "Last update:")} ${new Date(data.lastLocationAt).toLocaleString()} | ${data.lastPlaceName || t(lang, "Location shared")}`
        : t(lang, "No location was shared.")
    ),
    reachedStatus
      ? h("p", { className: "ok", role: "status" }, confirmed ? "Thanks. The trip is marked as reached." : "This trip is marked as reached.")
      : h("button", { type: "button", className: "go big", onClick: confirmReached, disabled: busy },
        busy ? t(lang, "Updating...") : t(lang, "I have reached them")
      ),
    error && h("p", { className: "err", role: "alert" }, error),
    h("p", { className: "hint" }, lang === "en" ? "This page is read-only and updates every 30 seconds." : lang === "te" ? "ఈ పేజీ ప్రతి 30 సెకన్లకు నవీకరిస్తుంది." : "यह पेज हर 30 सेकंड में अपडेट होता है।")
  );
}


export default function App() {
  const trackId = new URLSearchParams(window.location.search).get("track");
  const contactMatch = window.location.pathname.match(/^\/c\/([^/]+)\/?$/);
  const journeyMatch = window.location.pathname.match(/^\/journey\/([^/]+)\/?$/);
  const [trip, setTrip] = useState(() => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } });
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const saved = localStorage.getItem("pg_theme");
    if (saved === "dark" || saved === "light") document.documentElement.dataset.theme = saved;
  }, []);
  useEffect(() => {
    if (!contactMatch) document.documentElement.lang = trip?.lang || localStorage.getItem(LANG_KEY) || "en";
  }, [contactMatch, trip?.lang]);
  if (contactMatch) {
    const requestedLanguage = new URLSearchParams(window.location.search).get("lang");
    const lang = ["en", "te", "hi"].includes(requestedLanguage) ? requestedLanguage : "en";
    return h(ContactPage, { token: contactMatch[1], lang });
  }
  if (trackId) return h("main", null, h(GuardianTracker, { tripId: trackId }));
  if (window.location.pathname === "/dashboard") {
    return h("div", { className: "dashboard-page" },
      h("header", { className: "dashboard-header" }, h(Brand), h("a", { className: "theme-label", href: "/" }, "Home")),
      h("main", { className: "dashboard-main" }, h(DashboardHome, { trip })),
      h(MobileNavigation, { trip })
    );
  }
  if (journeyMatch) {
    if (!trip || trip.tripId !== journeyMatch[1]) {
      return h("main", null,
        h("h1", null, "Journey not available"),
        h("p", { className: "lede" }, "Start a new journey on this device or open the read-only guardian link."),
        h("a", { className: "go", href: "/start-journey" }, "Start Journey")
      );
    }
    return h("div", { className: "dashboard-shell" },
      h("header", { className: "dashboard-header" },
        h(Brand),
        h("span", { className: "live-pill" }, "Live journey"),
        h("a", { className: "theme-label", href: "/" }, "Home")
      ),
      h("main", { className: "dashboard-main" },
        h(Trip, { trip, setTrip, onDone: (m) => { setTrip(null); setMsg(m); window.history.pushState({}, "", "/"); } })
      ),
      h(MobileNavigation, { trip })
    );
  }
  if (window.location.pathname === "/start-journey" || window.location.pathname === "/demo") {
    if (trip) {
      window.history.replaceState({}, "", `/journey/${trip.tripId}`);
      window.location.reload();
      return h("main", null, h("p", { className: "lede" }, "Opening live journey..."));
    }
    return h("div", null,
      h(Form, { onStart: (t) => {
        setMsg("");
        setTrip(t);
        window.history.pushState({}, "", `/journey/${t.tripId}`);
        window.location.reload();
      } })
    );
  }
  if (window.location.pathname === "/" || window.location.pathname === "") {
    if (trip) {
      return h("main", null,
        h("div", { className: "resume-banner" },
          h("span", null, "An active trip is saved on this device."),
          h("a", { className: "secondary", href: `/journey/${trip.tripId}` }, "Resume journey")
        ),
        h(Landing)
      );
    }
    return h(Landing);
  }
  return h("main", null,
    h("h1", null, "Page not found"),
    h("a", { className: "go", href: "/" }, "Go to Home")
  );
}
