// The MCP adapter: tool schemas and descriptions for the model, each handler one call into the Grailed module.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { createGrailed, GrailedError, CONDITIONS, DEPARTMENTS } from "./grailed.ts";
import { traceMessages } from "./trace.ts";

const grailed = createGrailed({ fetch });

const server = new McpServer({ name: "grailed", version: "0.3.0" });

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
const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });

// Run a tool's work. Expected failures become a tool error the model can read and act on;
// anything else is a bug, so log it for us and let the SDK report it.
async function run(work: () => Promise<unknown> | unknown) {
  try {
    const result = await work();
    return text(typeof result === "string" ? result : JSON.stringify(result));
  } catch (error) {
    if (error instanceof GrailedError) return { ...text(error.message), isError: true };
    console.error("grailed-mcp: unexpected error", error);
    throw error;
  }
}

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
  ({ page, ...q }) => run(() => grailed.search(q, page ?? 0)),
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
  (q) => run(() => grailed.priceSummary(q)),
);

server.registerTool(
  "set_search_key",
  {
    title: "Set Grailed search key",
    description:
      "Give the server a Grailed search key that the user copied from their browser. " +
      "Only call this with a key the user has pasted into the conversation; never invent one. " +
      "Keys last about an hour. After setting one, retry the call that failed.",
    inputSchema: { key: z.string().describe("The search_key value, a long base64 string") },
    annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
  },
  ({ key }) =>
    run(() => `Key accepted. It expires at ${new Date(grailed.useKey(key)).toISOString()}.`),
);

const stdio = new StdioServerTransport();
await server.connect(stdio);
traceMessages(stdio);
