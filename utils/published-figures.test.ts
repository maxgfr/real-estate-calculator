/**
 * The figures against a source outside this repository, and against each other.
 *
 * Reference loan: the CFPB's sample Loan Estimate, form H-24(B) of Regulation Z
 * (https://files.consumerfinance.gov/f/201403_cfpb_loan-estimate_fixed-rate-loan-sample-H24B.pdf):
 * $162,000 over 30 years at 3.875% is $761.78 a month, and $15,773 of principal
 * is repaid after 5 years.
 */
import { analyzeDeal, DEAL_DEFAULTS } from "./deal";
import { getMonthlyMortgagePayment } from "./index";
import { amortizationSchedule } from "./model";
import { computeEquityBuildUp, computeIncomeVsExpenses, computeRateSensitivity } from "./projections";

describe("the CFPB sample loan", () => {
  const payment = Number(getMonthlyMortgagePayment(162000, 3.875, 30, 10));

  it("has the published monthly payment", () => {
    expect(payment.toFixed(2)).toBe("761.78");
  });

  it("has the published principal repaid after five years", () => {
    const five = amortizationSchedule(162000, 3.875, 30, payment, 5);
    expect(Math.round(five.reduce((sum, year) => sum + year.principal, 0))).toBe(15773);
  });
});

describe("a loan that ends part-way through a year", () => {
  // 150 payments of 848.2524 on 100,000 at 4%. The rent of 1,000 has no cost and does not move.
  const deal = analyzeDeal({
    ...DEAL_DEFAULTS, housingPrice: 100000, notaryFees: 0, bankLoan: 100000, bankRate: 4, bankLoanPeriod: 12.5,
    exitYear: 20, rent: 1000, propertyTax: 0, monthlyCosts: 0, vacancyRate: 0, capexRate: 0,
    appreciationRate: 0, rentIncreaseRate: 0, expenseInflationRate: 0,
  });

  it("is repaid once its last payment is made", () => {
    expect(deal.exitScenario?.remainingBalance).toBe(0);
  });

  it("counts the payments of the last months", () => {
    expect(deal.exitScenario?.totalProfit).toBe(Math.round(240 * 1000 - 150 * 848.2524 + 100000));
    expect(deal.projections?.period).toBe(13);
    expect(deal.projections?.totalReturn).toBe(Math.round(156 * 1000 - 150 * 848.2524 + 100000));
    expect(deal.stressScenarios[1].totalReturn).toBe(deal.projections?.totalReturn);
  });

  it("shows the half year in the charts", () => {
    const rows = computeIncomeVsExpenses(1000, 0, 0, 0, 848.2524, 0, 12.5);
    expect(rows[12].totalExpenses).toBe(Math.round(6 * 848.2524));
    expect(rows[13].totalExpenses).toBe(0);
    expect(computeEquityBuildUp(100000, 4, 12.5, 848.2524, 100000, 0).at(-1)).toMatchObject({ year: 13, paidEquity: 100000 });
  });
});

describe("one figure, the same everywhere", () => {
  it("gives the rate chart the DSCR of the summary at 0%", () => {
    const d = DEAL_DEFAULTS;
    const chart = computeRateSensitivity(
      d.rent, d.monthlyCosts, d.propertyTax, d.vacancyRate, d.managementRate, d.capexRate, d.bankLoan, d.bankRate, d.bankLoanPeriod
    );
    expect(chart.find((row) => row.label === "0%")?.dscr).toBe(Number(analyzeDeal(d).dscr));
  });

  it("keeps the pessimistic scenario below the base one when rents are expected to fall", () => {
    const [, base, pessimistic] = analyzeDeal({ ...DEAL_DEFAULTS, vacancyRate: 0, monthlyCosts: 0, propertyTax: 0, rentIncreaseRate: -2 }).stressScenarios;
    expect(pessimistic.cashflowY10).toBeLessThanOrEqual(base.cashflowY10);
  });
});
