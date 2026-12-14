import { invalid } from "../domain/shipment";

const dayMs = 86_400_000;
const vietnamCalendar = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Ho_Chi_Minh",
  calendar: "iso8601",
  numberingSystem: "latn",
  era: "short",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function vietnamCalendarDay(instant: number): number {
  const parts = vietnamCalendar.formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;
  const year = Number(value("year"));
  const day = new Date(0);
  day.setUTCFullYear(
    value("era") === "BC" ? 1 - year : year,
    Number(value("month")) - 1,
    Number(value("day")),
  );
  return day.getTime();
}

export function searchDay(input: unknown): number {
  if (
    typeof input !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(input) ||
    input.startsWith("0000")
  )
    invalid();
  const local = new Date(input + "T00:00:00.000Z");
  if (
    !Number.isFinite(local.getTime()) ||
    local.toISOString().slice(0, 10) !== input
  )
    invalid();
  return local.getTime();
}

export function vietnamBoundary(localMidnight: number): Date {
  // Find the first instant in the local calendar day, including days on
  // which a historical zone transition skipped midnight.
  let low = localMidnight - dayMs;
  let high = localMidnight + dayMs;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (vietnamCalendarDay(middle) < localMidnight) low = middle + 1;
    else high = middle;
  }
  return new Date(low);
}

export function searchPreset(input: unknown, now: Date): [number, number] {
  const today = vietnamCalendarDay(now.getTime());
  const local = new Date(today);
  const monday = today - ((local.getUTCDay() + 6) % 7) * dayMs;
  const month = (delta: number) => {
    const boundary = new Date(today);
    boundary.setUTCDate(1);
    boundary.setUTCMonth(boundary.getUTCMonth() + delta);
    return boundary.getTime();
  };
  switch (input) {
    case "today":
      return [today, today + dayMs];
    case "yesterday":
      return [today - dayMs, today];
    case "last7Days":
      return [today - 6 * dayMs, today + dayMs];
    case "last30Days":
      return [today - 29 * dayMs, today + dayMs];
    case "thisWeek":
      return [monday, monday + 7 * dayMs];
    case "lastWeek":
      return [monday - 7 * dayMs, monday];
    case "thisMonth":
      return [month(0), month(1)];
    case "lastMonth":
      return [month(-1), month(0)];
    default:
      return invalid();
  }
}

export function nextSearchDay(localMidnight: number) {
  return localMidnight + dayMs;
}
