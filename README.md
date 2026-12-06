# reverse-engineered-mcp

I wanted to learn how to build an MCP server, so I picked a website that didn't have one. I watched its network traffic in DevTools to see which APIs it called, and Grailed turned out to be a good candidate: its search runs on Algolia through a public, read-only search key.

## What I did

1. Built a tiny echo MCP server and talked to it by hand in raw JSON-RPC, to see how the protocol works.
2. Mapped Grailed's search APIs and recorded real responses to test against.
3. Wrote the code that talks to Grailed: it gets the key, caches results, makes one request at a time and handles errors.
4. Added the MCP tools and used them from Claude Code.
5. Fixed a bug Claude spotted in the price stats.
6. Logged the protocol traffic to see exactly what happens between Claude and the server.

Notes on each step are in [`docs/`](docs).

## The result

An MCP server that lets Claude search Grailed listings and summarise asking prices.

## Tools

- `search_listings`: search live listings by text, condition, size, colour and price.
- `price_summary`: count, min, max, average and median asking price for a search.
- `set_search_key`: paste in a key from your browser if Grailed blocks the automatic one.

## Architecture

```mermaid
flowchart LR
  Claude["Claude Code"] -- "MCP (stdio)" --> server["server.ts<br/>the tools"]
  server --> grailed["grailed.ts<br/>search + price summary"]
  grailed --> transport["transport.ts<br/>key, cache, rate limit"]
  transport --> keys["Grailed<br/>key endpoint"]
  transport --> algolia["Algolia<br/>search"]
```

## Running it

```bash
npm install
npm test
claude mcp add grailed -- node /absolute/path/to/src/server.ts
```

Then ask Claude something like "what's a fair asking price for a used Carhartt J001 in M?"
