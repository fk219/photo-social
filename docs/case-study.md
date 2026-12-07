# PhotoSocial — case study

**Live:** [photosocial.furqankhan.dev](https://photosocial.furqankhan.dev) · **Source:** [github.com/fk219/photo-social](https://github.com/fk219/photo-social) · **CI:** [ci.yml](https://github.com/fk219/photo-social/actions/workflows/ci.yml)

![Architecture](architecture.svg)

| Proof | Where |
|---|---|
| Live app | https://photosocial.furqankhan.dev |
| Demo account | Shared demo account, pre-filled on the sign-in page (`demo_photo`) |
| Tests | 46 API tests + Playwright publish/like/save/search E2E |
| Benchmark | 10k-post feed: public p50 40.92 ms / p95 75.26 ms; following p50 51.83 ms / p95 111.89 ms |
| CI | https://github.com/fk219/photo-social/actions/workflows/ci.yml |

## Problem

A social product is not one feed screen. The hard part is making the whole loop — posts, stories, comments, messages, notifications, search, saves, blocks, reports — behave as one product over shared records, while keeping the read paths fast enough for a free-tier database and keeping moderation from breaking the loop.

## Constraints

- One API, one SPA, one MongoDB deployment on free tiers.
- No realtime service: unread state, messages, and notifications work without sockets.
- Guests must be able to browse Explore without an account, and hidden content must never reach a stale cache.
- The demo account is shared and must be protected from password changes and deletion.
- A suspended user must lose existing sessions immediately and get exactly one appeal.

## Architecture

- **Feed reads:** `fetchPostsPage` batches posts, authors, viewer likes/saves/follows, and recent comments into a small number of queries. Feeds are cursor-paginated on a `(createdAt, _id)` boundary.
- **Guest cache:** public Explore reads are served through a stale-while-revalidate cache — 60 seconds fresh, up to 10 minutes stale while a refresh runs. Hide/restore invalidates it.
- **Stories:** expire through a MongoDB TTL index; the viewer advances every 5 seconds, pauses on pointer-down or a hidden tab.
- **Messages:** inbox polling every 20 seconds and open-chat polling every 5 seconds, both skipped while the tab is hidden; the open chat uses an incremental `after` cursor.
- **Comments:** exactly one reply level; deleting a parent removes its replies; the visible comment count is recomputed when a comment is hidden.
- **Moderation:** a token-gated or moderator-role queue with `hide`, `restore`, `dismiss`, `suspend`, `reinstate`, and one appeal per suspended user. Suspension revokes sessions by incrementing `tokenVersion`.
- **Media:** multer in-memory, MIME and signature checks, 5 MB cap, ImageKit storage.
- **Auth:** one-day JWT in an httpOnly `SameSite=Lax` cookie, bcryptjs hashing, `tokenVersion` revocation, logout blacklist with a 24-hour TTL, CORS allowlist plus an origin check on non-GET requests.

## Failure handling

1. **Feed stability:** cursor pagination keeps pages stable as new posts arrive.
2. **Stale hidden content:** hide/restore invalidates the guest cache, so a hidden post cannot linger in Explore.
3. **Compromised session:** password change, reset, or suspension increments `tokenVersion`, invalidating every earlier JWT; logout blacklists the presented cookie.
4. **Reset-link abuse:** links are random 32-byte bearer tokens; only SHA-256 hashes and expiries are stored; single-use, 30-minute expiry. Unknown emails get the same response as known ones.
5. **Abuse:** `AUTO_SUSPEND_REPORT_THRESHOLD` (default 5 open reports) suspends a non-admin account automatically; the queue records operator, note, and resolution timestamp.
6. **Database outage:** `/health` and `/health/ready` report API and database state.

## Tests and evidence

- **46 API tests**: health/readiness, registration and validation, guest and following feeds, cursor stability, moderation (hide/restore/queue/role), blocking, password recovery (single-use, expiry, case-insensitivity, demo protection, unconfigured transport), auth lifecycle, profiles, follows/blocks/suggestions, reports and auto-suspension, appeals, saved posts, likes, comments, notifications, conversations/messages, stories, search, deletion.
- **Playwright E2E**: publish, like, save, search — including moderation.
- **10k-post feed benchmark** in `docs/performance.md`.
- `npm test` in `backend/`; `npm run build` and `npm run lint` in `frontend/`.

## Trade-offs

- **Polling instead of realtime.** No socket server on the free tier; visibility-gated polling with an incremental `after` cursor keeps it cheap and honest about unread state.
- **ImageKit instead of self-hosted media.** Thumbnails and transformations come free; the original is never deleted on post removal.
- **Denormalized counters.** Like and comment counts are stored and recomputed on moderation changes — fast reads, more write paths to keep correct.
- **Shared demo account.** Protected from password change/deletion, and recovery explicitly excludes it.
- **In-memory guest cache.** Per-instance; a second API instance would each hold its own cache. Acceptable at one instance; documented.

## What I would change next

- Move the guest cache to the shared rate-limit store so it survives multiple instances.
- Add a background story-expiry sweeper alert when TTL deletion lags.
- Add web push for notifications instead of badge polling.
- Add a moderation audit export.

## Review path

Use the [90-second walkthrough](walkthrough.md) and the [security and performance pass](security-performance.md).
