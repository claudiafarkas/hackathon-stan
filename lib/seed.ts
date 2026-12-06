import { execute, queryOne, transaction, type Queryable } from "./db";

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    linkedin_url TEXT,
    industry TEXT,
    title TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    luma_url TEXT,
    name TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    ends_at TEXT,
    location TEXT,
    source TEXT NOT NULL CHECK (source IN ('ics', 'luma_url')),
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS participations (
    user_id TEXT NOT NULL REFERENCES users(id),
    event_id TEXT NOT NULL REFERENCES events(id),
    status TEXT NOT NULL CHECK (status IN ('accepted', 'declined')),
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, event_id)
  )`,
  `CREATE TABLE IF NOT EXISTS connections (
    id TEXT PRIMARY KEY,
    user_a_id TEXT NOT NULL REFERENCES users(id),
    user_b_id TEXT NOT NULL REFERENCES users(id),
    requested_by TEXT NOT NULL REFERENCES users(id),
    status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'declined')),
    event_id TEXT REFERENCES events(id),
    created_at TEXT NOT NULL,
    confirmed_at TEXT,
    user_a_public BOOLEAN NOT NULL DEFAULT FALSE,
    user_b_public BOOLEAN NOT NULL DEFAULT FALSE,
    user_a_close BOOLEAN NOT NULL DEFAULT FALSE,
    user_b_close BOOLEAN NOT NULL DEFAULT FALSE,
    CHECK (user_a_id < user_b_id)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS connections_pair ON connections (user_a_id, user_b_id)`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS industry TEXT`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_accepted_at TEXT`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS title TEXT`,
  `ALTER TABLE connections ADD COLUMN IF NOT EXISTS user_a_public BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE connections ADD COLUMN IF NOT EXISTS user_b_public BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE connections ADD COLUMN IF NOT EXISTS user_a_close BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE connections ADD COLUMN IF NOT EXISTS user_b_close BOOLEAN NOT NULL DEFAULT FALSE`,
  `CREATE TABLE IF NOT EXISTS mini_networks (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS mini_network_members (
    network_id TEXT NOT NULL REFERENCES mini_networks(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (network_id, user_id)
  )`,
];

export async function migrate(): Promise<void> {
  for (const statement of STATEMENTS) {
    await execute(statement);
  }
}

/** Create tables and insert the demo people when they are missing. Does not wipe connections. */
export async function seed(): Promise<"inserted" | "present"> {
  await migrate();
  const existing = await queryOne<{ ok: number }>(
    `SELECT 1 AS ok FROM users WHERE id = $1`,
    ["user_sarah"],
  );
  if (existing) {
    await ensurePlayCast();
    await backfillProfileFields();
    await backfillSeedVisibility();
    return "present";
  }
  await transaction((sql) => insertSeed(sql));
  return "inserted";
}

/** Restore the seed cast. Leaves every account that is not one of the seed people. */
export async function resetToSeed(): Promise<void> {
  if (process.env.DEMO_MODE !== "true") {
    throw new Error(
      "Refusing to reset: DEMO_MODE=true is required. This command only restores the seed cast.",
    );
  }
  await migrate();
  const userIds = USERS.map((user) => user.id);
  const eventIds = EVENTS.map((event) => event.id);
  await transaction(async (sql) => {
    await execute(
      `DELETE FROM mini_network_members
       WHERE network_id IN (SELECT id FROM mini_networks WHERE owner_id IN (${marks(1, userIds.length)}))`,
      userIds,
      sql,
    );
    await execute(
      `DELETE FROM mini_networks WHERE owner_id IN (${marks(1, userIds.length)})`,
      userIds,
      sql,
    );
    await execute(
      `DELETE FROM connections
       WHERE user_a_id IN (${marks(1, userIds.length)})
         AND user_b_id IN (${marks(userIds.length + 1, userIds.length)})`,
      [...userIds, ...userIds],
      sql,
    );
    await execute(
      `DELETE FROM participations
       WHERE user_id IN (${marks(1, userIds.length)})
         AND event_id IN (${marks(userIds.length + 1, eventIds.length)})`,
      [...userIds, ...eventIds],
      sql,
    );
    await insertSeed(sql);
  });
}

function marks(start: number, count: number): string {
  return Array.from({ length: count }, (_, index) => `$${start + index}`).join(", ");
}

const CREATED_AT = "2026-09-01T15:00:00.000Z";

const USERS = [
  person("user_sarah", "Sarah Chen", "sarah.chen", "Tech", "Sr. Data Science"),
  person("user_john", "John Hale", "john.hale", "Finance", "Investor"),
  person("user_maya", "Maya Patel", "maya.patel", "Design", "Product Designer"),
  person("user_leo", "Leo Kim", "leo.kim", "Tech", "Engineer"),
  person("user_avery", "Avery Brooks", "avery.brooks", "Media", "Editor"),
  person("user_ben", "Ben Alvarez", "ben.alvarez", "Health", "Clinician"),
  person("user_camille", "Camille Nguyen", "camille.nguyen", "Climate", "Founder"),
  person("user_diego", "Diego Morales", "diego.morales", "Education", "Teacher"),
  person("user_elena", "Elena Rossi", "elena.rossi", "Hospitality", "Chef"),
  person("user_priya", "Priya Shah", "priya.shah", "Hospitality", "Restaurateur"),
  person("user_noah", "Noah Grant", "noah.grant", "Media", "Photographer"),
  person("user_iris", "Iris Cho", "iris.cho", "Design", "Florist"),
  person("user_sam", "Sam Ortiz", "sam.ortiz", "Media", "Producer"),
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
  participation("user_priya", "event_river_walk", "2026-11-02T16:30:00.000Z"),
  participation("user_noah", "event_river_walk", "2026-11-02T16:35:00.000Z"),
  participation("user_iris", "event_river_walk", "2026-11-02T16:40:00.000Z"),
  participation("user_sam", "event_river_walk", "2026-11-02T16:45:00.000Z"),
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
  connection({
    id: "conn_sarah_john",
    left: "user_sarah",
    right: "user_john",
    requestedBy: "user_sarah",
    eventId: "event_studio_night",
    createdAt: "2026-10-20T18:00:00.000Z",
    confirmedAt: "2026-10-20T18:30:00.000Z",
  }),
  connection({
    id: "conn_elena_priya",
    left: "user_elena",
    right: "user_priya",
    requestedBy: "user_elena",
    eventId: "event_river_walk",
    createdAt: "2026-11-20T18:00:00.000Z",
    confirmedAt: "2026-11-20T18:30:00.000Z",
  }),
  connection({
    id: "conn_elena_noah",
    left: "user_elena",
    right: "user_noah",
    requestedBy: "user_elena",
    eventId: "event_river_walk",
    createdAt: "2026-11-18T18:00:00.000Z",
    confirmedAt: "2026-11-18T18:30:00.000Z",
  }),
  connection({
    id: "conn_priya_iris",
    left: "user_priya",
    right: "user_iris",
    requestedBy: "user_priya",
    eventId: "event_river_walk",
    createdAt: "2026-11-22T18:00:00.000Z",
    confirmedAt: "2026-11-22T18:30:00.000Z",
  }),
  connection({
    id: "conn_avery_sam",
    left: "user_avery",
    right: "user_sam",
    requestedBy: "user_avery",
    eventId: "event_river_walk",
    createdAt: "2026-11-21T18:00:00.000Z",
    confirmedAt: "2026-11-21T18:30:00.000Z",
  }),
];

function person(id: string, name: string, slug: string, industry: string, title: string) {
  return {
    id,
    name,
    email: `${slug}@example.com`,
    linkedin_url: `https://www.linkedin.com/in/${slug}`,
    industry,
    title,
    created_at: CREATED_AT,
  };
}

async function ensurePlayCast(): Promise<void> {
  for (const user of USERS) {
    await execute(
      `INSERT INTO users (id, name, email, linkedin_url, industry, title, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING`,
      [user.id, user.name, user.email, user.linkedin_url, user.industry, user.title, user.created_at],
    );
  }
  for (const event of EVENTS) {
    await execute(
      `INSERT INTO events (
         id, luma_url, name, starts_at, ends_at, location, source, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO NOTHING`,
      [
        event.id,
        event.luma_url,
        event.name,
        event.starts_at,
        event.ends_at,
        event.location,
        event.source,
        event.created_at,
      ],
    );
  }
  for (const row of PARTICIPATIONS) {
    await execute(
      `INSERT INTO participations (user_id, event_id, status, updated_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, event_id) DO NOTHING`,
      [row.user_id, row.event_id, row.status, row.updated_at],
    );
  }
  for (const row of CONNECTIONS) {
    await execute(
      `INSERT INTO connections (
         id, user_a_id, user_b_id, requested_by, status, event_id, created_at, confirmed_at,
         user_a_public, user_b_public, user_a_close, user_b_close
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, TRUE, FALSE, FALSE)
       ON CONFLICT (user_a_id, user_b_id) DO NOTHING`,
      [
        row.id,
        row.user_a_id,
        row.user_b_id,
        row.requested_by,
        row.status,
        row.event_id,
        row.created_at,
        row.confirmed_at,
      ],
    );
  }
}

async function backfillProfileFields(): Promise<void> {
  for (const user of USERS) {
    await execute(
      `UPDATE users
       SET industry = $2, title = $3
       WHERE id = $1 AND industry IS NULL AND title IS NULL`,
      [user.id, user.industry, user.title],
    );
  }
}

async function backfillSeedVisibility(): Promise<void> {
  for (const row of CONNECTIONS) {
    await execute(
      `UPDATE connections
       SET user_a_public = TRUE, user_b_public = TRUE
       WHERE id = $1
         AND status = 'confirmed'
         AND user_a_public = FALSE
         AND user_b_public = FALSE
         AND user_a_close = FALSE
         AND user_b_close = FALSE`,
      [row.id],
    );
  }
}

async function insertSeed(sql: Queryable): Promise<void> {
  for (const user of USERS) {
    await execute(
      `INSERT INTO users (id, name, email, linkedin_url, industry, title, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         email = EXCLUDED.email,
         linkedin_url = EXCLUDED.linkedin_url,
         industry = EXCLUDED.industry,
         title = EXCLUDED.title`,
      [
        user.id,
        user.name,
        user.email,
        user.linkedin_url,
        user.industry,
        user.title,
        user.created_at,
      ],
      sql,
    );
  }
  for (const event of EVENTS) {
    await execute(
      `INSERT INTO events (
         id, luma_url, name, starts_at, ends_at, location, source, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         luma_url = EXCLUDED.luma_url,
         name = EXCLUDED.name,
         starts_at = EXCLUDED.starts_at,
         ends_at = EXCLUDED.ends_at,
         location = EXCLUDED.location,
         source = EXCLUDED.source`,
      [
        event.id,
        event.luma_url,
        event.name,
        event.starts_at,
        event.ends_at,
        event.location,
        event.source,
        event.created_at,
      ],
      sql,
    );
  }
  for (const row of PARTICIPATIONS) {
    await execute(
      `INSERT INTO participations (user_id, event_id, status, updated_at)
       VALUES ($1, $2, $3, $4)`,
      [row.user_id, row.event_id, row.status, row.updated_at],
      sql,
    );
  }
  for (const row of CONNECTIONS) {
    await execute(
      `INSERT INTO connections (
         id, user_a_id, user_b_id, requested_by, status, event_id, created_at, confirmed_at,
         user_a_public, user_b_public, user_a_close, user_b_close
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, TRUE, FALSE, FALSE)`,
      [
        row.id,
        row.user_a_id,
        row.user_b_id,
        row.requested_by,
        row.status,
        row.event_id,
        row.created_at,
        row.confirmed_at,
      ],
      sql,
    );
  }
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
    input.left < input.right ? [input.left, input.right] : [input.right, input.left];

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
