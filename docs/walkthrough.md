# PhotoSocial — 90-second walkthrough

**Demo access:** the shared demo account is pre-filled on the sign-in page (`demo_photo`). Guests can browse Explore without an account.

Open [photosocial.furqankhan.dev](https://photosocial.furqankhan.dev) beforehand so the free-tier API is awake.

| Time | What to show | What to say |
|---|---|---|
| 0:00–0:10 | Explore as a guest | “A visitor can browse without an account. Explore reads go through a stale-while-revalidate cache — 60 seconds fresh, 10 minutes stale while a refresh runs.” |
| 0:10–0:25 | Sign in → Following feed | “Feed reads batch posts, authors, viewer likes, saves, follows, and comments into a few queries. Pages are cursor-stable on a (createdAt, _id) boundary.” |
| 0:25–0:40 | Publish → like → comment | “One post object powers the feed card, the modal, the saved grid, the share sheet, and the shared link. Likes reconcile optimistically with the server count.” |
| 0:40–0:55 | Messages + notifications | “No socket server. Inbox polls every 20 seconds, the open chat every 5, both skipped while the tab is hidden — the chat poll is incremental with an after cursor.” |
| 0:55–1:10 | Operator queue | “A token-gated queue hides, restores, or dismisses reports. Hiding a post removes it from feed, search, tag samples, and invalidates the guest cache so stale content cannot linger.” |
| 1:10–1:25 | Suspend → sign-in appeal | “Suspension increments tokenVersion, so existing sessions die immediately. The user gets exactly one appeal from the sign-in page.” |
| 1:25–1:30 | Close | “The loop is the product: the same records drive every surface, and moderation has to work inside that loop, not beside it.” |

## If asked for the hardest part

Keeping moderation honest inside a cached read path. A hidden post must vanish from the feed, search, tag samples, direct reads, and the guest cache — and a hidden comment must decrement the visible count. Hide/restore invalidates the cache, and the tests cover each surface.
