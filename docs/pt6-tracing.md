# Part 6: Under the hood

## What we did

1. `src/trace.ts` wraps the stdio transport's `onmessage` (messages in) and `send` (messages out), logging `→ #id method` and `← #id ok/error in Nms` to stderr. Responses are matched to requests by `id`.
2. Found Claude Code's per-session MCP log: `~/Library/Caches/claude-cli-nodejs/<project-path>/mcp-logs-<server>/*.jsonl`. It **only records server stderr during startup**, so `trace.ts` also appends to the file named in `GRAILED_TRACE_FILE`:
   ```bash
   claude mcp add grailed -e GRAILED_TRACE_FILE=/tmp/grailed-trace.log -- node /absolute/path/to/src/server.ts
   ```
   ```bash
   tail -F /tmp/grailed-trace.log
   ```
3. Started a session, asked a question that used both tools, and read the trace:
   ```
   → server/discover        ← error     host probes for a newer protocol, then falls back
   → #0 initialize          ← ok 1ms
   → notifications/initialized
   → #1 tools/list          ← ok 3ms    once, at session start
   … 19 s: the model reads the question and decides …
   → #2 tools/call price_summary
   → #3 tools/call search_listings     sent 1ms apart
   ← #2 ok in 1789ms                   key fetch + paced Algolia call
   ← #3 ok in 2258ms                   waited its turn in the queue
   ```

## Key learnings

- **The server lives for the whole session:** started when the session starts, stopped with SIGINT when it ends.
- **`tools/list` runs once at startup.** Description changes need a restart (unless the server sends `notifications/tools/list_changed`).
- **The model's decision appears in no log.** It's the gap between discovery and the call.
- **Hosts send calls in parallel.** The transport's queue and pacing served them one per second.
- **Ids can be strings or numbers.** Only the request–response match matters.
- **What a host does with stderr is up to the host.** For reliable logs, write somewhere you control.
- **Wrapping the transport sees every message without touching tool code.** It's the same seam as in part 0.
