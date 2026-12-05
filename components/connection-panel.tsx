import Link from "next/link";
import {
  acceptConnection,
  declineConnection,
  requestConnection,
} from "@/app/actions/connections";
import { primaryButton, secondaryButton } from "@/components/ui";
import {
  getConnectionBetween,
  getSharedAcceptedEvents,
  listConnectionsFor,
  type AcceptedEvent,
  type ConnectionListItem,
  type ConnectionStatus,
} from "@/lib/db";
import { formatEventSpan } from "@/lib/format";

const CONNECT_ERRORS: Record<string, string> = {
  signin: "Sign in to connect.",
  self: "This is your own profile.",
  missing: "That profile doesn't exist.",
  "need-event": "Choose the event you were both at.",
  "bad-event": "Choose an event you have both accepted.",
  "not-recipient": "Waiting on the other person to answer.",
  "not-pending": "That request is no longer pending.",
  save: "LinkUp couldn't save that. Try again.",
};

export function connectionErrorMessage(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return CONNECT_ERRORS[code];
}

export function OwnConnections({
  userId,
  returnTo,
  message,
}: {
  userId: string;
  returnTo: string;
  message?: string;
}) {
  const items = listConnectionsFor(userId).map((item) => ({
    ...item,
    sharedEvents: isIncoming(item, userId)
      ? getSharedAcceptedEvents(userId, item.other_user_id)
      : [],
  }));

  return (
    <section className="mt-6" aria-labelledby="own-connections">
      <h2 id="own-connections" className="text-lg font-medium">
        Connections
      </h2>
      {message ? (
        <p role="alert" className="mt-3 text-sm">
          {message}
        </p>
      ) : null}
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No connections yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {items.map((item) => {
            const incoming = isIncoming(item, userId);
            return (
              <li
                key={item.id}
                className={`rounded-2xl border px-4 py-3 ${
                  incoming ? "border-teal/25 bg-teal-soft" : "border-line bg-white/70"
                }`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <Link
                    href={`/u/${item.other_user_id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {item.other_name}
                  </Link>
                  <span className="shrink-0 text-sm text-muted">{statusLabel(item.status)}</span>
                </div>
                <ConnectionBody
                  status={item.status}
                  otherUserId={item.other_user_id}
                  otherName={item.other_name}
                  viewerRequested={item.requested_by === userId}
                  eventName={item.event_name}
                  sharedEvents={item.sharedEvents}
                  returnTo={returnTo}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function ProfileConnection({
  viewerId,
  subjectId,
  subjectName,
  returnTo,
  message,
}: {
  viewerId: string | null;
  subjectId: string;
  subjectName: string;
  returnTo: string;
  message?: string;
}) {
  if (!viewerId) {
    return (
      <p className="mt-6 text-sm text-muted">Sign in to connect with {subjectName}.</p>
    );
  }

  if (viewerId === subjectId) {
    return <OwnConnections userId={viewerId} returnTo={returnTo} message={message} />;
  }

  const connection = getConnectionBetween(viewerId, subjectId);
  const sharedEvents =
    connection && connection.status === "pending" && connection.requested_by !== viewerId
      ? getSharedAcceptedEvents(viewerId, subjectId)
      : [];

  return (
    <section className="mt-6" aria-labelledby="pair-connection">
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
            eventName={connection.event_name}
            sharedEvents={sharedEvents}
            returnTo={returnTo}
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
  eventName,
  sharedEvents,
  returnTo,
}: {
  status: ConnectionStatus;
  otherUserId: string;
  otherName: string;
  viewerRequested: boolean;
  eventName: string | null;
  sharedEvents: AcceptedEvent[];
  returnTo: string;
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
    return eventName ? <p className="mt-2 text-sm text-muted">{eventName}</p> : null;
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
                    <span className="font-medium">{event.name}</span>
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

function isIncoming(item: ConnectionListItem, userId: string): boolean {
  return item.status === "pending" && item.requested_by !== userId;
}

function statusLabel(status: ConnectionStatus): string {
  if (status === "pending") return "Pending";
  if (status === "confirmed") return "Confirmed";
  return "Declined";
}
