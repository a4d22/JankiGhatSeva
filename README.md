# Janki Ghat Seva (जानकी घाट सेवा)

Mobile-first booking app for cremation slots and Antyeshti services at Sultanganj Ghat, Bihar.
An initiative by Janki Niwas.

- **Public booking (`/`)**: 3 steps. Schedule (date, 2-hour window, package, add-ons) → verify mobile by OTP and enter deceased details → instant confirmation with a `JGS-YYYY-XXXX` booking ID. No online payment: the coordinator collects the advance on call.
- **Coordinator dashboard (`/admin`)**: password-protected. Filter by today / tomorrow / all / date, search by booking ID or phone, one-tap call, advance-paid and notes, and status buttons.
- **Bilingual UI**: Hindi and English, switched with the toggle in the top right. Default is Hindi.
- **Stack**: Next.js 16 (App Router), TypeScript, Tailwind CSS v4, AWS SDK v3 (DynamoDB), jose (signed tokens), lucide-react.

---

## 1. Run locally (no AWS or SMS needed)

```bash
npm install
cp .env.example .env.local   # Windows: copy .env.example .env.local
```

In `.env.local` set:

```env
OTP_MOCK_MODE=true     # accepts OTP 123456, no SMS sent
USE_LOCAL_DB=true      # bookings go to .local-bookings.json (no AWS)
SESSION_SECRET=...     # 32+ random characters
ADMIN_PASSWORD=...     # password for /admin
```

Then:

```bash
npm run dev
```

- Booking flow: http://localhost:3000
- Coordinator dashboard: http://localhost:3000/admin

`USE_LOCAL_DB` is optional. If it is unset, the local store is used whenever no AWS credentials are configured. `.local-bookings.json` is git-ignored.

---

## 2. AWS setup (Mumbai, `ap-south-1`)

The scripts create everything in `ap-south-1` and pass `--region` on every AWS CLI call. They do **not** change your global CLI default region.

```powershell
# Windows
powershell -ExecutionPolicy Bypass -File scripts\setup-aws.ps1
```

```bash
# macOS / Linux
bash scripts/setup-aws.sh
```

The scripts are idempotent, so they are safe to re-run. They:

1. Verify CLI access with `aws sts get-caller-identity`.
2. Create the DynamoDB table `JankiGhatBookings` (partition key `bookingId`, `PAY_PER_REQUEST`) with the GSI `ArrivalDateIndex` (`arrivalDate` HASH + `arrivalSlot` RANGE, projection `ALL`), and wait until it is active.
3. Create the least-privilege IAM user `janki-ghat-seva-app-user`. Its inline policy allows only `PutItem`, `GetItem`, `UpdateItem`, `Query` and `Scan` on the table and its indexes. It also creates one access key.
4. Create the Amplify Hosting service role `JankiGhatSevaAmplifySSRRole` with the same DynamoDB policy.
5. Write `APP_AWS_ACCESS_KEY_ID`, `APP_AWS_SECRET_ACCESS_KEY`, `AWS_REGION=ap-south-1`, `DYNAMODB_TABLE_NAME` and `USE_LOCAL_DB=false` to `.env.local`. The secret is never printed.

Then switch the app to DynamoDB locally by setting `USE_LOCAL_DB=false`. The app reads `APP_AWS_*` first. Without them, it refuses to start a DynamoDB client on a dev machine, so it never silently uses your admin CLI profile.

Verify:

```bash
aws dynamodb describe-table --table-name JankiGhatBookings --region ap-south-1
```

---

## 2a. Booking verification mode (`REQUIRE_OTP`)

| Setting | Behaviour |
|---|---|
| `REQUIRE_OTP=true` (default when unset) | Mobile must be verified by OTP before booking. Use this once spam appears. |
| `REQUIRE_OTP=false` | No OTP. The typed number is stored with `phoneVerified: false`, and the coordinator confirms it on the call. Spam limits apply: 30 bookings per hour per network IP, and 3 per number per day. |

The booking page reads this setting at runtime from `/api/config`, so changing it needs only a server restart, not a rebuild. The admin card shows whether each number was OTP-verified.

## 3. Fast2SMS Smart OTP

1. Set `FAST2SMS_API_KEY` and `FAST2SMS_OTP_ID` in `.env.local` (or Amplify env vars).
2. Set `OTP_MOCK_MODE=false`.

Endpoints used: `POST https://www.fast2sms.com/dev/otp/send` and `POST https://www.fast2sms.com/dev/otp/verify`, with the key in the `authorization` header.

> **Check before going live:** the request and response fields are implemented from Fast2SMS's public OTP documentation. Confirm them against your account's API reference (docs.fast2sms.com) and adjust `src/lib/server/fast2sms.ts` if needed.

Guardrails:

- Mock mode is ignored on AWS/Amplify (`AWS_EXECUTION_ENV` is set there), so `OTP_MOCK_MODE=true` cannot leave production open.
- Max 3 OTP sends per phone per hour, and 10 verify attempts per phone per 15 minutes. Both limits are in memory (see the limitation below).

---

## 4. Deploy to AWS Amplify Hosting

1. Push the repo to GitHub/GitLab/Bitbucket and connect it in Amplify Hosting (it detects Next.js SSR).
2. **Compute role**: in the Amplify app settings, find the compute (SSR service) role setting and select `JankiGhatSevaAmplifySSRRole`. The menu names change between console versions, so look for "compute role" or "service role". The app then reaches DynamoDB without any access keys.
3. **Environment variables**, set in the Amplify console:

   | Variable | Value |
   |---|---|
   | `ADMIN_PASSWORD` | a long, unique password |
   | `SESSION_SECRET` | 32+ random characters (different from local) |
   | `FAST2SMS_API_KEY`, `FAST2SMS_OTP_ID` | from Fast2SMS |
   | `OTP_MOCK_MODE` | `false` |
   | `USE_LOCAL_DB` | `false` (or leave unset) |
   | `DYNAMODB_TABLE_NAME` | `JankiGhatBookings` |
   | `AWS_REGION` | `ap-south-1` (see note) |
   | `COORDINATOR_WEBHOOK_URL` | optional |

   **Do not** set `APP_AWS_*` on Amplify when using the compute role. Those names exist so local `.env.local` keys do not collide with Amplify's reserved `AWS_` names.

   *Note:* if Amplify rejects the `AWS_REGION` variable, omit it. The code falls back to `ap-south-1`.

---

## 4a. Booking email alerts (AWS SNS)

Each new booking can email the coordinator through an SNS topic. Alerts are off until `NOTIFY_SNS_TOPIC_ARN` is set. A failed email never blocks a booking.

**Set up once (AWS console, region Asia Pacific (Mumbai)):**
1. **Amazon SNS → Topics → Create topic**, type *Standard*, name e.g. `JankiGhatBookingAlerts`. Copy its ARN.
2. **Subscriptions → Create subscription**: protocol *Email*, endpoint = the address(es) to notify. Each person must click the confirmation link in their inbox.
3. Set the variable `NOTIFY_SNS_TOPIC_ARN` in Amplify (see below) and redeploy.

**Where to change things:**

| What | Where |
|---|---|
| Turn alerts on or off | Amplify → app → *Hosting environment variables*: set or clear `NOTIFY_SNS_TOPIC_ARN`, then redeploy |
| Add or remove a recipient | SNS console → the topic → *Subscriptions* (create or delete an Email subscription) |
| Change the email text | `src/lib/server/notify-email.ts` (`bookingEmail`) |
| Check whether alerts are on | The coordinator dashboard shows *Email alerts are on/off* at the top |

The email includes the booker's name, phone number and the deceased's details, so only subscribe people who handle these bookings. The app's permission to publish is limited to this one topic.

## 5. Project layout

```
src/
  app/
    page.tsx                  public 3-step booking flow
    admin/page.tsx            coordinator dashboard
    api/otp/send|verify       Fast2SMS Smart OTP (+ mock mode, rate limits)
    api/bookings              create booking (requires verified phone token)
    api/admin/login|logout    cookie-based admin session
    api/admin/bookings        list/search (GET), update status/advance/notes ([id] PATCH)
  components/                 UI (wizard steps, admin cards, language provider)
  lib/
    catalog.ts                packages, add-ons, slots, prices (edit prices here)
    i18n.ts                   Hindi / English dictionary (keys must exist in both)
    time.ts                   IST date/slot logic (Asia/Kolkata)
    validation.ts             shared validation (client and server)
    db/                       DynamoDB store + local JSON store (same interface)
    server/                   OTP client, tokens (jose), rate limiter, booking service
scripts/                      setup-aws.ps1 (Windows) and setup-aws.sh (macOS/Linux)
```

Prices, package descriptions and slot times are placeholders until Janki Niwas confirms them. Change them in `src/lib/catalog.ts` and `src/lib/i18n.ts`.

---

## 6. Known limitations

- **In-memory rate limits and mock-OTP state are per server instance.** On Amplify with several instances, limits are approximate. They dampen abuse but are not a hard guarantee. A shared store (for example DynamoDB with a TTL) is the upgrade path.
- **Admin auth is a single shared password** (HTTP-only signed cookie, 12 h). Swap in AWS Cognito later as noted in the spec.
- **Booking verification tokens are valid for 30 minutes** and can be reused within that window. Consider a one-time-use token table if abuse becomes a concern.
- The exact landmark and directions text on the confirmation screen is generic. Set the final wording in `src/lib/i18n.ts` (`step3.landmark`).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | development server |
| `npm run build` | production build (TypeScript-checked) |
| `npm start` | run the production build locally |
| `npm run lint` | ESLint |
