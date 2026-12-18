# Pahunch Gaye? — travel check-in for winter fog

React + Vite frontend · AWS SAM backend (Python 3.12, HTTP API, Lambda, DynamoDB, EventBridge Scheduler, SES) · `ap-south-1`.

```
template.yaml        infrastructure (API, 2 Lambdas, table, schedule group, IAM)
src/api/app.py       POST /trips, /trips/{id}/location, /trips/{id}/reached
src/alert/app.py     fired by Scheduler; checks trip status, then sends the email
frontend/            React app
```

## 0. Prerequisites
AWS CLI + SAM CLI configured, Python 3.12, Node 18+. In **SES (ap-south-1)** verify the sender address. While SES is in sandbox, also verify every traveller and contact address you test with (or request production access).

## 1. Backend
```bash
sam validate --lint
sam build
sam deploy --guided --region ap-south-1 \
  --parameter-overrides SenderEmail=you@example.com AllowedOrigins=http://localhost:5173 EnableDemo=true
```
Note the `ApiUrl` output (`export API=<ApiUrl>`).

### Test the backend (before any frontend)
1. **Validation** — bad input returns 400:
   `curl -s -XPOST $API/trips -H 'content-type: application/json' -d '{"name":"A"}'`
2. **Create a demo trip** (no location → weather "unavailable", +25%):
   ```bash
   curl -s -XPOST $API/trips -H 'content-type: application/json' -d '{
    "name":"Asha","travellerEmail":"you@example.com","contactEmail":"friend@example.com",
    "destination":"Hyderabad","travelMinutes":2,"demo":true,"lat":16.5062,"lon":80.6480}'
   ```
   Expect `201` with `tripId`, `etaIso` (≥60 s away), `contactAlertIso` (ETA+60 s), `weather`.
   Set `export T=<tripId>`.
3. **Schedules exist**: `aws scheduler list-schedules --group-name <stack>-ScheduleGroup-… --region ap-south-1`
   (two entries; they delete themselves after firing). **DynamoDB**: `aws dynamodb get-item --table-name <Table> --key '{"tripId":{"S":"'$T'"}}'` (check `ttl`).
4. **Location**: `curl -s -XPOST $API/trips/$T/location -H 'content-type: application/json' -d '{"lat":16.51,"lon":80.65}'` → weather + time.
5. **Alert path**: wait for ETA → traveller email; ~60 s later → contact email with name, destination, ETA, map link, location time.
6. **Reached cancels**: create another demo trip, call `curl -s -XPOST $API/trips/$T2/reached`, confirm schedules are gone and no email arrives. Calling it twice is safe; location after reached returns 409.
7. **Fog rules**: to see 50%/25% you need real fog; check Lambda logs/response `weather.visibilityM` for a foggy location (e.g. north India in winter), or lower the thresholds temporarily.
8. **Throttle**: run step 1 in a loop of ~15 calls; extras return 429.
9. **Logs**: `sam logs -n ApiFunction --tail`, `sam logs -n AlertFunction --tail`.

## 2. Frontend
```bash
cd frontend
cp .env.example .env     # set VITE_API_URL to ApiUrl
npm install && npm run dev
```
Open http://localhost:5173 (use your phone on the same network only over HTTPS or localhost — browsers require HTTPS for geolocation).

### Test the frontend
- Submit with an empty field → browser validation. Tick **Demo mode**, tick location sharing, allow the prompt → countdown starts; "Last location sent" updates every 15 s in demo mode (15 min normally).
- Deny location (or leave unticked) → trip still starts, weather says unavailable, +25%.
- Let the ETA pass → emails arrive as in the backend test. Tap **Pahunch gaye ✓** → pending alerts cancelled, form returns.
- Reload mid-trip → the trip resumes (stored in `localStorage`).

## 3. Go live
```bash
npm run build           # upload frontend/dist to S3+CloudFront, Amplify, Netlify, etc. (HTTPS required)
sam deploy --parameter-overrides SenderEmail=you@example.com AllowedOrigins=https://your-app.example EnableDemo=false
```
The first origin in `AllowedOrigins` is used as the app link in emails. Remove everything: `sam delete`.

## Design notes and limits
- **Trip ID = capability.** No login; a random UUIDv4 is the only secret. Anyone with it can ping or finish the trip.
- **Double protection:** *Reached* marks the trip done first, then deletes schedules; the alert Lambda re-checks status and claims each send with a conditional write, so retries never double-send.
- **Weather** uses the minimum hourly visibility near your start location across the trip window (Open-Meteo, free for non-commercial use). A refresh updates the display; it does not change the ETA or schedules.
- **The page must stay open** to send updates (a wake lock is requested). Browsers may pause background tabs.
- **Abuse risk:** anyone can enter any email address. Throttling limits it, but for public use add email confirmation first.
- Times in emails are shown in IST. No secrets in code; the only config is stack parameters.
