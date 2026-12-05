import { AppHeader } from "@/components/app-header";
import { GraphWorkspace } from "@/components/graph-workspace";
import { ProfileIdentity } from "@/components/profile-identity";
import { glassPanel } from "@/components/ui";
import {
  countConfirmedConnections,
  countPendingConnections,
  getAcceptedEvents,
  getSwitcherUsers,
} from "@/lib/db";
import {
  getPersonalGraph,
  graphLegendEvents,
  graphTableRows,
  toLayoutGraph,
} from "@/lib/graph";
import { layoutPersonalGraph } from "@/lib/graph-layout";
import { getPublicOrigin, profileUrl } from "@/lib/origin";
import { profileQrDataUrl } from "@/lib/qr";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ connectError?: string; view?: string }>;
}) {
  const [{ connectError, view: viewParam }, currentUser, people] = await Promise.all([
    searchParams,
    getCurrentUser(),
    Promise.resolve(getSwitcherUsers()),
  ]);
  const view = viewParam === "table" ? "table" : "graph";
  const name = currentUser?.name;
  const events = currentUser ? getAcceptedEvents(currentUser.id) : [];
  const connectionCount = currentUser ? countConfirmedConnections(currentUser.id) : 0;
  const potentialCount = currentUser ? countPendingConnections(currentUser.id) : 0;
  const graph = currentUser ? getPersonalGraph(currentUser.id) : null;
  const profileLink = currentUser ? profileUrl(await getPublicOrigin(), currentUser.id) : null;
  const qrDataUrl = profileLink ? await profileQrDataUrl(profileLink) : null;

  return (
    <div className="flex min-h-dvh flex-col md:h-dvh md:overflow-hidden">
      <AppHeader people={people} currentUserId={currentUser?.id ?? null} homeCurrent />
      <main className="relative flex flex-1 flex-col md:min-h-0">
        <aside
          className={`${glassPanel} z-10 mx-4 mt-4 flex flex-col px-6 py-7 sm:px-7 md:absolute md:inset-y-4 md:right-4 md:mx-0 md:mt-0 md:w-[min(24rem,calc(100%-4.5rem))] md:overflow-y-auto`}
        >
          <p className="text-sm font-medium text-teal">Profile</p>
          {currentUser && profileLink && qrDataUrl ? (
            <ProfileIdentity
              user={currentUser}
              events={events}
              connectionCount={connectionCount}
              potentialCount={potentialCount}
              profileUrl={profileLink}
              qrDataUrl={qrDataUrl}
              lede="The people you already know, and a way to reach the people they know."
              canEditEvents
              showAddEvent
            />
          ) : (
            <>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight">Profile</h1>
              <p className="mt-2 text-sm text-muted">
                The people you already know, and a way to reach the people they know.
              </p>
              <div className="flex flex-1 items-center justify-center py-16">
                <p className="max-w-xs text-center text-muted">Sign in to see this profile.</p>
              </div>
            </>
          )}
        </aside>
        <section
          aria-label="Graph"
          className="relative mt-4 min-h-[40rem] flex-1 overflow-hidden md:absolute md:inset-0 md:mt-0 md:min-h-0"
        >
          <div aria-hidden className="pointer-events-none absolute -left-16 top-8 h-72 w-72 rounded-full bg-[#ffb58a]/70 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute left-[28%] top-[42%] h-80 w-80 rounded-full bg-[#cbb6ff]/55 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute bottom-0 left-[8%] h-64 w-64 rounded-full bg-[#9ec8ff]/60 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute top-16 right-[30%] h-56 w-56 rounded-full bg-[#ffb3d1]/55 blur-3xl" />
          <div className="relative flex h-full min-h-[40rem] flex-col px-6 py-8 sm:px-10 md:min-h-0 md:pr-[28rem]">
            {graph ? (
              <GraphWorkspace
                view={view}
                name={name}
                scene={layoutPersonalGraph(toLayoutGraph(graph))}
                rows={graphTableRows(graph)}
                events={graphLegendEvents(graph)}
                connectError={connectError}
              />
            ) : (
              <>
                <p className="text-sm font-medium text-lavender">Graph</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight">Graph</h2>
                <div className="flex flex-1 items-center justify-center">
                  <p className="max-w-xs text-center text-muted">Sign in to see this graph.</p>
                </div>
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
