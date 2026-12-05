import type { ReactNode } from "react";
import Link from "next/link";
import { AcceptedEvents } from "@/components/accepted-events";
import { primaryButton } from "@/components/ui";
import type { AcceptedEvent, User } from "@/lib/db";

export function ProfileIdentity({
  user,
  events,
  connectionCount,
  potentialCount,
  profileUrl,
  qrDataUrl,
  lede,
  canEditEvents = false,
  showAddEvent = false,
  requests,
  notice,
}: {
  user: User;
  events: AcceptedEvent[];
  connectionCount: number;
  potentialCount: number;
  profileUrl: string;
  qrDataUrl: string;
  lede?: string;
  canEditEvents?: boolean;
  showAddEvent?: boolean;
  requests?: ReactNode;
  notice?: ReactNode;
}) {
  return (
    <div>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{user.name}</h1>
      {user.industry || user.title ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {user.industry ? <ProfileTag label="Industry" value={user.industry} /> : null}
          {user.title ? <ProfileTag label="Title" value={user.title} /> : null}
        </ul>
      ) : null}
      <p className="mt-3 text-sm text-muted">
        {countLabel(connectionCount, "connection")}
        <span aria-hidden> · </span>
        {countLabel(potentialCount, "potential connection")}
      </p>
      {requests}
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

      {notice}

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

function ProfileTag({ label, value }: { label: string; value: string }) {
  return (
    <li className="inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/50 px-3 py-1 text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-md">
      <span className="text-muted">{label}</span>
      <span>{value}</span>
    </li>
  );
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
