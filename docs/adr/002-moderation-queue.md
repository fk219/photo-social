# ADR 002: Moderator queue with hide and restore

## Context

The app let members report posts, comments and users, but a report was a write-only record. Nothing could review it, nothing changed after review, and there was no way to remove abusive content from feeds. "Report submitted" was a dead end.

## Decision

Add a moderation queue behind a separate `x-moderation-token` header:

- `GET /api/moderation/reports` lists reports by status and target type, with a target preview.
- `GET /api/moderation/stats` counts open/resolved/dismissed and open reports by type.
- `PATCH /api/moderation/reports/:reportId` accepts `hide`, `restore`, or `dismiss` with a note.

Hiding a post sets `hidden: true`; hiding a comment does the same and recomputes the post's visible comment count. The feed, search, tag sample, direct post read and comment reads exclude hidden content. Hide/restore clears the guest feed cache. User reports cannot be auto-suspended; they can be resolved or dismissed with a note.

The token is compared in constant time. In production it must be configured; in development the documented demo token is used.

## Consequences

- A report now has an owner, a status, a resolution note, and an audit timestamp.
- Moderation actions are reversible.
- Hidden content is filtered at query time, so no follower inboxes need repair.
- The queue is an operator surface, not a full trust-and-safety product. There is no appeal workflow, audit export, or per-moderator identity beyond `resolvedBy: operator`.
- If a post is hidden, its comments remain in the database but are unreachable through the public post route.
