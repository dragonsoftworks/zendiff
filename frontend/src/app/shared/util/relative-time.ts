const relativeFormatters = new Map<string, Intl.RelativeTimeFormat>();

function relativeFormatter(
  locale: string,
  numeric: Intl.RelativeTimeFormatNumeric,
): Intl.RelativeTimeFormat {
  const key = `${locale}|${numeric}`;
  let formatter = relativeFormatters.get(key);
  if (formatter === undefined) {
    formatter = new Intl.RelativeTimeFormat(locale, {
      numeric,
      style: "narrow",
    });
    relativeFormatters.set(key, formatter);
  }
  return formatter;
}

/** Formats a past epoch-ms moment relative to `now` in narrow locale style; empty when either moment is not a finite number. */
export function formatRelativeTime(
  from: number,
  now: number,
  locale: string,
  options?: {
    numeric?: Intl.RelativeTimeFormatNumeric;
    minutesOnly?: boolean;
  },
): string {
  if (!Number.isFinite(from) || !Number.isFinite(now)) {
    return "";
  }
  const minutes = Math.max(0, Math.floor((now - from) / 60_000));
  const format = relativeFormatter(locale, options?.numeric ?? "auto");
  if (options?.minutesOnly === true || minutes < 60) {
    return format.format(-minutes, "minute");
  }
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? format.format(-hours, "hour")
    : format.format(-Math.floor(hours / 24), "day");
}

const compactFormatters = new Map<string, Intl.NumberFormat>();

function compactFormatter(
  locale: string,
  unit: "minute" | "hour" | "day",
): Intl.NumberFormat {
  const key = `${locale}|${unit}`;
  let formatter = compactFormatters.get(key);
  if (formatter === undefined) {
    formatter = new Intl.NumberFormat(locale, {
      style: "unit",
      unit,
      unitDisplay: "narrow",
    });
    compactFormatters.set(key, formatter);
  }
  return formatter;
}

/** Formats a past epoch-ms moment relative to `now` as a compact duration (`0m`, `5m`, `2h`, `3d`); empty when either moment is not a finite number. */
export function formatCompactAge(
  from: number,
  now: number,
  locale: string,
): string {
  if (!Number.isFinite(from) || !Number.isFinite(now)) {
    return "";
  }
  const minutes = Math.max(0, Math.floor((now - from) / 60_000));
  if (minutes < 60) {
    return compactFormatter(locale, "minute").format(minutes);
  }
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? compactFormatter(locale, "hour").format(hours)
    : compactFormatter(locale, "day").format(Math.floor(hours / 24));
}
