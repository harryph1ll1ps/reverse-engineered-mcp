# Part 4: Price summary and a lean toolset

## What we did

1. `src/stats.ts`: `quartiles(prices)` → p25, median and p75 (linear interpolation).
2. `grailed.priceSummary(query)`: **one** request with `hitsPerPage=100` and `facets=["price_i"]`. It returns `matches`, and min, max and average over **all** matches (from `facets_stats`), plus a labelled `sample` (size, quartiles, share with price drops).
3. Switched the size filter to the plain `size` facet (`"m"`), lowercased.
4. Gave `search_listings` and `price_summary` **one shared query schema**. The `price_summary` description says "asking prices, not sale prices; say the median comes from a sample".
5. **Fixed a bug the model found:** `price_summary` reported 11 matches but quartiles over 6. Algolia's `exhaustive: {nbHits: false, typo: false}` showed it had stopped the search early because of typo tolerance. Sending `typoTolerance=false` returned all 11, and also stopped "j001" matching "j01".

## Key learnings

- **Fewer, better tools.** We dropped `get_filter_options` (plain sizes made it unnecessary) and `get_listing` (it repeated search data). Every tool definition costs context for the whole session: `tools/list` went from 5.8 KB to 2.9 KB.
- **Fix confusing input before adding a tool to explain it.**
- **Do the maths on the server.** Models are unreliable at arithmetic over dozens of numbers, and a summary is about 150 bytes against about 19 KB for a page of listings.
- **Keep "all matches" and "sample" separate in the output shape**, and give everything as `null` when there's nothing to report.
- **Descriptions can shape how the model reports results**, not just how it calls the tool.
- **Honest, consistent output lets the model catch your bugs** (`total: 11` next to 6 items).
- **Diagnose with live data and remove one variable at a time.** The first two theories (relevant sort, deduplication) were wrong.
