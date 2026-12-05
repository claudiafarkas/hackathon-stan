export type EventSource = "ics" | "luma_url";

export type ParsedEvent = {
  source: EventSource;
  name: string;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  luma_url: string | null;
};
