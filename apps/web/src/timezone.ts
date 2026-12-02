const formatters = new Map<string, Intl.DateTimeFormat>();

export function wallTime(date: Date, timezone: string) {
  if (!Number.isFinite(date.getTime())) return "";
  let formatter = formatters.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    formatters.set(timezone, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function zonedDate(timezone: string, now = new Date()) {
  return wallTime(now, timezone).slice(0, 10);
}

export function addDays(date: string, days: number) {
  const anchor = new Date(date + "T00:00:00Z");
  anchor.setUTCDate(anchor.getUTCDate() + days);
  return anchor.toISOString().slice(0, 10);
}

export function wallToInstant(value: string, timezone: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const naive = Date.parse(value + ":00Z");
  if (!Number.isFinite(naive)) return null;
  // Sample both sides of a possible DST transition and validate the round-trip.
  const candidates = [-26, 0, 26].map(hours => {
    const sample = naive + hours * 3_600_000;
    const sampleWall = Date.parse(wallTime(new Date(sample), timezone) + ":00Z");
    return naive - (sampleWall - sample);
  }).filter(candidate => wallTime(new Date(candidate), timezone) === value);
  return candidates.length ? new Date(Math.min(...candidates)).toISOString() : null;
}

export function calendarDate(date: string) {
  return new Date(date + "T12:00:00");
}
