export type GraphTableRow = {
  id: string;
  personName: string;
  kind: "confirmed" | "potential";
  eventId: string | null;
  eventName: string | null;
  at: string | null;
  color: string;
};

export type GraphLegendEvent = {
  id: string;
  name: string;
  color: string;
};
