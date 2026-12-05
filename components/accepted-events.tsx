import Link from "next/link";
import { formatEventChip, formatEventSpan } from "@/lib/format";
import { eventColor } from "@/lib/event-color";
import type { AcceptedEvent } from "@/lib/db";
import { secondaryButton } from "@/components/ui";

export function AcceptedEvents({
  events,
  canEdit = false,
}: {
  events: AcceptedEvent[];
  canEdit?: boolean;
}) {
  if (events.length === 0) {
    return <p className="mt-6 text-muted">No accepted events yet.</p>;
  }

  return (
    <ul className="mt-4 flex flex-col gap-2">
      {events.map((event) => {
        const chip = formatEventChip(event.starts_at);
        return (
          <li
            key={event.id}
            className="flex flex-col items-start gap-3 rounded-2xl p-2 transition duration-200 hover:bg-white/70"
          >
            <div className="flex min-w-0 flex-1 gap-4">
              <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-line bg-white">
                <span className="text-[10px] font-medium uppercase tracking-wide text-lavender">
                  {chip?.month ?? ""}
                </span>
                <span className="text-lg font-semibold leading-none">{chip?.day ?? ""}</span>
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium">
                  <span
                    aria-hidden
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: eventColor(event.id) }}
                  />
                  {event.name}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {formatEventSpan(event.starts_at, event.ends_at)}
                </p>
                {event.location ? (
                  <p className="mt-0.5 text-sm text-muted">{event.location}</p>
                ) : null}
              </div>
            </div>
            {canEdit ? (
              <Link
                href={`/events/${event.id}/edit`}
                className={`${secondaryButton} shrink-0`}
              >
                Edit details
              </Link>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
