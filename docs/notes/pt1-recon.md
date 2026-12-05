# Part 1: Recon and fixtures

## What we did

- Retested `POST grailed.com/api/algolia/keys` once with an honest User-Agent (`grailed-mcp (personal project)`): **403, Cloudflare "Attention Required!" page.** The earlier 200 used a browser-like User-Agent.
- Copied a key from the browser (DevTools → Network → `keys`) and replayed Algolia queries from curl with the honest User-Agent: **all worked.** Algolia isn't behind Cloudflare.
- Recorded 5 responses into `recordings/` (git-ignored), then trimmed them into `test/fixtures/`.

## Decisions this settles

- **The pasted key is the main path.** The MCP still tries the key endpoint once per key lifetime, but expects `needs_key` → `set_search_key`.
- **The `objectID` filter works with a secured key**, so `listing(id)` uses the same `queries` endpoint as everything else.

## The API

| | |
|---|---|
| Key endpoint | `POST https://www.grailed.com/api/algolia/keys` → `{data:{search_key, expires_at}}` (403 to non-browsers) |
| Search endpoint | `POST https://mnrwefss2q-dsn.algolia.net/1/indexes/*/queries` |
| Headers | `x-algolia-application-id: MNRWEFSS2Q`, `x-algolia-api-key: <key>` |
| Body | `{"requests":[{"indexName":"Listing_by_listing_quality_production","params":"<url-encoded>"}]}` |
| Key format | base64 of `<64-hex HMAC>validUntil=<unix>&userToken=<your IP>`; about 1 hour, tied to your IP |

Useful params: `query`, `page` (0-based), `hitsPerPage`, `facets=["*"]` or `["price_i"]`, `maxValuesPerFacet`, `filters=objectID:<id>`, `facetFilters`, `numericFilters`, `analytics=false`, `clickAnalytics=false`.

## Enum values (from facets)

- **condition:** `is_new`, `is_gently_used`, `is_used`, `is_worn`, `is_not_specified`
- **department:** `menswear`, `womenswear`

## Live facet fields (use `get_filter_options`)

`category` (`outerwear`), `category_path` (`outerwear.light_jackets`), `category_size` (`outerwear.m`), `size` (`m`), `color` (`brown`), `designers.name` (`Carhartt`), `location` (`United States`, `Europe`, …), `strata` (`hype`/`basic`/`grailed`), `badges`, `marketplace`, `price_i`.

## Hit fields we map to `Listing`

`objectID`/`id`, `title`, `price` (USD), `size`, `category`, `category_size`, `condition`, `department`, `designers[].name`, `color`, `location`, `cover_photo.url`, `user.username` (**the seller field**), `created_at`, `bumped_at`, `price_drops` (array), `shipping.<region>.amount`.

Extras worth considering: `user.seller_score.rating_average`, `user.trusted_seller`, `makeoffer`, `buynow`.

Listing URL: `https://www.grailed.com/listings/<id>`.

## Observations

- **`facets_stats` works:** `{"price_i":{"min":10,"max":8099,"avg":257,"sum":…}}` across all 18,921 matches.
- **Pagination is capped near 1,000 results** (3 per page → 334 pages), so deep paging isn't possible. Use filters to narrow results instead.
- **Grailed adds its own ranking rules:** the echoed `params` show `optionalFacetFilters=["designers.name:carhartt"]` that we never sent (an Algolia Rule on the index).
- **Algolia echoes the key's `userToken` (your IP) in `params`.** It's scrubbed to `127.0.0.1` in the fixtures.
- **About 70 fields per hit,** including internal `DZ_*` enrichment fields. These are removed from the fixtures.

## Fixtures (`test/fixtures/`)

| File | Serves | Notes |
|---|---|---|
| `search.json` | `search()` | 3 hits, `DZ_*`/highlight fields removed |
| `facets.json` | `filterOptions()` | Every facet, up to 50 values each |
| `listing.json` / `listing-missing.json` | `listing()` | 1 hit / 0 hits |
| `price.json` | `priceSummary()` | 100 hits reduced to `id`, `price_i`, `price_drops`, plus `facets_stats` |
| `keys.json` | key endpoint, 200 | **Synthetic** key: `validUntil=1796500000`, `userToken=127.0.0.1` |
| `keys-403.html` | key endpoint, 403 | Minimal Cloudflare block page |
