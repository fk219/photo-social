# PhotoSocial architecture

## Goal

Keep a full social loop coherent: photos, stories, comments, likes, saves, follows, messages, notifications, search and moderation all reference the same post and user records, while feed reads stay paginated and cheap enough to demo.

## Runtime shape

```
React SPA (Vercel)
  │ GET  /api/posts/feed?scope=all|following
  │ POST /api/posts              multipart photo
  │ POST /api/posts/:id/comments
  │ GET  /api/moderation/reports (operator)
  ▼
Express API (Render)
  ├─ helmet, CORS allowlist, origin check, rate limits
  ├─ cookie JWT + tokenVersion + blacklist
  ├─ multer -> signature check -> ImageKit
  ├─ post/comment/report controllers
  ├─ feed batch reader + SWR guest cache
  └─ moderation queue (token-gated)
  ▼
MongoDB Atlas
  users, posts, comments, likes, commentLikes, saves, follows, blocks,
  stories, conversations, messages, notifications, reports, blacklist
```

## Feed read path

`fetchPostsPage` is the core read model:

1. Select `limit + 1` posts by `(createdAt, _id)` cursor, excluding `hidden` posts.
2. Batch-load authors, viewer likes, viewer saves.
3. Batch-load the viewer's follows for the page authors.
4. Batch-load up to two recent visible comments per post.
5. Return posts plus a `nextCursor`.

Guest Explore pages are wrapped in `getOrLoadPublicFeed`: 60 seconds fresh, up to 10 minutes stale while a refresh runs. Following pages are per-viewer and are not shared.

Moderation hide/restore calls `clearFeedCache()` so a hidden post cannot stay in the guest cache.

## Moderation flow

1. A member reports a post, comment or user via `POST /api/users/:username/report`.
2. A report stores reporter, target type, target id, reason, and `status: open`.
3. An operator reads `GET /api/moderation/reports` with `x-moderation-token`.
4. `PATCH /api/moderation/reports/:id` with `hide`:
   - sets `hidden: true` on a post or comment;
   - recomputes the post's visible `commentsCount` for a comment;
   - clears the feed cache;
   - marks the report `resolved`, with note, operator and timestamp.
5. `restore` reverses the hidden flag; `dismiss` closes the report without changing content.

User reports can be resolved or dismissed but not auto-suspended. That gap is documented rather than hidden.

## Data invariants

- `posts.hidden` and `comments.hidden` default false; feed/search/post/comment reads exclude hidden rows.
- `likes` and `saves` are unique per user/post; counters are denormalized but recomputed on write.
- `follows` use `status` (`approved` / `rejected`); feed and counts exclude rejected rows.
- `blocks` are checked on feed, post detail, likes, comments, follows, search and reports.
- Stories use a MongoDB TTL index for 24-hour expiry.
- Sessions carry `tokenVersion`; a password change, password reset or logout blacklists or versions out the token.

## Tests and evidence

- 46 API tests: health, guest feed, auth guards, registration, login, profile, post authorization, search, cursor pagination, moderation hide/restore, comment hide, block filtering, and password recovery.
- Playwright: demo login, seeded feed, photo publish through the ImageKit mock, like, save, search, and a password reset through the token test hook.
- Feed benchmark: 10,000 posts / 10,000 likes / 5,000 comments / 3,000 follows; public p50 40.92 ms, p95 75.26 ms; following p50 51.83 ms, p95 111.89 ms.
- Full numbers and caveats: `performance.md`.

## Limits

- Read-time fan-out, not a timeline store. Larger follower graphs would need a hybrid fan-out.
- Guest feed cache is process-local; multiple instances do not share it.
- Rate limits are process-local.
- ImageKit is a hard external dependency for uploads; the test hook is refused in production.
- No email verification, WebSocket messaging, or fully automated suspension review. Password reset email is opt-in and fails closed in production until Resend is configured.
- Media originals are not deleted when a post is deleted; only database records are removed.
- No raw image moderation; hiding is operator-driven.
