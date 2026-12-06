import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ProfileConnection, connectionErrorMessage } from "@/components/connection-panel";
import { GraphWorkspace } from "@/components/graph-workspace";
import { HomeScreen } from "@/components/home-screen";
import { ProfileIdentity } from "@/components/profile-identity";
import { WelcomeGate } from "@/components/welcome-screen";
import { SiteHeader } from "@/components/site-header";
import { getAcceptedEvents, listConnectionsFor, listMiniNetworks } from "@/lib/db";
import {
  getPersonalGraph,
  graphCounts,
  graphLegendEvents,
  graphTableRows,
  toLayoutGraph,
} from "@/lib/graph";
import { layoutPersonalGraph, withMiniNetworks } from "@/lib/graph-layout";
import { getPublicOrigin, profileUrl } from "@/lib/origin";
import { profileQrDataUrl } from "@/lib/qr";
import { getCurrentUser, requireAccount } from "@/lib/session";
import { WELCOME_COOKIE } from "@/lib/welcome";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type HomeSearchParams = {
  connectError?: string;
  view?: string;
  welcome?: string;
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>;
}) {
  await requireAccount();
  const { welcome } = await searchParams;
  if (welcome === "skip") redirect("/welcome/skip");

  const seen = (await cookies()).get(WELCOME_COOKIE)?.value === "1";
  const showWelcome = welcome === "1" || !seen;
  const home = <HomeContent searchParams={searchParams} />;

  if (!showWelcome) return home;

  return (
    <WelcomeGate>
      <Suspense fallback={null}>{home}</Suspense>
    </WelcomeGate>
  );
}

async function HomeContent({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>;
}) {
  const [{ connectError, view: viewParam }, currentUser] = await Promise.all([
    searchParams,
    getCurrentUser(),
  ]);
  const view = viewParam === "table" ? "table" : "graph";
  const name = currentUser?.name;
  const connectMessage = connectionErrorMessage(connectError);
  const [connections, events, graph, networks] = currentUser
    ? await Promise.all([
        listConnectionsFor(currentUser.id),
        getAcceptedEvents(currentUser.id),
        getPersonalGraph(currentUser.id, currentUser),
        listMiniNetworks(currentUser.id),
      ])
    : [[], [], null, []];
  const tableRows = graph ? graphTableRows(graph) : [];
  const counts = graph ? graphCounts(graph) : { connections: 0, reachable: 0 };
  const incoming = connections.filter(
    (connection) => connection.status === "pending" && connection.requested_by !== currentUser?.id,
  );
  const origin = await getPublicOrigin();
  const profileLink = currentUser ? profileUrl(origin, currentUser.id) : null;
  const qrDataUrl = profileLink ? await profileQrDataUrl(profileLink) : null;

  const profile = (
    <>
      <p className="text-sm font-medium text-teal">Profile</p>
      {currentUser && profileLink && qrDataUrl ? (
        <ProfileIdentity
          user={currentUser}
          events={events}
          connectionCount={counts.connections}
          reachableCount={counts.reachable}
          showStats
          canEdit
          qrLabel="My LinkUp QR"
          profileUrl={profileLink}
          qrDataUrl={qrDataUrl}
          lede="The people you already know, and a way to reach the people they know."
          canEditEvents
          showAddEvent
          requests={
            incoming.length > 0 ? (
              <div className="mt-4 flex flex-col gap-3">
                {incoming.map((connection, index) => (
                  <div
                    key={connection.id}
                    className="relative overflow-hidden rounded-[22px] border border-white/80 bg-white/35 px-4 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_10px_28px_rgba(120,100,160,0.08)] backdrop-blur-xl"
                  >
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_0%_0%,rgba(198,176,255,0.45),transparent_58%),radial-gradient(90%_80%_at_100%_100%,rgba(255,196,170,0.38),transparent_55%)]"
                    />
                    <div className="relative">
                      <p className="text-sm font-medium">{connection.other_name} wants to connect.</p>
                      <ProfileConnection
                        viewerId={currentUser.id}
                        subjectId={connection.other_user_id}
                        subjectName={connection.other_name}
                        returnTo="/"
                        message={index === 0 ? connectMessage : undefined}
                        attached
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null
          }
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
    </>
  );

  const graphPanel = graph ? (
    <GraphWorkspace
      view={view}
      name={name}
      origin={origin}
      scene={withMiniNetworks(layoutPersonalGraph(toLayoutGraph(graph)), networks)}
      rows={tableRows}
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
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <HomeScreen
        header={<SiteHeader />}
        defaultOpen={incoming.length > 0 || Boolean(connectMessage)}
        graph={graphPanel}
        profile={profile}
      />
    </div>
  );
}
