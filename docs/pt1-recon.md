# Part 1: Recon and fixtures

## What we did

1. Opened `grailed.com/shop?query=…` with DevTools → Network. Search makes two calls:
   - `POST https://www.grailed.com/api/algolia/keys` → `{"data":{"search_key":"…","expires_at":"…"}}`
   - `POST https://mnrwefss2q-dsn.algolia.net/1/indexes/*/queries`, which is the actual search, on Algolia.
2. Replayed both from the terminal with an honest User-Agent:
   ```bash
   curl -s -X POST https://www.grailed.com/api/algolia/keys -H 'Content-Type: application/json' -A 'grailed-mcp (personal project)'
   ```
   ```bash
   curl -s "https://mnrwefss2q-dsn.algolia.net/1/indexes/*/queries" \
     -H "x-algolia-application-id: MNRWEFSS2Q" -H "x-algolia-api-key: $KEY" -A 'grailed-mcp (personal project)' \
     -d '{"requests":[{"indexName":"Listing_by_listing_quality_production","params":"query=carhartt%20jacket&hitsPerPage=3&analytics=false"}]}'
   ```
3. Recorded five responses (search, facets, listing by `objectID`, a missing listing, and price stats) into `recordings/` (git-ignored).
4. Trimmed them into `test/fixtures/`, removing internal `DZ_*` fields and replacing the IP in echoed params with `127.0.0.1`. `keys.json` is a **synthetic** key; `keys-403.html` is a minimal Cloudflare block page.

## The API

| | |
|---|---|
| Key | base64 of `<64-hex HMAC>validUntil=<unix s>&userToken=<IP>`. Lasts about 1 hour, tied to the caller's IP, read-only |
| Index | `Listing_by_listing_quality_production` |
| Useful params | `query`, `page`, `hitsPerPage`, `facetFilters`, `numericFilters`, `facets`, `filters=objectID:<id>`, `analytics=false`, `typoTolerance=false` |
| Enums | condition: `is_new`, `is_gently_used`, `is_used`, `is_worn`, `is_not_specified`; department: `menswear`, `womenswear` |
| Plain facets | `size` (`m`, `xl`, `32`), `color` (`brown`) |
| Hit fields used | `id`, `title`, `price`, `size`, `category_path`, `condition`, `department`, `designers[].name`, `color`, `location`, `user.username`, `created_at`, `price_drops`, `cover_photo.url` |

## Key learnings

- **The Algolia key is a "secured API key"** made for browsers: read-only, signed, short-lived. Grailed exposing it is intended, not a leak.
- **Bot protection depends on the client.** The key endpoint returned a Cloudflare 403 to `curl` but 200 to Node's `fetch`, both with the same honest User-Agent. Algolia itself isn't behind Cloudflare. Don't fake headers to get past a block.
- **Some data is behind a login on purpose** (sold listings), so we left it out rather than work around it.
- **Read the response metadata.** `facets_stats` gives min, max and average over *all* matches; `exhaustive` says whether Algolia finished searching (see part 4).
- **Pagination stops at about 1,000 results.** Narrow with filters instead.
- **Prefer plain fields to opaque codes:** `size: "m"` instead of `category_size: "outerwear.m"`.
