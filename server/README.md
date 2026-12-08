# Prescription AI server

A small local server that reads prescription photos with Google Gemini (or
Claude) and returns every medication for the user to check. **It is off by
default.** Until you switch it on, the app runs in its clearly labelled demo
mode and no image leaves the device.

## Gemini setup

1. Get an API key at <https://aistudio.google.com/apikey>.
2. Copy `server/.env.example` to `server/.env` and set `GEMINI_API_KEY`.
   `.env` is in `.gitignore`. Never put the key in the app or in an
   `EXPO_PUBLIC_` variable, because anyone can read those.
3. From the project folder: `npm install`, then `npm run ai:server`. It prints
   `Gemini scanning ON (gemini-3.5-flash-lite) - POST /api/scan`.
4. Try it with the fake sample:

   ```bash
   curl -F "image=@server/eval/samples/sample-rx-1.jpg" http://127.0.0.1:8787/api/scan
   ```

> **Privacy: free tier.** On the Gemini free tier Google may use what you send,
> including prescription photos and patient names, to improve its products, and
> people may review it. Use only sample or fake prescriptions there. For real
> patients, turn on billing (paid tier) and set `GEMINI_PAID_TIER=true`, or use
> a self-hosted model. The server prints a warning, and `/health` and each scan
> include a `dataUseNotice`, until you do.

On the free tier one scan takes about 3 to 25 seconds, sometimes longer when
Google is busy. A 429 (rate limit) is retried automatically, waiting as long as
Google asks, within a 55-second limit. A used-up daily quota is not retried.

### `POST /api/scan` (schema version 2, every medication)

Send the photo as multipart field `image` (up to 5 pages; JPEG, PNG or WebP).

```json
{
  "schemaVersion": 2,
  "status": "completed",
  "prescription": {
    "patientName": "", "doctorName": "", "date": "", "notes": "",
    "medications": [{
      "drugName": "Amoxicillin", "rawText": "Amoxicilin",
      "strength": "500mg", "dosageForm": "cap", "frequency": "1 cap TID",
      "duration": "x 7 days", "quantity": "#21",
      "confidence": "high", "uncertainParts": []
    }]
  },
  "processing": { "provider": "gemini", "model": "gemini-3.5-flash", "attempts": 1, "dataUseNotice": "..." }
}
```

`status` is `no_medications_found` when nothing could be read. Errors look like
`{ "error": { "code", "message", "retryAfterSeconds"? } }`: `AI_RATE_LIMITED` /
`AI_DAILY_LIMIT` (429, with a `Retry-After` header), `AI_PROVIDER_AUTH` (bad
key), `AI_DECLINED`, `AI_TIMEOUT`, `IMAGE_TOO_LARGE`, `UNSUPPORTED_IMAGE`.

The engine is chosen in [recognizers/index.js](recognizers/index.js). To use a
self-hosted model later, add a recognizer there; the rest stays the same.

## Claude instead of Gemini

1. Give the server Anthropic credentials, once, on the computer that runs it:

   ```bash
   ant auth login          # or set ANTHROPIC_API_KEY in the server's environment
   ```

   The key stays on the server. Never put it in the app or in any
   `EXPO_PUBLIC_` variable: those are bundled into the app and anyone can read
   them.

2. Start the server with the provider turned on (PowerShell):

   ```powershell
   $env:AI_PROVIDER='anthropic'; npm run ai:server
   ```

   It prints `Claude text reading ON (claude-opus-5-5)`. Set `AI_MODEL` to use
   another Claude model.

3. Start the app with the AI switch and a plain-language notice the user sees
   before an image is sent:

   ```powershell
   $env:EXPO_PUBLIC_AI_ENABLED='true'
   $env:EXPO_PUBLIC_AI_API_URL='http://localhost:8787'
   $env:EXPO_PUBLIC_AI_UPLOAD_NOTICE='This photo is sent to Anthropic (Claude) to read the text. It is not stored by this app server.'
   npx expo start --clear
   ```

To switch it off again, start the server without `AI_PROVIDER` and the app
without `EXPO_PUBLIC_AI_ENABLED`.

### Phones

**In development, use `npm run dev:ai`** (or `npm run dev:ai:tunnel` when the
phone cannot reach the computer over Wi-Fi). The app then sends AI requests to
`/ai/` on the Expo server it was loaded from, and [metro.config.js](../metro.config.js)
forwards them to this server on the same computer. The phone needs no address,
the server stays on `127.0.0.1`, and each run uses a fresh access token.

Without that, note: the server listens on `127.0.0.1` only. A phone cannot reach that, and the app
only uploads over HTTPS except to `localhost`, `127.0.0.1` or `10.0.2.2` (the
Android emulator). To test on a phone, put the server behind an HTTPS address
and add the app's origin to `AI_ALLOWED_ORIGINS` if it calls from a browser.
Do not expose the server to a network without adding sign-in first: anyone who
can reach it can spend your Anthropic credit.

## What the server does with an image

- Accepts one multipart `image` field, JPEG, PNG or WebP (checked from the file
  bytes), up to 3.75 MB. The app shrinks photos to 1600 px wide and strips
  photo metadata before sending.
- Holds it in memory for the one request, sends it to Claude, returns the
  result. Nothing is written to disk or logged.
- Allows 20 scans per minute per address.
- Claude is told to copy what is written, not guess, and to flag missing,
  unclear or odd-looking fields. Every value is still shown to the pharmacist
  for checking before it is saved.
- If Claude's safety checks decline a request, the server retries once on
  Anthropic's recommended fallback model (`fallbacks: "default"`).

`GET /health` reports whether the provider is on and which model it uses.

## Response contract (version 1)

`POST /v1/prescriptions/analyze` returns:

```json
{
  "schemaVersion": 1,
  "status": "completed",
  "fields": {
    "patientName": { "value": "", "confidence": 0 },
    "drugName": { "value": "", "confidence": 0 },
    "strength": { "value": "", "confidence": 0 },
    "dosageForm": { "value": "", "confidence": 0 },
    "frequency": { "value": "", "confidence": 0 },
    "quantity": { "value": "", "confidence": 0 },
    "prescriber": { "value": "", "confidence": 0 },
    "date": { "value": "", "confidence": 0 }
  },
  "warnings": [{ "code": "unreadable_field", "field": "frequency" }],
  "processing": {
    "provider": "anthropic",
    "model": "claude-opus-5-5",
    "completedAt": "2026-01-01T00:00:00.000Z"
  }
}
```

Confidence (0-100) is Claude's own estimate that a value matches the page.
Warning codes are `missing_field`, `unreadable_field` and
`inconsistent_format`; the app turns them into fixed wording. The contract
carries no dose, interaction, diagnosis or treatment advice.

Errors come back as `{ "error": { "code", "message" } }`: `503` when the
provider is off, `413` image too large, `415` not an image, `422` image could
not be read, `429` too many scans, `502`/`504` provider problems.

## Access token (optional)

Set `AI_SERVER_TOKEN` on the server and the same value as `EXPO_PUBLIC_AI_API_TOKEN`
in the app. Analyze requests without `Authorization: Bearer <token>` get 401. The
token is built into the app, so treat it as a lock against casual misuse, not as a
password. `/health` reports `tokenRequired`.

## Going online and testing accuracy

- [DEPLOY.md](DEPLOY.md): Docker image, HTTPS, settings. Nothing is deployed for you.
- [eval/README.md](eval/README.md): measure field accuracy on your own sample prescriptions
  (`--dry-run` is free; a real run needs `--yes`).
