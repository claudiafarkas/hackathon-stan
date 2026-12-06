"use server";

import { revalidatePath } from "next/cache";
import { updateOwnProfile } from "@/lib/account";
import { parseProfileEdit } from "@/lib/profile-edit";
import { getCurrentUser } from "@/lib/session";

export async function saveProfile(input: {
  name: string;
  title: string;
  industry: string;
  linkedin: string;
}): Promise<{ error: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in to edit your profile." };
  const parsed = parseProfileEdit(input);
  if (!parsed.ok) return { error: parsed.error };
  const saved = await updateOwnProfile(user.id, parsed.value);
  if (!saved) return { error: "LinkUp couldn't save that profile." };
  revalidatePath("/");
  revalidatePath(`/u/${user.id}`);
  return { error: null };
}
