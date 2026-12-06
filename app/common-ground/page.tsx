import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { glassPanel } from "@/components/ui";
import { listConnectionOpportunities, getSwitcherUsers } from "@/lib/db";
import { getPersonalGraph, reachablePeople } from "@/lib/graph";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function CommonGroundPage() {
  const [currentUser, people] = await Promise.all([getCurrentUser(), getSwitcherUsers()]);
  const graph = currentUser ? await getPersonalGraph(currentUser.id, currentUser) : null;
  const events = currentUser ? await listConnectionOpportunities(currentUser.id) : [];
  const peopleRows = graph ? reachablePeople(graph) : [];
  const empty = currentUser !== null && events.length === 0 && peopleRows.length === 0;

  return (
    <div className="min-h-screen">
      <AppHeader people={people} currentUserId={currentUser?.id ?? null} />
      <main className="mx-auto w-full max-w-lg px-5 py-8 sm:px-8">
        <section className={`${glassPanel} px-6 py-7 sm:px-7`}>
          <p className="text-sm font-medium text-lavender">Common Ground</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Common Ground</h1>
          {!currentUser ? (
            <p className="mt-6 text-sm text-muted">Sign in to see this.</p>
          ) : empty ? (
            <p className="mt-6 text-sm text-muted">There is nothing to show yet.</p>
          ) : (
            <div className="mt-6 flex flex-col gap-8">
              {events.length > 0 ? (
                <section>
                  <h2 className="text-sm font-medium">Events</h2>
                  <ul className="mt-3 flex flex-col gap-2">
                    {events.map((event) => (
                      <li
                        key={`${event.event_id}:${event.person_id}`}
                        className="rounded-2xl px-2 py-2"
                      >
                        <p className="font-medium">{event.event_name}</p>
                        <p className="mt-1 text-sm text-muted">
                          <Link
                            href={`/u/${event.person_id}`}
                            className="underline-offset-4 hover:text-ink hover:underline"
                          >
                            {event.person_name}
                          </Link>
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {peopleRows.length > 0 ? (
                <section>
                  <h2 className="text-sm font-medium">People</h2>
                  <ul className="mt-3 flex flex-col gap-2">
                    {peopleRows.map((person) => (
                      <li key={person.id} className="rounded-2xl px-2 py-2">
                        <Link
                          href={`/u/${person.id}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {person.name}
                        </Link>
                        <p className="mt-1 text-sm text-muted">
                          via{" "}
                          <Link
                            href={`/u/${person.viaId}`}
                            className="underline-offset-4 hover:text-ink hover:underline"
                          >
                            {person.viaName}
                          </Link>
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
