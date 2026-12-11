// Event color is the only chromatic accent in the graph UI. Keep the demo
// gathering palette centralized here so nodes, links, filters, and tables agree.
export const EVENT_COLORS: Readonly<Record<string, string>> = {
  event_studio_night: "#4F7CAC",
  event_roof_picnic: "#8B6BB8",
  event_founders_breakfast: "#C08A3E",
  event_river_walk: "#C2667F",
};

const EVENT_FALLBACKS = ["#4F7CAC", "#8B6BB8", "#C08A3E", "#C2667F"] as const;

export const POTENTIAL_COLOR = "#9A9AA1";
export const PENDING_COLOR = "#7A7A82";

export function eventColor(eventId: string | null | undefined): string {
  if (!eventId) return POTENTIAL_COLOR;
  const pinned = EVENT_COLORS[eventId];
  if (pinned) return pinned;
  let hash = 0;
  for (let index = 0; index < eventId.length; index += 1) {
    hash = (hash * 31 + eventId.charCodeAt(index)) >>> 0;
  }
  return EVENT_FALLBACKS[hash % EVENT_FALLBACKS.length] ?? POTENTIAL_COLOR;
}
