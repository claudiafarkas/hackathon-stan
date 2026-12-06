import "server-only";

import { ensureAccountColumns, execute, queryOne } from "@/lib/db";

export async function upsertGoogleUser(input: {
  id: string;
  email: string;
  name: string;
}): Promise<{ privacy_accepted_at: string | null }> {
  await ensureAccountColumns();
  const row = await queryOne<{ privacy_accepted_at: string | null }>(
    `INSERT INTO users (id, name, email, linkedin_url, industry, title, created_at, privacy_accepted_at)
     VALUES ($1, $2, $3, NULL, NULL, NULL, $4, NULL)
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email
     RETURNING privacy_accepted_at`,
    [input.id, input.name, input.email, new Date().toISOString()],
  );
  return { privacy_accepted_at: row?.privacy_accepted_at ?? null };
}

export async function hasAcceptedPrivacy(userId: string): Promise<boolean> {
  await ensureAccountColumns();
  const row = await queryOne<{ privacy_accepted_at: string | null }>(
    `SELECT privacy_accepted_at FROM users WHERE id = $1`,
    [userId],
  );
  return Boolean(row?.privacy_accepted_at);
}

export async function acceptPrivacy(userId: string): Promise<void> {
  await ensureAccountColumns();
  await execute(
    `UPDATE users SET privacy_accepted_at = $1 WHERE id = $2 AND privacy_accepted_at IS NULL`,
    [new Date().toISOString(), userId],
  );
}

export function googleDisplayName(email: string, metadata: Record<string, unknown> | undefined): string {
  const meta = metadata ?? {};
  const raw = [meta.full_name, meta.name].find((value) => typeof value === "string" && value.trim());
  const name = (typeof raw === "string" ? raw : email.split("@")[0] || "LinkUp member")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 80);
  return name || "LinkUp member";
}
