/**
 * Money is integer cents. These are the only places cents become text.
 */

/** Cents to "$1,284.55" (or "-$3.50"). Display only; a fractional cent rounds here and nowhere else. */
export function formatCents(cents: number | null | undefined, locale = "en-CA"): string {
  if (cents == null || !Number.isFinite(cents)) return "";
  const whole = Math.round(cents);
  const dollars = Math.abs(whole) / 100;
  const body = dollars.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${whole < 0 ? "-" : ""}$${body}`;
}

/** Whole dollars, for headline figures: "$15,312". */
export function formatWhole(cents: number, locale = "en-CA"): string {
  return `$${Math.round(cents / 100).toLocaleString(locale)}`;
}

/** A change, with its sign: "+$4.20", "-$1.05", "$0.00". */
export function formatSigned(cents: number): string {
  const r = Math.round(cents);
  return `${r > 0 ? "+" : r < 0 ? "-" : ""}${formatCents(Math.abs(r))}`;
}

/**
 * Cents as the plain decimal a payroll import expects: "1234.50". Integer arithmetic,
 * so 0.1 + 0.2 never shows up in somebody's pay.
 */
export function toDecimal(cents: number): string {
  if (!Number.isSafeInteger(cents)) throw new RangeError(`not integer cents: ${cents}`);
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** "1234.50" or "$1,234.50" back to cents; null for anything that is not an amount. */
export function parseDollars(text: string): number | null {
  const s = text.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole = "0", frac = ""] = s.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}
