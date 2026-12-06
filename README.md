# reverse-engineered-mcp

I wanted to learn how to build an MCP server, so I picked a website that didn't have one (Grailed). I watched its network traffic in DevTools to see which APIs it called. I then created an MCP server that lets Claude search Grailed listings and summarise asking prices.

Tools:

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
