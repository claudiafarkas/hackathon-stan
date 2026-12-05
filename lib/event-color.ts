// Stable per event id so the same gathering keeps its color
// whether it is drawn from SQLite now or a later source.
const PINNED: Record<string, string> = {
  event_studio_night: "#3d6d96",
  event_river_walk: "#c46b8a",
};

const EXTRA = ["#2f6d66", "#c4844a", "#6b5ea8", "#3d7a8c", "#b25b4a"];

export const POTENTIAL_COLOR = "#8a84b5";
export const PENDING_COLOR = "#8d8278";

export function eventColor(eventId: string | null | undefined): string {
  if (!eventId) return POTENTIAL_COLOR;
  const pinned = PINNED[eventId];
  if (pinned) return pinned;
  let hash = 0;
  for (let index = 0; index < eventId.length; index += 1) {
    hash = (hash * 31 + eventId.charCodeAt(index)) >>> 0;
  }
  return EXTRA[hash % EXTRA.length] ?? POTENTIAL_COLOR;
}
