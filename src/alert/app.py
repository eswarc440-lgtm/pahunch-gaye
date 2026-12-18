import logging, os
from datetime import datetime, timedelta, timezone

import boto3
from botocore.exceptions import ClientError

log = logging.getLogger()
log.setLevel(logging.INFO)
table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
ses = boto3.client("ses")
SENDER, APP_URL = os.environ["SENDER_EMAIL"], os.environ.get("APP_URL", "")
IST = timezone(timedelta(hours=5, minutes=30))


def fmt(ts):
    return datetime.fromtimestamp(int(ts), IST).strftime("%d %b %Y, %I:%M:%S %p IST")


def send(to, subject, body):
    ses.send_email(Source=SENDER, Destination={"ToAddresses": [to]},
                   Message={"Subject": {"Data": subject, "Charset": "UTF-8"},
                            "Body": {"Text": {"Data": body, "Charset": "UTF-8"}}})


def handler(event, ctx):
    tid, kind = event["tripId"], event["kind"]
    if kind not in ("traveller", "contact"):
        raise ValueError("bad kind")
    key = {"tripId": tid}
    item = table.get_item(Key=key, ConsistentRead=True).get("Item")
    if not item or item["status"] != "active":
        log.info("skip %s %s: not active", tid, kind)
        return {"sent": False}
    flag = f"{kind}SentAt"
    names = {"#s": "status", "#f": flag}
    try:  # claim the send so retries never double-email
        table.update_item(Key=key, UpdateExpression="SET #f = :n",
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
            link = f"\nOpen {APP_URL} and tap Reached." if APP_URL.startswith("http") else "\nOpen the app and tap Reached."
            send(item["travellerEmail"], "Pahunch Gaye? Have you arrived?",
                 f"Hi {name},\n\nYou expected to reach {dest} by {eta}.{link}\n\n"
                 f"If you don't check in, your contact will be alerted at {fmt(item['contactAlertEpoch'])}.\n\n"
                 "You got this email because someone entered this address in Pahunch Gaye? If that wasn't you, ignore it.")
        else:
            if "lastLat" in item:
                where = (f"Last known location: https://www.google.com/maps?q={item['lastLat']},{item['lastLon']}\n"
                         f"Location shared at: {fmt(item['lastLocationAt'])}")
            else:
                where = "No location was shared."
            send(item["contactEmail"], f"Safety alert: {name} has not checked in",
                 f"{name} said they would reach {dest} by {eta} and has not confirmed arrival.\n\n{where}\n\n"
                 f"Please try to call {name}. If you cannot reach them and are worried, contact local emergency services.\n\n"
                 "You were named as a trusted contact in Pahunch Gaye?, a travel check-in app.")
    except Exception:
        table.update_item(Key=key, UpdateExpression="REMOVE #f", ExpressionAttributeNames={"#f": flag})
        raise
    return {"sent": True}
