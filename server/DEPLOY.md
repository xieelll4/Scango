# Putting the AI server online (for the APK)

On your computer, `npm run dev:ai` runs this server next to Expo. An installed APK
can't reach your computer, so for AI reading in the APK the server must be online
over HTTPS. This guide uses **Render** (free plan, HTTPS included, region Oregon: Google
refuses free-tier Gemini requests from Render's Singapore region). The Gemini key
stays on Render and never goes into the app.

## 1. The code on GitHub

The whole project is on GitHub (`xieelll4/Scango`). `.gitignore` keeps `server/.env`
(your key) out of it. Check before every push: `git status --short` must never list `.env`.

## 2. Create the server on Render

1. Sign in at https://dashboard.render.com (you can sign in with GitHub).
2. **New → Blueprint**, connect GitHub, pick **Scango**. Render reads `render.yaml`
   at the top of the repo and builds only the `server/` folder.
3. When it asks for **GEMINI_API_KEY**, paste your key. It is stored only on Render.
4. Click **Apply** and wait for the deploy to show **Live** (a few minutes).
5. Open the service and copy:
   - its address, e.g. `https://scango-ai-server-us.onrender.com`
   - **Environment → AI_SERVER_TOKEN** (Render generated it)

Check it in a browser: `https://YOUR-ADDRESS/health` should show `"provider":"gemini"`.

## 3. Connect the app and build the APK

From the app folder:

```powershell
cd C:\Users\naj_j\OneDrive\ScanGo
npm run apk:connect -- https://YOUR-ADDRESS.onrender.com YOUR_AI_SERVER_TOKEN
```

This checks the server and the token, writes the address into `eas.json`, and
prints one `eas env:create` command that stores the token in EAS. Run that
command, then:

```powershell
npm run apk:build
```

## Settings (render.yaml)

| Variable | What it does |
|---|---|
| `GEMINI_API_KEY` | Your key. Secret: set on Render only, never in the app or eas.json. |
| `AI_PROVIDER` | `gemini` turns scanning on. |
| `GEMINI_MODEL` | Defaults to `gemini-3.5-flash-lite`: answers in about 5 s and has a much larger free daily allowance. |
| `GEMINI_FALLBACK_MODEL` | Defaults to `gemini-3.5-flash`, used when the main model is out of today's quota or keeps failing. The free tier gives flash only about 20 scans a day. |
| `GEMINI_THINKING_LEVEL` | `MINIMAL` (default) answers fastest. Long "thinking" replies caused app timeouts. |
| `AI_SERVER_TOKEN` | The app must send it. Stops casual use of your Gemini quota. It is built into the APK, so it is a lock, not a password. |
| `GEMINI_PAID_TIER` | Leave `false` until billing is on for the key (see below). |
| `TRUST_PROXY` | `1`: the per-IP limit (`SCAN_RATE_LIMIT_PER_MIN`, default 10) uses Render's forwarded address. |

After changing a setting on Render, it redeploys automatically.

## Good to know

- **Free plan sleeps** after 15 minutes without use. The app pings the server when
  the scan screen opens so it is usually awake by the time you take the photo. If the
  first scan still times out, try again.
- **Changing the server code:** commit and push as usual; Render redeploys when a
  push changes something in `server/`.
- **New token:** change `AI_SERVER_TOKEN` on Render, run `npm run apk:connect` again,
  run the printed command with `--force`, and rebuild the APK.

## Before real patients

On Gemini's **free tier, Google may use uploaded photos to improve its products**.
Use sample prescriptions only until you turn on billing for the key (Google AI Studio →
Billing) and set `GEMINI_PAID_TIER=true` on Render. Also check the Data Privacy Act of
2012 requirements, and run the accuracy test (`eval/README.md`) on your own samples.

## Claude instead of Gemini

Set `AI_PROVIDER=anthropic` and `ANTHROPIC_API_KEY` (and optionally `AI_MODEL`)
instead of the Gemini settings. The app's `/api/scan` reading is Gemini-only; Claude
serves the older one-medicine route.
