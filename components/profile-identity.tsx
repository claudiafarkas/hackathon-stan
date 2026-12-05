import Link from "next/link";
import { AcceptedEvents } from "@/components/accepted-events";
import { primaryButton } from "@/components/ui";
import type { AcceptedEvent, User } from "@/lib/db";

export function ProfileIdentity({
  user,
  events,
  profileUrl,
  qrDataUrl,
  lede,
  canEditEvents = false,
  showAddEvent = false,
  showConnectPlaceholder = false,
}: {
  user: User;
  events: AcceptedEvent[];
  profileUrl: string;
  qrDataUrl: string;
  lede?: string;
  canEditEvents?: boolean;
  showAddEvent?: boolean;
  showConnectPlaceholder?: boolean;
}) {
  return (
    <div>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{user.name}</h1>
      {lede ? <p className="mt-2 text-sm text-muted">{lede}</p> : null}

      <dl className="mt-5 flex flex-col gap-3">
        <div>
          <dt className="text-sm text-muted">Email</dt>
          <dd className="mt-0.5 break-all text-sm">
            <a href={`mailto:${user.email}`} className="underline-offset-4 hover:underline">
              {user.email}
            </a>
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">LinkedIn</dt>
          <dd className="mt-0.5 break-all text-sm">
            {user.linkedin_url ? (
              <a
                href={user.linkedin_url}
                target="_blank"
                rel="noreferrer"
                className="text-blue underline-offset-4 hover:underline"
              >
                {user.linkedin_url}
              </a>
            ) : (
              <span className="text-muted">Not listed.</span>
            )}
          </dd>
        </div>
      </dl>

      <figure className="mt-6">
        <div className="w-fit max-w-full rounded-3xl border border-line bg-white p-3">
          <img
            src={qrDataUrl}
            alt={`QR code for ${user.name}`}
            width={220}
            height={220}
            className="h-auto w-[220px] max-w-full"
          />
        </div>
        <figcaption className="mt-2 break-all text-xs text-muted">
          <a href={profileUrl} className="underline-offset-4 hover:text-ink hover:underline">
            {profileUrl}
          </a>
        </figcaption>
      </figure>

      {showConnectPlaceholder ? (
        <div className="mt-6">
          <button
            type="button"
            disabled
            aria-describedby="connect-waiting"
            className={`${primaryButton} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            Connect
          </button>
          <p id="connect-waiting" className="mt-2 text-sm text-muted">
            Waiting on Section 4.
          </p>
        </div>
      ) : null}

      <div className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-medium">Accepted events</h2>
          {showAddEvent ? (
            <Link href="/events/new" className={primaryButton}>
              Add an event
            </Link>
          ) : null}
        </div>
        <AcceptedEvents events={events} canEdit={canEditEvents} />
      </div>
    </div>
  );
}
