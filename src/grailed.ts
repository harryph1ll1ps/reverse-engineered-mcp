// The Grailed module: the only thing server.ts imports. Turns a Query into Algolia params and results into Listings.

import { createTransport } from "./transport.ts";
import { toListing, type Listing } from "./listing.ts";

export { GrailedError } from "./transport.ts";
export type { Listing } from "./listing.ts";

export const CONDITIONS = ["is_new", "is_gently_used", "is_used", "is_worn", "is_not_specified"] as const;
export const DEPARTMENTS = ["menswear", "womenswear"] as const;

export type Query = {
  text: string;
  condition?: (typeof CONDITIONS)[number][];
  department?: (typeof DEPARTMENTS)[number][];
  sizes?: string[]; // facet values, e.g. "outerwear.m"
  categories?: string[]; // e.g. "outerwear.heavy_coats"
  designers?: string[]; // e.g. "Carhartt"
  colors?: string[];
  minPrice?: number; // USD
  maxPrice?: number;
};

export type Page<T> = { total: number; page: number; pages: number; items: T[] };

const PAGE_SIZE = 40;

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
    useKey(pasted: string): void {
      transport.useKey(pasted);
    },
  };
}

export type Grailed = ReturnType<typeof createGrailed>;

// Query -> Algolia params string. Same fields always in the same order, so identical queries hit the cache.
function toParams(q: Query, extra: Record<string, string | number>): string {
  const facetFilters = [
    q.condition?.map((v) => `condition:${v}`),
    q.department?.map((v) => `department:${v}`),
    q.sizes?.map((v) => `category_size:${v}`),
    q.categories?.map((v) => `category_path:${v}`),
    q.designers?.map((v) => `designers.name:${v}`),
    q.colors?.map((v) => `color:${v}`),
  ].filter((group) => group && group.length > 0); // each group is OR-ed, groups are AND-ed

  const numericFilters = [
    q.minPrice !== undefined && `price_i>=${q.minPrice}`,
    q.maxPrice !== undefined && `price_i<=${q.maxPrice}`,
  ].filter(Boolean);

  const params = new URLSearchParams({ query: q.text, analytics: "false", clickAnalytics: "false" });
  if (facetFilters.length) params.set("facetFilters", JSON.stringify(facetFilters));
  if (numericFilters.length) params.set("numericFilters", JSON.stringify(numericFilters));
  for (const [k, v] of Object.entries(extra)) params.set(k, String(v));
  return params.toString();
}