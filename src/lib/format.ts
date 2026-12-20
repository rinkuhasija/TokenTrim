const currencyWhole = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const currencyCents = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const integerFormat = new Intl.NumberFormat("en-US");

/**
 * Money for humans: whole dollars above $1, cents below it so a small saving
 * never rounds to "$0" and reads as "no saving".
 */
export function formatUSD(value: number): string {
  if (!Number.isFinite(value)) return "$0";
  if (Math.abs(value) > 0 && Math.abs(value) < 1) return currencyCents.format(value);
  return currencyWhole.format(value);
}

/** Fraction (0–1) rendered as a percentage. */
export function formatPercent(fraction: number, digits = 0): string {
  if (!Number.isFinite(fraction)) return "0%";
  return `${(fraction * 100).toFixed(digits)}%`;
}

export function formatInteger(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return integerFormat.format(Math.round(value));
}
