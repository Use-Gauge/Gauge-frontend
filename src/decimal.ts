// Decimals arrive as text and are formatted as text. Nothing here, or anywhere
// a figure is shown, turns one into a floating-point number.

/** The digits of a decimal as an integer, and how many follow the point. */
function parse(value: string): { units: bigint; places: number } {
  if (!/^-?[0-9]+(\.[0-9]+)?$/.test(value)) throw new Error(`${value} is not a decimal`);
  const [whole = "", fraction = ""] = value.split(".");
  return { units: BigInt(whole + fraction), places: fraction.length };
}

const MINUS = "\u2212";

/**
 * A fraction as a signed percentage with two places: "0.01234" is "+1.23%".
 * Something too small to show is "under", so that only a true zero reads as one.
 */
export function percent(fraction: string): string {
  const { units, places } = parse(fraction);
  if (units === 0n) return "0.00%";
  const negative = fraction.startsWith("-");
  const size = units < 0n ? -units : units;
  // Hundredths of a percent, rounded half up.
  const scale = 10n ** BigInt(places);
  const hundredths = (size * 10000n * 2n + scale) / (scale * 2n);
  const sign = negative ? MINUS : "+";
  if (hundredths === 0n) return `${sign}under 0.01%`;
  const digits = hundredths.toString().padStart(3, "0");
  return `${sign}${group(digits.slice(0, -2))}.${digits.slice(-2)}%`;
}

/** An amount, cut (not rounded) to whole units once it is large. */
export function amount(value: string): string {
  parse(value);
  const [whole = "", fraction = ""] = value.split(".");
  const kept = whole.length > 3 ? "" : fraction.replace(/0+$/, "");
  return group(whole) + (kept ? `.${kept}` : "");
}

function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+$)/g, ",");
}

/** The sizes of two decimals, signs ignored, as integers on one scale. */
function sizes(first: string, second: string): [bigint, bigint] {
  const a = parse(first);
  const b = parse(second);
  const abs = (n: bigint) => (n < 0n ? -n : n);
  return [abs(a.units) * 10n ** BigInt(b.places), abs(b.units) * 10n ** BigInt(a.places)];
}

/**
 * The size of `value` against `most`, in whole steps, for drawing a bar. Any
 * size above zero is at least one step, so that it can be seen.
 */
export function steps(value: string, most: string, total: number): number {
  const [size, top] = sizes(value, most);
  if (size === 0n || top === 0n) return 0;
  return Math.max(1, Number((size * BigInt(total)) / top));
}

/** The one furthest from zero, or "0" when there are none. */
export function largest(values: string[]): string {
  return values.reduce((best, value) => {
    const [size, top] = sizes(value, best);
    return size > top ? value : best;
  }, "0");
}
