// The Grailed module: the only thing server.ts imports. Turns a Query into Algolia params and results into Listings.

import { createTransport } from "./transport.ts";
import { toListing, type Listing } from "./listing.ts";
import { quartiles } from "./stats.ts";

export { GrailedError } from "./transport.ts";
export type { Listing } from "./listing.ts";

export const CONDITIONS = ["is_new", "is_gently_used", "is_used", "is_worn", "is_not_specified"] as const;
export const DEPARTMENTS = ["menswear", "womenswear"] as const;

export type Query = {
  text: string;
  condition?: (typeof CONDITIONS)[number][];
  department?: (typeof DEPARTMENTS)[number][];
  sizes?: string[]; // plain sizes, e.g. "m", "xl", "32"
  colors?: string[]; // e.g. "brown"
  minPrice?: number; // USD
  maxPrice?: number;
};

export type Page<T> = { total: number; page: number; pages: number; items: T[] };

export type PriceSummary = {
  matches: number; // every listing matching the query
  min: number | null; // across all matches
  max: number | null;
  avg: number | null;
  sample: { size: number; p25: number; median: number; p75: number; withPriceDrops: number } | null; // from up to 100 listings
};

const PAGE_SIZE = 40;
const SAMPLE_SIZE = 100;

export function createGrailed(deps: { fetch: typeof fetch; now?: () => number; minIntervalMs?: number }) {
  const transport = createTransport({
    fetch: deps.fetch,
    now: deps.now ?? Date.now,
    minIntervalMs: deps.minIntervalMs ?? 1000,
  });

  return {
    async search(q: Query, page = 0): Promise<Page<Listing>> {
      const r = await transport.query(toParams(q, { page, hitsPerPage: PAGE_SIZE }));
      return { total: r.nbHits, page: r.page, pages: r.nbPages, items: r.hits.map(toListing) };
    },

    async priceSummary(q: Query): Promise<PriceSummary> {
      const r = await transport.query(toParams(q, { hitsPerPage: SAMPLE_SIZE, facets: JSON.stringify(["price_i"]) }));
      const all = r.facets_stats?.price_i;
      const prices = r.hits.map((h) => h.price_i as number);
      return {
        matches: r.nbHits,
        min: all?.min ?? null,
        max: all?.max ?? null,
        avg: all?.avg ?? null,
        sample: prices.length
          ? {
              size: prices.length,
              ...quartiles(prices),
              withPriceDrops: r.hits.filter((h) => h.price_drops?.length).length / prices.length,
            }
          : null,
      };
    },

    // Returns when the key expires (ms since epoch).
    useKey(pasted: string): number {
      return transport.useKey(pasted);
    },
  };
}

export type Grailed = ReturnType<typeof createGrailed>;

// Query -> Algolia params string. Same fields always in the same order, so identical queries hit the cache.
function toParams(q: Query, extra: Record<string, string | number>): string {
  const facetFilters = [
    q.condition?.map((v) => `condition:${v}`),
    q.department?.map((v) => `department:${v}`),
    q.sizes?.map((v) => `size:${v.toLowerCase()}`),
    q.colors?.map((v) => `color:${v.toLowerCase()}`),
  ].filter((group) => group && group.length > 0); // each group is OR-ed, groups are AND-ed

  const numericFilters = [
    q.minPrice !== undefined && `price_i>=${q.minPrice}`,
    q.maxPrice !== undefined && `price_i<=${q.maxPrice}`,
  ].filter(Boolean);

  const params = new URLSearchParams({
    query: q.text,
    typoTolerance: "false", // exact words only: complete results, and "j001" doesn't match "j01"
    analytics: "false",
    clickAnalytics: "false",
  });
  if (facetFilters.length) params.set("facetFilters", JSON.stringify(facetFilters));
  if (numericFilters.length) params.set("numericFilters", JSON.stringify(numericFilters));
  for (const [k, v] of Object.entries(extra)) params.set(k, String(v));
  return params.toString();
}