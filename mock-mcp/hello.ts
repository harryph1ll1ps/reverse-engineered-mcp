import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "hello", version: "0.0.1" });

server.registerTool(
    "echo",
    {
        description: "Echo the given text back.",
        inputSchema: { text: z.string().describe("Text to echo") },
    },

     // runs on each tool call, with already-validated arguments
    async ({ text }) => {

        // console.log("debug: echo called"); // a line to show how a console.log would give a non-json output that the client couldn't parse
        console.error("debug: echo called"); // this version is fine since it's a stderr not stdout (even though it looks the same in the terminal)

        return { content: [
            { type: "text", text: `you said: ${text}` },
            { type: "image", // example image to see that the tool can return multiple things
                data: "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR42mPQjw0gCTGMahjVMHw1AADVwNwB3SB9qwAAAABJRU5ErkJggg==", 
                mimeType: "image/png" 
            }, 
        ] }
    },
);

// Connect the protocol logic to stdin and stdout, then keep running while stdin is open.
await server.connect(new StdioServerTransport());