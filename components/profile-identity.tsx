import type { ReactNode } from "react";
import Link from "next/link";
import { AcceptedEvents, EventList } from "@/components/accepted-events";
import { EditProfile } from "@/components/edit-profile";
import { ProfileLinkActions } from "@/components/profile-link-actions";
import { ProfileName } from "@/components/profile-name";
import { primaryButton } from "@/components/ui";
import type { AcceptedEvent, MutualConnection, User } from "@/lib/db";

export function ProfileIdentity({
  user,
  events,
  connectionCount,
  reachableCount,
  showStats = false,
  qrLabel,
  profileUrl,
  qrDataUrl,
  lede,
  canEdit = false,
  canEditEvents = false,
  showAddEvent = false,
  requests,
  notice,
  sharedEvents,
  mutuals,
}: {
  user: User;
  events: AcceptedEvent[];
  connectionCount: number;
  reachableCount: number;
  showStats?: boolean;
  qrLabel: string;
  profileUrl: string;
  qrDataUrl: string;
  lede?: string;
  canEdit?: boolean;
  canEditEvents?: boolean;
  showAddEvent?: boolean;
  requests?: ReactNode;
  notice?: ReactNode;
  sharedEvents?: AcceptedEvent[];
  mutuals?: MutualConnection[];
}) {
  return (
    <div>
      {canEdit ? (
        <div className="mt-2">
          <EditProfile
            name={user.name}
            title={user.title}
            industry={user.industry}
            linkedin={user.linkedin_url}
            heading={<ProfileName name={user.name} />}
            qr={<ProfileQr qrDataUrl={qrDataUrl} qrLabel={qrLabel} />}
          />
        </div>
      ) : (
        <div className="mt-2 flex items-start justify-between gap-3">
          <ProfileName name={user.name} />
          <ProfileQr qrDataUrl={qrDataUrl} qrLabel={qrLabel} />
        </div>
      )}
      {!canEdit && (user.industry || user.title) ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          {user.industry ? <ProfileTag label="Industry" value={user.industry} /> : <span />}
          {user.title ? <ProfileTag label="Title" value={user.title} /> : null}
        </div>
      ) : null}
      {showStats ? (
        <div className="mt-3 flex gap-5">
          <Stat value={connectionCount} label={connectionCount === 1 ? "connection" : "connections"} />
          <Stat value={reachableCount} label="reachable" />
        </div>
      ) : null}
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
        {user.linkedin_url || canEdit ? (
          <div>
            <dt className="text-sm text-muted">LinkedIn</dt>
            <dd className="mt-0.5 text-sm">
              {user.linkedin_url ? (
                <a
                  href={user.linkedin_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue underline-offset-4 hover:underline"
                >
                  View LinkedIn
                </a>
              ) : (
                <span className="text-muted">Not added yet</span>
              )}
            </dd>
          </div>
        ) : null}
      </dl>

      <p className="mt-3 break-all text-xs text-muted">
        <a href={profileUrl} className="underline-offset-4 hover:text-ink hover:underline">
          {profileUrl}
        </a>
      </p>
      <ProfileLinkActions url={profileUrl} />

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

      {sharedEvents ? (
        <div className="mt-8">
          <h2 className="text-sm font-medium">Shared events</h2>
          {sharedEvents.length === 0 ? (
            <p className="mt-2 text-sm text-muted">None</p>
          ) : (
            <EventList events={sharedEvents} />
          )}
        </div>
      ) : null}

      {mutuals ? (
        <div className="mt-8">
          <h2 className="text-sm font-medium">Mutual connections</h2>
          {mutuals.length === 0 ? (
            <p className="mt-2 text-sm text-muted">None yet.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1">
              {mutuals.map((person) => (
                <li key={person.id}>
                  <Link
                    href={`/u/${person.id}`}
                    className="text-sm underline-offset-4 hover:underline"
                  >
                    {person.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ProfileQr({ qrDataUrl, qrLabel }: { qrDataUrl: string; qrLabel: string }) {
  return (
    <div className="flex w-24 shrink-0 flex-col items-center">
      <div data-profile-qr className="w-fit rounded-2xl border border-line bg-white p-1.5">
        <img src={qrDataUrl} alt={qrLabel} width={60} height={60} className="h-[60px] w-[60px]" />
      </div>
      <p className="mt-1 text-center text-[10px] leading-snug text-muted">{qrLabel}</p>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <p className="text-lg font-semibold leading-none tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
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
