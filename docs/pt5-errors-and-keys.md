# Part 5: Failure path

## What we did

1. Removed the `GRAILED_KEY` env var. The server starts with no key and fetches one on the first call.
2. Added `set_search_key`: the user pastes a `search_key` from DevTools (Network → `keys` → Response). Its description says "never invent one" and "retry the call that failed". Annotations: `readOnlyHint: false`, `idempotentHint: true`.
3. `useKey` rejects malformed or expired keys straight away and returns the expiry.
4. Added `run()` in `server.ts`. A `GrailedError` becomes `{ content, isError: true }` with a helpful message; anything else is logged to stderr and re-thrown.
5. Tried it: a fake key, an expired key, and a raw `{"method":"tools/nope"}` over stdio, which returns a JSON-RPC `-32601`.

## Key learnings

- **Two kinds of error:**
  - **Tool error** (`isError: true`): goes to the **model**, which can recover.
  - **JSON-RPC error**: the client sent a bad message. The **host** handles it, and the model never sees it.
- **Expected failures are designed messages for the model; bugs go to stderr for you.** The SDK turns any thrown error into `isError`, but being explicit keeps bugs from looking like user problems.
- **Error messages are recovery instructions.** The model follows them: "call set_search_key", "retry once".
- **Multi-step recovery is driven only by text.** No code makes the model retry; the description tells it to.
- **Reject bad input when it arrives** (expired key at paste time), not on a later call.
- **Automatic key fetching worked from Node.** The pasted key is the fallback for when Cloudflare blocks it.
