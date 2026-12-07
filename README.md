# PhotoSocial

> A complete social loop for photos, stories and messages.

[![Live demo](https://img.shields.io/badge/live-photosocial.furqankhan.dev-2ea44f?style=flat-square)](https://photosocial.furqankhan.dev)
[![Portfolio](https://img.shields.io/badge/portfolio-furqankhan.dev-111111?style=flat-square)](https://furqankhan.dev)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

PhotoSocial is a photo-sharing app built around the whole social loop, not a single feed screen: photos, 24-hour stories, threaded comments, direct messages, notifications, search, saved posts and public profiles. It is for anyone who wants to see how those pieces behave together in one product. Part of [Furqan Khan's portfolio](https://furqankhan.dev).

## Review this project

- [Case study](docs/case-study.md): the social loop, read paths, moderation, and trade-offs.
- [Architecture](docs/architecture.svg): SPA, API, cache, media, moderation, and database.
- [90-second walkthrough](docs/walkthrough.md): the exact loop path and what to say.
- [Security and performance pass](docs/security-performance.md): token revocation, rate limits, moderation integrity, and the feed benchmark.
- [CI](https://github.com/fk219/photo-social/actions/workflows/ci.yml): 46 API tests plus Playwright flows.

The visual direction is a public contact sheet: warm newsprint, black ink, safelight red, Instrument Serif, and numbered contact prints. It is a deliberate departure from the familiar blue-and-white social template.

**Live:** https://photosocial.furqankhan.dev · **Source:** https://github.com/fk219/photo-social · **Case study:** https://furqankhan.dev

![PhotoSocial Following feed](docs/preview.png)

![PhotoSocial Explore grid](docs/explore.png)

## What it is

A visitor can browse Explore and open a shared post without an account. A signed-in member gets a Following feed, can publish photos and stories, follow people, reply in comment threads, message another member, share a post into a conversation, save posts privately, and receive notifications for the activity that involves them.

The product covers the whole path rather than one flow. All of those features share the same post, user and conversation records, so a photo can be liked, discussed, saved, sent in a DM, reported or deleted without leaving the loop.

## The signature idea

The signature is the loop itself, plus the read paths that keep it usable. Feeds are cursor-paginated on a `(createdAt, _id)` boundary. Guest Explore reads are served through a small stale-while-revalidate cache. Stories expire through a MongoDB TTL index. Comments allow exactly one reply level. Direct messages poll only while the tab is visible, using an incremental `after` cursor for the open conversation.

That combination means the social surface stays consistent: the same post object powers the feed card, the post modal, the saved grid, the share sheet and the shared link at `/p/:postId`.

## What works

**Feed and stories**

- A Following feed with the viewer's own posts plus posts from accounts they follow. Guests are redirected to Explore.
- A public Explore grid for signed-in and signed-out visitors, with Following and Explore tabs above a centered feed column.
- A story rail with your own story, followed accounts, unseen rings and a full-screen viewer.
- Stories advance every 5 seconds, pause while the pointer is down or the tab is hidden, support arrow-key navigation and Escape to close, and expire after 24 hours.
- Cursor pagination, per-tab page state and a warmed guest feed cache.

**Posts**

- Instagram-style cards with author, image, like, comment, share and save actions, like count, caption, recent comments and relative time.
- Double-click or double-tap the photo to like it, with a heart burst animation.
- Likes update optimistically and reconcile with the server count. The count opens the real list of people who liked the post.
- A private Saved grid.
- Sharing by copying the post link, using the device share sheet, or sending the post in a direct message.
- Owners can delete their own posts. The post, its likes, comments, comment likes, saves and related notifications are removed together. The ImageKit original is not deleted.
- Post detail at `/p/:postId`, so shared links open the full post.
- Captions render `@mentions` and `#hashtags` as links.

**Comments**

- Top-level comments with one level of replies.
- Comment likes with optimistic updates.
- Reply composer with visible "Replying to" context and a cancel action.
- Load earlier comments and load all replies.
- Authors can delete their own comments or replies; deleting a parent removes its replies.
- Mentions in comments create notifications.

**Direct messages**

- Two-pane inbox and chat on desktop, single-pane on mobile.
- Conversation list with search, display names, last message, relative time and unread counts.
- Day dividers, shared post cards, seen state and an accessible composer.
- Enter sends; Shift+Enter adds a line.
- Inbox polling every 20 seconds and open-chat polling every 5 seconds, both skipped while the tab is hidden. The chat poll is incremental with `after`.
- Start a conversation from a profile, the inbox or the share sheet.
- Unread message badge in the navigation.

**Notifications**

- Like, comment, reply, follow and mention notifications.
- Grouped by Today, This week and Earlier.
- Unread state, mark one or mark all as read, and an unread badge in the navigation.
- Clicking a notification opens the related post, comment context or profile.
- No notifications for your own activity.

**Search, profiles and settings**

- Search people by username or name, posts by caption, and hashtags, with All, People, Posts and Tags tabs.
- Debounced queries with stale-response protection, recent searches in local storage and trending tags from the last 30 days of captions.
- Suggested accounts, followers and following lists, profile grid and shared post modal.
- Edit name, bio and avatar; block and report accounts; report posts and comments.
- Account settings with password change, JSON export, blocked-account management and account deletion.
- The sign-in page offers a password-reset flow with a single-use email link that revokes older sessions.
- The shared demo account is protected from password changes and deletion.

**Moderation**

- Report a post, comment or account from the product.
- A token-gated or moderator-role operator queue lists open reports with a target preview, open counts by type, and resolution state. A signed-in `moderator` or `admin` user can use the queue; the operator token remains the demo path.
- `hide` removes a post from feed, search, tag samples and direct reads; hiding a comment removes it from the thread and recomputes the post's visible comment count.
- `restore` reverses a hide; `dismiss` closes the report without changing content.
- `suspend` and `reinstate` act on user reports; suspension revokes existing sessions by incrementing `tokenVersion`.
- A user can submit one appeal from the sign-in page with their email, password and a 20–1,000 character explanation.
- `AUTO_SUSPEND_REPORT_THRESHOLD` (default 5) automatically suspends a non-admin account when that many open reports target it.
- Hide/restore invalidates the guest feed cache, so a hidden post cannot linger in a stale Explore page.
- The queue records the operator, note and resolution timestamp on every decision.

**Hardening**

- `helmet` headers, compression and a 1 MB JSON body limit.
- Per-IP limits: auth 10/min, account changes 5/min, post routes 30/min, social routes 60/min, avatar and story uploads 10/min.
- A one-day JWT in an `httpOnly`, `SameSite=Lax` cookie, `Secure` in production, with bcryptjs password hashing.
- Session JWTs carry a `tokenVersion`; a password change or password reset increments it and invalidates older tokens. Logout adds the token to a blacklist with a 24-hour TTL.
- Password reset links are random 32-byte bearer tokens. Only a SHA-256 hash and expiry are stored; a link works once and expires after 30 minutes by default.
- CORS restricted to an allowlist, plus an origin check on non-GET requests.
- Uploads are MIME-checked and signature-checked, capped at 5 MB, and stored in ImageKit.

## Tech stack in detail

| Layer | Technology | What it does here |
|---|---|---|
| Web client | React 19, Vite 6, React Router 7 | SPA routes for feeds, post detail, profiles, messages, notifications and settings |
| Styling | Sass with shared design tokens | Light social surface, three-column grids, compact mobile navigation |
| API | Node.js 22, Express 5 | REST API under `/api`, plus `/` and `/health` |
| Database | MongoDB, Mongoose 8 | Users, posts, comments, stories, conversations, messages, notifications, blocks and reports |
| Auth | `jsonwebtoken`, `bcryptjs` | Cookie sessions, hashed passwords, token versioning, logout blacklist |
| Media | `multer`, `@imagekit/nodejs` | In-memory uploads, image validation, ImageKit storage and feed thumbnails |
| Read path | Cursor pagination, batched queries, SWR cache | Stable pages and fewer database round trips per feed read |
| Moderation | Token-gated report queue | Hide/restore posts and comments, audit notes, cache invalidation |
| Hardening | `helmet`, `express-rate-limit`, CORS allowlist | Security headers, per-IP limits, origin checks |
| Hosting | Vercel, Render, MongoDB Atlas | Static web app, API service and managed database |
| Analytics | `@vercel/analytics` | Page analytics on the web app |

## Architecture

The browser loads the React SPA from Vercel. In production, `frontend/vercel.json` rewrites `/api/*` to the Render API and sends every other path to `index.html`, so client routes work on refresh. The API applies CORS, cookie parsing, authentication, rate limits and validation before a controller touches MongoDB.

Feed reads use `fetchPostsPage`, which batches posts, authors, viewer likes, viewer saves, viewer follows and recent comments into a small number of queries. Public guest Explore pages can be served from an in-memory cache for 60 seconds fresh and up to 10 minutes stale while a refresh runs. Writes update denormalized counters and create notification records; media uploads go to ImageKit while MongoDB keeps the returned URL.

Moderation is a separate operator surface. A report stores a target and reason; a token-gated queue resolves it with `hide`, `restore`, or `dismiss`. Hidden posts and comments are filtered at query time, and the guest feed cache is cleared on a hide or restore so stale content cannot be served. The full decision is in [`docs/adr/002-moderation-queue.md`](docs/adr/002-moderation-queue.md).

```
Browser (React 19)
  |  GET /api/posts/feed, /api/stories/feed, /api/messages/...
  v
Vercel (SPA + /api rewrite)
  |
  v
Express API (Render)
  |-- helmet, CORS, cookie auth, rate limits
  |-- controllers -> models -> MongoDB Atlas
  |-- multer -> validation -> ImageKit
  `-- /health -> API + database state
```

```
backend/
  server.js
  src/app.js                     Express app, CORS, security middleware
  config/database.js             Mongoose connection
  routes/                        auth, post, user, message, notification, search, story
  controllers/                   auth, post, comment, user, message, notification, search, story
  models/                        User, Post, Comment, CommentLike, Like, Follow, Save, Story,
                                 Conversation, Message, Notification, Block, Report, Blacklist
  middleware/                    auth, error handling, rate limits
  utils/                         cursor, feed cache, feed queries, ImageKit, mentions, uploads
  test/api.test.js
frontend/
  src/app.routes.jsx             Router and app shell
  src/features/
    auth/ posts/ messages/ notifications/ search/ saved/ stories/
    users/ settings/ social/ legal/ shared/
docs/
  preview.png explore.png profile.png
frontend/vercel.json             SPA fallback and /api proxy
.github/workflows/ci.yml         API tests, syntax check, web lint and build
```

## Run it locally

Prerequisites: Node.js 22 (see `.nvmrc`), npm, a MongoDB connection string and an ImageKit private key. The API tests use an in-memory MongoDB, so they do not need Atlas.

```bash
# API
cd backend
npm install
cp .env.example .env         # fill MONGO_URI, JWT_SECRET and IMAGEKIT_PRIVATE_KEY
npm run dev                  # http://localhost:3006

# Web
cd ../frontend
npm install
npm run dev                  # http://localhost:5173
```

The Vite dev server proxies `/api` to the deployed Render API by default. To use the local API instead, create `frontend/.env.local`:

```bash
VITE_API_URL=http://localhost:3006
```

On PowerShell, replace `cp` with `Copy-Item`.

### Environment variables

| Name | Required | Purpose |
|---|---|---|
| `PORT` | No | API port; defaults to `3006` |
| `NODE_ENV` | No | Set to `production` to mark auth cookies `Secure` |
| `MONGO_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Signs auth cookies |
| `IMAGEKIT_PRIVATE_KEY` | Yes | Server-side ImageKit uploads |
| `MODERATION_TOKEN` | Production | Operator token for the moderation queue; a demo token is used outside production |
| `AUTO_SUSPEND_REPORT_THRESHOLD` | No | Open user reports that trigger automated suspension. Default 5; 0 disables it. |
| `IMAGEKIT_MOCK` | Test only | `1` returns deterministic media URLs outside production |
| `CORS_ORIGINS` | No | Extra comma-separated origins; localhost and the canonical production app are always allowed |
| `FRONTEND_URL` | For reset email | Public web origin used in reset links; defaults to the production app in production |
| `MAIL_MODE` | For reset email | `log` prints reset links; `resend` sends through Resend |
| `RESEND_API_KEY` | For reset email | Resend key used by the reset mail transport |
| `EMAIL_FROM` | No | Sender address; defaults to `no-reply@furqankhan.dev` |
| `RESET_TOKEN_TTL_MINUTES` | No | Reset link lifetime; defaults to 30, minimum 5 |
| `VITE_API_URL` | No | Frontend API origin for local development; production uses the `/api` rewrite |

### Demo access

The sign-in page can fill the shared demo account: `demo_photo` / `DemoPhotoSocial2026!`. It is shared by every visitor, so do not post private information with it. The account cannot change its password or delete itself.

## API

`GET /health` reports API and database readiness. Product routes are prefixed with `/api`. Feed, post detail, profile, comment, like-list and search reads also work for signed-out visitors; story routes, social actions and account routes need the auth cookie.

### Auth and account

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Create an account and set the cookie |
| `POST` | `/api/auth/login` | Sign in with username or email |
| `POST` | `/api/auth/forgot-password` | Send a reset link without revealing whether the account exists |
| `GET` | `/api/auth/reset-password/validate?token=` | Check a reset link without consuming it |
| `POST` | `/api/auth/reset-password` | Set a new password, consume the link and revoke old sessions |
| `GET` | `/api/auth/get-me` | Current user |
| `POST` | `/api/auth/logout` | Clear the cookie and blacklist the token |
| `PATCH` | `/api/auth/password` | Change password and sign out all sessions |
| `GET` | `/api/auth/export` | Download account, posts, comments, messages, stories, saves and social records as JSON |
| `DELETE` | `/api/auth/account` | Delete the account and related records |

### Posts, comments and saves

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/posts/feed?scope=all&cursor=&limit=10` | Public Explore feed |
| `GET` | `/api/posts/feed?scope=following` | Following feed (cookie required) |
| `GET` | `/api/posts/saved` | Current user's saved posts |
| `GET` | `/api/posts` | Current user's own posts |
| `POST` | `/api/posts` | Create a post (`multipart`, field `image`) |
| `GET` | `/api/posts/:postId` | Full post detail |
| `POST` | `/api/posts/details/:postId` | Owner-only post detail |
| `DELETE` | `/api/posts/:postId` | Delete an own post |
| `POST` | `/api/posts/:postId/save` | Save a post |
| `DELETE` | `/api/posts/:postId/save` | Remove a saved post |
| `GET` | `/api/posts/:postId/likes` | People who liked the post |
| `POST` | `/api/posts/like/:postId` | Like a post |
| `POST` | `/api/posts/unlike/:postId` | Unlike a post |
| `GET` | `/api/posts/:postId/comments` | Top-level comments with reply previews |
| `POST` | `/api/posts/:postId/comments` | Add a comment or reply (`parentId` optional) |
| `DELETE` | `/api/posts/:postId/comments/:commentId` | Delete an own comment or reply |
| `GET` | `/api/posts/:postId/comments/:commentId/replies` | Paginated replies |
| `POST` | `/api/posts/:postId/comments/:commentId/like` | Like a comment |
| `DELETE` | `/api/posts/:postId/comments/:commentId/like` | Unlike a comment |

### Messages and notifications

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/messages/conversations` | Conversation list with unread counts |
| `POST` | `/api/messages/conversations` | Get or start a conversation by `username` |
| `GET` | `/api/messages/conversations/:id` | Messages; supports `after` polling |
| `POST` | `/api/messages/conversations/:id/messages` | Send text or a shared post |
| `POST` | `/api/messages/conversations/:id/read` | Mark the conversation read |
| `GET` | `/api/messages/unread-count` | Unread message badge count |
| `GET` | `/api/notifications` | Paginated notifications |
| `POST` | `/api/notifications/read-all` | Mark every notification read |
| `POST` | `/api/notifications/:id/read` | Mark one notification read |
| `GET` | `/api/notifications/unread-count` | Unread notification badge count |

### Users, follows, blocks and reports

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/users/suggested` | Suggested accounts |
| `GET` | `/api/users/blocked` | Blocked accounts |
| `PATCH` | `/api/users/me` | Update name, bio or profile image URL |
| `POST` | `/api/users/me/avatar` | Upload an avatar (`multipart`, field `image`) |
| `GET` | `/api/users/:username` | Profile and paginated posts |
| `GET` | `/api/users/:username/followers` | Followers |
| `GET` | `/api/users/:username/following` | Following |
| `POST` | `/api/users/follow/:username` | Follow an account |
| `POST` | `/api/users/unfollow/:username` | Unfollow an account |
| `POST` | `/api/users/:username/block` | Block an account |
| `DELETE` | `/api/users/:username/block` | Unblock an account |
| `POST` | `/api/users/:username/report` | Report a user, post or comment (`targetType` and `targetId`) |

### Search and stories

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/search?q=&type=all` | People, posts and tags; `type` is `all`, `users`, `posts` or `tags` |
| `GET` | `/api/search/trending` | Trending hashtags from recent captions |
| `GET` | `/api/stories/feed` | Story groups for the rail |
| `POST` | `/api/stories` | Upload a story (`multipart`, field `image`) |
| `GET` | `/api/stories/:username` | One account's active stories |
| `POST` | `/api/stories/:id/seen` | Mark a story seen |
| `DELETE` | `/api/stories/:id` | Delete an own story |

### Moderation

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/moderation/reports?status=open&targetType=post` | Report queue with target preview |
| `GET` | `/api/moderation/stats` | Status counts and open reports by type |
| `PATCH` | `/api/moderation/reports/:reportId` | `hide`, `restore`, or `dismiss` with a note |

All moderation routes require `x-moderation-token`. In production the token must be configured; otherwise the routes return `503` rather than falling back to a public default.

Paginated responses include `nextCursor`; pass it back as `cursor`. A `null` cursor means the end of the view.

## Measured evidence

### Feed benchmark

`backend/scripts/benchmark-feed.js`, 10,000 posts / 10,000 likes / 5,000 comments / 3,000 follows / 200 users, 20 pages of 20 posts:

| View | p50 | p95 | Throughput |
|---|---:|---:|---:|
| Public Explore | **40.92 ms** | **75.26 ms** | **559 posts/s** |
| Following | **51.83 ms** | **111.89 ms** | **326 posts/s** |

The benchmark bypasses the guest SWR cache, so it measures the uncached batched read path. Setup and caveats are in [`docs/performance.md`](docs/performance.md).

### Correctness

- Cursor pages do not repeat posts.
- A reported post disappears from feed, search and direct reads after `hide`, and returns after `restore`.
- A hidden comment leaves the thread and the post's visible comment count drops.
- Blocking an author removes their posts from the viewer's feed and search.
- The browser test publishes a real post through the ImageKit test hook, likes it, saves it and finds it in search.

## Tests

```bash
cd backend
npm test                     # 46 API tests against an in-memory MongoDB
npm run bench                # feed benchmark

cd ../frontend
npm run build                # production build
npm run lint                 # ESLint
npm run test:e2e             # Playwright: login, publish, like, save, search, password reset
```

The API suite covers health, guest Explore, auth guards, registration, login, profiles, post authorization, public search, cursor pagination, moderation hide/restore, comment hiding, block filtering, and password recovery. Playwright starts the API with an in-memory MongoDB and `IMAGEKIT_MOCK=1`; it does not touch Atlas or ImageKit. The forgot-password response includes `devResetToken` only under `NODE_ENV=test`, so the browser flow can follow the link without a mailbox.

## Deployment

- The web app is on Vercel. `frontend/vercel.json` rewrites `/api/:path*` to `https://photo-social-api.onrender.com/api/:path*` and all other paths to `index.html`.
- The API is on Render's free plan. The first request after idle can take around 50 seconds.
- MongoDB Atlas provides the database through `MONGO_URI`; ImageKit provides media storage and thumbnails.
- Auth cookies are `Secure` in production. Local development should use the deployed API or serve the local API over HTTPS if cookie auth is needed.
- GitHub Actions runs the API suite, a feed benchmark smoke, Playwright, the web lint/build, and a Docker image build on pushes to `main` and pull requests.

## Limits and notes

- The demo account is shared, so its posts, messages and likes are visible to other visitors. It cannot be deleted, have its password changed, or receive a reset link.
- There is no email-verification flow. Password reset uses Resend from `no-reply@furqankhan.dev` on the deployed API; `MAIL_MODE=log` keeps links local in development. If the mail variables are missing, production returns `503 MAIL_NOT_CONFIGURED` instead of claiming a link was sent.
- Direct messages use polling, not WebSockets. The chat poll runs only while the page is visible.
- Guest Explore pages can be up to 60 seconds old, with a stale copy served for up to 10 minutes while a refresh runs.
- Rate limits use express-rate-limit's in-memory store. They reset when the API restarts and are not shared across instances.
- Deleting a post or account removes database records, but ImageKit originals remain at their URLs.
- Moderation uses `moderator` and `admin` roles. The shared operator token remains as a demo path for the public control room; it is not the RBAC source of truth.
- A suspended user submits one appeal at `/appeal` with their email, password, and a 20-1,000 character explanation. A moderator resolves it in the moderation queue. Appeal decisions are not emailed.
- The feed is read-time fan-out, not a timeline store. The benchmark documents the measured read cost and the scale it covers.
- The ImageKit mock is refused in production; uploads still need a live ImageKit key.
- The API runs on a free Render instance, so cold starts can be slow.

## License

MIT. See [LICENSE](LICENSE).
