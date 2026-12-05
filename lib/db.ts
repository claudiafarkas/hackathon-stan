import "server-only";

import { createHash, randomBytes } from "crypto";
import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { canonicalLumaUrl, sameEventUrl } from "./luma-url";
import type { ParsedEvent } from "./parsed-event";
import { isProfileUserId } from "./profile-link";

const DB_PATH = path.join(process.cwd(), "data", "linkup.sqlite");

const globalForDb = globalThis as unknown as { linkupDb?: Database.Database };

export type User = {
  id: string;
  name: string;
  email: string;
  linkedin_url: string | null;
  created_at: string;
};

export const SWITCHER_IDS = ["user_sarah", "user_john"] as const;

export function getDb(): Database.Database {
  if (globalForDb.linkupDb) {
    ensureSarahPotentials(globalForDb.linkupDb);
    return globalForDb.linkupDb;
  }

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  migrate(db);
  seed(db);
  globalForDb.linkupDb = db;
  ensureSarahPotentials(db);
  return db;
}

export function getUser(id: string): User | null {
  const row = getDb()
    .prepare(
      `SELECT id, name, email, linkedin_url, created_at
       FROM users
       WHERE id = ?`,
    )
    .get(id) as User | undefined;
  return row ?? null;
}

export function getSwitcherUsers(): User[] {
  const db = getDb();
  const stmt = db.prepare(
    `SELECT id, name, email, linkedin_url, created_at
     FROM users
     WHERE id = ?`,
  );
  return SWITCHER_IDS.map((id) => {
    const user = stmt.get(id) as User | undefined;
    if (!user) {
      throw new Error(`LinkUp seed is missing ${id}`);
    }
    return user;
  });
}

export type AcceptedEvent = {
  id: string;
  name: string;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  luma_url: string | null;
};

export type ParticipationStatus = "accepted" | "declined";

export function getAcceptedEvents(userId: string): AcceptedEvent[] {
  return getDb()
    .prepare(
      `SELECT e.id, e.name, e.starts_at, e.ends_at, e.location, e.luma_url
       FROM participations p
       JOIN events e ON e.id = p.event_id
       WHERE p.user_id = ? AND p.status = 'accepted'
       ORDER BY e.starts_at DESC, e.name ASC`,
    )
    .all(userId) as AcceptedEvent[];
}

export function getParticipantEvent(userId: string, eventId: string): AcceptedEvent | null {
  const row = getDb()
    .prepare(
      `SELECT e.id, e.name, e.starts_at, e.ends_at, e.location, e.luma_url
       FROM events e
       JOIN participations p ON p.event_id = e.id
       WHERE e.id = ? AND p.user_id = ?`,
    )
    .get(eventId, userId) as AcceptedEvent | undefined;
  return row ?? null;
}

export function updateParticipantEvent(
  userId: string,
  eventId: string,
  details: {
    name: string;
    starts_at: string;
    ends_at: string | null;
    location: string | null;
    luma_url: string | null;
  },
): "ok" | "missing" | "duplicate" {
  const db = getDb();
  const participant = db
    .prepare(`SELECT 1 AS ok FROM participations WHERE user_id = ? AND event_id = ?`)
    .get(userId, eventId);
  if (!participant) return "missing";

  if (details.luma_url) {
    const rows = db
      .prepare(`SELECT id, luma_url FROM events WHERE id != ? AND luma_url IS NOT NULL`)
      .all(eventId) as { id: string; luma_url: string }[];
    const clash = rows.some((row) => sameEventUrl(row.luma_url, details.luma_url as string));
    if (clash) return "duplicate";
  }

  db.prepare(
    `UPDATE events
     SET name = @name, starts_at = @starts_at, ends_at = @ends_at, location = @location, luma_url = @luma_url
     WHERE id = @id`,
  ).run({
    id: eventId,
    name: details.name,
    starts_at: details.starts_at,
    ends_at: details.ends_at,
    location: details.location,
    luma_url: details.luma_url,
  });
  return "ok";
}

export function logParticipation(
  userId: string,
  event: ParsedEvent,
  status: ParticipationStatus,
): void {
  const db = getDb();
  const now = new Date().toISOString();

  const write = db.transaction(() => {
    const existing = findImportedEvent(db, event);
    const eventId = existing ? existing.id : insertEvent(db, event, now);
    if (existing && event.luma_url && !existing.luma_url) {
      db.prepare(`UPDATE events SET luma_url = ? WHERE id = ? AND luma_url IS NULL`).run(
        event.luma_url,
        eventId,
      );
    }

    db.prepare(
      `INSERT INTO participations (user_id, event_id, status, updated_at)
       VALUES (@user_id, @event_id, @status, @updated_at)
       ON CONFLICT(user_id, event_id) DO UPDATE SET
         status = excluded.status,
         updated_at = excluded.updated_at`,
    ).run({
      user_id: userId,
      event_id: eventId,
      status,
      updated_at: now,
    });
  });

  write();
}

export type ConnectionStatus = "pending" | "confirmed" | "declined";

export type ConnectionRecord = {
  id: string;
  user_a_id: string;
  user_b_id: string;
  requested_by: string;
  status: ConnectionStatus;
  event_id: string | null;
  created_at: string;
  confirmed_at: string | null;
  event_name: string | null;
};

export type ConnectionListItem = ConnectionRecord & {
  other_user_id: string;
  other_name: string;
};

export type RequestConnectionResult =
  | "pending"
  | "reopened"
  | "already-pending"
  | "already-confirmed"
  | "self"
  | "missing-user";

export type RespondConnectionResult =
  | "ok"
  | "missing"
  | "not-pending"
  | "not-recipient"
  | "need-event"
  | "bad-event";

export function getConnectionBetween(leftId: string, rightId: string): ConnectionRecord | null {
  const pair = orderedPair(leftId, rightId);
  if (!pair) return null;
  const row = getDb()
    .prepare(
      `SELECT c.id, c.user_a_id, c.user_b_id, c.requested_by, c.status, c.event_id,
              c.created_at, c.confirmed_at, e.name AS event_name
       FROM connections c
       LEFT JOIN events e ON e.id = c.event_id
       WHERE c.user_a_id = ? AND c.user_b_id = ?`,
    )
    .get(pair[0], pair[1]) as ConnectionRow | undefined;
  return row ? toConnectionRecord(row) : null;
}

export function countConfirmedConnections(userId: string): number {
  return countConnections(userId, "confirmed");
}

export function countPendingConnections(userId: string): number {
  return countConnections(userId, "pending");
}

function countConnections(userId: string, status: ConnectionStatus): number {
  if (!isProfileUserId(userId)) return 0;
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n
       FROM connections
       WHERE status = ?
         AND (user_a_id = ? OR user_b_id = ?)`,
    )
    .get(status, userId, userId) as { n: number };
  return row.n;
}

export function listConnectionsFor(userId: string): ConnectionListItem[] {
  if (!isProfileUserId(userId)) return [];
  const rows = getDb()
    .prepare(
      `SELECT c.id, c.user_a_id, c.user_b_id, c.requested_by, c.status, c.event_id,
              c.created_at, c.confirmed_at, e.name AS event_name,
              CASE WHEN c.user_a_id = @user_id THEN c.user_b_id ELSE c.user_a_id END AS other_user_id,
              u.name AS other_name
       FROM connections c
       JOIN users u
         ON u.id = CASE WHEN c.user_a_id = @user_id THEN c.user_b_id ELSE c.user_a_id END
       LEFT JOIN events e ON e.id = c.event_id
       WHERE c.user_a_id = @user_id OR c.user_b_id = @user_id
       ORDER BY
         CASE
           WHEN c.status = 'pending' AND c.requested_by != @user_id THEN 0
           WHEN c.status = 'pending' THEN 1
           WHEN c.status = 'declined' THEN 2
           ELSE 3
         END,
         COALESCE(c.confirmed_at, c.created_at) DESC,
         u.name ASC`,
    )
    .all({ user_id: userId }) as ConnectionListRow[];
  return rows.map((row) => ({
    ...toConnectionRecord(row),
    other_user_id: row.other_user_id,
    other_name: row.other_name,
  }));
}

export function getSharedAcceptedEvents(userId: string, otherId: string): AcceptedEvent[] {
  const pair = orderedPair(userId, otherId);
  if (!pair) return [];
  return sharedAcceptedEvents(getDb(), userId, otherId);
}

export function requestConnection(actorId: string, otherId: string): RequestConnectionResult {
  if (actorId === otherId) return "self";
  const pair = orderedPair(actorId, otherId);
  if (!pair || !getUser(otherId)) return "missing-user";

  const db = getDb();
  return db.transaction(() => {
    const before = readPair(db, pair[0], pair[1]);
    db.prepare(
      `INSERT INTO connections (
         id, user_a_id, user_b_id, requested_by, status, event_id, created_at, confirmed_at
       ) VALUES (
         @id, @user_a_id, @user_b_id, @requested_by, 'pending', NULL, @created_at, NULL
       )
       ON CONFLICT(user_a_id, user_b_id) DO UPDATE SET
         requested_by = excluded.requested_by,
         status = 'pending',
         event_id = NULL,
         created_at = excluded.created_at,
         confirmed_at = NULL
       WHERE connections.status = 'declined'`,
    ).run({
      id: `conn_${randomBytes(8).toString("hex")}`,
      user_a_id: pair[0],
      user_b_id: pair[1],
      requested_by: actorId,
      created_at: new Date().toISOString(),
    });
    const after = readPair(db, pair[0], pair[1]);
    if (!after) return "missing-user" as const;
    if (!before) return "pending" as const;
    if (before.status === "declined" && after.status === "pending") return "reopened" as const;
    if (before.status === "confirmed") return "already-confirmed" as const;
    return "already-pending" as const;
  })();
}

export function acceptConnection(
  actorId: string,
  otherId: string,
  chosenEventId: string | null,
): RespondConnectionResult {
  const pair = orderedPair(actorId, otherId);
  if (!pair || !getUser(otherId)) return "missing";

  const db = getDb();
  return db.transaction(() => {
    const row = readPair(db, pair[0], pair[1]);
    if (!row) return "missing" as const;
    if (row.status !== "pending") return "not-pending" as const;
    if (row.requested_by === actorId) return "not-recipient" as const;
    if (actorId !== row.user_a_id && actorId !== row.user_b_id) return "missing" as const;

    const shared = sharedAcceptedEvents(db, actorId, otherId);
    let eventId: string | null;
    if (shared.length === 0) {
      eventId = null;
    } else if (shared.length === 1) {
      eventId = shared[0].id;
    } else if (!chosenEventId || !shared.some((event) => event.id === chosenEventId)) {
      return chosenEventId ? ("bad-event" as const) : ("need-event" as const);
    } else {
      eventId = chosenEventId;
    }

    const updated = db
      .prepare(
        `UPDATE connections
         SET status = 'confirmed', confirmed_at = @confirmed_at, event_id = @event_id
         WHERE user_a_id = @user_a_id
           AND user_b_id = @user_b_id
           AND status = 'pending'
           AND requested_by = @requested_by
           AND requested_by != @actor_id`,
      )
      .run({
        confirmed_at: new Date().toISOString(),
        event_id: eventId,
        user_a_id: pair[0],
        user_b_id: pair[1],
        requested_by: row.requested_by,
        actor_id: actorId,
      });
    return updated.changes === 1 ? ("ok" as const) : ("not-pending" as const);
  })();
}

export function declineConnection(actorId: string, otherId: string): RespondConnectionResult {
  const pair = orderedPair(actorId, otherId);
  if (!pair || !getUser(otherId)) return "missing";

  const db = getDb();
  return db.transaction(() => {
    const row = readPair(db, pair[0], pair[1]);
    if (!row) return "missing" as const;
    if (row.status !== "pending") return "not-pending" as const;
    if (row.requested_by === actorId) return "not-recipient" as const;

    const updated = db
      .prepare(
        `UPDATE connections
         SET status = 'declined', confirmed_at = NULL, event_id = NULL
         WHERE user_a_id = ? AND user_b_id = ? AND status = 'pending' AND requested_by != ?`,
      )
      .run(pair[0], pair[1], actorId);
    return updated.changes === 1 ? ("ok" as const) : ("not-pending" as const);
  })();
}

type ConnectionRow = {
  id: string;
  user_a_id: string;
  user_b_id: string;
  requested_by: string;
  status: string;
  event_id: string | null;
  created_at: string;
  confirmed_at: string | null;
  event_name: string | null;
};

type ConnectionListRow = ConnectionRow & {
  other_user_id: string;
  other_name: string;
};

function orderedPair(leftId: string, rightId: string): [string, string] | null {
  if (!isProfileUserId(leftId) || !isProfileUserId(rightId) || leftId === rightId) return null;
  return leftId < rightId ? [leftId, rightId] : [rightId, leftId];
}

function readPair(db: Database.Database, userAId: string, userBId: string): ConnectionRecord | null {
  const row = db
    .prepare(
      `SELECT c.id, c.user_a_id, c.user_b_id, c.requested_by, c.status, c.event_id,
              c.created_at, c.confirmed_at, e.name AS event_name
       FROM connections c
       LEFT JOIN events e ON e.id = c.event_id
       WHERE c.user_a_id = ? AND c.user_b_id = ?`,
    )
    .get(userAId, userBId) as ConnectionRow | undefined;
  return row ? toConnectionRecord(row) : null;
}

function toConnectionRecord(row: ConnectionRow): ConnectionRecord {
  if (row.status !== "pending" && row.status !== "confirmed" && row.status !== "declined") {
    throw new Error(`Unexpected connection status: ${row.status}`);
  }
  return {
    id: row.id,
    user_a_id: row.user_a_id,
    user_b_id: row.user_b_id,
    requested_by: row.requested_by,
    status: row.status,
    event_id: row.event_id,
    created_at: row.created_at,
    confirmed_at: row.confirmed_at,
    event_name: row.event_name,
  };
}

function sharedAcceptedEvents(
  db: Database.Database,
  userId: string,
  otherId: string,
): AcceptedEvent[] {
  return db
    .prepare(
      `SELECT e.id, e.name, e.starts_at, e.ends_at, e.location, e.luma_url
       FROM participations mine
       JOIN participations theirs
         ON theirs.event_id = mine.event_id
        AND theirs.user_id = ?
        AND theirs.status = 'accepted'
       JOIN events e ON e.id = mine.event_id
       WHERE mine.user_id = ? AND mine.status = 'accepted'
       ORDER BY e.starts_at DESC, e.name ASC`,
    )
    .all(otherId, userId) as AcceptedEvent[];
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      linkedin_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      luma_url TEXT,
      name TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      ends_at TEXT,
      location TEXT,
      source TEXT NOT NULL CHECK (source IN ('ics', 'luma_url')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS participations (
      user_id TEXT NOT NULL REFERENCES users(id),
      event_id TEXT NOT NULL REFERENCES events(id),
      status TEXT NOT NULL CHECK (status IN ('accepted', 'declined')),
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, event_id)
    );

    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      user_a_id TEXT NOT NULL REFERENCES users(id),
      user_b_id TEXT NOT NULL REFERENCES users(id),
      requested_by TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'declined')),
      event_id TEXT REFERENCES events(id),
      created_at TEXT NOT NULL,
      confirmed_at TEXT,
      CHECK (user_a_id < user_b_id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS connections_pair ON connections (user_a_id, user_b_id);
  `);
}

const SARAH_POTENTIALS: Array<[string, string]> = [
  ["user_avery", "2026-12-04T21:00:00.000Z"],
  ["user_ben", "2026-12-04T20:00:00.000Z"],
  ["user_camille", "2026-12-04T19:00:00.000Z"],
  ["user_diego", "2026-12-04T18:00:00.000Z"],
  ["user_elena", "2026-12-04T17:00:00.000Z"],
];

function ensureSarahPotentials(db: Database.Database) {
  const insert = db.prepare(`
    INSERT INTO connections (
      id, user_a_id, user_b_id, requested_by, status, event_id, created_at, confirmed_at
    )
    SELECT @id, @user_a_id, @user_b_id, 'user_sarah', 'pending', NULL, @created_at, NULL
    WHERE NOT EXISTS (
      SELECT 1 FROM connections
      WHERE user_a_id = @user_a_id AND user_b_id = @user_b_id
    )
  `);

  const write = db.transaction(() => {
    for (const [otherId, createdAt] of SARAH_POTENTIALS) {
      const [userAId, userBId] =
        otherId < "user_sarah" ? [otherId, "user_sarah"] : ["user_sarah", otherId];
      insert.run({
        id: `conn_sarah_${otherId.slice("user_".length)}_pending`,
        user_a_id: userAId,
        user_b_id: userBId,
        created_at: createdAt,
      });
    }
  });

  write();
}

function seed(db: Database.Database) {
  const existing = db
    .prepare("SELECT 1 AS ok FROM users WHERE id = ?")
    .get("user_sarah");
  if (existing) return;

  const insertUsers = db.prepare(`
    INSERT INTO users (id, name, email, linkedin_url, created_at)
    VALUES (@id, @name, @email, @linkedin_url, @created_at)
  `);
  const insertEvent = db.prepare(`
    INSERT INTO events (
      id, luma_url, name, starts_at, ends_at, location, source, created_at
    ) VALUES (
      @id, @luma_url, @name, @starts_at, @ends_at, @location, @source, @created_at
    )
  `);
  const insertParticipation = db.prepare(`
    INSERT INTO participations (user_id, event_id, status, updated_at)
    VALUES (@user_id, @event_id, @status, @updated_at)
  `);
  const insertConnection = db.prepare(`
    INSERT INTO connections (
      id, user_a_id, user_b_id, requested_by, status, event_id, created_at, confirmed_at
    ) VALUES (
      @id, @user_a_id, @user_b_id, @requested_by, @status, @event_id, @created_at, @confirmed_at
    )
  `);

  const write = db.transaction(() => {
    for (const user of USERS) insertUsers.run(user);
    for (const event of EVENTS) insertEvent.run(event);
    for (const participation of PARTICIPATIONS) {
      insertParticipation.run(participation);
    }
    for (const connection of CONNECTIONS) insertConnection.run(connection);
  });

  write();
}

const CREATED_AT = "2026-09-01T15:00:00.000Z";

const USERS = [
  person("user_sarah", "Sarah Chen", "sarah.chen"),
  person("user_john", "John Hale", "john.hale"),
  person("user_maya", "Maya Patel", "maya.patel"),
  person("user_leo", "Leo Kim", "leo.kim"),
  person("user_avery", "Avery Brooks", "avery.brooks"),
  person("user_ben", "Ben Alvarez", "ben.alvarez"),
  person("user_camille", "Camille Nguyen", "camille.nguyen"),
  person("user_diego", "Diego Morales", "diego.morales"),
  person("user_elena", "Elena Rossi", "elena.rossi"),
];

const EVENTS = [
  {
    id: "event_studio_night",
    luma_url: null,
    name: "Studio Night",
    starts_at: "2026-12-03T23:00:00.000Z",
    ends_at: "2026-12-04T02:00:00.000Z",
    location: "The Studio, 18 Mercer Street",
    source: "ics",
    created_at: "2026-11-20T15:00:00.000Z",
  },
  {
    id: "event_river_walk",
    luma_url: null,
    name: "River Walk",
    starts_at: "2026-11-15T15:00:00.000Z",
    ends_at: "2026-11-15T18:00:00.000Z",
    location: "East River Esplanade",
    source: "ics",
    created_at: "2026-11-01T15:00:00.000Z",
  },
];

const PARTICIPATIONS = [
  participation("user_sarah", "event_studio_night", "2026-11-21T16:00:00.000Z"),
  participation("user_john", "event_studio_night", "2026-11-21T16:05:00.000Z"),
  participation("user_maya", "event_studio_night", "2026-11-21T16:10:00.000Z"),
  participation("user_leo", "event_studio_night", "2026-11-21T16:15:00.000Z"),
  participation("user_john", "event_river_walk", "2026-11-02T16:00:00.000Z"),
  participation("user_avery", "event_river_walk", "2026-11-02T16:05:00.000Z"),
  participation("user_ben", "event_river_walk", "2026-11-02T16:10:00.000Z"),
  participation("user_camille", "event_river_walk", "2026-11-02T16:15:00.000Z"),
  participation("user_diego", "event_river_walk", "2026-11-02T16:20:00.000Z"),
  participation("user_elena", "event_river_walk", "2026-11-02T16:25:00.000Z"),
];

const CONNECTIONS = [
  connection({
    id: "conn_sarah_maya",
    left: "user_sarah",
    right: "user_maya",
    requestedBy: "user_sarah",
    eventId: "event_studio_night",
    createdAt: "2026-10-02T18:00:00.000Z",
    confirmedAt: "2026-10-02T18:30:00.000Z",
  }),
  connection({
    id: "conn_sarah_leo",
    left: "user_sarah",
    right: "user_leo",
    requestedBy: "user_sarah",
    eventId: "event_studio_night",
    createdAt: "2026-09-18T15:30:00.000Z",
    confirmedAt: "2026-09-18T16:00:00.000Z",
  }),
  connection({
    id: "conn_john_avery",
    left: "user_john",
    right: "user_avery",
    requestedBy: "user_john",
    eventId: "event_river_walk",
    createdAt: "2026-11-16T20:45:00.000Z",
    confirmedAt: "2026-11-16T21:00:00.000Z",
  }),
  connection({
    id: "conn_john_ben",
    left: "user_john",
    right: "user_ben",
    requestedBy: "user_john",
    eventId: "event_river_walk",
    createdAt: "2026-11-16T19:45:00.000Z",
    confirmedAt: "2026-11-16T20:00:00.000Z",
  }),
  connection({
    id: "conn_john_camille",
    left: "user_john",
    right: "user_camille",
    requestedBy: "user_john",
    eventId: "event_river_walk",
    createdAt: "2026-11-16T18:45:00.000Z",
    confirmedAt: "2026-11-16T19:00:00.000Z",
  }),
  connection({
    id: "conn_john_diego",
    left: "user_john",
    right: "user_diego",
    requestedBy: "user_john",
    eventId: "event_river_walk",
    createdAt: "2026-11-16T17:45:00.000Z",
    confirmedAt: "2026-11-16T18:00:00.000Z",
  }),
  connection({
    id: "conn_john_elena",
    left: "user_john",
    right: "user_elena",
    requestedBy: "user_john",
    eventId: "event_river_walk",
    createdAt: "2026-11-16T16:45:00.000Z",
    confirmedAt: "2026-11-16T17:00:00.000Z",
  }),
];

function person(id: string, name: string, slug: string) {
  return {
    id,
    name,
    email: `${slug}@example.com`,
    linkedin_url: `https://www.linkedin.com/in/${slug}`,
    created_at: CREATED_AT,
  };
}

function participation(userId: string, eventId: string, updatedAt: string) {
  return {
    user_id: userId,
    event_id: eventId,
    status: "accepted",
    updated_at: updatedAt,
  };
}

function connection(input: {
  id: string;
  left: string;
  right: string;
  requestedBy: string;
  eventId: string;
  createdAt: string;
  confirmedAt: string;
}) {
  if (input.left === input.right) {
    throw new Error(`Connection ${input.id} pairs a person with themselves`);
  }
  const [userAId, userBId] =
    input.left < input.right
      ? [input.left, input.right]
      : [input.right, input.left];

  return {
    id: input.id,
    user_a_id: userAId,
    user_b_id: userBId,
    requested_by: input.requestedBy,
    status: "confirmed",
    event_id: input.eventId,
    created_at: input.createdAt,
    confirmed_at: input.confirmedAt,
  };
}

type StoredEvent = {
  id: string;
  luma_url: string | null;
};

function findImportedEvent(db: Database.Database, event: ParsedEvent): StoredEvent | null {
  if (event.luma_url) {
    const rows = db
      .prepare(`SELECT id, luma_url FROM events WHERE luma_url IS NOT NULL`)
      .all() as StoredEvent[];
    const match = rows.find(
      (row) => row.luma_url !== null && sameEventUrl(row.luma_url, event.luma_url as string),
    );
    if (match) return match;
  }

  const byDetails = db
    .prepare(`SELECT id, luma_url FROM events WHERE name = ? AND starts_at = ?`)
    .get(event.name, event.starts_at) as StoredEvent | undefined;
  if (!byDetails) return null;
  if (!event.luma_url || !byDetails.luma_url) return byDetails;
  return sameEventUrl(byDetails.luma_url, event.luma_url) ? byDetails : null;
}

function insertEvent(db: Database.Database, event: ParsedEvent, createdAt: string): string {
  const eventId = newEventId(db, event);
  db.prepare(
    `INSERT INTO events (
       id, luma_url, name, starts_at, ends_at, location, source, created_at
     ) VALUES (
       @id, @luma_url, @name, @starts_at, @ends_at, @location, @source, @created_at
     )`,
  ).run({
    id: eventId,
    luma_url: event.luma_url,
    name: event.name,
    starts_at: event.starts_at,
    ends_at: event.ends_at,
    location: event.location,
    source: event.source,
    created_at: createdAt,
  });
  return eventId;
}

function newEventId(db: Database.Database, event: ParsedEvent): string {
  const identity =
    (event.luma_url && (canonicalLumaUrl(event.luma_url) ?? event.luma_url)) ||
    `${event.name}\n${event.starts_at}`;
  const hash = createHash("sha256").update(identity).digest("hex").slice(0, 16);
  let eventId = `event_${hash}`;
  const taken = db.prepare(`SELECT 1 AS ok FROM events WHERE id = ?`).get(eventId);
  if (taken) {
    const extra = createHash("sha256").update(`${identity}\n${Date.now()}`).digest("hex").slice(0, 8);
    eventId = `${eventId}_${extra}`;
  }
  return eventId;
}
