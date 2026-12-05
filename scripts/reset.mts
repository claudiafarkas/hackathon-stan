import { closeDb } from "../lib/db.ts";
import { resetToSeed } from "../lib/seed.ts";
import { loadLocalEnv } from "./load-env.ts";

loadLocalEnv();

if (process.env.DEMO_MODE !== "true") {
  console.error(
    "Refusing to reset: DEMO_MODE=true is required. This command only resets the demo Supabase project.",
  );
  process.exit(1);
}

try {
  await resetToSeed();
  console.log("Reset the demo Supabase project. Sarah is not connected to John.");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closeDb();
}
