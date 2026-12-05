import { discardEventDraft, logImportedEvent, previewIcs, previewLumaUrl } from "@/app/actions/events";
import { AppHeader } from "@/components/app-header";
import { card, field, label, primaryButton, secondaryButton, textButton } from "@/components/ui";
import { getSwitcherUsers } from "@/lib/db";
import { readEventDraft } from "@/lib/event-draft";
import { formatEventTime } from "@/lib/format";
import { isHttpUrl } from "@/lib/luma-url";
import type { ParsedEvent } from "@/lib/parsed-event";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  "ics-empty": "Choose the .ics file from the Luma confirmation email. Nothing was saved.",
  "ics-large": "That calendar file is too large to read. Nothing was saved.",
  "ics-parse": "That file doesn't contain a calendar event. Nothing was saved.",
  "ics-many": "That file contains more than one event. Nothing was saved.",
  "ics-fields": "That calendar file is missing the event name or start time. Nothing was saved.",
  "luma-url": "Paste a public Luma event link. Nothing was saved.",
  "luma-fetch": "LinkUp couldn't open that Luma page. Nothing was saved.",
  "luma-parse": "That page doesn't include one Luma event. Nothing was saved.",
  "luma-fields":
    "That Luma page is missing the event name, time, location, or link. Nothing was saved.",
  signin: "Sign in before accepting or declining. Nothing was saved.",
  draft: "Read an event first. Nothing was saved.",
  save: "LinkUp couldn't save that event. Nothing was saved.",
};

export default async function NewEventPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ error }, currentUser, people, draft] = await Promise.all([
    searchParams,
    getCurrentUser(),
    Promise.resolve(getSwitcherUsers()),
    readEventDraft(),
  ]);
  const message = error ? ERRORS[error] : undefined;

  return (
    <div className="min-h-screen">
      <AppHeader people={people} currentUserId={currentUser?.id ?? null} />
      <main className="mx-auto max-w-xl px-5 py-8 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Add an event</h1>
        <p className="mt-2 text-muted">
          Log a Luma confirmation on your history. Accepting it does not connect you with anyone
          there.
        </p>

        {message ? (
          <p className={`${card} mt-6 px-5 py-4 text-sm`} role="alert">
            {message}
          </p>
        ) : null}

        {draft ? (
          <EventPreview event={draft} signedIn={currentUser !== null} />
        ) : (
          <div className="mt-8 flex flex-col gap-5">
            <form action={previewIcs} className={`${card} px-6 py-7 sm:px-8`}>
              <h2 className="text-xl font-semibold tracking-tight">Calendar file</h2>
              <p className="mt-2 text-sm text-muted">
                Upload the .ics file from the confirmation email. The demo file is{" "}
                <span className="text-ink">data/sample-luma.ics</span>.
              </p>
              <label htmlFor="ics-file" className={`${label} mt-6`}>
                .ics file
              </label>
              <input
                id="ics-file"
                name="ics"
                type="file"
                accept=".ics,text/calendar"
                required
                className="mt-2 block w-full text-sm text-muted file:mr-4 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-sm file:text-white"
              />
              <button type="submit" className={`${primaryButton} mt-6`}>
                Read file
              </button>
            </form>

            <form action={previewLumaUrl} className={`${card} px-6 py-7 sm:px-8`}>
              <h2 className="text-xl font-semibold tracking-tight">Event link</h2>
              <p className="mt-2 text-sm text-muted">
                Paste a public Luma event URL. LinkUp reads the event details from the page.
              </p>
              <label htmlFor="luma-url" className={`${label} mt-6`}>
                Luma URL
              </label>
              <input
                id="luma-url"
                name="lumaUrl"
                type="url"
                required
                placeholder="https://luma.com/…"
                autoComplete="off"
                className={field}
              />
              <button type="submit" className={`${primaryButton} mt-6`}>
                Read link
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}

function EventPreview({ event, signedIn }: { event: ParsedEvent; signedIn: boolean }) {
  const missing = "Not in this file";
  const url = event.luma_url && isHttpUrl(event.luma_url) ? event.luma_url : null;

  return (
    <section className={`${card} mt-8 px-6 py-7 sm:px-8`}>
      <p className="text-sm text-teal">Event</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight">{event.name}</h2>
      <dl className="mt-8 space-y-5">
        <Field label="Name" value={event.name} />
        <Field label="Start" value={formatEventTime(event.starts_at)} />
        <Field label="End" value={event.ends_at ? formatEventTime(event.ends_at) : missing} />
        <Field label="Location" value={event.location ?? missing} />
        <Field label="URL" value={url ?? missing} href={url ?? undefined} />
      </dl>

      {!signedIn ? (
        <p className="mt-8 text-sm text-muted">Sign in before you accept or decline.</p>
      ) : null}

      <form action={logImportedEvent} className="mt-8 flex flex-wrap gap-3">
        <button type="submit" name="status" value="accepted" className={primaryButton}>
          Accept
        </button>
        <button type="submit" name="status" value="declined" className={secondaryButton}>
          Decline
        </button>
      </form>
      <p className="mt-4 text-sm text-muted">Decline keeps this event off your history.</p>
      <form action={discardEventDraft} className="mt-6">
        <button type="submit" className={textButton}>
          Choose a different event
        </button>
      </form>
    </section>
  );
}

function Field({ label: fieldLabel, value, href }: { label: string; value: string; href?: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{fieldLabel}</dt>
      <dd className="mt-1 break-words">
        {href ? (
          <a
            href={href}
            className="text-blue underline-offset-4 transition duration-200 hover:underline"
            rel="noreferrer"
            target="_blank"
          >
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}
