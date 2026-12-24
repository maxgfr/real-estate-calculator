import {
  getLTV,
  formatPercent,
  getTotalMortgageInterest,
  getMonthlyMortgagePayment,
  getTotalMortgageCost,
  getTotalPurchasePrice,
  getYield,
  getDownPayment,
  getTotalOperationCost,
  getCashOnCash,
  getBreakEvenRent,
  getDSCR,
  getGRM,
  computeExitScenario,
  computeProfitComposition,
  computeStressScenarios,
  computeDealProfileScores,
  getCapRate,
  getOnePercentRule,
  getOER,
  getEffectiveManagementRatePercent,
} from './index';
import { analyzeDeal, DEAL_DEFAULTS, type DealInputs } from './deal';

describe('getMonthlyMortgagePayment', () => {
  it('should calculate monthly payment correctly', () => {
    // Example: $200,000 loan at 3.5% for 20 years
    const result = getMonthlyMortgagePayment('200000', '3.5', '20');
    // M = P * [t(1+t)^n] / [(1+t)^n - 1]
    // P = 200000, t = 0.035/12 = 0.0029167, n = 240
    // Expected monthly payment ≈ $1159.92 ≈ $1160
    const monthly = Number(result);
    expect(monthly).toBeGreaterThan(1150);
    expect(monthly).toBeLessThanOrEqual(1160);
  });

  it('should return 0 for zero interest rate with principal only', () => {
    const result = getMonthlyMortgagePayment('120000', '0', '10');
    // 120000 / 120 = 1000
    expect(result).toBe('1000');
  });

  it('should handle zero loan amount', () => {
    const result = getMonthlyMortgagePayment('0', '3.5', '20');
    expect(result).toBe('0');
  });

  it('should handle zero duration', () => {
    const result = getMonthlyMortgagePayment('100000', '3.5', '0');
    expect(result).toBe('0');
  });
});

describe('getTotalMortgageInterest', () => {
  it('should calculate total interest correctly', () => {
    // Example: €230,000 loan at 3% for 25 years
    // Exact monthly payment = 1090.686..., total = 1090.686 * 300 - 230000 ≈ 97206
    const result = getTotalMortgageInterest('230000', '25', '3');
    expect(Number(result)).toBeGreaterThanOrEqual(97205);
    expect(Number(result)).toBeLessThanOrEqual(97207);
  });

  it('should handle zero interest rate', () => {
    const result = getTotalMortgageInterest('100000', '20', '0');
    expect(result).toBe('0');
  });

  it('should handle zero loan amount', () => {
    const result = getTotalMortgageInterest('0', '20', '3');
    expect(result).toBe('0');
  });
});

describe('getTotalMortgageCost', () => {
  it('should calculate total mortgage cost correctly', () => {
    const result = getTotalMortgageCost('168000', '65280');
    // 168000 + 65280 = 233280
    expect(result).toBe('233280');
  });
});

describe('getTotalPurchasePrice', () => {
  it('should calculate total purchase price correctly', () => {
    const result = getTotalPurchasePrice('150000', '13000', '5000');
    // 150000 + 13000 + 5000 = 168000
    expect(result).toBe('168000');
  });

  it('should handle zero values', () => {
    const result = getTotalPurchasePrice('0', '0', '0');
    expect(result).toBe('0');
  });
});

describe('getYield', () => {
  it('should calculate gross yield correctly', () => {
    // Annual rent: $9600, Total cost: $168000
    const result = getYield('9600', '168000');
    // (9600 / 168000) * 100 = 5.714...
    expect(Number(result)).toBeCloseTo(5.71, 1);
  });

  it('should calculate net yield correctly', () => {
    // Net annual: $8200, Total cost: $168000
    const result = getYield('8200', '168000');
    // (8200 / 168000) * 100 = 4.88...
    expect(Number(result)).toBeCloseTo(4.88, 1);
  });

  it('should handle zero total cost', () => {
    const result = getYield('9600', '0');
    expect(result).toBe('N/A');
  });

  it('should handle zero revenue', () => {
    const result = getYield('0', '168000');
    expect(result).toBe('0.00');
  });

  it('should format yield with 2 decimal places', () => {
    const result = getYield('9600', '168000');
    // Should have 2 decimal places
    expect(result).toBe('5.71');
  });
});

describe('getDownPayment', () => {
  it('should calculate down payment correctly', () => {
    const result = getDownPayment('168000', '168000');
    // 168000 - 168000 = 0
    expect(result).toBe('0');
  });

  it('should calculate positive down payment', () => {
    const result = getDownPayment('150000', '168000');
    // 168000 - 150000 = 18000
    expect(result).toBe('18000');
  });

  it('should handle loan greater than total cost', () => {
    const result = getDownPayment('200000', '168000');
    // 168000 - 200000 = -32000
    expect(result).toBe('-32000');
  });
});

describe('getTotalOperationCost', () => {
  it('should sum total investment and total interest', () => {
    // 162000 investment + 58800 interest = 220800
    const result = getTotalOperationCost('162000', '58800');
    expect(result).toBe('220800');
  });

  it('should handle zero interest', () => {
    const result = getTotalOperationCost('162000', '0');
    expect(result).toBe('162000');
  });

  it('should handle NaN inputs', () => {
    const result = getTotalOperationCost('invalid', '58800');
    expect(result).toBe('0');
  });
});

describe('getCashOnCash', () => {
  it('should calculate cash-on-cash return correctly', () => {
    // annual cashflow = -4692, down payment = 12000
    // (-4692 / 12000) * 100 = -39.1
    const result = getCashOnCash('-4692', '12000');
    expect(Number(result)).toBeCloseTo(-39.1, 0);
  });

  it('should return N/A when down payment is zero (100% financed)', () => {
    const result = getCashOnCash('-4692', '0');
    expect(result).toBe('N/A');
  });

  it('should handle positive cashflow', () => {
    // annual cashflow = 2400, down payment = 20000
    // (2400 / 20000) * 100 = 12.0
    const result = getCashOnCash('2400', '20000');
    expect(Number(result)).toBeCloseTo(12.0, 0);
  });

  it('should handle NaN inputs', () => {
    const result = getCashOnCash('invalid', '12000');
    expect(result).toBe('0');
  });
});

describe('getBreakEvenRent', () => {
  it('should calculate break-even rent with no vacancy', () => {
    // costs=150, tax=1200(100/mo), mortgage=870, vacancy=0%
    // (150 + 100 + 870) / 1 = 1120
    const result = getBreakEvenRent('150', '1200', '870', '0');
    expect(result).toBe('1120');
  });

  it('should account for vacancy rate', () => {
    // costs=150, tax=1200(100/mo), mortgage=870, vacancy=5%
    // (150 + 100 + 870) / 0.95 = 1178.9 ≈ 1179
    const result = getBreakEvenRent('150', '1200', '870', '5');
    expect(Number(result)).toBeCloseTo(1179, 0);
  });

  it('should return N/A when vacancy rate is 100%', () => {
    const result = getBreakEvenRent('150', '1200', '870', '100');
    expect(result).toBe('N/A');
  });

  it('should return N/A when vacancy and reserve take exactly the whole rent', () => {
    // 1 - 0.97 - 0.03 is 2e-17 in floating point, not 0
    expect(getBreakEvenRent(120, 1000, 600, 97, 0, 3)).toBe('N/A');
    // 0.05 % of the rent is left: a rent does break even
    expect(getBreakEvenRent(0, 0, 1, 97, 0, 2.95)).toBe('2000');
  });

  it('should handle zero costs', () => {
    // only mortgage, no vacancy: break-even = mortgage payment
    const result = getBreakEvenRent('0', '0', '870', '0');
    expect(result).toBe('870');
  });

  it('should account for management fees', () => {
    // costs=150, tax=1200(100/mo), mortgage=870, vacancy=0%, mgmt=8%
    // (150 + 100 + 870) / (1 * 0.92) = 1120 / 0.92 ≈ 1217
    const result = getBreakEvenRent('150', '1200', '870', '0', '8');
    expect(Number(result)).toBeCloseTo(1217, 0);
  });

  it('should account for both vacancy and management fees', () => {
    // costs=150, tax=1200(100/mo), mortgage=870, vacancy=5%, mgmt=8%
    // (150 + 100 + 870) / (0.95 * 0.92) = 1120 / 0.874 ≈ 1281
    const result = getBreakEvenRent('150', '1200', '870', '5', '8');
    expect(Number(result)).toBeCloseTo(1281, 0);
  });

  it('should account for capex rate', () => {
    // costs=150, tax=1200(100/mo), mortgage=870, vacancy=0%, mgmt=0%, capex=5%
    // (150 + 100 + 870) / (1 * 1 - 0.05) = 1120 / 0.95 ≈ 1179
    const result = getBreakEvenRent('150', '1200', '870', '0', '0', '5');
    expect(Number(result)).toBeCloseTo(1179, 0);
  });

  it('should handle NaN inputs', () => {
    const result = getBreakEvenRent('invalid', '1200', '870', '5');
    expect(result).toBe('0');
  });
});

describe('getLTV', () => {
  it('should calculate LTV correctly', () => {
    // 150000 loan on 150000 purchase = 100%
    expect(getLTV('150000', '150000')).toBe('100.0');
  });

  it('should calculate partial LTV', () => {
    // 120000 loan on 200000 purchase = 60%
    expect(getLTV('120000', '200000')).toBe('60.0');
  });

  it('should return N/A for zero purchase price', () => {
    expect(getLTV('150000', '0')).toBe('N/A');
  });

  it('should handle NaN inputs', () => {
    expect(getLTV('invalid', '200000')).toBe('0');
  });
});

describe('getDSCR', () => {
  it('should calculate DSCR correctly', () => {
    // net income = 950, mortgage = 870 → 950/870 = 1.09
    const result = getDSCR('950', '870');
    expect(Number(result)).toBeCloseTo(1.09, 1);
  });

  it('should return ∞ when mortgage is zero (cash purchase)', () => {
    expect(getDSCR('950', '0')).toBe('∞');
  });

  it('should handle negative net income', () => {
    const result = getDSCR('-200', '870');
    expect(Number(result)).toBeLessThan(0);
  });

  it('should handle NaN inputs', () => {
    expect(getDSCR('invalid', '870')).toBe('0');
  });
});

describe('getGRM', () => {
  it('should calculate GRM correctly', () => {
    // 150000 / 9000 = 16.7
    const result = getGRM('150000', '9000');
    expect(Number(result)).toBeCloseTo(16.7, 0);
  });

  it('should return N/A when rent is zero', () => {
    expect(getGRM('150000', '0')).toBe('N/A');
  });

  it('should handle low GRM (good deal)', () => {
    // 100000 / 12000 = 8.3
    const result = getGRM('100000', '12000');
    expect(Number(result)).toBeCloseTo(8.3, 0);
  });

  it('should handle NaN inputs', () => {
    expect(getGRM('invalid', '9000')).toBe('0');
  });
});

describe('Edge cases and NaN handling', () => {
  it('should handle NaN inputs gracefully', () => {
    expect(getMonthlyMortgagePayment('invalid', '3.5', '20')).toBe('0');
    expect(getTotalMortgageInterest('invalid', '20', '3')).toBe('0');
    expect(getTotalPurchasePrice('invalid', '13000', '5000')).toBe('0');
  });
});

describe('computeExitScenario', () => {
  it('should return null for zero exit year', () => {
    expect(computeExitScenario(0, 150000, 0, 2, 150000, 3.5, 20, 870, 12000, 750, 150, 1000, 5, 0, 0, 2)).toBeNull();
  });

  it('should calculate sale price with appreciation', () => {
    const result = computeExitScenario(10, 150000, 0, 3, 150000, 3.5, 20, 870, 12000, 750, 150, 1000, 5, 0, 0, 2);
    expect(result).not.toBeNull();
    if (!result) return;
    // 150000 * (1.03)^10 ≈ 201587
    expect(result.salePrice).toBeGreaterThan(200000);
    expect(result.salePrice).toBeLessThan(202000);
  });

  it('should have lower remaining balance at later exit year', () => {
    const early = computeExitScenario(5, 150000, 0, 0, 150000, 3.5, 20, 870, 12000, 750, 150, 1000, 5, 0, 0, 2);
    const late = computeExitScenario(15, 150000, 0, 0, 150000, 3.5, 20, 870, 12000, 750, 150, 1000, 5, 0, 0, 2);
    expect(early).not.toBeNull();
    expect(late).not.toBeNull();
    if (!early || !late) return;
    expect(late.remainingBalance).toBeLessThan(early.remainingBalance);
  });

  it('should return N/A for ROI when down payment is zero', () => {
    const result = computeExitScenario(10, 150000, 0, 2, 150000, 3.5, 20, 870, 0, 750, 150, 1000, 5, 0, 0, 2);
    expect(result).not.toBeNull();
    if (!result) return;
    expect(result.roi).toBe('N/A');
  });

  it('should take the ROI from the profit to the cent, not from rounded amounts', () => {
    // Sold for what it cost, no rent, no interest: nothing gained on the 0.50 put in
    const result = computeExitScenario(1, 120000.5, 0, 0, 120000, 0, 25, 400, 0.5, 0, 0, 0, 0, 0, 0, 0);
    expect(result?.roi).toBe('0.0');
    expect(result?.annualizedRoi).toBe('0.0');
  });

  it('should compute annualized ROI as CAGR of total return', () => {
    const result = computeExitScenario(10, 150000, 0, 3, 150000, 3.5, 20, 870, 12000, 750, 150, 1000, 5, 0, 0, 2);
    expect(result).not.toBeNull();
    if (!result) return;
    expect(result.annualizedRoi).not.toBe('N/A');
    // Annualized ROI should be much smaller than total ROI
    expect(Number(result.annualizedRoi)).toBeLessThan(Number(result.roi));
    // Verify CAGR formula: (1 + totalProfit/dp)^(1/exitYear) - 1
    const expected = (Math.pow(1 + result.totalProfit / 12000, 1 / 10) - 1) * 100;
    expect(Number(result.annualizedRoi)).toBeCloseTo(expected, 0);
  });

  it('should return N/A annualized ROI when total loss exceeds down payment', () => {
    // Very high loan, very low rent → deep negative return
    const result = computeExitScenario(1, 150000, 0, 0, 150000, 3.5, 20, 870, 1000, 50, 500, 5000, 50, 0, 0, 0);
    expect(result).not.toBeNull();
    if (!result) return;
    // totalProfit / dp <= -1 → annualizedRoi is N/A
    expect(result.annualizedRoi).toBe('N/A');
  });

  it('should have annualized ROI converge for long horizons', () => {
    const r10 = computeExitScenario(10, 150000, 0, 2, 120000, 3.5, 25, 601, 42000, 900, 120, 1000, 5, 0, 1.5, 2);
    const r20 = computeExitScenario(20, 150000, 0, 2, 120000, 3.5, 25, 601, 42000, 900, 120, 1000, 5, 0, 1.5, 2);
    expect(r10).not.toBeNull();
    expect(r20).not.toBeNull();
    if (!r10 || !r20) return;
    // Annualized ROI should be in a reasonable range (not exploding like total ROI)
    expect(Math.abs(Number(r10.annualizedRoi) - Number(r20.annualizedRoi))).toBeLessThan(5);
  });
});

describe('selling costs', () => {
  const exitOf = (inputs: Partial<DealInputs>) => analyzeDeal({ ...DEAL_DEFAULTS, ...inputs }).exitScenario!;

  it('takes them from the profit, not from the price or the capital gain', () => {
    const before = exitOf({});
    const after = exitOf({ sellingCostRate: 5 });
    expect(after.salePrice).toBe(before.salePrice);
    expect(after.capitalGain).toBe(before.capitalGain);
    expect(after.sellingCosts).toBe(Math.round(before.salePrice * 0.05));
    expect(after.totalProfit).toBe(before.totalProfit - after.sellingCosts);
    expect(Number(after.annualizedRoi)).toBeLessThan(Number(before.annualizedRoi));
  });

  it('changes nothing until they are entered', () => {
    expect(exitOf({}).sellingCosts).toBe(0);
  });
});

describe('computeProfitComposition', () => {
  const compositionOf = (inputs: DealInputs) => {
    const { exitScenario, downPaymentExact } = analyzeDeal(inputs);
    return computeProfitComposition(exitScenario!, downPaymentExact, inputs.notaryFees);
  };

  it('shows the loss of a sale after one year, not only what was gained', () => {
    const parts = compositionOf({ ...DEAL_DEFAULTS, exitYear: 1 });
    expect(Object.fromEntries(parts.map((p) => [p.name, p.value]))).toEqual({
      'Rental cashflow': 287,
      'Capital gain': 2250,
      'Loan repaid': 3058,
      'Closing costs': -12000,
      'Total profit': -6405,
    });
  });

  it.each<[string, Partial<DealInputs>]>([
    ['the defaults', {}],
    ['falling prices', { appreciationRate: -3, exitYear: 7 }],
    ['a renovation and cents', { houseWorks: 20000.25, housingPrice: 150000.5 }],
    ['a loan above the total cost', { bankLoan: 180000, exitYear: 4 }],
    ['a cash purchase', { bankLoan: 0 }],
    ['selling costs', { sellingCostRate: 5 }],
  ])('adds up to the total profit: %s', (_name, inputs) => {
    const parts = compositionOf({ ...DEAL_DEFAULTS, ...inputs });
    const total = parts.find((p) => p.isTotal)!.value;
    expect(parts.filter((p) => !p.isTotal).reduce((sum, p) => sum + p.value, 0)).toBeCloseTo(total, 6);
  });
});

describe('computeStressScenarios', () => {
  it('should return 3 scenarios', () => {
    const result = computeStressScenarios(750, 150, 1000, 5, 870, 0, 20, 2, 0, 5, 12000, 150000, 0);
    expect(result).toHaveLength(3);
    expect(result[0].label).toBe('Optimistic');
    expect(result[1].label).toBe('Base');
    expect(result[2].label).toBe('Pessimistic');
  });

  it('should have optimistic cashflow >= base >= pessimistic', () => {
    const result = computeStressScenarios(750, 150, 1000, 5, 870, 1, 20, 2, 0, 5, 12000, 150000, 0);
    expect(result[0].cashflowY1).toBeGreaterThanOrEqual(result[1].cashflowY1);
    expect(result[1].cashflowY1).toBeGreaterThanOrEqual(result[2].cashflowY1);
  });

  it('should return annual data arrays', () => {
    const result = computeStressScenarios(750, 150, 1000, 5, 870, 0, 20, 2, 0, 5, 12000, 150000, 0);
    // horizon = min(20+10, 40) = 30
    expect(result[0].annualData.length).toBe(30);
  });
});

describe('computeDealProfileScores', () => {
  it('should return 4 metrics', () => {
    const result = computeDealProfileScores(1.3, 8, 5, 14);
    expect(result).toHaveLength(4);
    expect(result.map(r => r.metric)).toEqual(['DSCR', 'Cash-on-Cash', 'Net Yield', 'GRM']);
  });

  it('should score excellent metrics near 100', () => {
    const result = computeDealProfileScores(1.6, 12, 8, 8);
    result.forEach(r => {
      expect(r.score).toBeGreaterThanOrEqual(90);
    });
  });

  it('should score poor metrics near 10', () => {
    const result = computeDealProfileScores(0.5, -5, 0.5, 30);
    result.forEach(r => {
      expect(r.score).toBeLessThanOrEqual(20);
    });
  });

  it('should handle infinite DSCR (no mortgage)', () => {
    const result = computeDealProfileScores(Infinity, 8, 5, 14);
    const dscrScore = result.find(r => r.metric === 'DSCR');
    expect(dscrScore?.score).toBe(100);
  });

  // Regression: an undefined DSCR used to satisfy `!isFinite(dscr)` and score a
  // perfect 100 alongside the genuine no-mortgage case.
  it('should not award a perfect DSCR score to an undefined DSCR', () => {
    const result = computeDealProfileScores(NaN, 8, 5, 14);
    expect(result.find(r => r.metric === 'DSCR')?.score).toBe(10);
  });

  // Regression: the descending branch reversed its thresholds a second time, so
  // every GRM at or below 25 scored 100 and everything above scored 10 — the
  // whole interpolation was unreachable and a mediocre 24 tied an excellent 8.
  it('should grade GRM continuously rather than as a step', () => {
    const grmScore = (grm: number) =>
      computeDealProfileScores(1.3, 8, 5, grm).find(r => r.metric === 'GRM')!.score;

    expect(grmScore(8)).toBe(100);
    expect(grmScore(30)).toBe(10);
    expect(grmScore(14)).toBeLessThan(grmScore(11));
    expect(grmScore(18)).toBeLessThan(grmScore(14));
    expect(grmScore(22)).toBeLessThan(grmScore(18));
    expect(grmScore(24)).toBeLessThan(grmScore(8));
  });

  it('should grade the ascending metrics continuously too', () => {
    const cocScore = (coc: number) =>
      computeDealProfileScores(1.3, coc, 5, 14).find(r => r.metric === 'Cash-on-Cash')!.score;

    expect(cocScore(2)).toBeLessThan(cocScore(6));
    expect(cocScore(6)).toBeLessThan(cocScore(10));
    expect(cocScore(10)).toBeLessThan(cocScore(12));
  });

  it('should leave out a ratio that does not exist, instead of scoring it', () => {
    const result = computeDealProfileScores(1.3, 8, 5, null);
    expect(result.map(r => r.metric)).toEqual(['DSCR', 'Cash-on-Cash', 'Net Yield']);
  });

  it('should floor a metric that is off the scale entirely', () => {
    const result = computeDealProfileScores(-1, -20, -3, 60);
    result.forEach(r => expect(r.score).toBe(10));
  });
});

describe('getCapRate', () => {
  it('should calculate cap rate correctly', () => {
    // NOI = 12000/yr, property value = 200000
    // 12000 / 200000 * 100 = 6.0
    expect(getCapRate('12000', '200000')).toBe('6.00');
  });

  it('should return N/A for zero property value', () => {
    expect(getCapRate('12000', '0')).toBe('N/A');
  });
});

describe('getOnePercentRule', () => {
  it('should calculate 1% rule correctly', () => {
    // 1500 rent / 150000 price * 100 = 1.0
    expect(getOnePercentRule('1500', '150000')).toBe('1.00');
  });

  it('should detect below 1% rule', () => {
    // 750 / 150000 * 100 = 0.5
    expect(Number(getOnePercentRule('750', '150000'))).toBeLessThan(1);
  });

  it('should return N/A for zero price', () => {
    expect(getOnePercentRule('750', '0')).toBe('N/A');
  });
});

describe('getOER', () => {
  it('should calculate OER correctly', () => {
    // expenses = 400, income = 1000 → 40%
    expect(getOER('400', '1000')).toBe('40.0');
  });

  it('should return N/A for zero income', () => {
    expect(getOER('400', '0')).toBe('N/A');
  });
});

describe('getEffectiveManagementRatePercent', () => {
  it('defaults to percent unit and returns the value as-is', () => {
    expect(getEffectiveManagementRatePercent(8)).toBe(8);
    expect(getEffectiveManagementRatePercent('10')).toBe(10);
  });

  it('returns value as-is when unit is explicitly "percent"', () => {
    expect(getEffectiveManagementRatePercent(8, 'percent')).toBe(8);
    expect(getEffectiveManagementRatePercent('10', 'percent')).toBe(10);
  });

  it('converts months/year to monthly percent', () => {
    // 1 month/year = (1 × 100) / 12 = 8.33%/mo
    expect(getEffectiveManagementRatePercent(1, 'monthsPerYear')).toBeCloseTo(8.333, 3);
    // 1.2 months/year = 10%/mo
    expect(getEffectiveManagementRatePercent(1.2, 'monthsPerYear')).toBeCloseTo(10, 5);
    // 1.5 months/year = 12.5%/mo
    expect(getEffectiveManagementRatePercent(1.5, 'monthsPerYear')).toBeCloseTo(12.5, 5);
    // 0.96 months/year ≈ 8% (the inverse used by the UI toggle)
    expect(getEffectiveManagementRatePercent(0.96, 'monthsPerYear')).toBeCloseTo(8, 2);
  });

  it('returns 0 for zero, negative, or non-finite inputs', () => {
    expect(getEffectiveManagementRatePercent(0)).toBe(0);
    expect(getEffectiveManagementRatePercent(-5)).toBe(0);
    expect(getEffectiveManagementRatePercent('invalid')).toBe(0);
    expect(getEffectiveManagementRatePercent(Infinity)).toBe(0);
  });

  it('falls back to percent for unknown unit strings', () => {
    // Defensive: stale URL params shouldn't break calculations.
    expect(getEffectiveManagementRatePercent(8, 'foo')).toBe(8);
  });

  it('round-trips % → months/year → % cleanly', () => {
    for (const pct of [1, 5, 8, 10, 12, 15]) {
      const months = (pct * 12) / 100;
      const back = getEffectiveManagementRatePercent(months, 'monthsPerYear');
      expect(back).toBeCloseTo(pct, 5);
    }
  });
});


// --- Non-positive equity guards ---
//
// A loan larger than the total cost yields a negative down payment. Every
// return on equity then divides by a negative number and silently flips sign:
// a loss-making deal used to display a healthy positive return.

describe('returns with no equity at risk', () => {
  it('reports cash-on-cash as N/A for a negative down payment', () => {
    expect(getCashOnCash(-6000, -14000)).toBe('N/A');
  });

  it('reports cash-on-cash as N/A for a zero down payment', () => {
    expect(getCashOnCash(6000, 0)).toBe('N/A');
  });

  it('still reports cash-on-cash normally when equity is at risk', () => {
    expect(getCashOnCash(2400, 30000)).toBe('8.0');
  });

  it('reports exit ROI as N/A for a negative down payment', () => {
    const result = computeExitScenario(
      12, 200000, 20000, -1, 250000, 4.2, 20, 1543, -14000,
      1400, 200, 1800, 8, 8, 1, 3, 6
    );
    expect(result?.roi).toBe('N/A');
    expect(result?.annualizedRoi).toBe('N/A');
  });
});

describe('formatPercent', () => {
  it('does not show more precision than the figure has', () => {
    // 0.683 % and 80.04 %: "0.70 %" and "80.00 %" would claim a digit that is wrong.
    expect(formatPercent(getCashOnCash(287, 42000))).toBe('0.7 %');
    expect(formatPercent(getLTV(120060, 150000))).toBe('80.0 %');
  });

  it('keeps the two decimals of a yield, and N/A', () => {
    expect(formatPercent('4.60')).toBe('4.60 %');
    expect(formatPercent('N/A')).toBe('N/A');
    expect(formatPercent('-0.0')).toBe('0.0 %');
  });
});
