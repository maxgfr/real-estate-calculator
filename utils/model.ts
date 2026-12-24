/**
 * Shared calculation kernel.
 *
 * Every projection in the app — the summary panel, the 18 charts, the exit
 * scenario, the stress test — is built from the primitives in this file. They
 * used to be copy-pasted a dozen times across `utils/`, `pages/` and
 * `components/`; keeping them here means a correction lands everywhere at once.
 *
 * No UI imports: this module must stay loadable by a plain Node process (the
 * MCP server imports it directly).
 *
 * Conventions, applied uniformly:
 * - Management fees are a % of **effective** rent (what you actually collect).
 * - CapEx reserve is a % of **gross** rent.
 * - CapEx is a capital reserve, not an operating expense, so it is excluded
 *   from NOI (and therefore from cap rate, DSCR and OER) but deducted from
 *   cashflow.
 * - Year 1 uses the base values; year `y` escalates by `(1 + rate)^(y-1)`.
 */

// --- Horizon ---

/** Years shown beyond loan repayment, to reveal the post-loan recovery. */
export const PROJECTION_EXTRA_YEARS = 10;
/** Hard cap on any projection, whatever the loan term. */
export const MAX_PROJECTION_HORIZON = 40;

export function projectionHorizon(loanPeriod: number): number {
  return Math.min(Math.ceil(loanPeriod) + PROJECTION_EXTRA_YEARS, MAX_PROJECTION_HORIZON);
}

/** Value of `base` in year `year` (1-based) after compounding `rate` % a year. */
export function escalate(base: number, rate: number, year: number): number {
  return base * Math.pow(1 + rate / 100, year - 1);
}

/** Instalments in a loan. The term may end part-way through a year: 12.5 years is 150 payments. */
export function termMonths(termYears: number): number {
  return Math.round(termYears * 12);
}

/** The term used for the years entered: a whole number of payments, at least one. */
export function wholePaymentsTerm(termYears: number): number {
  return Math.max(1, termMonths(termYears)) / 12;
}

// --- Operating income ---

export type OperatingInputs = {
  monthlyRent: number;
  monthlyCosts: number;
  annualPropertyTax: number;
  /** % of the year the unit sits empty. */
  vacancyRate: number;
  /** % of effective rent paid to a property manager. */
  managementRate: number;
  /** % of gross rent set aside for capital expenditure. */
  capexRate: number;
};

export type EscalationRates = {
  rentIncreaseRate: number;
  expenseInflationRate: number;
};

export type IncomeBreakdown = {
  grossRent: number;
  vacancyLoss: number;
  effectiveRent: number;
  managementFees: number;
  capex: number;
  fixedCosts: number;
  monthlyPropertyTax: number;
  /** Effective rent less every operating expense and the CapEx reserve. Excludes debt service. */
  netIncome: number;
  /** Net operating income: like `netIncome` but without the CapEx reserve. Excludes debt service. */
  noi: number;
};

/** One month of operating economics, at the rent and cost levels given. */
export function monthlyIncomeBreakdown(i: OperatingInputs): IncomeBreakdown {
  const grossRent = i.monthlyRent;
  const effectiveRent = grossRent * (1 - i.vacancyRate / 100);
  const managementFees = effectiveRent * (i.managementRate / 100);
  const capex = grossRent * (i.capexRate / 100);
  const fixedCosts = i.monthlyCosts;
  const monthlyPropertyTax = i.annualPropertyTax / 12;

  return {
    grossRent,
    vacancyLoss: grossRent - effectiveRent,
    effectiveRent,
    managementFees,
    capex,
    fixedCosts,
    monthlyPropertyTax,
    netIncome: effectiveRent - managementFees - capex - fixedCosts - monthlyPropertyTax,
    noi: effectiveRent - managementFees - fixedCosts - monthlyPropertyTax,
  };
}

/** `monthlyIncomeBreakdown` for year `year`, with rent growth and expense inflation applied. */
export function yearIncome(
  base: OperatingInputs,
  rates: EscalationRates,
  year: number
): IncomeBreakdown {
  return monthlyIncomeBreakdown({
    monthlyRent: escalate(base.monthlyRent, rates.rentIncreaseRate, year),
    monthlyCosts: escalate(base.monthlyCosts, rates.expenseInflationRate, year),
    annualPropertyTax: escalate(base.annualPropertyTax, rates.expenseInflationRate, year),
    vacancyRate: base.vacancyRate,
    managementRate: base.managementRate,
    capexRate: base.capexRate,
  });
}

export type YearCashflow = {
  year: number;
  income: IncomeBreakdown;
  /** Debt service, averaged over the year — zero once the loan is repaid. */
  monthlyMortgage: number;
  annualCashflow: number;
};

/**
 * Net cash produced in year `year`. The single definition of an operating year:
 * every cumulative-cashflow, break-even and total-return series is a sum of these.
 */
export function yearCashflow(
  base: OperatingInputs,
  rates: EscalationRates,
  year: number,
  monthlyMortgage: number,
  loanPeriod: number
): YearCashflow {
  const income = yearIncome(base, rates, year);
  const monthsDue = Math.min(12, Math.max(0, termMonths(loanPeriod) - (year - 1) * 12));
  const mortgage = monthsDue === 12 ? monthlyMortgage : (monthlyMortgage * monthsDue) / 12;
  return {
    year,
    income,
    monthlyMortgage: mortgage,
    annualCashflow: (income.netIncome - mortgage) * 12,
  };
}

// --- Amortization ---

export type AmortizationYear = {
  year: number;
  /** Balance owed at the start of the year. */
  openingBalance: number;
  /** Interest paid during the year. */
  interest: number;
  /** Principal repaid during the year. */
  principal: number;
  /** Balance owed at the end of the year. */
  closingBalance: number;
};

/**
 * Month-by-month amortization, aggregated per year.
 *
 * The monthly payment is computed at full precision but callers may pass a
 * rounded one, so the final scheduled month absorbs whatever balance is left
 * (balloon adjustment). Rows past `termYears` are all-zero, which lets callers
 * project past loan repayment without a special case.
 */
export function amortizationSchedule(
  loanAmount: number,
  annualRate: number,
  termYears: number,
  monthlyPayment: number,
  horizonYears: number = termYears
): AmortizationYear[] {
  const rows: AmortizationYear[] = [];
  const monthlyRate = annualRate / 100 / 12;
  const lastYear = Math.max(0, Math.ceil(horizonYears));
  const lastPayment = termMonths(termYears);

  let balance = loanAmount;

  for (let year = 1; year <= lastYear; year++) {
    const openingBalance = balance;
    let interest = 0;
    let principal = 0;

    for (let month = 0; month < 12; month++) {
      if (balance <= 0) break;
      const monthInterest = balance * monthlyRate;
      const isFinalScheduledPayment = (year - 1) * 12 + month + 1 === lastPayment;
      // A payment smaller than the month's interest amortizes nothing. Without
      // the lower clamp the principal goes negative and the balance *grows*,
      // which no guard downstream catches.
      const scheduledPrincipal = Math.max(0, Math.min(monthlyPayment - monthInterest, balance));
      const monthPrincipal = isFinalScheduledPayment ? balance : scheduledPrincipal;
      balance = Math.max(0, balance - monthPrincipal);
      interest += monthInterest;
      principal += monthPrincipal;
    }

    rows.push({ year, openingBalance, interest, principal, closingBalance: balance });
  }

  return rows;
}

/** Balance still owed after `years` full years of payments. */
export function remainingBalanceAfter(
  loanAmount: number,
  annualRate: number,
  termYears: number,
  monthlyPayment: number,
  years: number
): number {
  const schedule = amortizationSchedule(
    loanAmount,
    annualRate,
    termYears,
    monthlyPayment,
    Math.min(Math.floor(years), Math.ceil(termYears))
  );
  return schedule.length === 0 ? loanAmount : schedule[schedule.length - 1].closingBalance;
}

// --- Break-even ---

/**
 * Payback year: the first year from which cumulative cash is non-negative *and
 * stays* non-negative for the rest of the horizon. `null` if it never does.
 * `cumulative[i]` is the running cash position at end of year `i` (index 0 =
 * year 0, i.e. minus the down payment).
 *
 * The "and stays" clause is what makes the answer meaningful. A first-crossing
 * scan reports year 0 for any deal that needs no cash up front, even one whose
 * cumulative position then sinks and never returns; and it reports nothing at
 * all for such a deal if it requires a strictly negative starting point.
 *
 * Takes unrounded values on purpose: scanning a rounded series reports
 * break-even a year early whenever the true cumulative is a small negative.
 * Less than half a cent is no debt, though: it is what the payment, kept to 10
 * decimals, leaves over hundreds of months of a deal that comes back to zero.
 */
export function firstBreakevenYear(cumulative: number[]): number | null {
  const paidBack = (cash: number) => cash > -0.005;
  if (cumulative.length === 0 || !paidBack(cumulative[cumulative.length - 1])) return null;

  let year = cumulative.length - 1;
  while (year > 0 && paidBack(cumulative[year - 1])) year--;
  return year;
}
