# Part 0: MCP by hand

## What we did

- Built `src/hello.ts`: an `McpServer` with one `echo` tool (text block plus an image block), on the stdio transport.
- Acted as the client: pasted JSON-RPC lines into its stdin (`initialize` → `notifications/initialized` → `tools/list` → `tools/call`).
- Broke it on purpose: bad arguments, an unknown tool, a future protocol version, `console.log`, and slow and fast calls in parallel.
- Ran the same server in the MCP Inspector (`npx @modelcontextprotocol/inspector node src/hello.ts`).

## Key takeaways

- **Roles:** the host (Claude Code) runs the model; a client inside the host speaks MCP to your server. The model never talks to the server. It sees tool descriptions and asks the host to call them.
- **Wire:** with stdio, the host launches the server as a child process. One JSON-RPC message per line on stdin and stdout; a message isn't complete until its newline.
- **Message types:** a request has an `id` and gets one response with the same `id`. A notification has no `id` and gets no reply.
- **Lifecycle:** `initialize` (agree on a version and exchange capabilities) → `notifications/initialized` → `tools/list` → `tools/call` as often as needed. The server offers its newest version if it can't match the client's.
- **The model only knows** a tool's name, description and `inputSchema` (zod is converted to JSON Schema). The description *is* the tool's interface to the model.
- **Results** are `{ content: [blocks] }`. Each block is typed (`text`, `image` as base64 plus `mimeType`, …), and a list so one call can return several things.
- **Errors:** invalid arguments or an unknown tool come back as a normal result with `isError: true`, so the model can read the error and recover. A JSON-RPC `error` is a protocol failure.
- **Concurrency:** requests run in parallel and responses come back in whatever order they finish. `id` matches them up.
- **Stdout is protocol only.** `console.log` corrupts it; log with `console.error` (stderr).
- **Transport is a seam:** `McpServer` handles the protocol, and the transport (stdio or Streamable HTTP) moves bytes. Changing one leaves the tools untouched.
- **Inspector** is a GUI MCP client (a browser UI plus a local proxy that launches the server). It's for testing a server without a model in the loop.
