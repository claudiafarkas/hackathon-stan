import { closeDb } from "../lib/db.ts";
import { seed } from "../lib/seed.ts";
import { loadLocalEnv } from "./load-env.ts";

loadLocalEnv();

try {
  const result = await seed();
  if (result === "present") {
    console.log("Demo seed already present. Connections were left in place.");
  } else {
    console.log("Seeded the demo Supabase project. Sarah is not connected to John.");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closeDb();
}
