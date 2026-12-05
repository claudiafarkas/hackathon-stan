import { AppHeader } from "@/components/app-header";
import { OwnConnections, connectionErrorMessage } from "@/components/connection-panel";
import { ProfileIdentity } from "@/components/profile-identity";
import { glassPanel } from "@/components/ui";
import { getAcceptedEvents, getSwitcherUsers } from "@/lib/db";
import { getPublicOrigin, profileUrl } from "@/lib/origin";
import { profileQrDataUrl } from "@/lib/qr";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ connectError?: string }>;
}) {
  const [{ connectError }, currentUser, people] = await Promise.all([
    searchParams,
    getCurrentUser(),
    Promise.resolve(getSwitcherUsers()),
  ]);
  const name = currentUser?.name;
  const events = currentUser ? getAcceptedEvents(currentUser.id) : [];
  const profileLink = currentUser ? profileUrl(await getPublicOrigin(), currentUser.id) : null;
  const qrDataUrl = profileLink ? await profileQrDataUrl(profileLink) : null;
  const connectMessage = connectionErrorMessage(connectError);

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader people={people} currentUserId={currentUser?.id ?? null} homeCurrent />
      <main className="relative min-h-0 flex-1">
        <section aria-label="Graph" className="absolute inset-0 overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute -left-16 top-8 h-72 w-72 rounded-full bg-[#ffb58a]/70 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute left-[28%] top-[42%] h-80 w-80 rounded-full bg-[#cbb6ff]/55 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute bottom-0 left-[8%] h-64 w-64 rounded-full bg-[#9ec8ff]/60 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute top-16 right-[30%] h-56 w-56 rounded-full bg-[#ffb3d1]/55 blur-3xl" />
          <div className="relative flex h-full flex-col px-6 py-8 sm:px-10 md:pr-[28rem]">
            <p className="text-sm font-medium text-lavender">Graph</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">
              {name ? `${name}'s graph` : "Graph"}
            </h2>
            <div className="flex flex-1 items-center justify-center">
              <p className="max-w-xs text-center text-muted">
                {name ? `${name}'s graph will appear here.` : "Sign in to see this graph."}
              </p>
            </div>
          </div>
        </section>
        <aside
          className={`${glassPanel} absolute right-4 bottom-4 z-10 flex max-h-[85%] w-[min(24rem,calc(100%-1.5rem))] flex-col overflow-y-auto px-6 py-7 sm:px-7 md:top-4 md:max-h-none md:w-[min(24rem,calc(100%-4.5rem))]`}
        >
          <p className="text-sm font-medium text-teal">Profile</p>
          {currentUser && profileLink && qrDataUrl ? (
            <ProfileIdentity
              user={currentUser}
              events={events}
              profileUrl={profileLink}
              qrDataUrl={qrDataUrl}
              lede="The people you already know, and a way to reach the people they know."
              canEditEvents
              showAddEvent
              notice={
                <OwnConnections userId={currentUser.id} returnTo="/" message={connectMessage} />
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
        </aside>
      </main>
    </div>
  );
}
