import Link from "next/link";
import { ProfileConnection, connectionErrorMessage } from "@/components/connection-panel";
import { ProfileIdentity } from "@/components/profile-identity";
import { SiteHeader } from "@/components/site-header";
import { glassPanel } from "@/components/ui";
import { getAcceptedEvents, listConnectionsFor } from "@/lib/db";
import { getPersonalGraph, graphCounts } from "@/lib/graph";
import { getPublicOrigin, profileUrl } from "@/lib/origin";
import { profileQrDataUrl } from "@/lib/qr";
import { getCurrentUser, requireAccount } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ connectError?: string }> }) {
  await requireAccount();
  const [{ connectError }, user] = await Promise.all([searchParams, getCurrentUser()]);
  if (!user) return null;
  const [events, connections, graph, origin] = await Promise.all([getAcceptedEvents(user.id), listConnectionsFor(user.id), getPersonalGraph(user.id, user), getPublicOrigin()]);
  const counts = graph ? graphCounts(graph) : { connections: 0, reachable: 0 };
  const url = profileUrl(origin, user.id);
  const qrDataUrl = await profileQrDataUrl(url);
  const incoming = connections.filter((connection) => connection.status === "pending" && connection.requested_by !== user.id);
  const message = connectionErrorMessage(connectError);
  return <div className="min-h-screen"><SiteHeader/><main className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-8 sm:py-10"><section className={`${glassPanel} px-5 py-6 sm:px-8 sm:py-8`}><p className="text-sm font-medium text-muted">Profile</p><ProfileIdentity user={user} events={events} connectionCount={counts.connections} reachableCount={counts.reachable} showStats canEdit canEditEvents showAddEvent qrLabel="My LinkUp QR" profileUrl={url} qrDataUrl={qrDataUrl} lede="The people you already know, and a way to reach the people they know." requests={incoming.length ? <div className="mt-5 flex flex-col gap-3">{incoming.map((connection,index)=><div key={connection.id} className="rounded-2xl border border-white/80 bg-white/55 p-4"><p className="text-sm font-medium">{connection.other_name} wants to connect.</p><ProfileConnection viewerId={user.id} subjectId={connection.other_user_id} subjectName={connection.other_name} returnTo="/profile" message={index===0?message:undefined} attached/></div>)}</div>:null}/><Link href="/privacy" className="mt-8 inline-block text-xs text-muted hover:text-ink">Privacy</Link></section></main></div>;
}
