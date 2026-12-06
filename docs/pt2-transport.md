# Part 2: The transport

## What we did

1. Added tooling: `npm install -D typescript @types/node@22`, with scripts `test` (`node --test test/*.test.ts`) and `typecheck` (`tsc`). In `tsconfig.json`: `noEmit`, `allowImportingTsExtensions`, `erasableSyntaxOnly`, `verbatimModuleSyntax`. Node 22.18+ runs `.ts` files directly.
2. Wrote `test/fake-fetch.ts`: a fake `fetch` that records each call and answers with a fixture.
3. Wrote `test/transport.test.ts` first, then `src/transport.ts` until it passed.

`createTransport({ fetch, now, minIntervalMs })` returns `query(params)` and `useKey(key)`. Behind them:
- **Key lifecycle:** fetch, decode `validUntil`, reuse, refresh 5 minutes early.
- **5-minute response cache.** Checked before getting a key.
- **One request at a time** (a promise queue), at least `minIntervalMs` apart.
- **Honest User-Agent** on every request.
- **Errors:** 403 → `needs_key`; 429, 5xx, network failure or a malformed response → `unavailable`. **No retries.**

## Key learnings

- **Deep module:** two methods hide everything risky. Every request leaves through one function, so the politeness rules can't be bypassed.
- **Inject what varies:** `fetch` (a real seam: the real one plus the fake) and `now` (so tests can jump past expiry). The cache and rate limiter stay internal; each would only ever have one implementation.
- **Fixtures plus a fake `fetch`** make tests offline, fast and deterministic, based on real responses.
- **Errors are named by what the caller should do next** (`needs_key` versus `unavailable`), not by HTTP status.
- **The queue needs `.catch(() => {})`**, or one failed request would make every later one fail too.
- **Use the real clock for pacing, and the injected clock for expiry and the cache.**
