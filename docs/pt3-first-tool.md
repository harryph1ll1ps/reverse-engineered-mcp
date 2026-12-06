# Part 3: First tool, end to end

## What we did

1. `src/listing.ts`: `toListing(hit)` turns a raw hit (about 70 fields) into a 15-field `Listing` with a `url`.
2. `src/grailed.ts`: `createGrailed({ fetch })`, the only thing the server imports. `toParams` turns a `Query` into Algolia params: `facetFilters` (OR inside a group, AND between groups), `numericFilters` for price, and `analytics=false`, always in the same order so the cache works.
3. `test/grailed.test.ts`: tests through `createGrailed`, with the clock pinned so the synthetic key never expires.
4. `src/server.ts`: registered `search_listings`, with a zod schema, model-facing descriptions, `annotations: { readOnlyHint: true, openWorldHint: true }`, and a two-line handler.
5. Tried it in the Inspector, then registered it with Claude Code:
   ```bash
   claude mcp add grailed -- node /absolute/path/to/src/server.ts
   ```
   With `-e`, the server name must come **before** `-e KEY=value`, because `-e` takes several values.

## Key learnings

- **Descriptions are the tool's interface to the model.** Making them vague, then precise, visibly changes the arguments the model chooses.
- **Trim results for the model.** Every field costs context tokens on every call.
- **Keep the MCP layer thin.** The handler unpacks arguments, makes one module call and wraps the result. Query building and field mapping live in the module.
- **Annotations are hints to the host**, not the model (e.g. read-only, so it can skip permission prompts).
- **Hosts pass config to servers through environment variables** (`-e`).
- **Servers start once per session**, so a description change needs a restart.
