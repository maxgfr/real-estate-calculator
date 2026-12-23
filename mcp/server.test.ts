/**
 * The server is started the way a client starts it, and answers over stdio: it has
 * no export to import, and what matters is the text that reaches the assistant.
 */
import { spawnSync } from "node:child_process";

const call = (name: string, args: Record<string, unknown>) => {
  const messages = [
    { id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } } },
    { method: "notifications/initialized" },
    { id: 2, method: "tools/call", params: { name, arguments: args } },
  ];
  const { stdout } = spawnSync(process.execPath, ["mcp/server.ts"], {
    input: messages.map((message) => `${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`).join(""),
    encoding: "utf8",
    timeout: 20_000,
  });
  const answer = stdout.split("\n").filter(Boolean).map((line) => JSON.parse(line)).find((message) => message.id === 2);
  return answer.result as { isError?: boolean; content: { text: string }[] };
};
const answerOf = (name: string, args: Record<string, unknown>) => JSON.parse(call(name, args).content[0].text);

it("says that a ratio does not exist, and does not rate it", () => {
  const { indicators } = answerOf("compute_metrics", { rent: 0 });
  expect(indicators.grm).toEqual({ value: "N/A", rating: null });
  expect(indicators.oerPercent).toEqual({ value: "N/A", rating: null });
  expect(answerOf("compute_metrics", { vacancyRate: 100 }).monthlyIncome.breakEvenRent).toBe("N/A");
});
