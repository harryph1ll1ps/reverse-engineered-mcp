// Everything that leaves the process goes through here: key lifecycle, cache, pacing, error mapping.

const KEY_URL = "https://www.grailed.com/api/algolia/keys";
const ALGOLIA_URL = "https://mnrwefss2q-dsn.algolia.net/1/indexes/*/queries";
const APP_ID = "MNRWEFSS2Q";
const INDEX = "Listing_by_listing_quality_production";
const USER_AGENT = "grailed-mcp (personal project)";
const KEY_REFRESH_MARGIN_MS = 5 * 60_000;
const CACHE_TTL_MS = 5 * 60_000;

export class GrailedError extends Error {
  kind: "needs_key" | "unavailable"; // if "unavailable", give up... otherwise a key is needed
  constructor(kind: "needs_key" | "unavailable", message: string) {
    super(message);
    this.kind = kind;
  }
}

// The parts of an Algolia result we rely on. Hits stay loosely typed; listing.ts gives them shape.
export type AlgoliaResult = {
  hits: Record<string, any>[];
  nbHits: number;
  page: number;
  nbPages: number;
  facets?: Record<string, Record<string, number>>;
  facets_stats?: Record<string, { min: number; max: number; avg: number; sum: number }>;
};

export type TransportDeps = {
  fetch: typeof fetch;
  now: () => number;
  minIntervalMs: number;
};

type Key = { value: string; validUntilMs: number };


const needsKey = (why: string) =>
  new GrailedError(
    "needs_key",
    `${why} Open grailed.com/shop in your browser, copy search_key from the "keys" request in DevTools, then call set_search_key.`,
  );



export function createTransport(deps: TransportDeps) {
  let key: Key | null = null;
  const cache = new Map<string, { fetchedAt: number; result: AlgoliaResult }>();
  let queue: Promise<unknown> = Promise.resolve();
  let lastCallAt = -Infinity;

  // Every upstream request waits its turn, at least minIntervalMs after the previous one.
  async function paced(url: string, init: RequestInit): Promise<Response> {
    const wait = lastCallAt + deps.minIntervalMs - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCallAt = performance.now();
    try {
      return await deps.fetch(url, { ...init, headers: { "user-agent": USER_AGENT, ...init.headers } });
    } catch {
      throw new GrailedError("unavailable", "Couldn't reach Grailed. Check your connection and try again later.");
    }
  }

  async function currentKey(): Promise<string> {
    if (key && deps.now() < key.validUntilMs - KEY_REFRESH_MARGIN_MS) return key.value;
    key = null;
    const res = await paced(KEY_URL, { method: "POST", headers: { "content-type": "application/json" } });
    if (res.status === 403) throw needsKey("Grailed blocked the request for a search key.");
    if (!res.ok) throw new GrailedError("unavailable", `Grailed's key endpoint returned HTTP ${res.status}. Not retrying.`);
    const body = (await res.json()) as { data?: { search_key?: string } };
    key = parseKey(body.data?.search_key ?? "");
    if (!key) throw new GrailedError("unavailable", "Grailed's key endpoint returned an unexpected response.");
    return key.value;
  }

  async function send(params: string): Promise<AlgoliaResult> {
    const hit = cache.get(params);

    // get the cached result if the query ran less than 5 mins ago
    if (hit && deps.now() - hit.fetchedAt < CACHE_TTL_MS) return hit.result;

    const apiKey = await currentKey();
    const res = await paced(ALGOLIA_URL, {
      method: "POST",
      headers: { "x-algolia-application-id": APP_ID, "x-algolia-api-key": apiKey },
      body: JSON.stringify({ requests: [{ indexName: INDEX, params }] }),
    });
    if (res.status === 403) {
      key = null;
      throw needsKey("Algolia rejected the search key (it has probably expired). Retrying once may fetch a fresh key automatically; if not:");
    }
    if (!res.ok) throw new GrailedError("unavailable", `Grailed search returned HTTP ${res.status}. Not retrying.`);
    const result = ((await res.json()) as { results?: AlgoliaResult[] }).results?.[0];
    if (!result || !Array.isArray(result.hits)) {
      throw new GrailedError("unavailable", "Grailed search returned an unexpected response.");
    }

    // cache the successes
    cache.set(params, { fetchedAt: deps.now(), result });
    return result;
  }

  return {
    // Run one Algolia query. `params` is an encoded Algolia params string, e.g. "query=carhartt&hitsPerPage=40".
    query(params: string): Promise<AlgoliaResult> {
      const run = queue.then(() => send(params)); // one request at a time, in order
      queue = run.catch(() => {});
      return run;
    },
    // Use a key copied from the browser instead of fetching one. Returns when it expires (ms since epoch).
    useKey(pasted: string): number {
      const parsed = parseKey(pasted.trim());
      if (!parsed) throw needsKey("That doesn't look like a Grailed search key.");
      if (deps.now() >= parsed.validUntilMs - KEY_REFRESH_MARGIN_MS) throw needsKey("That key has expired.");
      key = parsed;
      return parsed.validUntilMs;
    },
  };
}

// A secured key is base64("<64 hex chars>validUntil=<unix seconds>&userToken=<ip>").
function parseKey(value: string): Key | null {
  const decoded = Buffer.from(value, "base64").toString("utf8");
  const match = /^[0-9a-f]{64}validUntil=(\d+)/.exec(decoded);
  return match ? { value, validUntilMs: Number(match[1]) * 1000 } : null;
}