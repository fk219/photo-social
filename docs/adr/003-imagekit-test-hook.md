# ADR 003: Test-only ImageKit mock, real path unchanged

## Context

Creating a post requires an ImageKit upload. Browser tests and API tests should not need a live media account, network access, or a paid upload. Mocking the upload inside the controller would hide the validation and storage boundary.

## Decision

Keep the production path in `uploadImageBuffer` and add a narrow test hook:

```js
if (process.env.IMAGEKIT_MOCK === "1" && process.env.NODE_ENV !== "production") {
  return { url: `https://ik.mock.local/...`, fileId: ... };
}
```

The mock is refused in production. It preserves the MIME/signature validation and the controller flow, and returns a deterministic URL that the feed can store and render (the image itself is unavailable, so the UI uses its fallback tile).

## Consequences

- Playwright can publish a real post through the real route without touching ImageKit.
- API tests exercise the same controller and database writes.
- The mock does not prove ImageKit availability, image transformation, or CDN delivery. Those remain production dependencies.
- A production deployment without an ImageKit key still fails at the real upload step, as it should.
