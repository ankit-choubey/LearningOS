import { Temporal } from "@js-temporal/polyfill";
export function today(timezone = "Asia/Kolkata", now = new Date()): string {
  return Temporal.Instant.from(now.toISOString())
    .toZonedDateTimeISO(timezone)
    .toPlainDate()
    .toString();
}
export function addDays(date: string, days: number): string {
  return Temporal.PlainDate.from(date).add({ days }).toString();
}
export function dayIndex(date: string): number {
  return Temporal.PlainDate.from(date).dayOfWeek - 1;
}
export function localInstant(
  date: string,
  time: string,
  timezone: string,
): string {
  return Temporal.PlainDate.from(date)
    .toPlainDateTime(Temporal.PlainTime.from(time))
    .toZonedDateTime(timezone, { disambiguation: "reject" })
    .toInstant()
    .toString();
}
export function minutes(start: string, end: string): number {
  return (Date.parse(end) - Date.parse(start)) / 60000;
}
export function clockLabel(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}
export function durationLabel(n: number): string {
  const m = Math.round(n);
  return m >= 60
    ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`
    : `${m}m`;
}
