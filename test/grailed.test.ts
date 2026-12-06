import { test } from "node:test";
import assert from "node:assert/strict";
import { createGrailed } from "../src/grailed.ts";
import { fakeFetch, fixture, isAlgoliaCall } from "./fake-fetch.ts";

// Pin the clock an hour before the synthetic key in fixtures/keys.json expires.
const now = () => 1796500000 * 1000 - 60 * 60_000;

// Algolia answers every query with `algoliaFixture`; the key endpoint with the synthetic key.
function setup(algoliaFixture = "search.json") {
  const fake = fakeFetch((url) => (url.includes("/api/algolia/keys") ? fixture("keys.json") : fixture(algoliaFixture)));
  const grailed = createGrailed({ fetch: fake.fetch, now, minIntervalMs: 0 });
  const sentParams = () => new URLSearchParams(JSON.parse(fake.calls.find(isAlgoliaCall)!.body).requests[0].params);
  return { grailed, sentParams };
}

test("search returns trimmed listings with a link to each", async () => {
  const { grailed } = setup();
  const page = await grailed.search({ text: "carhartt jacket" });

  assert.equal(page.items.length, 3);
  assert.ok(page.total > 1000);
  assert.deepEqual(page.items[0], {
    id: "111573000",
    url: "https://www.grailed.com/listings/111573000",
    title: "YOUTH Carhartt denim hooded work wear jacket",
    price: 150,
    size: "xl",
    category: "outerwear.heavy_coats",
    condition: "is_used",
    department: "menswear",
    designers: ["Carhartt", "Vintage"],
    color: "blue",
    location: "United States",
    seller: "ants_haul",
    listedAt: "2026-11-07T02:24:52.995Z",
    priceDrops: [],
    photo: page.items[0].photo, // long CDN URL; just check it's there
  });
  assert.match(page.items[0].photo!, /^https:\/\/media-assets\.grailed\.com\//);
});

test("search sends the text, filters and page as Algolia params, with analytics and typo tolerance off", async () => {
  const { grailed, sentParams } = setup();
  await grailed.search(
    { text: "carhartt jacket", condition: ["is_used", "is_gently_used"], sizes: ["M"], maxPrice: 200 },
    2,
  );

  const p = sentParams();
  assert.equal(p.get("query"), "carhartt jacket");
  assert.equal(p.get("page"), "2");
  assert.equal(p.get("hitsPerPage"), "40");
  assert.equal(p.get("analytics"), "false");
  assert.equal(p.get("typoTolerance"), "false");
  assert.deepEqual(JSON.parse(p.get("facetFilters")!), [
    ["condition:is_used", "condition:is_gently_used"],
    ["size:m"],
  ]);
  assert.deepEqual(JSON.parse(p.get("numericFilters")!), ["price_i<=200"]);
});

test("search without filters sends no filter params", async () => {
  const { grailed, sentParams } = setup();
  await grailed.search({ text: "dickies" });
  const p = sentParams();
  assert.equal(p.get("facetFilters"), null);
  assert.equal(p.get("numericFilters"), null);
});

test("priceSummary combines stats for all matches with quartiles from a sample", async () => {
  const { grailed, sentParams } = setup("price.json");
  const summary = await grailed.priceSummary({ text: "carhartt jacket" });

  assert.deepEqual(summary, {
    matches: 18921,
    min: 10,
    max: 8099,
    avg: 257,
    sample: { size: 100, p25: 100, median: 140, p75: 180, withPriceDrops: 0.55 },
  });
  assert.equal(sentParams().get("hitsPerPage"), "100");
  assert.deepEqual(JSON.parse(sentParams().get("facets")!), ["price_i"]);
});

test("priceSummary with no matches has no stats", async () => {
  const { grailed } = setup("listing-missing.json");
  const summary = await grailed.priceSummary({ text: "nothing matches this" });
  assert.deepEqual(summary, { matches: 0, min: null, max: null, avg: null, sample: null });
});