import { AppHeader } from "@/components/app-header";
import { getSwitcherUsers } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { getDemoMode } from "@/lib/mode";
import { getCurrentUser } from "@/lib/session";

export async function SiteHeader() {
  const demo = await getDemoMode();
  const admin = await isAdmin();
  const currentUser = await getCurrentUser();
  const people = demo ? await getSwitcherUsers() : [];
  return (
    <AppHeader
      mode={demo ? "demo" : "account"}
      admin={admin}
      people={people}
      currentUserId={currentUser?.id ?? null}
      currentUserName={currentUser?.name ?? null}
    />
  );
}
