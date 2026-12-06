import { signIn } from "@/app/actions/session";

type Person = {
  id: string;
  name: string;
};

export function SessionSwitcher({
  people,
  currentUserId,
}: {
  people: Person[];
  currentUserId: string | null;
}) {
  const signedIn = people.some((person) => person.id === currentUserId);

  return (
    <form action={signIn} className="flex w-max items-center">
      <span id="session-switcher-label" className="sr-only">
        {signedIn ? "Signed in as" : "Sign in as"}
      </span>
      <div
        role="group"
        aria-labelledby="session-switcher-label"
        className="flex rounded-full border border-line bg-white/80 p-0.5 shadow-[0_1px_2px_rgba(22,24,29,0.04)] sm:p-1"
      >
        {people.map((person) => {
          const selected = person.id === currentUserId;
          return (
            <button
              key={person.id}
              type="submit"
              name="userId"
              value={person.id}
              aria-pressed={selected}
              className={`rounded-full px-3 py-1.5 text-sm transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue min-[880px]:px-4 min-[880px]:py-1.5 ${
                selected ? "bg-ink text-white" : "text-muted hover:text-ink"
              }`}
            >
              <span className="min-[880px]:hidden">{person.name.split(" ")[0]}</span>
              <span className="hidden min-[880px]:inline">{person.name}</span>
            </button>
          );
        })}
      </div>
    </form>
  );
}
