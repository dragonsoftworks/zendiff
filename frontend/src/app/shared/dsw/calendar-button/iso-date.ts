// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
/** A date as `YYYY-MM-DD` and back, from local date parts only: `toISOString()` shifts the day east or west of UTC. */

export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(2000, 0, 1);
  // Unlike the constructor, this keeps a year below 100 as it is.
  date.setFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // A day that does not exist (31 February) rolls over and no longer matches.
  return formatIsoDate(date) === value ? date : null;
}

export function formatIsoDate(date: Date): string {
  const year = `${date.getFullYear()}`.padStart(4, "0");
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}
