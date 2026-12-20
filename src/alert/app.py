import json, logging, os, math
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode
from urllib.request import Request, urlopen

try:
    import boto3
except ImportError:
    boto3 = None
try:
    from botocore.exceptions import ClientError
except ImportError:
    class ClientError(Exception):
        pass


def aws_sdk():
    global boto3
    if boto3 is None:
        import importlib
        boto3 = importlib.import_module("boto3")
    return boto3

log = logging.getLogger()
log.setLevel(logging.INFO)
_table = None
_ses = None
SENDER, APP_URL = os.environ.get("SENDER_EMAIL", ""), os.environ.get("APP_URL", "")
IST = timezone(timedelta(hours=5, minutes=30))
EMAIL_TEXT = {
    "en": {
        "traveller_subject": "Pahunch Gaye? Have you arrived?",
        "hello": "Hi {name},",
        "expected": "You expected to reach {destination} by {eta}.",
        "tap_reached": "Open {app} and tap Reached.",
        "contact_page": "Contact trip page: {url}",
        "alert_at": "If you do not check in, your contact will be alerted at {time}.",
        "privacy": "You got this email because someone entered this address in Pahunch Gaye?. If that was not you, ignore it.",
        "near": "Near {place}",
        "distance": "Distance to destination: {distance} km",
        "map": "Map: {url}",
        "last_update": "Last location update: {time}",
        "no_updates": "No updates since {time}. Poor coverage may be the reason.",
        "no_location": "No location was shared.",
        "contact_subject": "Safety alert: {name} has not checked in",
        "summary": "{name} said they would reach {destination} by {eta} and has not confirmed arrival.",
        "call": "Please try to call {name}. If you cannot reach them and are worried, contact local emergency services.",
        "trusted": "You were named as a trusted contact in Pahunch Gaye?, a travel check-in app.",
    },
    "te": {
        "traveller_subject": "Pahunch Gaye? మీరు చేరుకున్నారా?",
        "hello": "నమస్కారం {name},",
        "expected": "మీరు {eta} లోపు {destination} చేరాలి.",
        "tap_reached": "{app} తెరిచి చేరుకున్నారు అని నొక్కండి.",
        "contact_page": "ప్రయాణ సమాచారం: {url}",
        "alert_at": "మీరు చేరుకున్నట్లు చెప్పకపోతే, {time} కు మీ పరిచయ వ్యక్తికి సమాచారం వెళ్తుంది.",
        "privacy": "Pahunch Gaye? లో ఈ చిరునామా ఇచ్చినందుకు ఈ ఇమెయిల్ వచ్చింది. ఇది మీది కాకపోతే పట్టించుకోకండి.",
        "near": "{place} సమీపంలో",
        "distance": "గమ్యస్థానానికి దూరం: {distance} కి.మీ.",
        "map": "మ్యాప్: {url}",
        "last_update": "చివరి స్థానం సమయం: {time}",
        "no_updates": "{time} తర్వాత సమాచారం లేదు. సిగ్నల్ బలహీనంగా ఉండవచ్చు.",
        "no_location": "స్థానం పంచుకోలేదు.",
        "contact_subject": "భద్రతా సమాచారం: {name} చేరుకున్నట్లు చెప్పలేదు",
        "summary": "{name} {eta} లోపు {destination} చేరుతానని చెప్పారు. చేరుకున్నట్లు నిర్ధారణ లేదు.",
        "call": "{name} కు ఫోన్ చేయండి. సంప్రదించలేక ఆందోళనగా ఉంటే స్థానిక అత్యవసర సేవలను సంప్రదించండి.",
        "trusted": "Pahunch Gaye? ప్రయాణ భద్రతా యాప్‌లో మిమ్మల్ని నమ్మకమైన పరిచయ వ్యక్తిగా ఇచ్చారు.",
    },
    "hi": {
        "traveller_subject": "Pahunch Gaye? क्या आप पहुंच गए?",
        "hello": "नमस्ते {name},",
        "expected": "आपको {eta} तक {destination} पहुंचना था।",
        "tap_reached": "{app} खोलें और पहुंच गए बटन दबाएं।",
        "contact_page": "यात्रा की जानकारी: {url}",
        "alert_at": "पहुंचने की पुष्टि न होने पर आपके संपर्क को {time} पर सूचना मिलेगी।",
        "privacy": "यह ईमेल Pahunch Gaye? में इस पते के दिए जाने से आया। यदि यह आपका पता नहीं है, इसे अनदेखा करें।",
        "near": "{place} के पास",
        "distance": "गंतव्य से दूरी: {distance} किमी",
        "map": "मानचित्र: {url}",
        "last_update": "अंतिम स्थान अपडेट: {time}",
        "no_updates": "{time} से अपडेट नहीं है। कमजोर नेटवर्क इसका कारण हो सकता है।",
        "no_location": "स्थान साझा नहीं किया गया।",
        "contact_subject": "सुरक्षा सूचना: {name} ने पहुंचने की पुष्टि नहीं की",
        "summary": "{name} को {eta} तक {destination} पहुंचना था। पहुंचने की पुष्टि नहीं हुई है।",
        "call": "{name} को फोन करें। संपर्क न हो और चिंता हो तो स्थानीय आपातकालीन सेवाओं से संपर्क करें।",
        "trusted": "Pahunch Gaye? यात्रा सुरक्षा ऐप में आपको भरोसेमंद संपर्क के रूप में दिया गया है।",
    },
}


def msg(lang, key, **values):
    template = EMAIL_TEXT.get(lang, EMAIL_TEXT["en"])[key]
    return template.format(**values)


def table():
    global _table
    if _table is None:
        _table = aws_sdk().resource("dynamodb").Table(os.environ["TABLE_NAME"])
    return _table


def ses_client():
    global _ses
    if _ses is None:
        _ses = aws_sdk().client("ses")
    return _ses


def fmt(ts):
    return datetime.fromtimestamp(int(ts), IST).strftime("%d %b %Y, %I:%M:%S %p IST")


def fmt_clock(ts):
    return datetime.fromtimestamp(int(ts), IST).strftime("%I:%M %p IST")


def send(to, subject, body):
    ses_client().send_email(Source=SENDER, Destination={"ToAddresses": [to]},
                            Message={"Subject": {"Data": subject, "Charset": "UTF-8"},
                                     "Body": {"Text": {"Data": body, "Charset": "UTF-8"}}})


def reverse_geocode(lat, lon):
    q = urlencode({"format": "jsonv2", "lat": lat, "lon": lon, "zoom": 14, "addressdetails": 1})
    req = Request(
        f"https://nominatim.openstreetmap.org/reverse?{q}",
        headers={"User-Agent": "PahunchGaye/1.0 (travel safety check-in)"},
    )
    with urlopen(req, timeout=3) as response:
        data = json.load(response)
    address = data.get("address", {})
    place = address.get("village") or address.get("town") or address.get("suburb") or address.get("city") or address.get("county")
    district = address.get("state_district") or address.get("state")
    return ", ".join(part for part in (place, district) if part) or None


def distance_km(item):
    if not all(key in item for key in ("lastLat", "lastLon", "destLat", "destLon")):
        return None
    lat1, lon1 = float(item["lastLat"]), float(item["lastLon"])
    lat2, lon2 = float(item["destLat"]), float(item["destLon"])
    dlat, dlon = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    return 6371 * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def send_checkin_notification(item, kind, now):
    lang = item.get("lang", "en")
    if kind == "checkin-reminder":
        if lang == "te":
            subject = "Pahunch Gaye? - మీ ప్రయాణ స్థితిని నిర్ధారించండి"
            body = f"నమస్కారం {item['name']}, దయచేసి Pahunch Gaye? యాప్‌లో మీ స్థితిని నిర్ధారించండి. స్పందించకపోతే మీ పరిచయ వ్యక్తికి సమాచారం వెళ్తుంది."
        elif lang == "hi":
            subject = "Pahunch Gaye? - यात्रा की स्थिति बताएं"
            body = f"नमस्ते {item['name']}, कृपया Pahunch Gaye? ऐप में अपनी स्थिति बताएं। जवाब न मिलने पर आपके संपर्क को सूचना दी जाएगी।"
        else:
            subject = "Pahunch Gaye? Reminder: please check in"
            body = f"Hi {item['name']}, please open Pahunch Gaye? and tell us how your journey is going. Your trusted contact may be notified if you do not respond. An unanswered check-in is not proof of an emergency."
        send(item["travellerEmail"], subject, body)
        return

    reasons = ["The traveller has not responded to the safety check-in."]
    if now > int(item["etaEpoch"]):
        delay_minutes = max(1, (now - int(item["etaEpoch"])) // 60)
        reasons.append(f"Expected arrival time passed by about {delay_minutes} minutes.")
    if item.get("weatherVisibilityM") is not None and int(item["weatherVisibilityM"]) < 5000:
        reasons.append(f"Visibility was last reported at {int(item['weatherVisibilityM'])} metres.")
    if item.get("precipitationMm") is not None and float(item["precipitationMm"]) >= 2:
        reasons.append(f"Precipitation was last reported at {float(item['precipitationMm']):g} mm.")
    if item.get("windSpeedKmh") is not None and float(item["windSpeedKmh"]) >= 40:
        reasons.append(f"Wind speed was last reported at {float(item['windSpeedKmh']):g} km/h.")

    if "lastLocationAt" in item:
        last_location = int(item["lastLocationAt"])
        freshness = max(0, now - last_location)
        if freshness > 20 * 60:
            reasons.append(f"No GPS update for about {freshness // 60} minutes.")
        place = None
        try:
            place = reverse_geocode(float(item["lastLat"]), float(item["lastLon"]))
        except Exception:
            pass
        place = place or f"{item['lastLat']}, {item['lastLon']}"
        location = f"Last known location: {place}\nMap: https://www.google.com/maps?q={item['lastLat']},{item['lastLon']}"
        location += f"\nLast GPS update: {fmt(item['lastLocationAt'])}"
    else:
        location = "No GPS location has been shared."

    contact_url = f"{APP_URL.rstrip('/')}/c/{item['contactToken']}" if APP_URL.startswith("http") and item.get("contactToken") else ""
    link_line = f"Read-only journey page: {contact_url}" if contact_url else ""
    body = "\n\n".join([
        "Journey attention required",
        f"Traveller: {item['name']}",
        f"Destination: {item['destination']}",
        "Reasons:\n- " + "\n- ".join(reasons),
        location,
        f"Check-in requested: {fmt(item['checkInRequestedAt'])}",
        "Recommended action: Contact the traveller. An unanswered check-in is not proof of an emergency.",
        link_line,
    ])
    subject = f"Journey attention required: {item['name']}"
    send(item["contactEmail"], subject, body)


def handle_checkin_schedule(tid, kind):
    now = int(datetime.now(timezone.utc).timestamp())
    item = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
    if not item or item.get("status") != "active" or not item.get("checkInRequestedAt"):
        return {"sent": False}
    if item.get("demo") or item.get("checkInAt") or item.get("sosSentAt"):
        return {"sent": False, "resolved": True}
    reminder = kind == "checkin-reminder"
    due_at = int(item.get("checkInReminderAt" if reminder else "checkInEscalationAt", 0))
    if now < due_at:
        return {"sent": False, "deferred": True}
    flag = "checkInReminderSentAt" if reminder else "checkInEscalatedAt"
    names = {"#s": "status", "#f": flag}
    values = {":active": "active", ":now": now, ":requested": item["checkInRequestedAt"]}
    condition = "#s=:active AND checkInRequestedAt=:requested AND attribute_not_exists(checkInAt) AND attribute_not_exists(#f)"
    if not reminder:
        condition += " AND attribute_not_exists(sosSentAt)"
    try:
        table().update_item(
            Key={"tripId": tid}, UpdateExpression="SET #f=:now",
            ConditionExpression=condition,
            ExpressionAttributeNames=names,
            ExpressionAttributeValues=values,
        )
    except ClientError as error:
        if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return {"sent": False, "already_resolved": True}
        raise
    try:
        send_checkin_notification(item, kind, now)
    except Exception:
        try:
            table().update_item(
                Key={"tripId": tid}, UpdateExpression="REMOVE #f",
                ConditionExpression="#f=:now",
                ExpressionAttributeNames={"#f": flag},
                ExpressionAttributeValues={":now": now},
            )
        except Exception:
            log.exception("could not release check-in notification claim for %s", tid)
        raise
    return {"sent": True}


def handler(event, ctx):
    tid, kind = event["tripId"], event["kind"]
    if kind in ("checkin-reminder", "checkin-escalation"):
        return handle_checkin_schedule(tid, kind)
    if kind not in ("traveller", "contact"):
        raise ValueError("bad kind")
    key = {"tripId": tid}
    item = table().get_item(Key=key, ConsistentRead=True).get("Item")
    if not item or item["status"] != "active":
        log.info("skip %s %s: not active", tid, kind)
        return {"sent": False}
    due_at = int(item["etaEpoch"] if kind == "traveller" else item["contactAlertEpoch"])
    if int(datetime.now(timezone.utc).timestamp()) < due_at:
        return {"sent": False, "deferred": True}
    flag = f"{kind}SentAt"
    lang = item.get("lang", "en")
    names = {"#s": "status", "#f": flag}
    try:  # claim the send so retries never double-email
        table().update_item(Key=key, UpdateExpression="SET #f = :n",
                          ConditionExpression="#s = :a AND attribute_not_exists(#f)",
                          ExpressionAttributeNames=names,
                          ExpressionAttributeValues={":n": int(datetime.now(timezone.utc).timestamp()), ":a": "active"})
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return {"sent": False}
        raise
    name, dest, eta = item["name"], item["destination"], fmt(item["etaEpoch"])
    try:
        if kind == "traveller":
            link_text = msg(lang, "tap_reached", app=APP_URL or "the app") if APP_URL.startswith("http") else "Open the app and tap Reached."
            contact_url = f"{APP_URL.rstrip('/')}/c/{item['contactToken']}?lang={lang}" if APP_URL.startswith("http") and item.get("contactToken") else ""
            contact_text = msg(lang, "contact_page", url=contact_url) if contact_url else ""
            body = "\n\n".join(filter(None, [
                msg(lang, "hello", name=name),
                msg(lang, "expected", destination=dest, eta=eta),
                link_text,
                contact_text,
                msg(lang, "alert_at", time=fmt(item["contactAlertEpoch"])),
                msg(lang, "privacy"),
            ]))
            send(item["travellerEmail"], msg(lang, "traveller_subject"), body)
        else:
            if "lastLat" in item:
                place = None
                try:
                    place = reverse_geocode(float(item["lastLat"]), float(item["lastLon"]))
                except Exception:
                    pass
                place = place or f"{item['lastLat']}, {item['lastLon']}"
                lines = [msg(lang, "near", place=place)]
                km = distance_km(item)
                if km is not None:
                    lines.append(msg(lang, "distance", distance=f"{km:.1f}"))
                lines.append(msg(lang, "map", url=f"https://www.google.com/maps?q={item['lastLat']},{item['lastLon']}"))
                lines.append(msg(lang, "last_update", time=fmt(item["lastLocationAt"])))
                last_location = int(item["lastLocationAt"])
                if int(datetime.now(timezone.utc).timestamp()) - last_location > 20 * 60:
                    lines.append(msg(lang, "no_updates", time=fmt_clock(last_location)))
                where = "\n".join(lines)
                try:
                    table().update_item(Key=key, UpdateExpression="SET lastPlaceName=:p",
                                        ExpressionAttributeValues={":p": place})
                except Exception:
                    log.exception("could not save last place name for %s", tid)
            else:
                where = msg(lang, "no_location")
            contact_url = f"{APP_URL.rstrip('/')}/c/{item['contactToken']}?lang={lang}" if APP_URL.startswith("http") and item.get("contactToken") else ""
            contact_text = msg(lang, "contact_page", url=contact_url) if contact_url else ""
            body = "\n\n".join(filter(None, [
                where,
                msg(lang, "summary", name=name, destination=dest, eta=eta),
                contact_text,
                msg(lang, "call", name=name),
                msg(lang, "trusted"),
            ]))
            send(item["contactEmail"], msg(lang, "contact_subject", name=name), body)
    except Exception:
        table().update_item(Key=key, UpdateExpression="REMOVE #f", ExpressionAttributeNames={"#f": flag})
        raise
    return {"sent": True}
