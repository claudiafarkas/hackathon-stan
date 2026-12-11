"use client";

import { usePathname } from "next/navigation";
import { signIn } from "@/app/actions/session";

type Person = { id: string; name: string };

export function SessionSwitcher({ people, currentUserId }: { people: Person[]; currentUserId: string | null }) {
  const pathname = usePathname();
  return (
    <form action={signIn} className="flex items-center gap-2">
      <label htmlFor="viewing-as" className="whitespace-nowrap text-xs text-muted">Viewing as</label>
      <input type="hidden" name="returnTo" value={pathname} />
      <select id="viewing-as" name="userId" value={currentUserId ?? ""} onChange={(event) => event.currentTarget.form?.requestSubmit()} className="h-9 max-w-40 rounded-full border border-white/90 bg-white/65 px-3 text-sm text-ink shadow-sm outline-none backdrop-blur-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
        {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
      </select>
    </form>
  );
}
