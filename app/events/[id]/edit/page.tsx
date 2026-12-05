import { updateSavedEvent } from "@/app/actions/events";
import { AppHeader } from "@/components/app-header";
import { card, field, label, primaryButton } from "@/components/ui";
import { getParticipantEvent, getSwitcherUsers } from "@/lib/db";
import { toUtcDatetimeLocal } from "@/lib/format";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  fields: "Enter a name and a valid start time. Nothing was saved.",
  order: "The end time has to be after the start. Nothing was saved.",
  url: "The link needs to be a full http or https URL. Nothing was saved.",
  missing: "This event isn't on your history. Nothing was saved.",
  duplicate: "Another event already uses that link. Nothing was saved.",
  signin: "Sign in before editing. Nothing was saved.",
};

export default async function EditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, { error }, currentUser, people] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
    Promise.resolve(getSwitcherUsers()),
  ]);
  const event = currentUser ? getParticipantEvent(currentUser.id, id) : null;
  const message = error ? ERRORS[error] : undefined;

  return (
    <div className="min-h-screen">
      <AppHeader people={people} currentUserId={currentUser?.id ?? null} />
      <main className="mx-auto max-w-xl px-5 py-8 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Edit details</h1>
        <p className="mt-2 text-muted">
          Update the name, time, place, or link. Times are UTC, matching your history. Saving
          changes the event for everyone who has it.
        </p>

        {message ? (
          <p className={`${card} mt-6 px-5 py-4 text-sm`} role="alert">
            {message}
          </p>
        ) : null}

        {!currentUser ? (
          <p className={`${card} mt-8 px-6 py-7 text-muted`}>Sign in to edit this event.</p>
        ) : !event ? (
          <p className={`${card} mt-8 px-6 py-7 text-muted`}>This event isn't on your history.</p>
        ) : (
          <form action={updateSavedEvent} className={`${card} mt-8 px-6 py-7 sm:px-8`}>
            <input type="hidden" name="eventId" value={event.id} />
            <label htmlFor="event-name" className={label}>
              Name
            </label>
            <input
              id="event-name"
              name="name"
              type="text"
              required
              maxLength={300}
              defaultValue={event.name}
              className={field}
            />

            <label htmlFor="event-start" className={`${label} mt-5`}>
              Start
            </label>
            <input
              id="event-start"
              name="startsAt"
              type="datetime-local"
              required
              defaultValue={toUtcDatetimeLocal(event.starts_at)}
              className={field}
            />

            <label htmlFor="event-end" className={`${label} mt-5`}>
              End
            </label>
            <input
              id="event-end"
              name="endsAt"
              type="datetime-local"
              defaultValue={event.ends_at ? toUtcDatetimeLocal(event.ends_at) : ""}
              className={field}
            />

            <label htmlFor="event-location" className={`${label} mt-5`}>
              Location
            </label>
            <input
              id="event-location"
              name="location"
              type="text"
              maxLength={500}
              defaultValue={event.location ?? ""}
              className={field}
            />

            <label htmlFor="event-url" className={`${label} mt-5`}>
              URL
            </label>
            <input
              id="event-url"
              name="lumaUrl"
              type="url"
              maxLength={2000}
              defaultValue={event.luma_url ?? ""}
              placeholder="https://luma.com/…"
              className={field}
            />

            <button type="submit" className={`${primaryButton} mt-8`}>
              Save details
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
