import Link from "next/link";
import { groupAcceptedEvents, formatEventChip, formatEventSpan } from "@/lib/format";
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
  const groups = groupAcceptedEvents(events);
  return (
    <div className="mt-4 flex flex-col gap-5">
      <EventGroup title="Upcoming" events={groups.upcoming} canEdit={canEdit} />
      <EventGroup title="Current" events={groups.current} canEdit={canEdit} />
      <EventGroup title="Past" events={groups.past} canEdit={canEdit} />
    </div>
  );
}

export function EventList({
  events,
  canEdit = false,
}: {
  events: AcceptedEvent[];
  canEdit?: boolean;
}) {
  return (
    <ul className="mt-2 flex flex-col gap-2">
      {events.map((event) => (
        <EventRow key={event.id} event={event} canEdit={canEdit} />
      ))}
    </ul>
  );
}

function EventGroup({
  title,
  events,
  canEdit,
}: {
  title: string;
  events: AcceptedEvent[];
  canEdit: boolean;
}) {
  return (
    <section>
      <h3 className="text-xs font-medium text-muted">{title}</h3>
      {events.length === 0 ? (
        <p className="mt-2 text-sm text-muted">None</p>
      ) : (
        <EventList events={events} canEdit={canEdit} />
      )}
    </section>
  );
}

function EventRow({ event, canEdit }: { event: AcceptedEvent; canEdit: boolean }) {
  const chip = formatEventChip(event.starts_at);
  return (
    <li className="flex flex-col items-start gap-3 rounded-2xl p-2 transition duration-200 hover:bg-white/70">
      <div className="flex min-w-0 flex-1 gap-2.5">
        <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-white">
          <span className="text-[8px] font-medium uppercase tracking-wide text-lavender">
            {chip?.month ?? ""}
          </span>
          <span className="text-xs font-semibold leading-none">{chip?.day ?? ""}</span>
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
          <p className="mt-1 text-sm text-muted">{formatEventSpan(event.starts_at, event.ends_at)}</p>
          {event.location ? <p className="mt-0.5 text-sm text-muted">{event.location}</p> : null}
        </div>
      </div>
      {canEdit ? (
        <Link href={`/events/${event.id}/edit`} className={`${secondaryButton} shrink-0`}>
          Edit details
        </Link>
      ) : null}
    </li>
  );
}
