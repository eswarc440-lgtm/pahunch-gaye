# Pahunch Gaye? - travel check-in for winter fog

React + Vite frontend; AWS SAM backend (Python 3.12, HTTP API, Lambda, DynamoDB, EventBridge Scheduler, SES); `ap-south-1`.

```
template.yaml        infrastructure (API, 2 Lambdas, table, schedule group, IAM)
src/api/app.py       POST /trips, /trips/{id}/location, /trips/{id}/reached, /trips/{id}/extend, /trips/{id}/sos; GET /contact/{token}
                     POST /contact/{token}/confirm; GET /trips/{id}
src/alert/app.py     fired by Scheduler; checks trip status, then sends the email
frontend/            React app
```

## Frontend routes

- `/` - premium landing page with features and a four-step journey timeline.
- `/start-journey` - three-step traveller, journey, and safety setup wizard.
- `/start-journey?demo=1` - setup wizard with demonstration mode preselected.
- `/journey/<tripId>` - live traveller dashboard on the device that started the trip.
- `/c/<contactToken>` - read-only contact page.
- `/dashboard` - local overview, active journey, and saved device journey history.

## Public deployment

- Frontend: https://d2vf9m38eix6r7.cloudfront.net
- API: https://fnnxrgd3ph.execute-api.ap-southeast-2.amazonaws.com
- AWS region: `ap-southeast-2`
- Existing CloudFormation stack: `pahunch-gaye`
- Existing DynamoDB table: `pahunch-gaye-Table-TN8DQFYUXCU0`
- Existing SES sender: `eswarc440@gmail.com`
- GitHub: `eswarc440-lgtm/pahunch-gaye`, branch `main`

The frontend is hosted in the existing private S3 bucket and delivered through the existing CloudFront distribution. CloudFront has SPA fallback responses for `/journey/<tripId>`, `/start-journey`, and `/dashboard`. The API uses HTTP API with CORS restricted to the CloudFront and configured frontend origins.

No Amplify application or new paid AWS resource was created. The existing stack was updated to add check-in and cancellation routes. No AWS Budget was found; create one before production use if cost alerts are required.
- `/dashboard` - local overview, active journey, and saved device journey history.

## Adaptive journey safety

The live dashboard uses a transparent weighted score with visibility, precipitation, wind, GPS freshness/accuracy, ETA delay, route deviation when available, stationary duration, and traveller check-in responses. Missing data is shown with a confidence value and is not treated as dangerous. An automatic check-in is requested only when the score is at least 40 and at least two signals contribute.

- Normal: 0-24
- Caution: 25-49
- High Attention: 50-100
- Overdue, Arrived, and Cancelled are lifecycle statuses.

The dashboard records up to 20 safety-status transitions at `POST /trips/<tripId>/safety-event`, including the individual signal contributions, reasons, timestamp, recommendation, confidence, and unavailable data. Traveller responses are recorded at `POST /trips/<tripId>/check-in`. Check-in reminders and guardian escalation run through EventBridge Scheduler and SES. Configure `CheckInReminderSeconds` and `CheckInEscalationSeconds` SAM parameters (defaults: 300 and 900 seconds). A safe response cancels only those check-in schedules, not the journey's ETA/overdue schedules. Non-response is not proof of an emergency.

Demo controls change only local simulated state and never send real emails or mix simulated events into a real trip. The safety score is a prototype, not a validated accident prediction system. Browser GPS may stop when the page closes or the device sleeps.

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
1. **Validation** - bad input returns 400:
   `curl -s -XPOST $API/trips -H 'content-type: application/json' -d '{"name":"A"}'`
2. **Create a demo trip** (no location means weather is unavailable and adds 25%):
   ```bash
   curl -s -XPOST $API/trips -H 'content-type: application/json' -d '{
    "name":"Asha","travellerEmail":"you@example.com","contactEmail":"friend@example.com",
    "destination":"Hyderabad","travelMinutes":2,"demo":true,"lat":16.5062,"lon":80.6480}'
   ```
   Expect `201` with `tripId`, `etaIso` (at least 60 s away), `contactAlertIso` (ETA+60 s), `weather`.
   Set `export T=<tripId>`.
3. **Schedules exist**: `aws scheduler list-schedules --group-name <stack>-ScheduleGroup --region ap-south-1`
   (two entries; they delete themselves after firing). **DynamoDB**: `aws dynamodb get-item --table-name <Table> --key '{"tripId":{"S":"'$T'"}}'` (check `ttl`).
4. **Location**: `curl -s -XPOST $API/trips/$T/location -H 'content-type: application/json' -d '{"lat":16.51,"lon":80.65}'` returns weather and time.
5. **Alert path**: wait for ETA for the traveller email; about 60 s later the contact email arrives with name, destination, ETA, map link, and location time.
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
Open http://localhost:5173 (use your phone on the same network only over HTTPS or localhost; browsers require HTTPS for geolocation).

### Test the frontend
- Submit with an empty field for browser validation. Tick **Demo mode** and location sharing, then allow the prompt. The countdown starts; location sends every 10 s in demo mode (5 min normally, or after moving over 500 m).
- Deny location (or leave it unticked); the trip still starts and the server applies the no-location 25% time.
- Let the ETA pass for the emails described above. Tap **Pahunch gaye** to cancel pending alerts and return to the form.
- Reload mid-trip; it resumes from `localStorage`.

### Test trip extension (Phase 1)
1. Create a demo trip using the backend test above and open it in the frontend.
2. Tap **+15 min** in **Stopped for fog? Pulled over?**. The ETA and countdown move later; the card confirms the earliest contact alert time.
3. Check DynamoDB `etaEpoch`, `contactAlertEpoch`, and `extendedMinutes`; verify two replacement schedules exist and retain their auto-delete behavior.
4. Repeat extensions until the accumulated amount would exceed 240 minutes. The API returns 409; no schedule or ETA changes.
5. POST `{"minutes":4}`, `{"minutes":121}`, or a non-integer value to `/trips/$T/extend`; each returns 400. Extend after marking a trip reached; it returns 409.
6. To test a scheduler failure, temporarily deny `scheduler:CreateSchedule` in a test role. Extension returns 502 and restores the previous ETA, alert time, and schedules.

```bash
curl -s -X POST "$API/trips/$T/extend" -H 'content-type: application/json' -d '{"minutes":15}'
```

### Test fog intelligence (Phase 2)
1. On the trip form, allow location sharing and tap **Check fog before I leave**. Verify the 12-hour visibility strip and fog estimate; deny GPS or take the browser offline and confirm a readable error.
2. With known start and destination coordinates, compare the response `weather.visibilityM` with Open-Meteo forecasts at the start, route midpoint, and destination; the worst value drives the safety-time rule.
3. If visibility is below 200 m, confirm the dense-fog safety card lists low beam/fog lights, a large gap, no high beam, and pulling over when the road edge is not visible.
4. To test a mid-trip change without waiting for weather, temporarily lower the `weather()` fog band thresholds in `src/api/app.py`, deploy a test stack, then send a location update. Confirm one prompt for that worse band; dismiss it and send another location update to verify it does not reappear.
5. Accept the fog prompt and confirm it uses the extension route, updates the countdown, and displays the contact alert time.

### Test contact alerts (Phase 3)
1. Create a demo trip with `"notifyContactOnArrival":true`; inspect the trip item for a random `contactToken` and a `contact#<token>` mapping item with the same TTL.
2. With a location, wait for the contact schedule. Check the email begins with `Near ...`, then distance when destination coordinates exist, the Google Maps URL, and the last update time. The page link must be `/c/<token>` and must not contain the trip UUID.
3. Open `https://<frontend-origin>/c/<token>` without signing in. Check only trip name, destination, ETA/status, last location/time, and map are shown. Keep it open for 30 seconds and verify it refreshes.
4. Use the page's **I have reached them** button. Confirm status becomes reached, both schedules are deleted, and the token URL never reveals the trip UUID. Unknown or malformed tokens return 404.
5. Create a trip without the arrival checkbox, tap **Pahunch gaye**, and confirm no arrival email. Repeat with the checkbox enabled; the contact receives one short arrival confirmation.
6. To test a stale location alert, set `lastLocationAt` to more than 20 minutes ago in a disposable trip and invoke the contact alert schedule. The email should include the poor-coverage line. If reverse geocoding fails, coordinates are shown without a geocoding error message.

```bash
curl -s "$API/contact/$TOKEN"
curl -s -X POST "$API/contact/$TOKEN/confirm" -H 'content-type: application/json' -d '{}'
```

### Test emergency features (Phase 4)
1. Create a demo trip with a contact email and location. Tap **Emergency**, then **Confirm and send SOS**. Confirm the contact receives a plain-language email with location/time and the schedule entries remain.
2. Call POST `/trips/$T/sos` again with `{"reason":"panic"}`. It returns `sent:false` and no second email is sent. A reason other than `panic` or `no_response` returns 400.
3. Keep a demo trip open and stationary in Sensors. After 10 seconds, the **Are you okay?** modal appears. Tap **I am okay** and confirm the modal does not recur immediately; re-trigger it, then do not respond for 5 seconds and confirm one `no_response` email arrives.
4. Repeat the modal test and tap **I need help**; confirm an urgent email arrives. Move the simulated location more than 30 m during the timer and verify the timer resets.
5. On a non-demo trip, the corresponding idle and response periods are 10 minutes and 5 minutes. This feature only runs while the trip page is open.

```bash
curl -s -X POST "$API/trips/$T/sos" -H 'content-type: application/json' -d '{"reason":"panic"}'
```

### Test language and install (Phase 5)
1. Select English, Telugu, and Hindi on the form. Reload and verify the chosen language remains selected; submit a trip and inspect its DynamoDB `lang` value.
2. Trigger the traveller and contact schedules for each language. Check subjects and email body are in the selected language. Use the optional contact name and email, reload, and confirm they prefill; use **Forget saved details** and verify local values are removed.
3. Check language data is never accepted outside `en`, `te`, or `hi` by posting `"lang":"fr"` to `/trips` (expect 400).
4. On HTTPS or localhost, open the browser install prompt and install the app. Verify the manifest icons and app name. Load the app once, then go offline and confirm the cached app shell opens while trip/contact API requests are not served from cache.
5. Run the backend unit tests without AWS credentials: `python -m unittest discover -s tests -v`.
6. Telugu and Hindi text is intentionally short and should be reviewed by native speakers before production use.

## 3. Go live
```bash
npm run build           # upload frontend/dist to S3+CloudFront, Amplify, Netlify, etc. (HTTPS required)
sam deploy --parameter-overrides SenderEmail=you@example.com AllowedOrigins=https://your-app.example EnableDemo=false
```
The first origin in `AllowedOrigins` is used as the app link in emails. Remove everything: `sam delete`.

## Design notes and limits
- **Trip ID = traveller capability.** No login; the traveller's device holds the random UUIDv4. Contacts use a separate random token that cannot ping or finish a trip.
- **Double protection:** *Reached* marks the trip done first, then deletes schedules; the alert Lambda re-checks status and claims each send with a conditional write, so retries never double-send.
- **Weather** uses the minimum hourly visibility at the start, route midpoint, and destination when their coordinates are known (Open-Meteo). Fog conditions affect added travel time and can trigger a one-time-per-band extension prompt.
- **The page must stay open** to send updates (a wake lock is requested). Browsers may pause background tabs.
- **Abuse risk:** anyone can enter any email address. Throttling limits it, but for public use add email confirmation first.
- Times in emails are shown in IST. No secrets in code; the only config is stack parameters.
