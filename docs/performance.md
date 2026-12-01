# PhotoSocial feed and moderation evidence

Measured on 1 December 2026 with `backend/scripts/benchmark-feed.js`.

## Setup

| Item | Value |
|---|---|
| Runtime | Node.js 22, Windows 11 |
| Database | In-process MongoDB (`mongodb-memory-server`) |
| Seed | 200 users, 10,000 posts, 10,000 likes, 5,000 comments, 3,000 follows |
| Viewer | One of 50 benchmark followers |
| Pages | 20 pages × 20 posts = 400 posts |
| Read path | `fetchPostsPage`, including authors, viewer likes, saves, follows, two recent comments, thumbnails |
| Cache | Bypassed; every page hits MongoDB |
| Metric | Wall-clock per feed page |

## Results

### Public Explore pages

| Metric | Result |
|---|---:|
| Pages | 20 |
| Posts | 400 |
| p50 | **40.92 ms** |
| p95 | **75.26 ms** |
| Mean | 35.80 ms |
| Posts/s | **559** |

### Following pages

| Metric | Result |
|---|---:|
| Pages | 20 |
| Posts | 400 |
| p50 | **51.83 ms** |
| p95 | **111.89 ms** |
| Mean | 61.40 ms |
| Posts/s | **326** |

Heap after the run: **168.1 MB**.

## What this shows

- The feed is a **read-time fan-out**. A page fetches the post slice, then batches authors, viewer likes, viewer saves, viewer follows, and recent comments into a small number of queries. It does not fan out a copy of every post to every follower on write.
- Following pages are slower because the author filter reduces the candidate set and adds a follow lookup. Both remain under 112 ms at p95 in this fixture.
- Guest Explore reads can be served from the in-memory SWR cache; this benchmark deliberately bypasses it, so the numbers are the uncached path.
- The 10,000-post fixture is large enough to exercise cursor paging and batching, but it is not a production capacity claim.
- A fan-out-on-write model would trade write cost and storage for lower read latency. At this size the read-time batch is simpler and keeps edits/deletes consistent without repairing thousands of inboxes.

## Correctness evidence

The API suite covers:

- cursor-stable feed pages with no repeated posts;
- a reported post disappearing from feed, search and direct reads after moderator hide;
- a hidden comment disappearing from the thread and decrementing the post count;
- a blocked author disappearing from the viewer's feed and search;
- restore and dismiss paths in the moderation queue.

The browser test covers demo login, seeded feed, photo publish with the ImageKit test hook, like, save, and search.
