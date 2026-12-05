import { readFileSync } from "node:fs";

// A stand-in for global fetch: records every call and answers with whatever `respond` returns.
export type Call = { url: string; headers: Record<string, string>; body: string };

export function fakeFetch(respond: (url: string) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({
      url,
      headers: Object.fromEntries(new Headers(init.headers).entries()),
      body: String(init.body ?? ""),
    });
    return respond(url);
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}

export function fixture(name: string, status = 200): Response {
  const body = readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
  const type = name.endsWith(".html") ? "text/html" : "application/json";
  return new Response(body, { status, headers: { "content-type": type } });
}

export function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

export const isKeyCall = (c: Call) => c.url.includes("/api/algolia/keys");
export const isAlgoliaCall = (c: Call) => c.url.includes("algolia.net");
