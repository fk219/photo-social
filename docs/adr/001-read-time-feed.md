# ADR 001: Read-time feed fan-out

## Context

PhotoSocial has a Following feed and a public Explore feed. The obvious large-scale design is fan-out-on-write: when a member posts, append the post id to every follower's inbox. That makes reads cheap but turns every post into thousands of writes, complicates deletes and edits, and creates a repair problem when a fan-out partially fails.

## Decision

Build feed pages at read time with `fetchPostsPage`. A page query selects posts by cursor, then batches:

- authors by id;
- viewer likes for the page;
- viewer saves for the page;
- viewer follows for the page authors;
- two recent comments per post.

Guest Explore pages are wrapped in a small stale-while-revalidate cache. Following pages are per viewer and are not cached across accounts.

## Consequences

- Writes stay O(1) for a post; deletes and hidden flags take effect on the next read.
- Read cost grows with the page size, not the follower count. The benchmark measures 40.92 ms p50 / 75.26 ms p95 for public pages at 10k posts.
- A production system at much larger scale would need a fan-out or hybrid model, plus a timeline store. The benchmark and limits state that rather than pretending the current design is infinite.
- The cache must be invalidated when moderation hides a post; `clearFeedCache()` is called on hide and restore.
