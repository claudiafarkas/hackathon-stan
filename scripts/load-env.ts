import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** Load .env, then .env.local. A variable already set in the process wins. */
export function loadLocalEnv(): void {
  const alreadySet = new Set(Object.keys(process.env));
  for (const name of [".env", ".env.local"]) {
    const full = path.join(process.cwd(), name);
    if (!existsSync(full)) continue;
    for (const line of readFileSync(full, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const body = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
      const eq = body.indexOf("=");
      if (eq <= 0) continue;
      const key = body.slice(0, eq).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || alreadySet.has(key)) continue;
      let value = body.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}
