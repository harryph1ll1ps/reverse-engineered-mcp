# Grailed MCP: one-day learning plan

## The goal

By the end of the day, you can explain to another engineer exactly what happens between "Claude decides to call a tool" and "the result appears in the conversation", because you built every layer yourself and watched the traffic.

The Grailed MCP is the vehicle. Understanding MCP is the point.

**Done means:**
- A working, read-only Grailed MCP registered in Claude Code, with 5 tools and passing tests.
- You can answer every checkpoint question below without looking anything up.

Architecture: https://claude.ai/artifact/3bJPCeBKnn59VWs6Kfss47

## How to work

- **You write the MCP-facing code by hand**: the server, tool schemas, tool descriptions and error handling. That's where the learning is.
- **Claude can do the grunt work**: recording fixtures, field mapping, the stats maths, boilerplate tests. Ask Claude to explain anything it writes.
- **Time-box each chunk.** If you're 50% over, cut scope, not understanding.
- **Write one line in NOTES.md at the end of each chunk:** the thing that surprised you.

## Day at a glance

| # | Chunk | Time | MCP concept |
|---|---|---|---|
| 0 | Speak the protocol by hand | 45m | JSON-RPC, stdio, the handshake |
| 1 | Retest and record | 30m | *(reverse engineering)* |
| 2 | The transport | 75m | *(no MCP: the deep module's core)* |
| 3 | First real tool, end to end | 60m | Tool schemas and descriptions, how the model picks a tool |
| — | Lunch | | |
| 4 | Finish the toolset | 90m | Designing tools *for a model*: chaining, output size |
| 5 | The failure path | 45m | Tool errors vs protocol errors, recovery |
| 6 | Under the hood | 30m | Reading the real traffic between Claude Code and your server |
| 7 | Reflect | 15m | Locking it in |

That's about 6.5 hours of work. With breaks and debugging, it's a day.

---

## Chunk 0: Speak the protocol by hand (45m)

**Why first:** before the SDK hides it, see that MCP is just JSON messages over stdin and stdout.

1. Skim the MCP spec's overview and lifecycle pages (modelcontextprotocol.io). Ten minutes, no more.
2. `npm init`, install `@modelcontextprotocol/sdk` and `zod`. Write `src/hello.ts`: a server with one tool, `echo(text)`, using the SDK's stdio transport. Aim for about 20 lines.
3. **Drive it by hand.** Run `node src/hello.ts` and paste JSON-RPC lines into it, one per line:
   ```json
   {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"me","version":"0"}}}
   {"jsonrpc":"2.0","method":"notifications/initialized"}
   {"jsonrpc":"2.0","id":2,"method":"tools/list"}
   {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"echo","arguments":{"text":"hi"}}}
   ```
   Read every response. Note which protocol version the server replies with.
4. Add a `console.log("debug")` inside the tool and watch what happens. Then change it to `console.error`.
5. Open the same server in the MCP Inspector: `npx @modelcontextprotocol/inspector node src/hello.ts`.

**Checkpoint questions**
- What are the three steps of the handshake, and why does the client send capabilities?
- What does a tool look like in `tools/list`? Which part does the model actually read?
- Why did `console.log` break things? What's the rule?
- What is the shape of a `tools/call` result?

---

## Chunk 1: Retest and record (30m)

1. Make **one** request to `POST /api/algolia/keys`.
   - **200:** record fixtures with real calls: key, search, facets (`hitsPerPage=0`), an `objectID` lookup, and a `price_i` facet-stats query.
   - **403:** copy the key from DevTools while browsing normally and record the Algolia fixtures with it. You'll start with the pasted-key path.
2. Trim fixtures to a few hits each and scrub the keys. Save them in `test/fixtures/`.
3. Settle the three open questions from the plan: condition and department values, whether the `objectID` filter works with a secured key, and the seller field name.
4. Write `NOTES.md`: endpoints, key flow, index name, the fields we use.

**Checkpoint questions**
- What does the secured key contain, and why can't you extend its expiry?
- Which two hosts does the MCP talk to, and how often?

---

## Chunk 2: The transport (75m)

Build `src/transport.ts` and the start of `src/grailed.ts`, test-first, with a fake `fetch`.

1. Write the fake `fetch`: it serves fixtures by URL and counts calls.
2. Write the tests first (from the architecture page): key fetched once and reused; refetched after `validUntil − 5 min`; cache hit within 5 minutes; 403 → `needs_key`; 429 → `unavailable` after exactly one call.
3. Implement until they pass. Key decode, cache `Map`, a one-at-a-time promise queue, honest User-Agent, no retries.

No MCP in this chunk, deliberately. It shows what the "deep module" is: everything here sits behind four methods, and the MCP layer will never know any of it exists.

**Checkpoint questions**
- Why is `fetch` injected but the cache isn't?
- What in this file would break if Grailed renamed its index? What else would have to change? (Ideally nothing.)

---

## Chunk 3: First real tool, end to end (60m)

1. `listing.ts`: hit → `Listing`. Then `grailed.search()` with its test.
2. `src/server.ts`: register **only** `search_listings`. Write the zod input schema and the description yourself.
3. Try it in the Inspector first.
4. Register it with Claude Code from a terminal:
   ```bash
   claude mcp add grailed -- node /Users/harry/harry-personal/reverse-engineered-mcp/src/server.ts
   ```
5. Ask Claude something that needs it ("find a Carhartt Detroit jacket in medium under $200"). Watch what arguments it chooses.
6. **Experiment:** make the description vague, restart, ask again. Then make it precise. Compare.

**Checkpoint questions**
- What did the zod schema turn into on the wire?
- How did Claude decide to call your tool, and how did it fill the arguments?
- Your tool returns JSON. How does that become something the model reads? What does it cost in tokens for 40 listings?

---

## Chunk 4: Finish the toolset (90m)

Add `get_filter_options`, `get_listing` and `price_summary`, each with a test and then a tool. Claude can write `stats.ts`.

Then test the *set* of tools:
- Ask "medium Carhartt jackets". Does Claude call `get_filter_options` first to find the real size value, or does it guess `"M"`? If it guesses, fix the **descriptions**, not the code.
- Ask "what's a fair asking price for a J001 in M?". Does it use `price_summary` and report the sample label honestly?
- Look at output size. Is anything in `Listing` wasting the model's context?

**Checkpoint questions**
- Why does tool design for a model differ from API design for a human developer?
- When should data be its own tool, and when should it be a field on an existing one?

---

## Chunk 5: The failure path (45m)

1. Add `useKey` and the `set_search_key` tool.
2. Make the tools turn `GrailedError` into a **tool error result** (`isError: true`) with a message that tells the model what to do next.
3. Force it: point the key endpoint at a fake 403 (or use a dead key) and watch Claude get `needs_key`, ask you for a key, and call `set_search_key`.
4. Compare what happens if the server **throws** instead. What does Claude see then?

**Checkpoint questions**
- What's the difference between a tool error result and a JSON-RPC error? Which one can the model recover from?
- Who reads your error message: you, Claude Code, or the model?

---

## Chunk 6: Under the hood (30m)

1. Add a tiny stderr logger to `server.ts` that prints every incoming method and how long it took.
2. Run Claude Code with `claude --debug` and ask a question that uses two tools. Match the debug log to your stderr log line by line.
3. Trace one question from start to finish: Claude Code starts the process → `initialize` → `tools/list` → model chooses → `tools/call` → result → model's answer.

**Checkpoint questions**
- When does Claude Code start your server, and how long does it live?
- When does it call `tools/list`? What happens if you change a tool description without restarting?

---

## Chunk 7: Reflect (15m)

- Answer every checkpoint question in `NOTES.md` in your own words. Any you can't answer show what to revisit.
- Write three sentences: what an MCP server *is*, what it is *not*, and when you'd build one at work.

---

## Stretch (only if you finish early)

- **Resources:** MCP has three primitives: tools, resources and prompts. Expose `NOTES.md` as a resource and see how it differs from a tool (the client reads it; the model doesn't call it).
- **Prompts:** add a `price_check` prompt template and find it in Claude Code's slash-command menu.
- **Logged-in stage:** sold comps using your own session. That's a separate day.
