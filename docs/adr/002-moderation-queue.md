# ADR 002: Moderator queue with hide and restore

## Context

The app let members report posts, comments and users, but a report was a write-only record. Nothing could review it, nothing changed after review, and there was no way to remove abusive content from feeds. "Report submitted" was a dead end.

## Decision

Add a moderation queue behind either a separate `x-moderation-token` header or a signed-in user with the stored role `moderator`/`admin`:

- `GET /api/moderation/reports` lists reports by status and target type, with a target preview.
- `GET /api/moderation/stats` counts open/resolved/dismissed and open reports by type.
- `PATCH /api/moderation/reports/:reportId` accepts `hide`, `restore`, `dismiss`, `suspend`, or `reinstate` with a note.
- `PATCH /api/moderation/users/:username/suspend` and `/reinstate` act directly on an account.
- `GET /api/moderation/appeals` lists pending appeals; `PATCH /api/moderation/appeals/:username` accepts or rejects one.

Hiding a post sets `hidden: true`; hiding a comment does the same and recomputes the post's visible comment count. The feed, search, tag sample, direct post read and comment reads exclude hidden content. Hide/restore clears the guest feed cache.

A user report can suspend the account. Suspension increments `tokenVersion`, so every existing session is rejected, and the account cannot sign in. `AUTO_SUSPEND_REPORT_THRESHOLD` (default 5) triggers the same state after repeated open reports. A suspended user can submit one appeal with their email and password; a moderator accepts or rejects it with a note.

The operator token is compared in constant time. In production it must be configured; in development the documented demo token is used.

## Consequences

- A report now has an owner, a status, a resolution note, and an audit timestamp.
- Moderation actions are reversible.
- Hidden content is filtered at query time, so no follower inboxes need repair.
- Suspended accounts lose every existing session and cannot sign in until reinstated or an appeal is accepted.
- The queue is an operator surface, not a full trust-and-safety product. Audit export and per-moderator action history beyond `resolvedBy` are still future work.
- If a post is hidden, its comments remain in the database but are unreachable through the public post route.
