import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GraphWorkspace } from "@/components/graph-workspace";
import { HomeScreen } from "@/components/home-screen";
import { WelcomeGate } from "@/components/welcome-screen";
import { SiteHeader } from "@/components/site-header";
import { listMiniNetworks } from "@/lib/db";
import {
  getPersonalGraph,
  graphLegendEvents,
  graphTableRows,
  toLayoutGraph,
} from "@/lib/graph";
import { layoutPersonalGraph, withMiniNetworks } from "@/lib/graph-layout";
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
  const [graph, networks] = currentUser
    ? await Promise.all([getPersonalGraph(currentUser.id, currentUser), listMiniNetworks(currentUser.id)])
    : [null, []];
  const tableRows = graph ? graphTableRows(graph) : [];
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "";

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
      <HomeScreen header={<SiteHeader />} graph={graphPanel} />
    </div>
  );
}
