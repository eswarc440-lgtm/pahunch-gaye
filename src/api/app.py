import base64, json, logging, math, os, re, time, uuid
from datetime import datetime, timezone
from decimal import Decimal
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import boto3
from botocore.exceptions import ClientError

log = logging.getLogger()
log.setLevel(logging.INFO)
ddb = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
sch = boto3.client("scheduler")
GROUP, ALERT_ARN, ROLE_ARN = os.environ["GROUP_NAME"], os.environ["ALERT_ARN"], os.environ["SCHEDULER_ROLE_ARN"]
DEMO = os.environ.get("ENABLE_DEMO") == "true"
EMAIL = re.compile(r"^[^@\s<>,;]{1,64}@[^@\s<>,;]{1,200}\.[^@\s<>,;]{2,}$")
CTRL = re.compile(r"[\x00-\x1f\x7f<>]")


class Err(Exception):
    def __init__(self, code, msg):
        self.code, self.msg = code, msg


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


def weather(loc, start, end):
    """Min visibility (m) over the trip window from Open-Meteo. Never raises."""
    if not loc:
        return {"ok": False, "visibilityM": None, "pct": 25, "message": "Weather unavailable (no location shared)."}
    try:
        q = urlencode({"latitude": loc[0], "longitude": loc[1], "hourly": "visibility",
                       "forecast_days": 3, "timezone": "UTC", "timeformat": "unixtime"})
        req = Request("https://open-meteo.com?" + q, headers={"User-Agent": "pahunch-gaye/1.0"})
        with urlopen(req, timeout=4) as r:
            h = json.load(r)["hourly"]
        lo = start - start % 3600
        vals = [v for t, v in zip(h["time"], h["visibility"]) if v is not None and lo <= t <= end]
        if not vals:
            raise ValueError("no visibility data in window")
        m = int(min(vals))
    except Exception as e:
        log.warning("weather failed: %s", e)
        return {"ok": False, "visibilityM": None, "pct": 25, "message": "Weather check failed."}
    pct = 50 if m < 200 else 25 if m < 1000 else 0
    return {"ok": True, "visibilityM": m, "pct": pct, "message": f"Visibility {m} m."}


def delete_schedule(name):
    try:
        sch.delete_schedule(Name=name, GroupName=GROUP)
    except ClientError as e:
        if e.response["Error"]["Code"] != "ResourceNotFoundException":
            raise


def create(b):
    name, te, ce, dest = text(b, "name", 80), email(b, "travellerEmail"), email(b, "contactEmail"), text(b, "destination", 120)
    mins = b.get("travelMinutes")
    if type(mins) is not int or not 1 <= mins <= 1440:
        raise Err(400, "travelMinutes must be a whole number from 1 to 1440")
    demo = b.get("demo") is True
    if demo and not DEMO:
        raise Err(400, "Demo mode is disabled")
    loc = loc_of(b)
    now = int(time.time())
    w = weather(loc, now, now + mins * 60)
    w["message"] += f" Added {w['pct']}% extra time." if w["pct"] else " No extra time added."
    adj = math.ceil(mins * (100 + w["pct"]) / 100)
    secs = max(60, adj) if demo else adj * 60  # demo: 1 minute = 1 second, min 60 s
    eta, alert = now + secs, now + secs + (60 if demo else 600)
    tid = str(uuid.uuid4())
    item = {"tripId": tid, "status": "active", "name": name, "travellerEmail": te, "contactEmail": ce,
            "destination": dest, "etaEpoch": eta, "contactAlertEpoch": alert, "createdAt": now,
            "ttl": now + 7 * 86400, "destLat": Decimal(str(round(float(b["destLat"]), 5))) if b.get("destLat") is not None else None, "destLon": Decimal(str(round(float(b["destLon"]), 5))) if b.get("destLon") is not None else None}
    item = {k: v for k, v in item.items() if v is not None}
    if loc:
        item.update(lastLat=Decimal(str(loc[0])), lastLon=Decimal(str(loc[1])), lastLocationAt=now, trail=[[Decimal(str(loc[0])), Decimal(str(loc[1])), now]])
    ddb.put_item(Item=item, ConditionExpression="attribute_not_exists(tripId)")
    made = []
    try:
        for kind, when in (("traveller", eta), ("contact", alert)):
            n = f"{tid}-{kind}"
            sch.create_schedule(
                Name=n, GroupName=GROUP, ScheduleExpression=f"at({iso(when)[:-1]})",
                ScheduleExpressionTimezone="UTC", FlexibleTimeWindow={"Mode": "OFF"},
                ActionAfterCompletion="DELETE",
                Target={"Arn": ALERT_ARN, "RoleArn": ROLE_ARN, "Input": json.dumps({"tripId": tid, "kind": kind}),
                        "RetryPolicy": {"MaximumRetryAttempts": 3, "MaximumEventAgeInSeconds": 3600}})
            made.append(n)
    except Exception:
        for n in made:
            delete_schedule(n)
        ddb.delete_item(Key={"tripId": tid})
        raise
    return resp(201, {"tripId": tid, "etaIso": iso(eta), "contactAlertIso": iso(alert), "demo": demo,
                      "adjustedMinutes": adj, "weather": w, "lastLocationAt": iso(now) if loc else None})


def location(tid, b):
    loc = loc_of(b)
    if not loc:
        raise Err(400, "lat and lon are required")
    now = int(time.time())
    try:
        it = ddb.update_item(
            Key={"tripId": tid}, UpdateExpression="SET lastLat=:a, lastLon=:o, lastLocationAt=:t, trail = list_append(if_not_exists(trail, :empty), :pt)",
            ConditionExpression="attribute_exists(tripId) AND #s = :act", ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":a": Decimal(str(loc[0])), ":o": Decimal(str(loc[1])), ":t": now, ":act": "active", ":empty": [], ":pt": [[Decimal(str(loc[0])), Decimal(str(loc[1])), now]]},
            ReturnValues="ALL_NEW")["Attributes"]
    except ClientError as e:
        if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise
        if "Item" not in ddb.get_item(Key={"tripId": tid}, ConsistentRead=True):
            raise Err(404, "Trip not found")
        raise Err(409, "Trip is no longer active")
    w = weather(loc, now, max(now + 3600, int(it["etaEpoch"])))
    return resp(200, {"weather": w, "lastLocationAt": iso(now)})


def reached(tid):
    item = ddb.get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
    if not item:
        raise Err(404, "Trip not found")
    if item["status"] == "active":  # mark first: the alert Lambda also checks status
        ddb.update_item(Key={"tripId": tid}, UpdateExpression="SET #s = :r, reachedAt = :t",
                        ExpressionAttributeNames={"#s": "status"},
                        ExpressionAttributeValues={":r": "reached", ":t": int(time.time())})
    try:
        for kind in ("traveller", "contact"):
            delete_schedule(f"{tid}-{kind}")
    except Exception:
        log.exception("schedule cleanup failed for %s (status check still blocks emails)", tid)
    return resp(200, {"status": "reached"})


def get_trip(tid):
    item = ddb.get_item(Key={"tripId": tid}, ConsistentRead=True).get("Item")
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
        "trail": trail,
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
        tid = (event.get("pathParameters") or {}).get("id", "")
        try:
            if str(uuid.UUID(tid, version=4)) != tid:
                raise ValueError
        except ValueError:
            raise Err(404, "Trip not found")
        if route == "GET /trips/{id}": return get_trip(tid)
        if route.endswith("/location"):
            return location(tid, b)
        if route.endswith("/reached"):
            return reached(tid)
        raise Err(404, "Not found")
    except Err as e:
        return resp(e.code, {"error": e.msg})
    except Exception:
        log.exception("unhandled")
        return resp(500, {"error": "Something went wrong. Try again."})
