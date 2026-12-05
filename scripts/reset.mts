import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { resetToSeed } from "../lib/seed.ts";

const dbPath = path.join(process.cwd(), "data", "linkup.sqlite");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

try {
  resetToSeed(db);
} finally {
  db.close();
}

console.log("Reset data/linkup.sqlite. Sarah is not connected to John.");
