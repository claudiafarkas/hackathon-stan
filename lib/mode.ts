import "server-only";

import { execute, queryOne } from "@/lib/db";

let settingsTable: Promise<void> | null = null;

function ensureSettings(): Promise<void> {
  settingsTable ??= execute(
    `CREATE TABLE IF NOT EXISTS app_settings (
       key TEXT PRIMARY KEY,
       value TEXT NOT NULL
     )`,
  )
    .then(() => undefined)
    .catch((error) => {
      settingsTable = null;
      throw error;
    });
  return settingsTable;
}

export function demoModeFromEnv(): boolean {
  return process.env.DEMO_MODE === "true";
}

export async function getDemoMode(): Promise<boolean> {
  await ensureSettings();
  const row = await queryOne<{ value: string }>(`SELECT value FROM app_settings WHERE key = 'demo_mode'`);
  if (!row) return demoModeFromEnv();
  return row.value === "on";
}

export async function setDemoMode(on: boolean): Promise<void> {
  await ensureSettings();
  await execute(
    `INSERT INTO app_settings (key, value) VALUES ('demo_mode', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [on ? "on" : "off"],
  );
}
