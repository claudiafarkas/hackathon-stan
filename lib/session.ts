import "server-only";

import { cookies } from "next/headers";
import { getUser, type User } from "@/lib/db";

export const SESSION_COOKIE = "linkup_user";

export async function getCurrentUser(): Promise<User | null> {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (!id) return null;
  return await getUser(id);
}
