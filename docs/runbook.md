# PhotoSocial runbook

## Local start

```bash
cd backend
npm ci
cp .env.example .env       # MONGO_URI, JWT_SECRET, IMAGEKIT_PRIVATE_KEY
npm run dev                # http://localhost:3006
```

```bash
cd frontend
npm ci
npm run dev                # http://localhost:5173
```

The Vite dev server proxies `/api` to the deployed Render API unless `VITE_API_URL` points at a local API. `frontend/.env.local` can set `VITE_API_URL=http://localhost:3006`.

## Environment

| Name | Required | Purpose |
|---|---|---|
| `MONGO_URI` | Yes | MongoDB Atlas or local connection string. |
| `JWT_SECRET` | Yes | Signs auth cookies. |
| `IMAGEKIT_PRIVATE_KEY` | Yes | Server-side ImageKit uploads. |
| `PORT` | No | API port; default `3006`. |
| `NODE_ENV` | No | `production` marks cookies Secure and refuses the ImageKit mock. |
| `CORS_ORIGINS` | No | Extra comma-separated origins. Localhost and the canonical production app are always allowed. |
| `MODERATION_TOKEN` | Production | Operator token for the moderation queue. In development the demo token `demo-moderator-key` is used. |
| `FRONTEND_URL` | For reset email | Public web origin used in reset links. |
| `MAIL_MODE` | For reset email | `log` prints links; `resend` sends through Resend. |
| `RESEND_API_KEY` | For reset email | Resend API key. |
| `EMAIL_FROM` | No | Sender address; defaults to `no-reply@furqankhan.dev`. |
| `RESET_TOKEN_TTL_MINUTES` | No | Reset link lifetime; defaults to 30. |
| `IMAGEKIT_MOCK` | Test only | `1` returns deterministic mock media URLs outside production. |
| `VITE_API_URL` | Web | Optional API origin for local development. |

The demo account is `demo_photo` / `DemoPhotoSocial2026!`. It is shared and cannot change its password, delete itself or receive a reset link.

## Verify

```bash
cd backend
npm test          # 46 API tests, in-memory MongoDB
npm run bench     # feed benchmark

cd ../frontend
npm run lint
npm run build
npm run test:e2e  # Playwright: login, publish, like, save, search, password reset
```

Playwright starts `backend/scripts/e2e-server.js` on 3006 with an in-memory MongoDB, a seeded demo account, two seed posts, and `IMAGEKIT_MOCK=1`. It does not touch Atlas or ImageKit. The recovery flow reads the test-only reset token from the API response, opens the reset page, sets a new password, and signs in.

## Moderation queue

```bash
curl -H "x-moderation-token: $MODERATION_TOKEN" \
  "http://localhost:3006/api/moderation/reports?status=open"

curl -X PATCH \
  -H "content-type: application/json" \
  -H "x-moderation-token: $MODERATION_TOKEN" \
  -d '{"action":"hide","note":"Confirmed spam"}' \
  "http://localhost:3006/api/moderation/reports/<reportId>"
```

Actions are `hide`, `restore`, and `dismiss`. Hide requires a note. Hiding a post removes it from feed, search, and direct reads; hiding a comment removes it from the thread and recomputes the post's comment count.

If `MODERATION_TOKEN` is missing in production, the queue returns `503` instead of exposing a default token. Set it on Render.

## Feed benchmark

```bash
cd backend
FEED_POSTS=10000 FEED_USERS=200 FEED_LIKES=10000 FEED_COMMENTS=5000 npm run bench
```

The script starts an in-memory MongoDB, seeds the fixture, measures 20 public pages and 20 following pages, and prints p50/p95/throughput. It does not touch production. Results are in `performance.md`.

## Deploy

- Push `main`; Render deploys the API and Vercel deploys the SPA.
- Confirm `MONGO_URI`, `JWT_SECRET`, `IMAGEKIT_PRIVATE_KEY`, `CORS_ORIGINS`, and `MODERATION_TOKEN`.
- Check `/health` returns 200 and `database: connected`.
- Sign in with the demo account, open Explore, publish a small photo, like it, and confirm it appears in search.
- Render's free instance can take around 50 seconds after idle.

## Common failures

| Symptom | Likely cause | Action |
|---|---|---|
| Login succeeds but feed is empty | Following feed has no followees | Open Explore or follow an account. |
| `413`/upload error | Image is over 5 MB or not JPEG/PNG/WebP | Resize or convert; the client compresses to 1600 px. |
| Post creation 502 | ImageKit rejected the upload or key is missing | Check `IMAGEKIT_PRIVATE_KEY` and ImageKit status. |
| 401 on moderation | Missing/wrong `x-moderation-token` | Set `MODERATION_TOKEN` and send it. |
| 503 on moderation in production | Token not configured | Set `MODERATION_TOKEN` on the service. |
| Hidden post still in Explore | Cache not invalidated | Hide/restore clears the cache in the controller; restart if a custom path exists. |
| Feed p95 high | Cold Mongo or large page | Check indexes, page limit, and the benchmark; the guest cache is bypassed for signed-in users. |
| 429 in tests | Rate limits active | Tests set `NODE_ENV=test`; the limiters skip in test mode. |
