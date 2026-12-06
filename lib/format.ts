const EVENT_TIME: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
};

export function formatEventTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", EVENT_TIME).format(date);
}

export function formatEventSpan(startsAt: string, endsAt: string | null): string {
  if (!endsAt) return formatEventTime(startsAt);
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${formatEventTime(startsAt)} – ${formatEventTime(endsAt)}`;
  }
  const sameDay =
    start.getUTCFullYear() === end.getUTCFullYear() &&
    start.getUTCMonth() === end.getUTCMonth() &&
    start.getUTCDate() === end.getUTCDate();
  if (!sameDay) return `${formatEventTime(startsAt)} – ${formatEventTime(endsAt)}`;

  const day = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(start);
  const startTime = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(start);
  const endTime = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(end);
  return `${day} · ${startTime} – ${endTime}`;
}

export type EventWhen = "upcoming" | "current" | "past";

export function eventWhen(
  event: { starts_at: string; ends_at: string | null },
  now = Date.now(),
): EventWhen {
  const start = Date.parse(event.starts_at);
  if (Number.isNaN(start)) return "past";
  if (now < start) return "upcoming";
  if (!event.ends_at) return "current";
  const end = Date.parse(event.ends_at);
  if (Number.isNaN(end) || now <= end) return "current";
  return "past";
}

export function groupAcceptedEvents<T extends { starts_at: string; ends_at: string | null }>(
  events: T[],
  now = Date.now(),
): Record<EventWhen, T[]> {
  const groups: Record<EventWhen, T[]> = { upcoming: [], current: [], past: [] };
  for (const event of events) groups[eventWhen(event, now)].push(event);
  return groups;
}

export function formatEventChip(iso: string): { month: string; day: string } | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return {
    month: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(date),
    day: new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone: "UTC" }).format(date),
  };
}

export function toUtcDatetimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

export function fromUtcDatetimeLocal(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59) return null;
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.toISOString();
}
