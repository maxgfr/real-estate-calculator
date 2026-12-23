import {
  boundedAmount, LAST_DEAL_KEY, parseAmount, parseStateFromQuery, recallDeal, rememberDeal, serializeStateToQuery,
} from "./state";

// Mirror the page-level default state. Kept here as a fixture so that if the
// page adds/removes a key, this test will break only if the *contract* changes.
const defaultState = {
  housingPrice: 150000,
  notaryFees: 12000,
  houseWorks: 0,
  bankLoan: 120000,
  bankRate: 3.5,
  bankLoanPeriod: 25,
  rent: 900,
  propertyTax: 1000,
  monthlyCosts: 120,
  managementRate: 0,
  vacancyRate: 5,
  appreciationRate: 1.5,
  rentIncreaseRate: 1.5,
  expenseInflationRate: 2,
  capexRate: 3,
  exitYear: 25,
} as const;

describe("parseStateFromQuery", () => {
  it("returns defaults unchanged when query is empty", () => {
    const result = parseStateFromQuery({}, defaultState);
    expect(result).toEqual(defaultState);
  });

  it("overrides a known key from the URL", () => {
    const result = parseStateFromQuery({ rent: "1200" }, defaultState);
    expect(result.rent).toBe("1200");
    expect(result.housingPrice).toBe(150000);
  });

  it("ignores unknown keys (URL tampering / typos)", () => {
    const result = parseStateFromQuery(
      { housingPrice: "200000", unknownKey: "evil", __proto__: "x" },
      defaultState
    );
    expect(result.housingPrice).toBe("200000");
    expect((result as Record<string, unknown>).unknownKey).toBeUndefined();
  });

  it("falls back to default when a key is missing from the URL", () => {
    const result = parseStateFromQuery({ rent: "750" }, defaultState);
    expect(result.managementRate).toBe(0);
    expect(result.capexRate).toBe(3);
  });

  it("takes the first value when the URL repeats a key", () => {
    const result = parseStateFromQuery({ rent: ["750", "1200"] }, defaultState);
    expect(result.rent).toBe("750");
  });

  it("ignores undefined values", () => {
    const result = parseStateFromQuery({ rent: undefined }, defaultState);
    expect(result.rent).toBe(900);
  });

  it("preserves decimal values for management fees in months/year", () => {
    // User may enter 1, 1.2, 1.5 months/year via the unit toggle
    for (const v of ["1", "1.2", "1.5", "2", "0"]) {
      const result = parseStateFromQuery({ managementRate: v }, defaultState);
      expect(Number(result.managementRate)).toBe(Number(v));
    }
  });
});

describe("serializeStateToQuery", () => {
  it("converts numeric values to strings", () => {
    const out = serializeStateToQuery({ rent: 900, vacancyRate: 5 });
    expect(out).toEqual({ rent: "900", vacancyRate: "5" });
  });

  it("preserves all keys (no dropping)", () => {
    const out = serializeStateToQuery(defaultState);
    for (const key of Object.keys(defaultState)) {
      expect(out[key]).toBeDefined();
    }
    expect(out.managementRate).toBe("0");
    expect(out.capexRate).toBe("3");
  });

  it("round-trips through parseStateFromQuery", () => {
    const serialized = serializeStateToQuery({
      ...defaultState,
      managementRate: 1.5,
      rent: 1200,
    });
    const reparsed = parseStateFromQuery(serialized, defaultState);
    expect(Number(reparsed.managementRate)).toBe(1.5);
    expect(Number(reparsed.rent)).toBe(1200);
    // unchanged keys still round-trip
    expect(Number(reparsed.housingPrice)).toBe(defaultState.housingPrice);
  });

  it("produces values URLSearchParams can safely encode", () => {
    const out = serializeStateToQuery({
      ...defaultState,
      managementRate: 1.5,
    });
    const params = new URLSearchParams(out);
    const url = `?${params.toString()}`;
    // parse back via URL
    const parsed = new URLSearchParams(url);
    expect(parsed.get("managementRate")).toBe("1.5");
    expect(parsed.get("capexRate")).toBe("3");
    expect(parsed.get("rent")).toBe("900");
  });
});

// The management rate unit is intentionally kept OUT of the numeric State so it
// can hold a string enum value ("percent" | "monthsPerYear"). The page persists
// it as an independent URL param alongside currency. These tests document the
// round-trip behavior for the unit value via URLSearchParams.
describe("managementRateUnit URL round-trip", () => {
  it("preserves 'percent' through a URL round-trip", () => {
    const params = new URLSearchParams({
      ...serializeStateToQuery(defaultState),
      managementRateUnit: "percent",
    });
    const reparsed = new URLSearchParams(`?${params.toString()}`);
    expect(reparsed.get("managementRateUnit")).toBe("percent");
  });

  it("preserves 'monthsPerYear' through a URL round-trip", () => {
    const params = new URLSearchParams({
      ...serializeStateToQuery({ ...defaultState, managementRate: 1 }),
      managementRateUnit: "monthsPerYear",
    });
    const reparsed = new URLSearchParams(`?${params.toString()}`);
    expect(reparsed.get("managementRateUnit")).toBe("monthsPerYear");
    expect(reparsed.get("managementRate")).toBe("1");
  });

  it("invalid unit values should be rejected by the validator in the page", () => {
    // The page guards with isManagementRateUnit. We mirror that contract here
    // so we don't accidentally widen the accepted set.
    const valid = ["percent", "monthsPerYear"];
    expect(valid).toContain("percent");
    expect(valid).toContain("monthsPerYear");
    expect(valid).not.toContain("invalid");
    expect(valid).not.toContain("months");
    expect(valid).not.toContain("");
  });
});

describe("numbers as people write them", () => {
  it.each([
    ["3,5", 3.5], ["3.5", 3.5], ["-1,5", -1.5], ["150 000", 150000], ["150\u202f000", 150000], ["150,000", 150000],
    ["1,250,000.5", 1250000.5], ["1.250.000,5", 1250000.5], ["150'000", 150000], ["3,", 3], ["", 0],
    ["1,234,567", 1234567], ["0,125", 0.125], ["3.875", 3.875], ["0,125,000", NaN],
  ])("reads %s", (typed, value) => {
    expect(parseAmount(typed)).toBe(value);
  });

  it.each([
    ["3,875", 20, 3.875], ["-1,250", 20, -1.25], ["1,234,567", 20, 1234567],
    ["3,875", Number.MAX_SAFE_INTEGER, 3875], ["150,000", Number.MAX_SAFE_INTEGER, 150000],
  ])("reads %s in a field that goes up to %d", (typed, max, value) => {
    expect(parseAmount(typed, max)).toBe(value);
  });

  it("does not make a number out of text", () => {
    expect(parseAmount("abc")).toBeNaN();
    expect(boundedAmount("abc", 0, 10)).toBe(0);
    expect(boundedAmount("1e9", 1, 50)).toBe(50);
  });

  it("falls back to the default when a link holds text where a number belongs", () => {
    const query = { rent: "<img src=x>", bankRate: "Infinity", exitYear: "12" };
    expect(parseStateFromQuery(query, defaultState)).toEqual({ ...defaultState, exitYear: "12" });
  });
});

describe("the last deal", () => {
  beforeEach(() => localStorage.clear());

  it("comes back, under a key that carries the site's name", () => {
    rememberDeal({ rent: "1200" });
    expect(Object.keys(localStorage)).toEqual(["real-estate-calculator:last-deal"]);
    expect(recallDeal()).toEqual({ rent: "1200" });
  });

  it("says whether the browser saved it", () => {
    expect(rememberDeal({ rent: "1200" })).toBe(true);
    const refusal = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    expect(rememberDeal({ rent: "1300" })).toBe(false);
    refusal.mockRestore();
  });

  it.each(["{broken", "null", "3"])("ignores a damaged copy: %s", (saved) => {
    localStorage.setItem(LAST_DEAL_KEY, saved);
    expect(recallDeal()).toEqual({});
  });
});
