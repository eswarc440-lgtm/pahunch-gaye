import base64, json, logging, math, os, re, secrets, time, uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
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
_ddb = None
_sch = None
_ses = None
GROUP, ALERT_ARN, ROLE_ARN = os.environ.get("GROUP_NAME", ""), os.environ.get("ALERT_ARN", ""), os.environ.get("SCHEDULER_ROLE_ARN", "")
DEMO = os.environ.get("ENABLE_DEMO") == "true"
SENDER = os.environ.get("SENDER_EMAIL", "")
EMAIL = re.compile(r"^[^@\s<>,;]{1,64}@[^@\s<>,;]{1,200}\.[^@\s<>,;]{2,}$")
CTRL = re.compile(r"[\x00-\x1f\x7f<>]")
CONTACT_TOKEN = re.compile(r"^[A-Za-z0-9_-]{32}$")
IST = timezone(timedelta(hours=5, minutes=30))
SOS_EMAIL = {
    "en": {
        "panic": "The traveller asked for urgent help.",
        "no_response": "The traveller did not respond to a safety check-in.",
        "subject": "Emergency alert: {name} may need help",
        "trip": "{name} is travelling to {destination}.",
        "near": "Near {place}",
        "map": "Map: {url}",
        "last_update": "Last location update: {time}",
        "no_location": "No location was shared.",
        "contact": "Contact trip page: {url}",
        "call": "Please contact them now. If you cannot reach them and are worried, contact local emergency services.",
    },
    "te": {
        "panic": "ప్రయాణికుడికి అత్యవసర సహాయం కావాలి.",
        "no_response": "భద్రతా ప్రశ్నకు ప్రయాణికుడు స్పందించలేదు.",
        "subject": "అత్యవసర సమాచారం: {name} కు సహాయం అవసరం కావచ్చు",
        "trip": "{name} {destination} కు ప్రయాణిస్తున్నారు.",
        "near": "{place} సమీపంలో",
        "map": "మ్యాప్: {url}",
        "last_update": "చివరి స్థానం సమయం: {time}",
        "no_location": "స్థానం పంచుకోలేదు.",
        "contact": "ప్రయాణ సమాచారం: {url}",
        "call": "వారికి వెంటనే ఫోన్ చేయండి. సంప్రదించలేక ఆందోళనగా ఉంటే స్థానిక అత్యవసర సేవలను సంప్రదించండి.",
    },
    "hi": {
        "panic": "यात्री ने तुरंत मदद मांगी है।",
        "no_response": "यात्री ने सुरक्षा जांच का जवाब नहीं दिया।",
        "subject": "आपातकालीन सूचना: {name} को मदद की जरूरत हो सकती है",
        "trip": "{name} {destination} जा रहे हैं।",
        "near": "{place} के पास",
        "map": "मानचित्र: {url}",
        "last_update": "अंतिम स्थान अपडेट: {time}",
        "no_location": "स्थान साझा नहीं हुआ।",
        "contact": "यात्रा की जानकारी: {url}",
        "call": "कृपया अभी उनसे संपर्क करें। संपर्क न हो और चिंता हो तो स्थानीय आपातकालीन सेवाओं से संपर्क करें।",
    },
}


class Err(Exception):
    def __init__(self, code, msg):
        self.code, self.msg = code, msg


def table():
    global _ddb
    if _ddb is None:
        _ddb = aws_sdk().resource("dynamodb").Table(os.environ["TABLE_NAME"])
    return _ddb


def scheduler():
    global _sch
    if _sch is None:
        _sch = aws_sdk().client("scheduler")
    return _sch


def ses_client():
    global _ses
    if _ses is None:
        _ses = aws_sdk().client("ses")
    return _ses


def resp(code, body):
    return {"statusCode": code, "headers": {"content-type": "application/json"}, "body": json.dumps(body)}


def iso(ts):
    return datetime.fromtimestamp(int(ts), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def text(b, k, mx):
    v = b.get(k)
    if not isinstance(v, str):
        raise Err(400, f"{k} is required")
    v = CTRL.sub("", v).strip()
    if not 1 <= len(v) <= mx:
        raise Err(400, f"{k} must be 1-{mx} characters")
    return v


def email(b, k):
    v = text(b, k, 254).lower()
    if not EMAIL.match(v):
        raise Err(400, f"{k} is not a valid email address")
    return v


def loc_of(b):
    lat, lon = b.get("lat"), b.get("lon")
    if lat is None and lon is None:
        return None
    for v, lim in ((lat, 90), (lon, 180)):
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or abs(v) > lim:
            raise Err(400, "lat/lon out of range")
    return round(float(lat), 5), round(float(lon), 5)


def weather(loc, start, end, extra_locs=()):
    """Min visibility (m) over the trip window from Open-Meteo. Never raises."""
    if not loc:
        return {"ok": False, "visibilityM": None, "pct": 25, "message": "Weather unavailable (no location shared)."}
    try:
        points = [loc, *extra_locs]
        latitudes = ",".join(str(point[0]) for point in points)
        longitudes = ",".join(str(point[1]) for point in points)
        q = urlencode({"latitude": latitudes, "longitude": longitudes, "hourly": "visibility",
                       "forecast_days": 3, "timezone": "UTC", "timeformat": "unixtime"})
        req = Request("https://api.open-meteo.com/v1/forecast?" + q, headers={"User-Agent": "pahunch-gaye/1.0"})
        with urlopen(req, timeout=4) as r:
            payload = json.load(r)
        forecasts = payload if isinstance(payload, list) else [payload]
        lo = start - start % 3600
        vals = [
            value
            for forecast in forecasts
            for t, value in zip(forecast["hourly"]["time"], forecast["hourly"]["visibility"])
            if value is not None and lo <= t <= end
        ]
        if not vals:
            raise ValueError("no visibility data in window")
        m = int(min(vals))
    except Exception as e:
        log.warning("weather failed: %s", e)
        return {"ok": False, "visibilityM": None, "pct": 25, "message": "Weather check failed."}
    pct = fog_extra_pct(m)
    return {"ok": True, "visibilityM": m, "pct": pct, "message": f"Visibility {m} m."}


def weather_points(item, loc):
    extras = []
    if "destLat" in item and "destLon" in item:
        destination = (float(item["destLat"]), float(item["destLon"]))
        extras = [((loc[0] + destination[0]) / 2, (loc[1] + destination[1]) / 2), destination]
    return extras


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


def map_url(item):
    if "lastLat" not in item:
        return "No location was shared."
    return f"https://www.google.com/maps?q={item['lastLat']},{item['lastLon']}"


def haversine_km(lat1, lon1, lat2, lon2):
    radius = 6371
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    return radius * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def contact_mapping(token):
    return table().get_item(Key={"tripId": f"contact#{token}"}, ConsistentRead=True).get("Item")


def fog_extra_pct(visibility_m):
    if visibility_m is None:
        return 25
    return 50 if visibility_m < 200 else 25 if visibility_m < 1000 else 0


def extension_delta(minutes, demo):
    if type(minutes) is not int or not 5 <= minutes <= 120:
        raise ValueError("minutes must be a whole number from 5 to 120")
    return minutes if demo else minutes * 60


def extension_total(extended_minutes, minutes):
    total = int(extended_minutes) + minutes
    if total > 240:
        raise ValueError("Trip extension limit of 240 minutes reached")
    return total


def valid_contact_token(token):
    return isinstance(token, str) and CONTACT_TOKEN.fullmatch(token) is not None


def delete_schedule(name):
    try:
        scheduler().delete_schedule(Name=name, GroupName=GROUP)
    except ClientError as e:
        if e.response["Error"]["Code"] != "ResourceNotFoundException":
            raise


def create_schedule(tid, kind, when):
    scheduler().create_schedule(
        Name=f"{tid}-{kind}", GroupName=GROUP, ScheduleExpression=f"at({iso(when)[:-1]})",
        ScheduleExpressionTimezone="UTC", FlexibleTimeWindow={"Mode": "OFF"},
        ActionAfterCompletion="DELETE",
        Target={"Arn": ALERT_ARN, "RoleArn": ROLE_ARN, "Input": json.dumps({"tripId": tid, "kind": kind}),
                "RetryPolicy": {"MaximumRetryAttempts": 3, "MaximumEventAgeInSeconds": 3600}})


def create(b):
    name, te, ce, dest = text(b, "name", 80), email(b, "travellerEmail"), email(b, "contactEmail"), text(b, "destination", 120)
    mins = b.get("travelMinutes")
    if type(mins) is not int or not 1 <= mins <= 1440:
        raise Err(400, "travelMinutes must be a whole number from 1 to 1440")
    demo = b.get("demo") is True
    if demo and not DEMO:
        raise Err(400, "Demo mode is disabled")
    loc = loc_of(b)
    dest_loc = loc_of({"lat": b.get("destLat"), "lon": b.get("destLon")}) if "destLat" in b or "destLon" in b else None
    notify_arrival = b.get("notifyContactOnArrival", False)
    if type(notify_arrival) is not bool:
        raise Err(400, "notifyContactOnArrival must be a boolean")
    lang = b.get("lang", "en")
    if lang not in ("en", "te", "hi"):
        raise Err(400, "lang must be en, te, or hi")
    now = int(time.time())
    extra_locs = []
    if loc and dest_loc:
        extra_locs = [((loc[0] + dest_loc[0]) / 2, (loc[1] + dest_loc[1]) / 2), dest_loc]
    w = weather(loc, now, now + mins * 60, extra_locs)
    w["message"] += f" Added {w['pct']}% extra time." if w["pct"] else " No extra time added."
    adj = math.ceil(mins * (100 + w["pct"]) / 100)
    secs = max(60, adj) if demo else adj * 60  # demo: 1 minute = 1 second, min 60 s
    eta, alert = now + secs, now + secs + (60 if demo else 600)
    tid = str(uuid.uuid4())
    token = secrets.token_urlsafe(24)
    item = {"tripId": tid, "status": "active", "name": name, "travellerEmail": te, "contactEmail": ce,
            "destination": dest, "etaEpoch": eta, "contactAlertEpoch": alert, "createdAt": now,
            "demo": demo, "extendedMinutes": 0, "contactToken": token, "notifyContactOnArrival": notify_arrival,
            "lang": lang, "ttl": now + 7 * 86400,
            "destLat": Decimal(str(dest_loc[0])) if dest_loc else None, "destLon": Decimal(str(dest_loc[1])) if dest_loc else None}
    item = {k: v for k, v in item.items() if v is not None}
    if loc:
        item.update(lastLat=Decimal(str(loc[0])), lastLon=Decimal(str(loc[1])), lastLocationAt=now, trail=[[Decimal(str(loc[0])), Decimal(str(loc[1])), now]])
    table().put_item(Item=item, ConditionExpression="attribute_not_exists(tripId)")
    mapping = {"tripId": f"contact#{token}", "realTripId": tid, "ttl": now + 7 * 86400}
    try:
        table().put_item(Item=mapping, ConditionExpression="attribute_not_exists(tripId)")
    except Exception:
        table().delete_item(Key={"tripId": tid})
        raise
    made = []
    try:
        for kind, when in (("traveller", eta), ("contact", alert)):
            create_schedule(tid, kind, when)
            made.append(f"{tid}-{kind}")
    except Exception:
        for n in made:
            delete_schedule(n)
        table().delete_item(Key={"tripId": f"contact#{token}"})
        table().delete_item(Key={"tripId": tid})
        raise
    return resp(201, {"tripId": tid, "etaIso": iso(eta), "contactAlertIso": iso(alert), "demo": demo,
                      "adjustedMinutes": adj, "extendedMinutes": 0, "weather": w, "lastLocationAt": iso(now) if loc else None,
                      "notifyContactOnArrival": notify_arrival})


def location(tid, b):
    loc = loc_of(b)
    if not loc:
        raise Err(400, "lat and lon are required")
    now = int(time.time())
    try:
        it = table().update_item(
            Key={"tripId": tid}, UpdateExpression="SET lastLat=:a, lastLon=:o, lastLocationAt=:t, trail = list_append(if_not_exists(trail, :empty), :pt)",
            ConditionExpression="attribute_exists(tripId) AND #s = :act", ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":a": Decimal(str(loc[0])), ":o": Decimal(str(loc[1])), ":t": now, ":act": "active", ":empty": [], ":pt": [[Decimal(str(loc[0])), Decimal(str(loc[1])), now]]},
            ReturnValues="ALL_NEW")["Attributes"]
    except ClientError as e:
        if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise
        if "Item" not in table().get_item(Key={"tripId": tid}, ConsistentRead=True):
            raise Err(404, "Trip not found")
        raise Err(409, "Trip is no longer active")
    w = weather(loc, now, max(now + 3600, int(it["etaEpoch"])), weather_points(it, loc))
    return resp(200, {"weather": w, "lastLocationAt": iso(now)})


def extend(tid, b):
    minutes = b.get("minutes")
    try:
        delta = extension_delta(minutes, False)
    except ValueError as e:
        raise Err(400, str(e))
    item = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
    if not item:
        raise Err(404, "Trip not found")
    if item.get("status") != "active":
        raise Err(409, "Trip is no longer active")
    old_extended = int(item.get("extendedMinutes", 0))
    try:
        new_extended = extension_total(old_extended, minutes)
    except ValueError as e:
        raise Err(409, str(e))

    demo = item.get("demo") is True
    delta = extension_delta(minutes, demo)
    old_eta = int(item["etaEpoch"])
    old_alert = int(item["contactAlertEpoch"])
    new_eta, new_alert = old_eta + delta, old_alert + delta
    values = {":active": "active", ":eta": new_eta, ":alert": new_alert,
              ":newExtended": new_extended}
    condition = "attribute_exists(tripId) AND #s = :active"
    if "extendedMinutes" in item:
        condition += " AND extendedMinutes = :oldExtended"
        values[":oldExtended"] = old_extended
    else:
        condition += " AND attribute_not_exists(extendedMinutes)"
    try:
        table().update_item(
            Key={"tripId": tid},
            UpdateExpression="SET etaEpoch=:eta, contactAlertEpoch=:alert, extendedMinutes=:newExtended",
            ConditionExpression=condition,
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues=values,
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            latest = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
            if latest and latest.get("status") != "active":
                raise Err(409, "Trip is no longer active")
            raise Err(409, "Trip was updated by another request; please try again")
        raise

    try:
        for kind in ("traveller", "contact"):
            delete_schedule(f"{tid}-{kind}")
        table().update_item(
            Key={"tripId": tid},
            UpdateExpression="REMOVE travellerSentAt, contactSentAt",
            ConditionExpression="#s = :active AND etaEpoch = :eta AND contactAlertEpoch = :alert",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":active": "active", ":eta": new_eta, ":alert": new_alert},
        )
        create_schedule(tid, "traveller", new_eta)
        create_schedule(tid, "contact", new_alert)
    except Exception:
        log.exception("schedule extension failed for %s", tid)
        try:
            for kind in ("traveller", "contact"):
                delete_schedule(f"{tid}-{kind}")
            create_schedule(tid, "traveller", old_eta)
            create_schedule(tid, "contact", old_alert)
            rollback = "SET etaEpoch=:eta, contactAlertEpoch=:alert, extendedMinutes=:oldExtended"
            if "travellerSentAt" in item or "contactSentAt" in item:
                # Restore the alert claims that existed before this failed extension.
                names = {"#s": "status", "#t": "travellerSentAt", "#c": "contactSentAt"}
                vals = {":active": "active", ":eta": old_eta, ":alert": old_alert, ":oldExtended": old_extended}
                sets = []
                if "travellerSentAt" in item:
                    vals[":travellerSent"] = item["travellerSentAt"]
                    sets.append("#t=:travellerSent")
                if "contactSentAt" in item:
                    vals[":contactSent"] = item["contactSentAt"]
                    sets.append("#c=:contactSent")
                rollback += ", " + ", ".join(sets)
            else:
                names = {"#s": "status"}
                vals = {":active": "active", ":eta": old_eta, ":alert": old_alert, ":oldExtended": old_extended}
            table().update_item(
                Key={"tripId": tid}, UpdateExpression=rollback,
                ConditionExpression="#s = :active",
                ExpressionAttributeNames=names, ExpressionAttributeValues=vals,
            )
        except Exception:
            log.exception("schedule rollback failed for %s", tid)
        raise Err(502, "Could not extend trip schedules; the original ETA was restored")
    return resp(200, {"etaIso": iso(new_eta), "contactAlertIso": iso(new_alert), "extendedMinutes": new_extended})


def mark_reached(tid):
    item = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
    if not item:
        raise Err(404, "Trip not found")
    if item["status"] == "active":
        try:
            table().update_item(
                Key={"tripId": tid}, UpdateExpression="SET #s = :r, reachedAt = :t",
                ConditionExpression="#s = :a",
                ExpressionAttributeNames={"#s": "status"},
                ExpressionAttributeValues={":r": "reached", ":t": int(time.time()), ":a": "active"},
            )
            item["status"] = "reached"
        except ClientError as e:
            if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
                raise
            item = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item") or item
    try:
        for kind in ("traveller", "contact"):
            delete_schedule(f"{tid}-{kind}")
    except Exception:
        log.exception("schedule cleanup failed for %s (status check still blocks emails)", tid)
    return item


def send_arrival_email(tid, item):
    if not item.get("notifyContactOnArrival"):
        return
    try:
        table().update_item(
            Key={"tripId": tid},
            UpdateExpression="SET arrivalSentAt=:t",
            ConditionExpression="#s = :r AND attribute_not_exists(arrivalSentAt)",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":t": int(time.time()), ":r": "reached"},
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return
        raise
    try:
        lang = item.get("lang", "en")
        arrival_time = datetime.now(IST).strftime("%H:%M")
        if lang == "te":
            subject = "Pahunch Gaye? - చేరుకున్నట్లు నిర్ధారణ"
            body = f"{item['name']} {item['destination']} చేరుకున్నారు. సమయం {arrival_time} IST."
        elif lang == "hi":
            subject = "Pahunch Gaye? - पहुंचने की पुष्टि"
            body = f"{item['name']} {item['destination']} पहुंच गए। समय {arrival_time} IST।"
        else:
            subject = "Pahunch Gaye? Arrival confirmed"
            body = f"{item['name']} reached {item['destination']} at {arrival_time} IST."
        ses_client().send_email(
            Source=SENDER,
            Destination={"ToAddresses": [item["contactEmail"]]},
            Message={
                "Subject": {"Data": subject, "Charset": "UTF-8"},
                "Body": {"Text": {"Data": body, "Charset": "UTF-8"}},
            },
        )
    except Exception:
        table().update_item(Key={"tripId": tid}, UpdateExpression="REMOVE arrivalSentAt")
        raise


def reached(tid):
    item = mark_reached(tid)
    send_arrival_email(tid, item)
    return resp(200, {"status": "reached"})


def cancel(tid):
    item = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
    if not item:
        raise Err(404, "Trip not found")
    if item.get("status") == "cancelled":
        return resp(200, {"status": "cancelled"})
    if item.get("status") != "active":
        raise Err(409, "Trip is no longer active")
    now = int(time.time())
    try:
        table().update_item(
            Key={"tripId": tid},
            UpdateExpression="SET #s=:cancelled, cancelledAt=:now",
            ConditionExpression="#s=:active",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":cancelled": "cancelled", ":now": now, ":active": "active"},
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise Err(409, "Trip is no longer active")
        raise
    for kind in ("traveller", "contact"):
        try:
            delete_schedule(f"{tid}-{kind}")
        except Exception:
            log.exception("schedule cleanup failed during cancellation for %s", tid)
    return resp(200, {"status": "cancelled"})


def contact_get(token):
    mapping = contact_mapping(token)
    if not mapping:
        raise Err(404, "Contact page not found")
    item = table().get_item(Key={"tripId": mapping["realTripId"]}, ConsistentRead=True).get("Item")
    if not item:
        raise Err(404, "Contact page not found")
    place = item.get("lastPlaceName")
    if not place and "lastLat" in item:
        place = f"{item['lastLat']}, {item['lastLon']}"
    return resp(200, {
        "name": item["name"],
        "destination": item["destination"],
        "etaIso": iso(int(item["etaEpoch"])),
        "status": item["status"],
        "checkInStatus": item.get("checkInStatus"),
        "checkInAt": iso(int(item["checkInAt"])) if "checkInAt" in item else None,
        "lastPlaceName": place,
        "lastLat": float(item["lastLat"]) if "lastLat" in item else None,
        "lastLon": float(item["lastLon"]) if "lastLon" in item else None,
        "lastLocationAt": iso(int(item["lastLocationAt"])) if "lastLocationAt" in item else None,
    })


def contact_confirm(token):
    mapping = contact_mapping(token)
    if not mapping:
        raise Err(404, "Contact page not found")
    tid = mapping["realTripId"]
    item = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
    if not item:
        raise Err(404, "Contact page not found")
    if item.get("status") != "reached":
        item = mark_reached(tid)
        send_arrival_email(tid, item)
    return resp(200, {"status": "reached"})


def check_in(tid, b):
    response = b.get("response")
    allowed = ("safe", "break", "difficulties", "assistance")
    if response not in allowed:
        raise Err(400, "response must be safe, break, difficulties, or assistance")
    item = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
    if not item:
        raise Err(404, "Trip not found")
    if item.get("status") != "active":
        raise Err(409, "Trip is no longer active")
    now = int(time.time())
    event = {"type": "check-in", "response": response, "at": now}
    try:
        table().update_item(
            Key={"tripId": tid},
            UpdateExpression="SET checkInStatus=:status, checkInAt=:at, safetyEvents=list_append(if_not_exists(safetyEvents, :empty), :event)",
            ConditionExpression="#s = :active",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":status": response, ":at": now, ":active": "active", ":empty": [], ":event": [event]},
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise Err(409, "Trip is no longer active")
        raise
    return resp(200, {"status": "recorded", "response": response})


def sos(tid, b):
    reason = b.get("reason")
    if reason not in ("panic", "no_response"):
        raise Err(400, "reason must be panic or no_response")
    item = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
    if not item:
        raise Err(404, "Trip not found")
    now = int(time.time())
    try:
        table().update_item(
            Key={"tripId": tid},
            UpdateExpression="SET sosSentAt=:t",
            ConditionExpression="#s = :a AND attribute_not_exists(sosSentAt)",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":t": now, ":a": "active"},
        )
    except ClientError as e:
        if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise
        current = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
        if not current:
            raise Err(404, "Trip not found")
        if current.get("status") != "active":
            raise Err(409, "Trip is no longer active")
        if current.get("sosSentAt") is not None:
            return resp(200, {"sent": False, "message": "An emergency alert was already sent"})
        raise Err(409, "Trip is no longer active")

    lang = item.get("lang", "en")
    words = SOS_EMAIL.get(lang, SOS_EMAIL["en"])
    if "lastLat" in item:
        try:
            place = reverse_geocode(float(item["lastLat"]), float(item["lastLon"]))
        except Exception:
            place = None
        location_name = place or f"{item['lastLat']}, {item['lastLon']}"
        location_details = (
            f"{words['near'].format(place=location_name)}\n"
            f"{words['map'].format(url=map_url(item))}\n"
            f"{words['last_update'].format(time=iso(int(item['lastLocationAt'])) if 'lastLocationAt' in item else 'Unknown')}"
        )
    else:
        location_details = words["no_location"]
    reason_text = words[reason]
    contact_url = f"{os.environ.get('APP_URL', '').rstrip('/')}/c/{item['contactToken']}?lang={lang}" if item.get("contactToken") else ""
    contact_link = words["contact"].format(url=contact_url) if contact_url else ""
    body = "\n\n".join([reason_text, words["trip"].format(name=item["name"], destination=item["destination"]),
                        location_details, contact_link, words["call"]])
    try:
        ses_client().send_email(
            Source=SENDER,
            Destination={"ToAddresses": [item["contactEmail"]]},
            Message={
                "Subject": {"Data": words["subject"].format(name=item["name"]), "Charset": "UTF-8"},
                "Body": {"Text": {"Data": body, "Charset": "UTF-8"}},
            },
        )
    except Exception:
        try:
            table().update_item(
                Key={"tripId": tid}, UpdateExpression="REMOVE sosSentAt",
                ConditionExpression="sosSentAt=:t",
                ExpressionAttributeValues={":t": now},
            )
        except Exception:
            log.exception("could not release SOS claim for %s", tid)
        raise
    return resp(200, {"sent": True})


def get_trip(tid):
    item = table().get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
    if not item:
        raise Err(404, "Trip not found")
    trail = [[float(p[0]), float(p[1]), int(p[2])] for p in item.get("trail", [])]
    return resp(200, {
        "tripId": item["tripId"],
        "status": item["status"],
        "name": item["name"],
        "destination": item["destination"],
        "etaIso": iso(int(item["etaEpoch"])),
        "contactAlertIso": iso(int(item["contactAlertEpoch"])),
        "lat": float(item["lastLat"]) if "lastLat" in item else None,
        "lon": float(item["lastLon"]) if "lastLon" in item else None, "destLat": float(item["destLat"]) if "destLat" in item else None, "destLon": float(item["destLon"]) if "destLon" in item else None,
        "lastLocationAt": iso(int(item["lastLocationAt"])) if "lastLocationAt" in item else None,
        "lang": item.get("lang", "en"),
        "trail": trail,
        "checkInStatus": item.get("checkInStatus"),
        "checkInAt": iso(int(item["checkInAt"])) if "checkInAt" in item else None,
        "safetyEvents": item.get("safetyEvents", [])[-20:],
    })


def handler(event, ctx):
    try:
        raw = event.get("body") or "{}"
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw).decode()
        if len(raw) > 4096:
            raise Err(413, "Request too large")
        try:
            b = json.loads(raw)
        except ValueError:
            raise Err(400, "Body must be JSON")
        if not isinstance(b, dict):
            raise Err(400, "Body must be a JSON object")
        route = event["routeKey"]
        if route == "POST /trips":
            return create(b)
        if route in ("GET /contact/{token}", "POST /contact/{token}/confirm"):
            token = (event.get("pathParameters") or {}).get("token", "")
            if not valid_contact_token(token):
                raise Err(404, "Contact page not found")
            return contact_get(token) if route == "GET /contact/{token}" else contact_confirm(token)
        tid = (event.get("pathParameters") or {}).get("id", "")
        try:
            if str(uuid.UUID(tid, version=4)) != tid:
                raise ValueError
        except ValueError:
            raise Err(404, "Trip not found")
        if route == "GET /trips/{id}": return get_trip(tid)
        if route.endswith("/sos"):
            return sos(tid, b)
        if route.endswith("/check-in"):
            return check_in(tid, b)
        if route.endswith("/location"):
            return location(tid, b)
        if route.endswith("/extend"):
            return extend(tid, b)
        if route.endswith("/reached"):
            return reached(tid)
        if route.endswith("/cancel"):
            return cancel(tid)
        raise Err(404, "Not found")
    except Err as e:
        return resp(e.code, {"error": e.msg})
    except Exception:
        log.exception("unhandled")
        return resp(500, {"error": "Something went wrong. Try again."})
