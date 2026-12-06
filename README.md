# reverse-engineered-mcp



I wanted to learn how to build an MCP server, so I picked a website that didn't have one (Grailed). I watched its network traffic in DevTools to see which APIs it called. I then created an MCP server that lets Claude search Grailed listings and summarise asking prices.

Tools:

- `search_listings`: search live listings by text, condition, size, colour and price.
- `price_summary`: count, min, max, average and median asking price for a search.
- `set_search_key`: paste in a key from your browser if Grailed blocks the automatic one.

<img width="1168" height="654" alt="Screenshot 2026-12-06 at 2 55 44 pm" src="https://github.com/user-attachments/assets/37b02376-5d60-401f-a960-b59015362f69" />
<img width="1164" height="723" alt="Screenshot 2026-12-06 at 2 56 30 pm" src="https://github.com/user-attachments/assets/e5d2c327-c98e-415a-b09b-9d9a4b35d74a" />
<img width="563" height="172" alt="Screenshot 2026-12-06 at 2 56 52 pm" src="https://github.com/user-attachments/assets/ae139f5f-548a-48cd-be09-4ddd4a044f5e" />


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
