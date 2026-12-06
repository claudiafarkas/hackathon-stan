"use server";

import { revalidatePath } from "next/cache";
import { createMiniNetwork, deleteMiniNetwork, renameMiniNetwork, setMiniNetworkMember } from "@/lib/db";
import { isProfileUserId } from "@/lib/profile-link";
import { getCurrentUser } from "@/lib/session";

export async function createMiniNetworkAction(input: {
  name: string;
  personId?: string;
}): Promise<{ error: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in to do this." };
  const personId = input.personId?.trim();
  if (personId && !isProfileUserId(personId)) return { error: "That person is missing." };

  const result = await createMiniNetwork(user.id, input.name, personId || undefined);
  if (!result.ok) {
    if (result.error === "duplicate") return { error: "You already have a network with that name." };
    if (result.error === "self") return { error: "You can't add yourself." };
    if (result.error === "missing") return { error: "That person is missing." };
    return { error: "Give it a name." };
  }
  revalidatePath("/");
  return { error: null };
}

export async function toggleMiniNetworkMemberAction(input: {
  networkId: string;
  personId: string;
  include: boolean;
}): Promise<{ error: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in to do this." };
  if (!isProfileUserId(input.networkId) || !isProfileUserId(input.personId)) {
    return { error: "That network is missing." };
  }
  const result = await setMiniNetworkMember(user.id, input.networkId, input.personId, input.include);
  if (result === "self") return { error: "You can't add yourself." };
  if (result === "missing") return { error: "That network is missing." };
  revalidatePath("/");
  return { error: null };
}

export async function renameMiniNetworkAction(input: {
  networkId: string;
  name: string;
}): Promise<{ error: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in to do this." };
  if (!isProfileUserId(input.networkId)) return { error: "That network is missing." };
  const result = await renameMiniNetwork(user.id, input.networkId, input.name);
  if (result === "duplicate") return { error: "You already have a network with that name." };
  if (result === "missing") return { error: "That network is missing." };
  if (result === "name") return { error: "Give it a name." };
  revalidatePath("/");
  return { error: null };
}

export async function deleteMiniNetworkAction(networkId: string): Promise<{ error: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in to do this." };
  if (!isProfileUserId(networkId)) return { error: "That network is missing." };
  const result = await deleteMiniNetwork(user.id, networkId);
  if (result === "missing") return { error: "That network is missing." };
  revalidatePath("/");
  return { error: null };
}
