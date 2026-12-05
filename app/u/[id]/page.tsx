import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { ProfileConnection, connectionErrorMessage } from "@/components/connection-panel";
import { ProfileIdentity } from "@/components/profile-identity";
import { glassPanel } from "@/components/ui";
import { getAcceptedEvents, getSwitcherUsers, getUser } from "@/lib/db";
import { getPersonalGraph, graphTableRows } from "@/lib/graph";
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
  const [currentUser, people, user] = await Promise.all([
    getCurrentUser(),
    getSwitcherUsers(),
    getUser(id),
  ]);
  const connectMessage = connectionErrorMessage(connectError);
  if (!user) {
    return (
      <div className="min-h-screen">
        <AppHeader people={people} currentUserId={currentUser?.id ?? null} />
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

  const [url, events, graph] = await Promise.all([
    getPublicOrigin().then((origin) => profileUrl(origin, user.id)),
    getAcceptedEvents(user.id),
    getPersonalGraph(user.id, user),
  ]);
  const rows = graph ? graphTableRows(graph) : [];
  const connectionCount = rows.filter((row) => row.kind === "confirmed").length;
  const potentialCount = rows.filter((row) => row.kind === "potential").length;
  const qrDataUrl = await profileQrDataUrl(url);

  return (
    <div className="min-h-screen">
      <AppHeader people={people} currentUserId={currentUser?.id ?? null} />
      <main className="mx-auto w-full max-w-lg px-5 py-8 sm:px-8">
        <section className={`${glassPanel} px-6 py-7 sm:px-7`}>
          <p className="text-sm font-medium text-teal">Profile</p>
          <ProfileIdentity
            user={user}
            events={events}
            connectionCount={connectionCount}
            potentialCount={potentialCount}
            tableHref={currentUser?.id === user.id ? "/?view=table" : undefined}
            profileUrl={url}
            qrDataUrl={qrDataUrl}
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
        </section>
      </main>
    </div>
  );
}
