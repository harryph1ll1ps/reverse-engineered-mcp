# Part 0: MCP by hand

## What we did

1. `npm init -y && npm pkg set type=module`, then `npm install @modelcontextprotocol/sdk zod`.
2. Wrote `mock-mcp/hello.ts`: an `McpServer` with one `echo` tool, connected to `StdioServerTransport`.
3. Ran `node mock-mcp/hello.ts` and acted as the client, pasting one JSON-RPC message per line:
   ```json
   {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"me","version":"0"}}}
   {"jsonrpc":"2.0","method":"notifications/initialized"}
   {"jsonrpc":"2.0","id":2,"method":"tools/list"}
   {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"echo","arguments":{"text":"hi"}}}
   ```
4. Broke it on purpose: a wrong argument name, an unknown tool, a future protocol version, `console.log` versus `console.error`, and a slow and a fast call in parallel.
5. Opened it in the Inspector: `npx @modelcontextprotocol/inspector node mock-mcp/hello.ts`.

## Key learnings

- **Roles:** the host (e.g. Claude Code) runs the model; a client inside it speaks MCP to your server. The model never talks to the server. It sees tool descriptions and asks the host to call them.
- **Wire:** with stdio, the host launches the server as a child process. One JSON message per line, and a message isn't complete until its newline.
- **Messages:** a request has an `id` and gets one response with that `id`. A notification has no `id` and gets no reply.
- **Lifecycle:** `initialize` (agree on a version, exchange capabilities) → `notifications/initialized` → `tools/list` → `tools/call` as often as needed.
- **The model only knows a tool's name, description and `inputSchema`.** Zod is converted to JSON Schema.
- **Results** are `{ content: [blocks] }`. Blocks are typed (`text`, `image` as base64 plus `mimeType`, …).
- **Errors:** bad arguments or an unknown tool come back as a normal result with `isError: true`, which the model can read. A JSON-RPC `error` is a protocol failure, handled by the host.
- **Concurrency:** requests run in parallel and can finish out of order. `id` matches them up.
- **stdout is protocol only.** Log with `console.error` (stderr).
- **The transport is a seam:** `McpServer` handles the protocol, and the transport (stdio or Streamable HTTP) moves bytes.
- **TypeScript in ESM** needs file extensions in imports (`.../stdio.js`).
