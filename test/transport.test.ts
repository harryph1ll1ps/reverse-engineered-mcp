import { test } from "node:test";
import assert from "node:assert/strict";
import { createTransport, GrailedError } from "../src/transport.ts";
import { fakeFetch, fixture, jsonResponse, isKeyCall, isAlgoliaCall } from "./fake-fetch.ts";

// The synthetic key in fixtures/keys.json says validUntil=1796500000 (seconds).
const VALID_UNTIL_MS = 1796500000 * 1000;
const MIN = 60_000;
const SEARCH = "query=carhartt%20jacket&hitsPerPage=3";
const OTHER = "query=dickies&hitsPerPage=3";

// Grailed answers the key endpoint; Algolia answers with the search fixture.
const happyPath = (url: string) =>
  url.includes("/api/algolia/keys") ? fixture("keys.json") : fixture("search.json");

function setup(respond = happyPath) {
  let t = VALID_UNTIL_MS - 60 * MIN; // start with an hour left on the key
  const fake = fakeFetch(respond);
  const transport = createTransport({ fetch: fake.fetch, now: () => t, minIntervalMs: 0 });
  return { transport, calls: fake.calls, advance: (ms: number) => (t += ms) };
}

async function rejectsWith(p: Promise<unknown>, kind: GrailedError["kind"]) {
  await assert.rejects(p, (e: unknown) => e instanceof GrailedError && e.kind === kind);
}

test("returns the first Algolia result", async () => {
  const { transport } = setup();
  const result = await transport.query(SEARCH);
  assert.equal(result.hits.length, 3);
  assert.ok(result.nbHits > 0);
});

test("sends the key, app id, index and an honest User-Agent", async () => {
  const { transport, calls } = setup();
  await transport.query(SEARCH);
  const algolia = calls.find(isAlgoliaCall)!;
  assert.equal(algolia.headers["x-algolia-application-id"], "MNRWEFSS2Q");
  assert.ok(algolia.headers["x-algolia-api-key"]);
  assert.match(algolia.headers["user-agent"], /grailed-mcp/);
  const body = JSON.parse(algolia.body);
  assert.equal(body.requests[0].indexName, "Listing_by_listing_quality_production");
  assert.equal(body.requests[0].params, SEARCH);
});

test("fetches a key once and reuses it", async () => {
  const { transport, calls } = setup();
  await transport.query(SEARCH);
  await transport.query(OTHER);
  assert.equal(calls.filter(isKeyCall).length, 1);
  assert.equal(calls.filter(isAlgoliaCall).length, 2);
});

test("refreshes the key 5 minutes before it expires", async () => {
  const { transport, calls, advance } = setup();
  await transport.query(SEARCH);
  advance(56 * MIN); // 4 minutes left
  await transport.query(OTHER);
  assert.equal(calls.filter(isKeyCall).length, 2);
});

test("serves an identical query from cache for 5 minutes", async () => {
  const { transport, calls, advance } = setup();
  await transport.query(SEARCH);
  advance(4 * MIN);
  await transport.query(SEARCH);
  assert.equal(calls.filter(isAlgoliaCall).length, 1);
  advance(2 * MIN);
  await transport.query(SEARCH);
  assert.equal(calls.filter(isAlgoliaCall).length, 2);
});

test("a blocked key endpoint means needs_key, and Algolia is never called", async () => {
  const { transport, calls } = setup((url) =>
    url.includes("/api/algolia/keys") ? fixture("keys-403.html", 403) : fixture("search.json"),
  );
  await rejectsWith(transport.query(SEARCH), "needs_key");
  assert.equal(calls.filter(isAlgoliaCall).length, 0);
});

test("a pasted key skips the key endpoint", async () => {
  const { transport, calls } = setup();
  const pasted = (await fixture("keys.json").json()).data.search_key;
  assert.equal(transport.useKey(pasted), VALID_UNTIL_MS);
  await transport.query(SEARCH);
  assert.equal(calls.filter(isKeyCall).length, 0);
  assert.equal(calls.find(isAlgoliaCall)!.headers["x-algolia-api-key"], pasted);
});

test("a pasted key that isn't a Grailed key is rejected", () => {
  const { transport } = setup();
  assert.throws(() => transport.useKey("not-a-key"), (e: unknown) => e instanceof GrailedError && e.kind === "needs_key");
});

test("a pasted key that has already expired is rejected", async () => {
  const { transport, advance } = setup();
  const pasted = (await fixture("keys.json").json()).data.search_key;
  advance(58 * MIN); // 2 minutes left: inside the refresh margin, so not worth using
  assert.throws(() => transport.useKey(pasted), (e: unknown) => e instanceof GrailedError && e.kind === "needs_key");
});

test("Algolia rejecting the key means needs_key", async () => {
  const { transport } = setup((url) =>
    url.includes("/api/algolia/keys")
      ? fixture("keys.json")
      : jsonResponse({ message: "Invalid Application-ID or API key", status: 403 }, 403),
  );
  await rejectsWith(transport.query(SEARCH), "needs_key");
});

test("rate limited means unavailable, after exactly one call", async () => {
  const { transport, calls } = setup((url) =>
    url.includes("/api/algolia/keys") ? fixture("keys.json") : jsonResponse({ message: "Too many requests" }, 429),
  );
  await rejectsWith(transport.query(SEARCH), "unavailable");
  assert.equal(calls.filter(isAlgoliaCall).length, 1);
});

test("a network failure means unavailable", async () => {
  const { transport } = setup(() => {
    throw new TypeError("fetch failed");
  });
  await rejectsWith(transport.query(SEARCH), "unavailable");
});
