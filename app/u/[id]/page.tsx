import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ProfileConnection, connectionErrorMessage } from "@/components/connection-panel";
import { ProfileIdentity } from "@/components/profile-identity";
import { glassPanel } from "@/components/ui";
import {
  getAcceptedEvents,
  getSharedAcceptedEvents,
  getUser,
  listMutualConnections,
} from "@/lib/db";
import { getPersonalGraph, graphCounts } from "@/lib/graph";
import { getPublicOrigin, profileUrl } from "@/lib/origin";
import { profileQrDataUrl } from "@/lib/qr";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const user = await getUser(id);
  return { title: user ? `${user.name} · LinkUp` : "LinkUp" };
}

export default async function UserProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ connectError?: string }>;
}) {
  const [{ id }, { connectError }] = await Promise.all([params, searchParams]);
  const [currentUser, user] = await Promise.all([getCurrentUser(), getUser(id)]);
  const connectMessage = connectionErrorMessage(connectError);
  if (!user) {
    return (
      <div className="min-h-screen">
        <SiteHeader />
        <main className="mx-auto w-full max-w-lg px-5 py-8 sm:px-8">
          <section className={`${glassPanel} px-6 py-7 sm:px-7`}>
            <p className="text-sm font-medium text-teal">Profile</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">No profile here</h1>
            <p className="mt-2 text-sm text-muted">This LinkUp profile doesn't exist.</p>
          </section>
        </main>
      </div>
    );
  }

  const viewerId = currentUser?.id ?? null;
  const ownProfile = viewerId === user.id;
  const [url, events, counts, sharedEvents, mutuals] = await Promise.all([
    getPublicOrigin().then((origin) => profileUrl(origin, user.id)),
    getAcceptedEvents(user.id),
    ownProfile
      ? getPersonalGraph(user.id, user).then((graph) =>
          graph ? graphCounts(graph) : { connections: 0, reachable: 0 },
        )
      : Promise.resolve(null),
    viewerId && !ownProfile ? getSharedAcceptedEvents(viewerId, user.id) : Promise.resolve(null),
    viewerId && !ownProfile ? listMutualConnections(viewerId, user.id) : Promise.resolve(null),
  ]);
  const qrDataUrl = await profileQrDataUrl(url);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto w-full max-w-lg px-5 py-8 sm:px-8">
        <section className={`${glassPanel} px-6 py-7 sm:px-7`}>
          <p className="text-sm font-medium text-teal">Profile</p>
          <ProfileIdentity
            user={user}
            events={events}
            connectionCount={counts?.connections ?? 0}
            reachableCount={counts?.reachable ?? 0}
            canEdit={ownProfile}
            showStats={ownProfile}
            qrLabel={ownProfile ? "My LinkUp QR" : `${user.name}'s LinkUp QR`}
            profileUrl={url}
            qrDataUrl={qrDataUrl}
            sharedEvents={sharedEvents ?? undefined}
            mutuals={mutuals ?? undefined}
            notice={
              <ProfileConnection
                viewerId={currentUser?.id ?? null}
                subjectId={user.id}
                subjectName={user.name}
                returnTo={`/u/${user.id}`}
                message={connectMessage}
              />
            }
          />
          <Link href="/privacy" className="mt-8 text-xs text-ink/40 underline-offset-2 hover:text-ink/70 hover:underline">
            Privacy
          </Link>
        </section>
      </main>
    </div>
  );
}
