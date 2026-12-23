// State synchronization helpers between URL query params and React state.
// Extracted from pages/index.tsx so the URL ↔ state round-trip can be unit-tested.

export type QueryValue = string | string[] | undefined;
export type QueryRecord = Record<string, QueryValue>;

/**
 * Merge `defaults` with values from `query`, accepting only known keys.
 * Values coming from the URL are always strings; consumers are expected to
 * call `Number(state.x)` if they need numeric coercion.
 *
 * - Unknown keys in `query` are dropped (defends against URL tampering).
 * - Missing keys fall back to the default value.
 * - Array values (e.g. `?x=1&x=2`) take the first element.
 * - Text where a number belongs falls back to the default value.
 */
export function parseStateFromQuery<T extends Record<string, string | number>>(
  query: QueryRecord,
  defaults: T
): T {
  const result = { ...defaults } as Record<string, string | number>;
  for (const key of Object.keys(defaults)) {
    const raw = query[key];
    if (raw == null) continue;
    const v = Array.isArray(raw) ? raw[0] : raw;
    if (typeof v !== "string") continue;
    if (typeof defaults[key] === "number" && !Number.isFinite(parseAmount(v))) continue;
    result[key] = v;
  }
  return result as T;
}

/**
 * Serialize a state object into a record of strings suitable for `router.replace`.
 * Numbers are stringified; strings pass through. Useful when pushing defaults to
 * the URL on first load to make the link shareable.
 */
export function serializeStateToQuery<T extends Record<string, string | number>>(
  state: T
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of Object.keys(state)) {
    out[key] = String(state[key]);
  }
  return out;
}

/**
 * The number behind what was typed or pasted, `NaN` if there is none. Empty is 0.
 *
 * Both notations are read: "3,5" and "3.5" are the same rate, "150 000" and
 * "150,000" the same price. A comma before exactly three digits is ambiguous:
 * "3,875" is a loan rate in France and a price in the United States. It separates
 * thousands, unless the number starts with 0 or would then exceed `max`, the
 * largest number that the field accepts.
 */
export function parseAmount(raw: string | number, max = Infinity): number {
  let text = String(raw).replace(/[\s'\u2019]/g, "");
  const thousands = /^[-+]?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(text) ? text.replace(/,/g, "") : null;
  const ambiguous = /^[-+]?\d+,\d+$/.test(text);
  if (thousands !== null && !(ambiguous && Math.abs(Number(thousands)) > max)) text = thousands;
  else if (/^[-+]?\d{1,3}(\.\d{3})+,\d*$/.test(text)) text = text.replace(/\./g, "");
  return Number(text.replace(",", "."));
}

/** `parseAmount` held within the bounds of a field; what is not a number counts as 0. */
export function boundedAmount(raw: string | number, min: number, max: number): number {
  const value = parseAmount(raw, max);
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : 0));
}

/**
 * The last deal edited in this browser, for the next visit without a link.
 * The key carries the site's name: the origin is shared with other sites.
 */
export const LAST_DEAL_KEY = "real-estate-calculator:last-deal";

/** `false` when the browser refuses, full or blocked: only the address holds the deal then. */
export function rememberDeal(query: Record<string, string>): boolean {
  try {
    localStorage.setItem(LAST_DEAL_KEY, JSON.stringify(query));
    return true;
  } catch {
    return false;
  }
}

/** Unchecked: hand the result to `parseStateFromQuery`, like an address. */
export function recallDeal(): QueryRecord {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(LAST_DEAL_KEY) ?? "{}");
    return typeof saved === "object" && saved !== null ? (saved as QueryRecord) : {};
  } catch {
    return {};
  }
}
