// Logs every MCP message in and out of the server, with how long each request took.
// stdout carries the protocol, so logs go to stderr. Claude Code only keeps stderr from startup,
// so set GRAILED_TRACE_FILE to also append every line to a file you can `tail -f`.
import { appendFileSync } from "node:fs";
import type { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

export function traceMessages(transport: StdioServerTransport): void {
  const startedAt = new Map<string | number, number>();
  const file = process.env.GRAILED_TRACE_FILE;
  const log = (line: string) => {
    console.error(`[grailed] ${line}`);
    if (file) appendFileSync(file, `${new Date().toISOString()} ${line}\n`);
  };

  const receive = transport.onmessage!;
  transport.onmessage = (message) => {
    if ("method" in message) {
      const tool = message.method === "tools/call" ? ` ${(message.params as { name?: string }).name}` : "";
      if ("id" in message) {
        startedAt.set(message.id, performance.now());
        log(`→ #${message.id} ${message.method}${tool}`);
      } else {
        log(`→ ${message.method} (notification, no reply)`);
      }
    }
    receive(message);
  };

  const send = transport.send.bind(transport);
  transport.send = (message) => {
    const id = "id" in message && !("method" in message) ? message.id : undefined; // responses only
    const started = id === undefined ? undefined : startedAt.get(id);
    if (id !== undefined && started !== undefined) {
      startedAt.delete(id);
      const failed = "error" in message || ("result" in message && (message.result as { isError?: boolean }).isError);
      log(`← #${id} ${failed ? "error" : "ok"} in ${Math.round(performance.now() - started)}ms`);
    }
    return send(message);
  };
}
