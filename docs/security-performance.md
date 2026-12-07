# PhotoSocial — security and performance pass

Scope: the social loop — feeds, posts, comments, messages, notifications, media, moderation, and account lifecycle.

## Authentication and authorization

- One-day JWT in an httpOnly, `SameSite=Lax` cookie (`Secure` in production); bcryptjs password hashing.
- Session JWTs carry `tokenVersion`; password change or reset increments it and invalidates older tokens. Suspension does the same.
- Logout adds the token to a Mongo blacklist with a 24-hour TTL.
- Password reset links are random 32-byte bearer tokens; only SHA-256 hashes and expiries are stored; single-use, 30-minute expiry. Known and unknown emails get identical responses.
- The shared demo account is excluded from password change, deletion, and recovery.
- Ownership is enforced on posts, comments, saves, and notifications; conversations reject non-participants.

## Rate limits and input validation

- Per-IP limits: auth 10/min, account changes 5/min, post routes 30/min, social routes 60/min, avatar and story uploads 10/min.
- Helmet headers, compression, 1 MB JSON body limit, CORS allowlist plus an origin check on non-GET requests.
- Uploads are MIME-checked and signature-checked, capped at 5 MB, stored in ImageKit.

## Moderation and data integrity

- The queue requires the operator token or a moderator/admin role; every decision records operator, note, and timestamp.
- Hide removes content from feed, search, tag samples, and direct reads; the guest cache is invalidated.
- Auto-suspension triggers at `AUTO_SUSPEND_REPORT_THRESHOLD` (default 5 open reports).
- Indexes cover the read paths: posts by `(createdAt, _id)`, `(user, createdAt, _id)`, `(hidden, createdAt, _id)`; comments by post; TTL on stories and the logout blacklist; unique indexes on likes, saves, follows, blocks.

## Availability and operations

- `/health` and `/health/ready` report API and database state.
- Structured logging with request ids on the API.

## Performance

Frontend build output:

| Bundle | Size | Gzip |
|---|---|---|
| Main entry | 467.57 kB | 145.21 kB |
| Largest route (Messages) | 23.98 kB | 7.46 kB |
| Global CSS | 80.32 kB | 12.67 kB |

Routes are code-split, so messages, search, notifications, and settings ship separately.

Measured feed benchmark (10k posts, `docs/performance.md`):

| Read | p50 | p95 |
|---|---:|---:|
| Public feed | 40.92 ms | 75.26 ms |
| Following feed | 51.83 ms | 111.89 ms |

## Cold start

The Render API sleeps on the free plan; the first request after idle may take a moment. The sign-in page and Explore both degrade gracefully; warm the API before a live review.

## Findings

- **No critical authorization or validation gap found** on the reviewed path; the hardening tests cover recovery, revocation, moderation, and ownership.
- The guest feed cache is per-instance; move it to the shared Mongo store before running a second API instance.
- Next step: add rate-limit headers to the client's error states so throttled users see a retry time.

## Verification commands

```bash
cd backend && npm test
cd frontend && npm run build && npm run lint
```

## Live LCP check

Measured on the live site at 1440x900, warm: LCP 1.76 s - inside the 2.5 s threshold.
