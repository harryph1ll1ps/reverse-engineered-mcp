// The MCP adapter: tool schemas and descriptions for the model, each handler one call into the Grailed module.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { createGrailed, CONDITIONS, DEPARTMENTS } from "./grailed.ts";

const grailed = createGrailed({ fetch });

// Until chunk 5 adds set_search_key, a key pasted from DevTools arrives through the environment.
if (process.env.GRAILED_KEY) grailed.useKey(process.env.GRAILED_KEY);

const server = new McpServer({ name: "grailed", version: "0.2.0" });

// The query fields shared by search_listings and price_summary.
const query = {
  text: z.string().describe('Free-text search, e.g. "carhartt detroit jacket"'),
  condition: z.array(z.enum(CONDITIONS)).optional().describe("Only these conditions"),
  department: z.array(z.enum(DEPARTMENTS)).optional(),
  sizes: z.array(z.string()).optional().describe('Plain sizes, e.g. "m", "xl", "32", "one size"'),
  colors: z.array(z.string()).optional().describe('Plain colour words, e.g. "brown", "black"'),
  maxPrice: z.number().positive().optional().describe("Maximum asking price in USD"),
  minPrice: z.number().nonnegative().optional().describe("Minimum asking price in USD"),
};

const readOnly = { readOnlyHint: true, openWorldHint: true };
const json = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value) }] });

server.registerTool(
  "search_listings",
  {
    title: "Search Grailed listings",
    description:
      "Search live (unsold) listings on Grailed, a resale marketplace for menswear and womenswear. " +
      "Returns up to 40 listings per page with title, asking price in USD, size, condition, seller and a link. " +
      "Search only reaches the first ~1,000 matches, so narrow with filters rather than paging deep.",
    inputSchema: { ...query, page: z.number().int().nonnegative().optional().describe("Page number, starting at 0") },
    annotations: readOnly,
  },
  async ({ page, ...q }) => json(await grailed.search(q, page ?? 0)),
);

server.registerTool(
  "price_summary",
  {
    title: "Summarise Grailed asking prices",
    description:
      "Summarise asking prices for a search: count, min, max and average across every matching listing, " +
      "plus median and quartiles from a sample of up to 100 listings, and the share of that sample with price drops. " +
      "These are asking prices for unsold listings, not sale prices. Always say the median comes from a sample.",
    inputSchema: query,
    annotations: readOnly,
  },
  async (q) => json(await grailed.priceSummary(q)),
);

await server.connect(new StdioServerTransport());