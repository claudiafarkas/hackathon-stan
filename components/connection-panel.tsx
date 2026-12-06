import {
  acceptConnection,
  declineConnection,
  requestConnection,
} from "@/app/actions/connections";
import { primaryButton, secondaryButton } from "@/components/ui";
import { ConnectionVisibility } from "@/components/connection-visibility";
import {
  getConnectionBetween,
  getSharedAcceptedEvents,
  viewerSide,
  type AcceptedEvent,
  type ConnectionStatus,
} from "@/lib/db";
import { eventColor } from "@/lib/event-color";
import { formatEventSpan } from "@/lib/format";

const CONNECT_ERRORS: Record<string, string> = {
  signin: "Sign in to connect.",
  self: "This is your own profile.",
  missing: "That profile doesn't exist.",
  "need-event": "Choose the event you were both at.",
  "bad-event": "Choose an event you have both accepted.",
  "not-recipient": "Waiting on the other person to answer.",
  "not-pending": "That request is no longer pending.",
  "not-confirmed": "That connection isn't confirmed.",
  save: "LinkUp couldn't save that. Try again.",
};

export function connectionErrorMessage(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return CONNECT_ERRORS[code];
}

export async function ProfileConnection({
  viewerId,
  subjectId,
  subjectName,
  returnTo,
  message,
  attached = false,
}: {
  viewerId: string | null;
  subjectId: string;
  subjectName: string;
  returnTo: string;
  message?: string;
  attached?: boolean;
}) {
  if (!viewerId) {
    return (
      <p className="mt-6 text-sm text-muted">Sign in to connect with {subjectName}.</p>
    );
  }

  if (viewerId === subjectId) {
    return message ? (
      <p role="alert" className="mt-6 text-sm">
        {message}
      </p>
    ) : null;
  }

  const connection = await getConnectionBetween(viewerId, subjectId);
  const side = connection ? viewerSide(connection, viewerId) : null;
  const sharedEvents =
    connection && connection.status === "pending" && connection.requested_by !== viewerId
      ? await getSharedAcceptedEvents(viewerId, subjectId)
      : [];

  return (
    <section className={attached ? "mt-2" : "mt-6"} aria-labelledby="pair-connection">
      <h2 id="pair-connection" className="text-lg font-medium">
        Connection
      </h2>
      {message ? (
        <p role="alert" className="mt-3 text-sm">
          {message}
        </p>
      ) : null}
      {connection ? (
        <>
          <p className="mt-3 text-sm font-medium text-teal">{statusLabel(connection.status)}</p>
          <ConnectionBody
            status={connection.status}
            otherUserId={subjectId}
            otherName={subjectName}
            viewerRequested={connection.requested_by === viewerId}
            eventId={connection.event_id}
            eventName={connection.event_name}
            sharedEvents={sharedEvents}
            returnTo={returnTo}
            isPublic={side?.isPublic ?? false}
            isClose={side?.isClose ?? false}
          />
        </>
      ) : (
        <ConnectForm otherUserId={subjectId} returnTo={returnTo} label="Connect" />
      )}
    </section>
  );
}

function ConnectionBody({
  status,
  otherUserId,
  otherName,
  viewerRequested,
  eventId,
  eventName,
  sharedEvents,
  returnTo,
  isPublic,
  isClose,
}: {
  status: ConnectionStatus;
  otherUserId: string;
  otherName: string;
  viewerRequested: boolean;
  eventId: string | null;
  eventName: string | null;
  sharedEvents: AcceptedEvent[];
  returnTo: string;
  isPublic: boolean;
  isClose: boolean;
}) {
  if (status === "pending" && viewerRequested) {
    return <p className="mt-2 text-sm text-muted">Waiting for {otherName} to confirm.</p>;
  }

  if (status === "pending") {
    return (
      <PendingResponse
        otherUserId={otherUserId}
        sharedEvents={sharedEvents}
        returnTo={returnTo}
      />
    );
  }

  if (status === "confirmed") {
    return (
      <div>
        {eventName ? (
          <p className="mt-2 flex items-center gap-2 text-sm text-muted">
            <span
              aria-hidden
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: eventColor(eventId) }}
            />
            {eventName}
          </p>
        ) : null}
        <ConnectionVisibility
          otherUserId={otherUserId}
          returnTo={returnTo}
          isPublic={isPublic}
          isClose={isClose}
        />
      </div>
    );
  }

  return <ConnectForm otherUserId={otherUserId} returnTo={returnTo} label="Connect again" />;
}

function PendingResponse({
  otherUserId,
  sharedEvents,
  returnTo,
}: {
  otherUserId: string;
  sharedEvents: AcceptedEvent[];
  returnTo: string;
}) {
  const acceptId = `accept-${otherUserId}`;
  return (
    <div className="mt-3">
      <form id={acceptId} action={acceptConnection}>
        <input type="hidden" name="otherUserId" value={otherUserId} />
        <input type="hidden" name="returnTo" value={returnTo} />
        {sharedEvents.length === 1 ? (
          <p className="text-sm text-muted">
            Accepting saves {sharedEvents[0].name} with this connection.
          </p>
        ) : null}
        {sharedEvents.length > 1 ? (
          <fieldset>
            <legend className="text-sm text-muted">
              Which event should this connection remember?
            </legend>
            <div className="mt-2 flex flex-col gap-2">
              {sharedEvents.map((event) => (
                <label key={event.id} className="flex items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="eventId"
                    value={event.id}
                    required
                    className="mt-1"
                  />
                  <span>
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span
                        aria-hidden
                        className="inline-block h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: eventColor(event.id) }}
                      />
                      {event.name}
                    </span>
                    <span className="block text-muted">
                      {formatEventSpan(event.starts_at, event.ends_at)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" form={acceptId} className={primaryButton}>
          Accept
        </button>
        <form action={declineConnection}>
          <input type="hidden" name="otherUserId" value={otherUserId} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <button type="submit" className={secondaryButton}>
            Decline
          </button>
        </form>
      </div>
    </div>
  );
}

function ConnectForm({
  otherUserId,
  returnTo,
  label,
}: {
  otherUserId: string;
  returnTo: string;
  label: string;
}) {
  return (
    <form action={requestConnection} className="mt-3">
      <input type="hidden" name="otherUserId" value={otherUserId} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <button type="submit" className={primaryButton}>
        {label}
      </button>
    </form>
  );
}

function statusLabel(status: ConnectionStatus): string {
  if (status === "pending") return "Pending";
  if (status === "confirmed") return "Confirmed";
  return "Declined";
}
