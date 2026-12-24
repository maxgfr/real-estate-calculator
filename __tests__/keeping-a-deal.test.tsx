/**
 * What a person typed must survive: a router slower than the keyboard, a decimal
 * comma, a reset, a closed page, a damaged link.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSyncExternalStore } from "react";
import { ChakraProvider } from "@chakra-ui/react";

import Home from "../pages/index";
import { analyzeDeal, DEAL_DEFAULTS } from "../utils/deal";

// The real calculation, which one test replaces for a case that no input can reach.
jest.mock("../utils/deal", () => {
  const actual = jest.requireActual("../utils/deal");
  return { ...actual, analyzeDeal: jest.fn(actual.analyzeDeal) };
});
const { analyzeDeal: realAnalyzeDeal } = jest.requireActual<typeof import("../utils/deal")>("../utils/deal");

const mockChartsRender = jest.fn();
jest.mock("next/dynamic", () => () => {
  const ChartsStub = (props: Record<string, unknown>) => {
    mockChartsRender(props);
    return null;
  };
  ChartsStub.displayName = "ChartsStub";
  return ChartsStub;
});

// A router that, like the real one, reports a new address some time after it was asked for.
type Query = Record<string, string>;
let query: Query = {};
let asked: Query[] = [];
const listeners = new Set<() => void>();
const report = (next: Query) => act(() => { query = next; listeners.forEach((l) => l()); });
const reportAll = () => { while (asked.length) report(asked.shift() as Query); };
const navigate = jest.fn((url: { query: Query }) => { asked.push(url.query); return Promise.resolve(true); });
jest.mock("next/router", () => ({
  useRouter: () => ({
    query: useMockQuery(), isReady: true, basePath: "", replace: navigate, push: navigate,
  }),
}));
function useMockQuery() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => query, () => query);
}

const open = (address: Query = {}) => {
  query = address;
  asked = [];
  const page = render(<ChakraProvider><Home /></ChakraProvider>);
  reportAll();
  return page;
};
const field = (name: RegExp) => screen.getByLabelText(name) as HTMLInputElement;
const type = async (input: HTMLInputElement, text: string) => {
  const user = userEvent.setup({ delay: null });
  await user.clear(input);
  await user.type(input, text);
};
const charts = () => mockChartsRender.mock.calls.at(-1)?.[0] as Record<string, unknown>;

beforeEach(() => {
  localStorage.clear();
  mockChartsRender.mockClear();
});

it("keeps every key typed while the router is still reporting the first ones", async () => {
  open();
  await type(field(/^Purchase price/), "345678");
  report(asked.shift() as Query);
  report(asked.shift() as Query);
  expect(field(/^Purchase price/).value).toBe("345678");
  reportAll();
  expect(field(/^Purchase price/).value).toBe("345678");
});

it("keeps a first field when a second one changes before the address does", async () => {
  open();
  await type(field(/^Purchase price/), "200000");
  await type(field(/^Monthly rent/), "1100");
  reportAll();
  expect(query).toMatchObject({ housingPrice: "200000", rent: "1100" });
  expect(field(/^Purchase price/).value).toBe("200000");
});

it("reads a decimal comma", async () => {
  open();
  await type(field(/^Interest rate/), "3,7");
  expect(field(/^Interest rate/).value).toBe("3,7");
  await waitFor(() => expect(charts().bankRate).toBe(3.7));
});

it.each([
  [/^Interest rate/, "3,875", "bankRate", 3.875],
  [/^Interest rate/, "0,125", "bankRate", 0.125],
  [/^Purchase price/, "150,000", "housingPrice", 150000],
  [/^Purchase price/, "1,234,567", "housingPrice", 1234567],
])("lets the field %s decide how %s is read", async (name, typed, prop, value) => {
  open({ housingPrice: "111000" });
  await type(field(name), typed);
  await waitFor(() => expect(charts()[prop]).toBe(value));
  expect(screen.queryByText(/is used for now/)).not.toBeInTheDocument();
});

it("gives the deal back after a reset", async () => {
  const user = userEvent.setup();
  open({ housingPrice: "345678", rent: "1500", currency: "USD" });
  await user.click(screen.getByRole("button", { name: /Reset/ }));
  reportAll();
  expect(field(/^Purchase price/).value).toBe("150000");
  await user.click(screen.getByRole("button", { name: /Undo reset/ }));
  reportAll();
  expect(query).toMatchObject({ housingPrice: "345678", rent: "1500", currency: "USD" });
  expect(field(/^Purchase price/).value).toBe("345678");
});

it("opens the last deal when the address holds none, and leaves a link alone", async () => {
  const first = open();
  await type(field(/^Purchase price/), "345678");
  first.unmount();

  const second = open();
  expect(field(/^Purchase price/).value).toBe("345678");
  second.unmount();

  open({ housingPrice: "111000" });
  expect(field(/^Purchase price/).value).toBe("111000");
});

it("keeps the last deal when a field changes before the address shows it", async () => {
  const first = open({ housingPrice: "111000" });
  fireEvent.change(field(/^Purchase price/), { target: { value: "345678" } });
  first.unmount();

  query = {};
  asked = [];
  render(<ChakraProvider><Home /></ChakraProvider>);
  fireEvent.change(field(/^Monthly rent/), { target: { value: "1100" } });
  reportAll();
  expect(query).toMatchObject({ housingPrice: "345678", rent: "1100" });
  expect(field(/^Purchase price/).value).toBe("345678");
});

it("comes back to the rate entered after an arrow up and an arrow down", () => {
  open({ bankRate: "3.865" });
  fireEvent.keyDown(field(/^Interest rate/), { key: "ArrowUp" });
  expect(field(/^Interest rate/).value).toBe("3.965");
  fireEvent.keyDown(field(/^Interest rate/), { key: "ArrowDown" });
  expect(field(/^Interest rate/).value).toBe("3.865");
});

it("shows no NaN for a damaged link", () => {
  open({ housingPrice: "abc", rent: "<img src=x>" });
  expect(document.body.textContent).not.toContain("NaN");
  expect(field(/^Purchase price/).value).toBe("150000");
});

it("says so when the browser refuses to save the deal", async () => {
  open();
  const refusal = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  await type(field(/^Monthly rent/), "1100");
  expect(screen.getByRole("alert")).toHaveTextContent(/refuses to save your figures.*Copy link/);
  refusal.mockRestore();

  await type(field(/^Monthly rent/), "1200");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("shares the deal it calculates, when a field holds no number", async () => {
  const page = open();
  await type(field(/^Monthly rent/), "900 €");
  expect(screen.getByText("Enter a number 0 or more. 0 is used for now.")).toBeInTheDocument();
  reportAll();
  expect(field(/^Monthly rent/).value).toBe("900 €");
  const link = { ...query };
  page.unmount();

  open(link);
  expect(field(/^Monthly rent/).value).toBe("0");
  await waitFor(() => expect(charts().monthlyRent).toBe(0));
});

it("holds a year typed as a date within the field's bounds, and says so", () => {
  open({ exitYear: "2040" });
  expect(screen.getByText("Enter a number between 1 and 50. 50 is used for now.")).toBeInTheDocument();
  expect(screen.getByText("Exit scenario (year 50)")).toBeInTheDocument();
  const { exitScenario } = analyzeDeal({ ...DEAL_DEFAULTS, exitYear: 50 });
  const digits = (text: string | null) => (text ?? "").replace(/\D/g, "");
  const sale = screen.getByText("Sale price").parentElement?.parentElement;
  expect(digits(sale?.textContent ?? "")).toContain(String(exitScenario?.salePrice));
});

it("never prints an undefined break-even year", () => {
  // A deal without projections. The page raises a term of 0 to 1 year, so no address gives one.
  jest.mocked(analyzeDeal).mockImplementation((inputs) => ({ ...realAnalyzeDeal(inputs), projections: null }));
  open();
  jest.mocked(analyzeDeal).mockImplementation(realAnalyzeDeal);
  expect(screen.getByText("BREAKEVEN").parentElement).toHaveTextContent(/N\/A$/);
  expect(document.body.textContent).not.toContain("undefined");
});

it("prints a rounded-away loss as 0, not -0", () => {
  // Rent 1,000 against a payment of 1,000.3: the month loses 30 cents.
  open({
    housingPrice: "12003.6", notaryFees: "0", bankLoan: "12003.6", bankRate: "0", bankLoanPeriod: "1", rent: "1000",
    propertyTax: "0", monthlyCosts: "0", vacancyRate: "0", capexRate: "0",
  });
  expect(screen.getByText("Monthly cashflow", { selector: "p" }).parentElement?.parentElement?.textContent).toMatch(/cashflow€0/);
});

it("says next to the results what they leave out", () => {
  open();
  expect(screen.getByText(/no rental income tax/)).toBeInTheDocument();
  expect(screen.getByText(/Selling costs .* are left out unless you enter them/)).toBeInTheDocument();
});

it("opens the explanation of a field on a tap", async () => {
  open();
  // fireEvent.click alone: a tap brings no hover and, on iOS, no focus.
  fireEvent.click(screen.getByRole("button", { name: "About Closing costs (notary, agency...)" }));
  expect(await screen.findByRole("tooltip")).toHaveTextContent(/notary/i);
  expect(field(/^Closing costs/).tagName).toBe("INPUT");
});
