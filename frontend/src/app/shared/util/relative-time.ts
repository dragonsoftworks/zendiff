/** Formats a past epoch-ms moment relative to `now` in narrow locale style. */
export function formatRelativeTime(
  from: number,
  now: number,
  locale: string,
  options?: {
    numeric?: Intl.RelativeTimeFormatNumeric;
    minutesOnly?: boolean;
  },
): string {
  const minutes = Math.max(0, Math.floor((now - from) / 60_000));
  const format = new Intl.RelativeTimeFormat(locale, {
    numeric: options?.numeric ?? "auto",
    style: "narrow",
  });
  if (options?.minutesOnly === true || minutes < 60) {
    return format.format(-minutes, "minute");
  }
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? format.format(-hours, "hour")
    : format.format(-Math.floor(hours / 24), "day");
}
