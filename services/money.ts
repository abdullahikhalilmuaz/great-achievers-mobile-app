function safeNumber(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Convert stored kobo into naira for display. */
export function koboToNaira(
  amountKobo: number | string | null | undefined,
): number {
  return safeNumber(amountKobo) / 100;
}

/** Convert a naira payment input into kobo exactly once. */
export function nairaToKobo(
  amountNaira: number | string | null | undefined,
): number {
  return Math.round(safeNumber(amountNaira) * 100);
}

/** Format an amount already expressed in naira. */
export function formatNaira(
  amountNaira: number | string | null | undefined,
  fractionDigits?: number,
): string {
  const amount = safeNumber(amountNaira);
  const digits =
    fractionDigits ?? (Number.isInteger(amount) ? 0 : 2);

  return `NGN ${amount.toLocaleString("en-NG", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

/** Format a stored kobo amount as naira. */
export function formatKobo(
  amountKobo: number | string | null | undefined,
  fractionDigits?: number,
): string {
  return formatNaira(koboToNaira(amountKobo), fractionDigits);
}
