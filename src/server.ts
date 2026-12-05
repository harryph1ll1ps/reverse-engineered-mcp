// The MCP adapter: tool schemas and descriptions for the model, each handler one call into the Grailed module.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { createGrailed, CONDITIONS, DEPARTMENTS } from "./grailed.ts";

const grailed = createGrailed({ fetch });

// Until chunk 5 adds set_search_key, a key pasted from DevTools arrives through the environment.
if (process.env.GRAILED_KEY) grailed.useKey(process.env.GRAILED_KEY);

const server = new McpServer({ name: "grailed", version: "0.1.0" });

server.registerTool(
  "search_listings",
  {
    title: "Search Grailed listings",
    description:
      "Search live (unsold) listings on Grailed, a resale marketplace for menswear and womenswear. " +
      "Returns up to 40 listings per page with title, asking price in USD, size, condition, seller and a link. " +
      "Use filters to narrow results; search only reaches the first ~1,000 matches.",
    inputSchema: {
      text: z.string().describe('Free-text search, e.g. "carhartt detroit jacket"'),
      condition: z.array(z.enum(CONDITIONS)).optional().describe("Only these conditions"),
      department: z.array(z.enum(DEPARTMENTS)).optional(),
      sizes: z
        .array(z.string())
        .optional()
        .describe('Grailed size codes in "<category>.<size>" form, e.g. "outerwear.m" or "tops.xl"'),
      maxPrice: z.number().positive().optional().describe("Maximum asking price in USD"),
      minPrice: z.number().nonnegative().optional().describe("Minimum asking price in USD"),
      page: z.number().int().nonnegative().optional().describe("Page number, starting at 0"),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },

  async ({ page, ...query }) => {
    const result = await grailed.search(query, page ?? 0);
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
  },
);

await server.connect(new StdioServerTransport());