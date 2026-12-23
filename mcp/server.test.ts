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

it("accepts a loan that ends part-way through a year, and counts its last payments", () => {
  // 150 payments of 848.25 on 100,000 at 4%, against a rent of 1,000 without any cost.
  const deal = {
    housingPrice: 100000, notaryFees: 0, bankLoan: 100000, bankRate: 4, bankLoanPeriod: 12.5, rent: 1000, propertyTax: 0,
    monthlyCosts: 0, vacancyRate: 0, capexRate: 0, rentIncreaseRate: 0, expenseInflationRate: 0,
  };
  const { annualCashflow } = answerOf("compute_projections", deal);
  expect(annualCashflow.slice(11, 14)).toEqual([
    { year: 12, cashflow: 1821 },
    { year: 13, cashflow: 6910 },
    { year: 14, cashflow: 12000 },
  ]);
});

it("says that a ratio does not exist, and does not rate it", () => {
  const { indicators } = answerOf("compute_metrics", { rent: 0 });
  expect(indicators.grm).toEqual({ value: "N/A", rating: null });
  expect(indicators.oerPercent).toEqual({ value: "N/A", rating: null });
  expect(answerOf("compute_metrics", { vacancyRate: 100 }).monthlyIncome.breakEvenRent).toBe("N/A");
});
