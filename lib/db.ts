import "server-only";

import { createHash, randomBytes } from "crypto";
import postgres from "postgres";
import { canonicalLumaUrl, sameEventUrl } from "./luma-url";
import type { ParsedEvent } from "./parsed-event";
import { isProfileUserId } from "./profile-link";

const globalForSql = globalThis as unknown as { linkupSql?: postgres.Sql };

export type Queryable = {
  unsafe(
    query: string,
    parameters?: readonly unknown[],
  ): Promise<{ count: number } & readonly Record<string, unknown>[]>;
};

function databaseUrl(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) {
    throw new Error(
      "DATABASE_URL is not set. Use the demo Supabase transaction pooler URL on port 6543.",
    );
  }
  const afterAt = raw.slice(raw.lastIndexOf("@") + 1);
  const port = /:(\d+)/.exec(afterAt)?.[1];
  if (port !== "6543") {
    throw new Error(
      "DATABASE_URL must be the Supabase transaction pooler URL on port 6543.",
    );
  }
  return raw;
}

export function getSql(): postgres.Sql {
  if (!globalForSql.linkupSql) {
    globalForSql.linkupSql = postgres(databaseUrl(), {
      prepare: false,
      fetch_types: false,
      ssl: "require",
      max: process.env.VERCEL ? 4 : 10,
      idle_timeout: 20,
      connect_timeout: 15,
    });
  }
  return globalForSql.linkupSql;
}

export async function closeDb(): Promise<void> {
  if (!globalForSql.linkupSql) return;
  const sql = globalForSql.linkupSql;
  globalForSql.linkupSql = undefined;
  await sql.end({ timeout: 5 });
}

function client(): Queryable {
  return getSql() as unknown as Queryable;
}

export async function query<T>(
  text: string,
  params: readonly unknown[] = [],
  sql: Queryable = client(),
): Promise<T[]> {
  const rows = await sql.unsafe(text, params);
  return rows as unknown as T[];
}

export async function queryOne<T>(
  text: string,
  params: readonly unknown[] = [],
  sql: Queryable = client(),
): Promise<T | null> {
  const rows = await query<T>(text, params, sql);
  return rows[0] ?? null;
}

export async function execute(
  text: string,
  params: readonly unknown[] = [],
  sql: Queryable = client(),
): Promise<number> {
  const result = await sql.unsafe(text, params);
  return result.count;
}

export async function transaction<T>(fn: (sql: Queryable) => Promise<T>): Promise<T> {
  return getSql().begin(async (tx) => fn(tx as unknown as Queryable)) as Promise<T>;
}

export type User = {
  id: string;
  name: string;
  email: string;
  linkedin_url: string | null;
  industry: string | null;
  title: string | null;
  created_at: string;
};

export const SWITCHER_IDS = [
  "user_sarah",
  "user_john",
  "user_maya",
  "user_elena",
  "user_ruth",
  "user_owen",
  "user_lina",
] as const;

const USER_COLUMNS = `id, name, email, linkedin_url, industry, title, created_at`;

let accountColumns: Promise<void> | null = null;

export function ensureAccountColumns(): Promise<void> {
  accountColumns ??= execute(`ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_accepted_at TEXT`)
    .then(() => undefined)
    .catch((error) => {
      accountColumns = null;
      throw error;
    });
  return accountColumns;
}

export async function getUser(id: string): Promise<User | null> {
  return queryOne<User>(
    `SELECT ${USER_COLUMNS}
     FROM users
     WHERE id = $1`,
    [id],
  );
}

export async function getSwitcherUsers(): Promise<User[]> {
  const rows = await query<User>(
    `SELECT ${USER_COLUMNS}
     FROM users
     WHERE id IN (${SWITCHER_IDS.map((_, index) => `$${index + 1}`).join(", ")})`,
    [...SWITCHER_IDS],
  );
  const byId = new Map(rows.map((user) => [user.id, user]));
  return SWITCHER_IDS.map((id) => {
    const user = byId.get(id);
    if (!user) throw new Error(`LinkUp seed is missing ${id}`);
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

const EVENT_COLUMNS = `e.id, e.name, e.starts_at, e.ends_at, e.location, e.luma_url`;

export async function getAcceptedEvents(userId: string): Promise<AcceptedEvent[]> {
  return query<AcceptedEvent>(
    `SELECT ${EVENT_COLUMNS}
     FROM participations p
     JOIN events e ON e.id = p.event_id
     WHERE p.user_id = $1 AND p.status = 'accepted'
     ORDER BY e.starts_at DESC, e.name ASC`,
    [userId],
  );
}

export async function getParticipantEvent(
  userId: string,
  eventId: string,
): Promise<AcceptedEvent | null> {
  return queryOne<AcceptedEvent>(
    `SELECT ${EVENT_COLUMNS}
     FROM events e
     JOIN participations p ON p.event_id = e.id
     WHERE e.id = $1 AND p.user_id = $2`,
    [eventId, userId],
  );
}

export async function updateParticipantEvent(
  userId: string,
  eventId: string,
  details: {
    name: string;
    starts_at: string;
    ends_at: string | null;
    location: string | null;
    luma_url: string | null;
  },
): Promise<"ok" | "missing" | "duplicate"> {
  return transaction(async (sql) => {
    const participant = await queryOne(
      `SELECT 1 AS ok FROM participations WHERE user_id = $1 AND event_id = $2`,
      [userId, eventId],
      sql,
    );
    if (!participant) return "missing";

    if (details.luma_url) {
      const rows = await query<{ id: string; luma_url: string }>(
        `SELECT id, luma_url FROM events WHERE id != $1 AND luma_url IS NOT NULL`,
        [eventId],
        sql,
      );
      const clash = rows.some((row) => sameEventUrl(row.luma_url, details.luma_url as string));
      if (clash) return "duplicate";
    }

    await execute(
      `UPDATE events
       SET name = $1, starts_at = $2, ends_at = $3, location = $4, luma_url = $5
       WHERE id = $6`,
      [
        details.name,
        details.starts_at,
        details.ends_at,
        details.location,
        details.luma_url,
        eventId,
      ],
      sql,
    );
    return "ok";
  });
}

export async function logParticipation(
  userId: string,
  event: ParsedEvent,
  status: ParticipationStatus,
): Promise<void> {
  const now = new Date().toISOString();
  await transaction(async (sql) => {
    const existing = await findImportedEvent(sql, event);
    const eventId = existing ? existing.id : await insertEvent(sql, event, now);
    if (existing && event.luma_url && !existing.luma_url) {
      await execute(
        `UPDATE events SET luma_url = $1 WHERE id = $2 AND luma_url IS NULL`,
        [event.luma_url, eventId],
        sql,
      );
    }

    await execute(
      `INSERT INTO participations (user_id, event_id, status, updated_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, event_id) DO UPDATE SET
         status = EXCLUDED.status,
         updated_at = EXCLUDED.updated_at`,
      [userId, eventId, status, now],
      sql,
    );
  });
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
  user_a_public: boolean;
  user_b_public: boolean;
  user_a_close: boolean;
  user_b_close: boolean;
};

export type MutualConnection = {
  id: string;
  name: string;
};

export type ConnectionOpportunity = {
  event_id: string;
  event_name: string;
  starts_at: string;
  person_id: string;
  person_name: string;
};

export function viewerSide(
  connection: ConnectionRecord,
  viewerId: string,
): { isPublic: boolean; isClose: boolean } {
  const isA = connection.user_a_id === viewerId;
  return {
    isPublic: isA ? connection.user_a_public : connection.user_b_public,
    isClose: isA ? connection.user_a_close : connection.user_b_close,
  };
}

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

const CONNECTION_COLUMNS = `
  c.id, c.user_a_id, c.user_b_id, c.requested_by, c.status, c.event_id,
  c.created_at, c.confirmed_at, e.name AS event_name,
  c.user_a_public, c.user_b_public, c.user_a_close, c.user_b_close
`;

export async function getConnectionBetween(
  leftId: string,
  rightId: string,
): Promise<ConnectionRecord | null> {
  const pair = orderedPair(leftId, rightId);
  if (!pair) return null;
  const row = await queryOne<ConnectionRow>(
    `SELECT ${CONNECTION_COLUMNS}
     FROM connections c
     LEFT JOIN events e ON e.id = c.event_id
     WHERE c.user_a_id = $1 AND c.user_b_id = $2`,
    pair,
  );
  return row ? toConnectionRecord(row) : null;
}

export async function countConfirmedConnections(userId: string): Promise<number> {
  return countConnections(userId, "confirmed");
}

export async function countPendingConnections(userId: string): Promise<number> {
  return countConnections(userId, "pending");
}

export async function countConnectionStatuses(
  userId: string,
): Promise<{ confirmed: number; pending: number }> {
  if (!isProfileUserId(userId)) return { confirmed: 0, pending: 0 };
  const row = await queryOne<{ confirmed: number | string; pending: number | string }>(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
       COUNT(*) FILTER (WHERE status = 'pending')::int AS pending
     FROM connections
     WHERE user_a_id = $1 OR user_b_id = $1`,
    [userId],
  );
  return {
    confirmed: Number(row?.confirmed ?? 0),
    pending: Number(row?.pending ?? 0),
  };
}

async function countConnections(userId: string, status: ConnectionStatus): Promise<number> {
  if (!isProfileUserId(userId)) return 0;
  const row = await queryOne<{ n: number | string }>(
    `SELECT COUNT(*)::int AS n
     FROM connections
     WHERE status = $1
       AND (user_a_id = $2 OR user_b_id = $2)`,
    [status, userId],
  );
  return Number(row?.n ?? 0);
}

export async function listConnectionsFor(userId: string): Promise<ConnectionListItem[]> {
  if (!isProfileUserId(userId)) return [];
  const rows = await query<ConnectionListRow>(
    `SELECT ${CONNECTION_COLUMNS},
            CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END AS other_user_id,
            u.name AS other_name
     FROM connections c
     JOIN users u
       ON u.id = CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END
     LEFT JOIN events e ON e.id = c.event_id
     WHERE c.user_a_id = $1 OR c.user_b_id = $1
     ORDER BY
       CASE
         WHEN c.status = 'pending' AND c.requested_by != $1 THEN 0
         WHEN c.status = 'pending' THEN 1
         WHEN c.status = 'declined' THEN 2
         ELSE 3
       END,
       COALESCE(c.confirmed_at, c.created_at) DESC,
       u.name ASC`,
    [userId],
  );
  return rows.map((row) => ({
    ...toConnectionRecord(row),
    other_user_id: row.other_user_id,
    other_name: row.other_name,
  }));
}

export async function getSharedAcceptedEvents(
  userId: string,
  otherId: string,
): Promise<AcceptedEvent[]> {
  const pair = orderedPair(userId, otherId);
  if (!pair) return [];
  return sharedAcceptedEvents(client(), userId, otherId);
}

export async function requestConnection(
  actorId: string,
  otherId: string,
): Promise<RequestConnectionResult> {
  if (actorId === otherId) return "self";
  const pair = orderedPair(actorId, otherId);
  if (!pair || !(await getUser(otherId))) return "missing-user";

  return transaction(async (sql) => {
    const before = await readPair(sql, pair[0], pair[1]);
    await execute(
      `INSERT INTO connections (
         id, user_a_id, user_b_id, requested_by, status, event_id, created_at, confirmed_at,
         user_a_public, user_b_public, user_a_close, user_b_close
       ) VALUES (
         $1, $2, $3, $4, 'pending', NULL, $5, NULL,
         FALSE, FALSE, FALSE, FALSE
       )
       ON CONFLICT (user_a_id, user_b_id) DO UPDATE SET
         requested_by = EXCLUDED.requested_by,
         status = 'pending',
         event_id = NULL,
         created_at = EXCLUDED.created_at,
         confirmed_at = NULL,
         user_a_public = FALSE,
         user_b_public = FALSE,
         user_a_close = FALSE,
         user_b_close = FALSE
       WHERE connections.status = 'declined'`,
      [
        `conn_${randomBytes(8).toString("hex")}`,
        pair[0],
        pair[1],
        actorId,
        new Date().toISOString(),
      ],
      sql,
    );
    const after = await readPair(sql, pair[0], pair[1]);
    if (!after) return "missing-user";
    if (!before) return "pending";
    if (before.status === "declined" && after.status === "pending") return "reopened";
    if (before.status === "confirmed") return "already-confirmed";
    return "already-pending";
  });
}

/** Confirm someone you already reached through another person. Stays private on both sides. */
export async function confirmReachedPair(
  actorId: string,
  otherId: string,
): Promise<"ok" | "missing" | "self"> {
  if (actorId === otherId) return "self";
  const pair = orderedPair(actorId, otherId);
  if (!pair || !(await getUser(otherId))) return "missing";
  const now = new Date().toISOString();
  await execute(
    `INSERT INTO connections (
       id, user_a_id, user_b_id, requested_by, status, event_id, created_at, confirmed_at,
       user_a_public, user_b_public, user_a_close, user_b_close
     ) VALUES (
       $1, $2, $3, $4, 'confirmed', NULL, $5, $5,
       FALSE, FALSE, FALSE, FALSE
     )
     ON CONFLICT (user_a_id, user_b_id) DO UPDATE SET
       status = 'confirmed',
       confirmed_at = COALESCE(connections.confirmed_at, EXCLUDED.confirmed_at)
     WHERE connections.status <> 'confirmed'`,
    [`conn_${randomBytes(8).toString("hex")}`, pair[0], pair[1], actorId, now],
  );
  return "ok";
}

export async function acceptConnection(
  actorId: string,
  otherId: string,
  chosenEventId: string | null,
): Promise<RespondConnectionResult> {
  const pair = orderedPair(actorId, otherId);
  if (!pair || !(await getUser(otherId))) return "missing";

  return transaction(async (sql) => {
    const row = await readPair(sql, pair[0], pair[1]);
    if (!row) return "missing";
    if (row.status !== "pending") return "not-pending";
    if (row.requested_by === actorId) return "not-recipient";
    if (actorId !== row.user_a_id && actorId !== row.user_b_id) return "missing";

    const shared = await sharedAcceptedEvents(sql, actorId, otherId);
    let eventId: string | null;
    if (shared.length === 0) {
      eventId = null;
    } else if (shared.length === 1) {
      eventId = shared[0].id;
    } else if (!chosenEventId || !shared.some((event) => event.id === chosenEventId)) {
      return chosenEventId ? "bad-event" : "need-event";
    } else {
      eventId = chosenEventId;
    }

    const updated = await execute(
      `UPDATE connections
       SET status = 'confirmed', confirmed_at = $1, event_id = $2
       WHERE user_a_id = $3
         AND user_b_id = $4
         AND status = 'pending'
         AND requested_by = $5
         AND requested_by != $6`,
      [new Date().toISOString(), eventId, pair[0], pair[1], row.requested_by, actorId],
      sql,
    );
    return updated === 1 ? "ok" : "not-pending";
  });
}

export async function declineConnection(
  actorId: string,
  otherId: string,
): Promise<RespondConnectionResult> {
  const pair = orderedPair(actorId, otherId);
  if (!pair || !(await getUser(otherId))) return "missing";

  return transaction(async (sql) => {
    const row = await readPair(sql, pair[0], pair[1]);
    if (!row) return "missing";
    if (row.status !== "pending") return "not-pending";
    if (row.requested_by === actorId) return "not-recipient";

    const updated = await execute(
      `UPDATE connections
       SET status = 'declined',
           confirmed_at = NULL,
           event_id = NULL,
           user_a_public = FALSE,
           user_b_public = FALSE,
           user_a_close = FALSE,
           user_b_close = FALSE
       WHERE user_a_id = $1 AND user_b_id = $2 AND status = 'pending' AND requested_by != $3`,
      [pair[0], pair[1], actorId],
      sql,
    );
    return updated === 1 ? "ok" : "not-pending";
  });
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
  user_a_public: boolean | string | null;
  user_b_public: boolean | string | null;
  user_a_close: boolean | string | null;
  user_b_close: boolean | string | null;
};

type ConnectionListRow = ConnectionRow & {
  other_user_id: string;
  other_name: string;
};

function orderedPair(leftId: string, rightId: string): [string, string] | null {
  if (!isProfileUserId(leftId) || !isProfileUserId(rightId) || leftId === rightId) return null;
  return leftId < rightId ? [leftId, rightId] : [rightId, leftId];
}

async function readPair(
  sql: Queryable,
  userAId: string,
  userBId: string,
): Promise<ConnectionRecord | null> {
  const row = await queryOne<ConnectionRow>(
    `SELECT ${CONNECTION_COLUMNS}
     FROM connections c
     LEFT JOIN events e ON e.id = c.event_id
     WHERE c.user_a_id = $1 AND c.user_b_id = $2`,
    [userAId, userBId],
    sql,
  );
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
    user_a_public: asBool(row.user_a_public),
    user_b_public: asBool(row.user_b_public),
    user_a_close: asBool(row.user_a_close),
    user_b_close: asBool(row.user_b_close),
  };
}

export async function listMutualConnections(
  viewerId: string,
  subjectId: string,
): Promise<MutualConnection[]> {
  const pair = orderedPair(viewerId, subjectId);
  if (!pair) return [];
  return query<MutualConnection>(
    `WITH viewer_public AS (
       SELECT
         CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END AS person_id,
         c.confirmed_at
       FROM connections c
       WHERE c.status = 'confirmed'
         AND (
           (c.user_a_id = $1 AND c.user_a_public)
           OR (c.user_b_id = $1 AND c.user_b_public)
         )
     ),
     subject_public AS (
       SELECT
         CASE WHEN c.user_a_id = $2 THEN c.user_b_id ELSE c.user_a_id END AS person_id
       FROM connections c
       WHERE c.status = 'confirmed'
         AND (
           (c.user_a_id = $2 AND c.user_a_public)
           OR (c.user_b_id = $2 AND c.user_b_public)
         )
     )
     SELECT u.id, u.name
     FROM viewer_public v
     JOIN subject_public s ON s.person_id = v.person_id
     JOIN users u ON u.id = v.person_id
     WHERE v.person_id <> $1 AND v.person_id <> $2
     ORDER BY v.confirmed_at DESC, u.name ASC`,
    [viewerId, subjectId],
  );
}

export async function listConnectionOpportunities(
  userId: string,
): Promise<ConnectionOpportunity[]> {
  if (!isProfileUserId(userId)) return [];
  return query<ConnectionOpportunity>(
    `SELECT
       e.id AS event_id,
       e.name AS event_name,
       e.starts_at,
       u.id AS person_id,
       u.name AS person_name
     FROM connections c
     JOIN users u
       ON u.id = CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END
     JOIN participations p
       ON p.user_id = u.id AND p.status = 'accepted'
     JOIN events e ON e.id = p.event_id
     WHERE c.status = 'confirmed'
       AND (c.user_a_id = $1 OR c.user_b_id = $1)
       AND NOT EXISTS (
         SELECT 1
         FROM participations mine
         WHERE mine.user_id = $1
           AND mine.event_id = e.id
           AND mine.status = 'accepted'
       )
     ORDER BY c.confirmed_at DESC, e.starts_at DESC, u.name ASC`,
    [userId],
  );
}

export async function setViewerConnectionFlag(
  actorId: string,
  otherId: string,
  flag: "public" | "close" | "unclose",
): Promise<"ok" | "missing" | "not-confirmed"> {
  const pair = orderedPair(actorId, otherId);
  if (!pair) return "missing";
  return transaction(async (sql) => {
    const row = await readPair(sql, pair[0], pair[1]);
    if (!row) return "missing";
    if (row.status !== "confirmed") return "not-confirmed";
    if (actorId !== row.user_a_id && actorId !== row.user_b_id) return "missing";
    const actorIsA = actorId === row.user_a_id;
    const column =
      flag === "public"
        ? actorIsA
          ? "user_a_public"
          : "user_b_public"
        : actorIsA
          ? "user_a_close"
          : "user_b_close";
    const value = flag === "unclose" ? false : true;
    const updated = await execute(
      `UPDATE connections SET ${column} = $1 WHERE id = $2 AND status = 'confirmed'`,
      [value, row.id],
      sql,
    );
    return updated === 1 ? "ok" : "not-confirmed";
  });
}

function asBool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1;
}

async function sharedAcceptedEvents(
  sql: Queryable,
  userId: string,
  otherId: string,
): Promise<AcceptedEvent[]> {
  return query<AcceptedEvent>(
    `SELECT ${EVENT_COLUMNS}
     FROM participations mine
     JOIN participations theirs
       ON theirs.event_id = mine.event_id
      AND theirs.user_id = $1
      AND theirs.status = 'accepted'
     JOIN events e ON e.id = mine.event_id
     WHERE mine.user_id = $2 AND mine.status = 'accepted'
     ORDER BY e.starts_at DESC, e.name ASC`,
    [otherId, userId],
    sql,
  );
}

type StoredEvent = {
  id: string;
  luma_url: string | null;
};

async function findImportedEvent(sql: Queryable, event: ParsedEvent): Promise<StoredEvent | null> {
  if (event.luma_url) {
    const rows = await query<StoredEvent>(
      `SELECT id, luma_url FROM events WHERE luma_url IS NOT NULL`,
      [],
      sql,
    );
    const match = rows.find(
      (row) => row.luma_url !== null && sameEventUrl(row.luma_url, event.luma_url as string),
    );
    if (match) return match;
  }

  const byDetails = await queryOne<StoredEvent>(
    `SELECT id, luma_url FROM events WHERE name = $1 AND starts_at = $2`,
    [event.name, event.starts_at],
    sql,
  );
  if (!byDetails) return null;
  if (!event.luma_url || !byDetails.luma_url) return byDetails;
  return sameEventUrl(byDetails.luma_url, event.luma_url) ? byDetails : null;
}

async function insertEvent(sql: Queryable, event: ParsedEvent, createdAt: string): Promise<string> {
  const eventId = await newEventId(sql, event);
  await execute(
    `INSERT INTO events (
       id, luma_url, name, starts_at, ends_at, location, source, created_at
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8
     )`,
    [
      eventId,
      event.luma_url,
      event.name,
      event.starts_at,
      event.ends_at,
      event.location,
      event.source,
      createdAt,
    ],
    sql,
  );
  return eventId;
}

const NETWORK_COLORS = ["#8a84b5", "#2f6d66", "#3d6d96", "#c46b8a", "#b08968"];

export type MiniNetworkMember = {
  id: string;
  name: string;
  email: string;
  linkedin_url: string | null;
  industry: string | null;
  title: string | null;
};

export type MiniNetwork = {
  id: string;
  name: string;
  color: string;
  members: MiniNetworkMember[];
};

let miniNetworksReady: Promise<void> | null = null;

function ensureMiniNetworks(): Promise<void> {
  if (!miniNetworksReady) {
    miniNetworksReady = (async () => {
      await execute(
        `CREATE TABLE IF NOT EXISTS mini_networks (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          color TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
      );
      await execute(
        `CREATE TABLE IF NOT EXISTS mini_network_members (
          network_id TEXT NOT NULL REFERENCES mini_networks(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          PRIMARY KEY (network_id, user_id)
        )`,
      );
    })().catch((error: unknown) => {
      miniNetworksReady = null;
      throw error;
    });
  }
  return miniNetworksReady;
}

export async function listMiniNetworks(ownerId: string): Promise<MiniNetwork[]> {
  await ensureMiniNetworks();
  const networks = await query<{ id: string; name: string; color: string }>(
    `SELECT id, name, color
     FROM mini_networks
     WHERE owner_id = $1
     ORDER BY created_at ASC, id ASC`,
    [ownerId],
  );
  const members = await query<MiniNetworkMember & { network_id: string }>(
    `SELECT m.network_id, u.id, u.name, u.email, u.linkedin_url, u.industry, u.title
     FROM mini_network_members m
     JOIN mini_networks n ON n.id = m.network_id
     JOIN users u ON u.id = m.user_id
     WHERE n.owner_id = $1
     ORDER BY m.created_at ASC, u.name ASC`,
    [ownerId],
  );
  const byNetwork = new Map<string, MiniNetworkMember[]>();
  for (const member of members) {
    const list = byNetwork.get(member.network_id) ?? [];
    list.push({
      id: member.id,
      name: member.name,
      email: member.email,
      linkedin_url: member.linkedin_url,
      industry: member.industry,
      title: member.title,
    });
    byNetwork.set(member.network_id, list);
  }
  return networks.map((network) => ({
    ...network,
    members: byNetwork.get(network.id) ?? [],
  }));
}

export async function createMiniNetwork(
  ownerId: string,
  rawName: string,
  memberId?: string,
): Promise<{ ok: true; id: string } | { ok: false; error: "name" | "duplicate" | "self" | "missing" }> {
  const name = rawName.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 32) return { ok: false, error: "name" };
  await ensureMiniNetworks();
  return transaction(async (sql) => {
    const existing = await queryOne(
      `SELECT 1 AS ok FROM mini_networks WHERE owner_id = $1 AND lower(name) = lower($2)`,
      [ownerId, name],
      sql,
    );
    if (existing) return { ok: false, error: "duplicate" };
    if (memberId) {
      if (memberId === ownerId) return { ok: false, error: "self" };
      const person = await queryOne(`SELECT 1 AS ok FROM users WHERE id = $1`, [memberId], sql);
      if (!person) return { ok: false, error: "missing" };
    }
    const count = await queryOne<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM mini_networks WHERE owner_id = $1`,
      [ownerId],
      sql,
    );
    const id = `net_${randomBytes(8).toString("hex")}`;
    const color = NETWORK_COLORS[(count?.total ?? 0) % NETWORK_COLORS.length] ?? NETWORK_COLORS[0];
    await execute(
      `INSERT INTO mini_networks (id, owner_id, name, color, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, ownerId, name, color, new Date().toISOString()],
      sql,
    );
    if (memberId) {
      await execute(
        `INSERT INTO mini_network_members (network_id, user_id, created_at) VALUES ($1, $2, $3)`,
        [id, memberId, new Date().toISOString()],
        sql,
      );
    }
    return { ok: true, id };
  });
}

export async function setMiniNetworkMember(
  ownerId: string,
  networkId: string,
  userId: string,
  include: boolean,
): Promise<"ok" | "missing" | "self"> {
  if (userId === ownerId) return "self";
  await ensureMiniNetworks();
  return transaction(async (sql) => {
    const network = await queryOne(
      `SELECT 1 AS ok FROM mini_networks WHERE id = $1 AND owner_id = $2`,
      [networkId, ownerId],
      sql,
    );
    if (!network) return "missing";
    const person = await queryOne(`SELECT 1 AS ok FROM users WHERE id = $1`, [userId], sql);
    if (!person) return "missing";
    if (include) {
      await execute(
        `INSERT INTO mini_network_members (network_id, user_id, created_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (network_id, user_id) DO NOTHING`,
        [networkId, userId, new Date().toISOString()],
        sql,
      );
    } else {
      await execute(
        `DELETE FROM mini_network_members WHERE network_id = $1 AND user_id = $2`,
        [networkId, userId],
        sql,
      );
    }
    return "ok";
  });
}

export async function renameMiniNetwork(
  ownerId: string,
  networkId: string,
  rawName: string,
): Promise<"ok" | "name" | "duplicate" | "missing"> {
  const name = rawName.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 32) return "name";
  await ensureMiniNetworks();
  return transaction(async (sql) => {
    const network = await queryOne(
      `SELECT 1 AS ok FROM mini_networks WHERE id = $1 AND owner_id = $2`,
      [networkId, ownerId],
      sql,
    );
    if (!network) return "missing";
    const clash = await queryOne(
      `SELECT 1 AS ok FROM mini_networks WHERE owner_id = $1 AND lower(name) = lower($2) AND id != $3`,
      [ownerId, name, networkId],
      sql,
    );
    if (clash) return "duplicate";
    await execute(`UPDATE mini_networks SET name = $1 WHERE id = $2 AND owner_id = $3`, [name, networkId, ownerId], sql);
    return "ok";
  });
}

export async function deleteMiniNetwork(ownerId: string, networkId: string): Promise<"ok" | "missing"> {
  await ensureMiniNetworks();
  const count = await execute(
    `DELETE FROM mini_networks WHERE id = $1 AND owner_id = $2`,
    [networkId, ownerId],
  );
  return count > 0 ? "ok" : "missing";
}

async function newEventId(sql: Queryable, event: ParsedEvent): Promise<string> {
  const identity =
    (event.luma_url && (canonicalLumaUrl(event.luma_url) ?? event.luma_url)) ||
    `${event.name}\n${event.starts_at}`;
  const hash = createHash("sha256").update(identity).digest("hex").slice(0, 16);
  let eventId = `event_${hash}`;
  const taken = await queryOne(`SELECT 1 AS ok FROM events WHERE id = $1`, [eventId], sql);
  if (taken) {
    const extra = createHash("sha256").update(`${identity}\n${Date.now()}`).digest("hex").slice(0, 8);
    eventId = `${eventId}_${extra}`;
  }
  return eventId;
}
