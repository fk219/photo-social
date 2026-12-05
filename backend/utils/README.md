# Backend utilities

Shared helpers used by the routes and controllers.

## Files

- `cursor.js` — cursor encoding and decoding for stable pagination.
- `feedCache.js` — process-local stale-while-revalidate cache for guest Explore.
- `postFeed.js` — batched feed query and cursor page assembly.
- `postPipeline.js` — shared post aggregation stages.
- `social.js` — follow, block and visibility helpers.
- `notify.js` — notification creation helpers.
- `upload.js` — multer memory upload and image validation.
- `imagekit.js` — ImageKit client wrapper.
- `recovery.js` — reset-token generation, hashing, expiry and case-insensitive email lookup.
- `mail.js` — log or Resend transport for reset mail, with production fail-closed checks.
