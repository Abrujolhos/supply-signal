import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const client = new Client({ name: "test", version: "1.0.0" });

describe("MCP server", () => {
  beforeAll(async () => {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: ["scripts/mcp.mjs"] }));
  }, 30_000);
  afterAll(() => client.close());

  it("lists its tools and serves findings computed by the engine", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["ask", "get_data_quality", "get_finding", "get_overview", "interpret_finding", "list_findings", "search_feedback"]);
    const text = async (name: string, args: Record<string, unknown> = {}) => ((await client.callTool({ name, arguments: args })).content as { text: string }[])[0].text;
    const findings = JSON.parse(await text("list_findings"));
    expect(findings).toHaveLength(12);
    expect(JSON.parse(await text("get_finding", { id: findings[0].id })).facts.length).toBeGreaterThan(0);
    expect(await text("get_finding", { id: "nope" })).toContain("No finding");
    expect(JSON.parse(await text("search_feedback", { sentiment: "negative", limit: 3 }))).toHaveLength(3);
  }, 30_000);
});
