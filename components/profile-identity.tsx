import type { ReactNode } from "react";
import Link from "next/link";
import { AcceptedEvents } from "@/components/accepted-events";
import { ProfileName } from "@/components/profile-name";
import { primaryButton } from "@/components/ui";
import type { AcceptedEvent, User } from "@/lib/db";

export function ProfileIdentity({
  user,
  events,
  connectionCount,
  potentialCount,
  tableHref,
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
  tableHref?: string;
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
      <div className="mt-2 flex items-end justify-between gap-3">
        <ProfileName name={user.name} />
        <div data-profile-qr className="w-fit shrink-0 rounded-2xl border border-line bg-white p-1.5">
          <img
            src={qrDataUrl}
            alt={`QR code for ${user.name}`}
            width={72}
            height={72}
            className="h-[72px] w-[72px]"
          />
        </div>
      </div>
      {user.industry || user.title ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          {user.industry ? <ProfileTag label="Industry" value={user.industry} /> : <span />}
          {user.title ? <ProfileTag label="Title" value={user.title} /> : null}
        </div>
      ) : null}
      <p className="mt-3 text-sm text-muted">
        <CountLink href={tableHref}>{countLabel(connectionCount, "connection")}</CountLink>
        <span aria-hidden> · </span>
        <CountLink href={tableHref}>{countLabel(potentialCount, "potential connection")}</CountLink>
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

      <p className="mt-3 break-all text-xs text-muted">
        <a href={profileUrl} className="underline-offset-4 hover:text-ink hover:underline">
          {profileUrl}
        </a>
      </p>

      {notice}

      <div className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium">Accepted events</h2>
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

function CountLink({ href, children }: { href?: string; children: string }) {
  if (!href) return <span>{children}</span>;
  return (
    <Link href={href} className="underline-offset-4 hover:text-ink hover:underline">
      {children}
    </Link>
  );
}

function ProfileTag({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-2xl border border-white/80 bg-white/50 px-2 py-1 text-[11px] leading-tight shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-md">
      <span className="text-muted">{label}</span>
      <span>{value}</span>
    </span>
  );
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
