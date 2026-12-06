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
  person("user_ruth", "Ruth Okonkwo", "ruth.okonkwo", "Climate", "Program Lead"),
  person("user_owen", "Owen Blake", "owen.blake", "Finance", "Analyst"),
  person("user_lina", "Lina Berg", "lina.berg", "Design", "Architect"),
  person("user_jonah", "Jonah Park", "jonah.park", "Tech", "Researcher"),
  person("user_hana", "Hana Iwasaki", "hana.iwasaki", "Design", "Illustrator"),
  person("user_ada", "Adaeze Nwosu", "adaeze.nwosu", "Tech", "Product Manager"),
  person("user_felix", "Felix Moreau", "felix.moreau", "Design", "Brand Designer"),
  person("user_nora", "Nora Lind", "nora.lind", "Media", "Writer"),
  person("user_hugo", "Hugo Santos", "hugo.santos", "Finance", "Advisor"),
  person("user_mina", "Mina Cho", "mina.cho", "Health", "Researcher"),
  person("user_paul", "Paul Reeves", "paul.reeves", "Education", "Coach"),
  person("user_nina", "Nina Voss", "nina.voss", "Hospitality", "Host"),
  person("user_declan", "Declan Walsh", "declan.walsh", "Climate", "Organizer"),
  person("user_sora", "Sora Kim", "sora.kim", "Tech", "Founder"),
  person("user_reid", "Reid Alvarez", "reid.alvarez", "Health", "Nurse"),
  person("user_ines", "Ines Duarte", "ines.duarte", "Design", "Set Designer"),
  person("user_marco", "Marco Bell", "marco.bell", "Hospitality", "Sommelier"),
  person("user_yasmin", "Yasmin Ali", "yasmin.ali", "Climate", "Analyst"),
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
  {
    id: "event_roof_picnic",
    luma_url: null,
    name: "Roof Picnic",
    starts_at: "2026-09-12T16:00:00.000Z",
    ends_at: "2026-09-12T20:00:00.000Z",
    location: "The Roof, 40 Bond Street",
    source: "ics",
    created_at: "2026-09-01T15:00:00.000Z",
  },
  {
    id: "event_founders_breakfast",
    luma_url: null,
    name: "Founders Breakfast",
    starts_at: "2026-10-08T13:00:00.000Z",
    ends_at: "2026-10-08T15:00:00.000Z",
    location: "Cafe Select, 212 Lafayette",
    source: "ics",
    created_at: "2026-09-20T15:00:00.000Z",
  },
  {
    id: "event_kitchen_table",
    luma_url: null,
    name: "Kitchen Table",
    starts_at: "2026-11-28T23:00:00.000Z",
    ends_at: "2026-11-29T02:00:00.000Z",
    location: "Elena's, 11 Kenmare",
    source: "ics",
    created_at: "2026-11-10T15:00:00.000Z",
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
  participation("user_sarah", "event_roof_picnic", "2026-09-02T16:00:00.000Z"),
  participation("user_maya", "event_roof_picnic", "2026-09-02T16:05:00.000Z"),
  participation("user_leo", "event_roof_picnic", "2026-09-02T16:10:00.000Z"),
  participation("user_lina", "event_roof_picnic", "2026-09-02T16:15:00.000Z"),
  participation("user_paul", "event_roof_picnic", "2026-09-02T16:20:00.000Z"),
  participation("user_mina", "event_roof_picnic", "2026-09-02T16:25:00.000Z"),
  participation("user_jonah", "event_roof_picnic", "2026-09-02T16:30:00.000Z"),
  participation("user_hana", "event_roof_picnic", "2026-09-02T16:35:00.000Z"),
  participation("user_sarah", "event_founders_breakfast", "2026-09-21T16:00:00.000Z"),
  participation("user_john", "event_founders_breakfast", "2026-09-21T16:05:00.000Z"),
  participation("user_maya", "event_founders_breakfast", "2026-09-21T16:10:00.000Z"),
  participation("user_ruth", "event_founders_breakfast", "2026-09-21T16:15:00.000Z"),
  participation("user_ada", "event_founders_breakfast", "2026-09-21T16:20:00.000Z"),
  participation("user_felix", "event_founders_breakfast", "2026-09-21T16:25:00.000Z"),
  participation("user_declan", "event_founders_breakfast", "2026-09-21T16:30:00.000Z"),
  participation("user_hugo", "event_founders_breakfast", "2026-09-21T16:35:00.000Z"),
  participation("user_owen", "event_river_walk", "2026-11-02T16:50:00.000Z"),
  participation("user_reid", "event_river_walk", "2026-11-02T16:55:00.000Z"),
  participation("user_lina", "event_kitchen_table", "2026-11-11T16:00:00.000Z"),
  participation("user_elena", "event_kitchen_table", "2026-11-11T16:05:00.000Z"),
  participation("user_priya", "event_kitchen_table", "2026-11-11T16:10:00.000Z"),
  participation("user_marco", "event_kitchen_table", "2026-11-11T16:15:00.000Z"),
  participation("user_yasmin", "event_kitchen_table", "2026-11-11T16:20:00.000Z"),
  participation("user_ines", "event_kitchen_table", "2026-11-11T16:25:00.000Z"),
  participation("user_sora", "event_kitchen_table", "2026-11-11T16:30:00.000Z"),
  participation("user_ruth", "event_studio_night", "2026-11-21T16:20:00.000Z"),
  participation("user_nora", "event_studio_night", "2026-11-21T16:25:00.000Z"),
  participation("user_nina", "event_studio_night", "2026-11-21T16:30:00.000Z"),
  participation("user_ada", "event_studio_night", "2026-11-21T16:35:00.000Z"),
  participation("user_hugo", "event_studio_night", "2026-11-21T16:40:00.000Z"),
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
  connection({
    id: "conn_sarah_lina",
    left: "user_sarah",
    right: "user_lina",
    requestedBy: "user_sarah",
    eventId: "event_roof_picnic",
    createdAt: "2026-09-20T18:00:00.000Z",
    confirmedAt: "2026-09-20T18:30:00.000Z",
  }),
  connection({
    id: "conn_sarah_sora",
    left: "user_sarah",
    right: "user_sora",
    requestedBy: "user_sora",
    eventId: null,
    createdAt: "2026-11-10T18:00:00.000Z",
    confirmedAt: "2026-11-10T18:30:00.000Z",
  }),
  connection({
    id: "conn_leo_jonah",
    left: "user_leo",
    right: "user_jonah",
    requestedBy: "user_leo",
    eventId: "event_roof_picnic",
    createdAt: "2026-09-13T18:00:00.000Z",
    confirmedAt: "2026-09-13T18:30:00.000Z",
  }),
  connection({
    id: "conn_sarah_jonah",
    left: "user_sarah",
    right: "user_jonah",
    requestedBy: "user_sarah",
    eventId: "event_roof_picnic",
    createdAt: "2026-11-01T18:00:00.000Z",
    confirmedAt: "2026-11-01T18:30:00.000Z",
  }),
  connection({
    id: "conn_jonah_hana",
    left: "user_jonah",
    right: "user_hana",
    requestedBy: "user_jonah",
    eventId: "event_roof_picnic",
    createdAt: "2026-09-14T18:00:00.000Z",
    confirmedAt: "2026-09-14T18:30:00.000Z",
  }),
  connection({
    id: "conn_maya_paul",
    left: "user_maya",
    right: "user_paul",
    requestedBy: "user_maya",
    eventId: "event_roof_picnic",
    createdAt: "2026-09-12T18:00:00.000Z",
    confirmedAt: "2026-09-12T18:30:00.000Z",
  }),
  connection({
    id: "conn_maya_mina",
    left: "user_maya",
    right: "user_mina",
    requestedBy: "user_maya",
    eventId: "event_roof_picnic",
    createdAt: "2026-09-13T19:00:00.000Z",
    confirmedAt: "2026-09-13T19:30:00.000Z",
  }),
  connection({
    id: "conn_maya_felix",
    left: "user_maya",
    right: "user_felix",
    requestedBy: "user_felix",
    eventId: "event_founders_breakfast",
    createdAt: "2026-10-09T15:00:00.000Z",
    confirmedAt: "2026-10-09T15:30:00.000Z",
  }),
  connection({
    id: "conn_maya_hugo",
    left: "user_maya",
    right: "user_hugo",
    requestedBy: "user_hugo",
    eventId: "event_studio_night",
    createdAt: "2026-12-01T12:00:00.000Z",
    confirmedAt: "2026-12-01T12:30:00.000Z",
  }),
  connection({
    id: "conn_maya_ada",
    left: "user_maya",
    right: "user_ada",
    requestedBy: "user_ada",
    eventId: "event_studio_night",
    createdAt: "2026-12-01T18:00:00.000Z",
    confirmedAt: "2026-12-01T18:30:00.000Z",
  }),
  connection({
    id: "conn_maya_declan",
    left: "user_maya",
    right: "user_declan",
    requestedBy: "user_maya",
    eventId: "event_founders_breakfast",
    createdAt: "2026-12-02T18:00:00.000Z",
    confirmedAt: "2026-12-02T18:30:00.000Z",
  }),
  connection({
    id: "conn_ben_reid",
    left: "user_ben",
    right: "user_reid",
    requestedBy: "user_ben",
    eventId: "event_river_walk",
    createdAt: "2026-11-17T18:00:00.000Z",
    confirmedAt: "2026-11-17T18:30:00.000Z",
  }),
  connection({
    id: "conn_ruth_felix",
    left: "user_ruth",
    right: "user_felix",
    requestedBy: "user_ruth",
    eventId: "event_founders_breakfast",
    createdAt: "2026-10-08T18:00:00.000Z",
    confirmedAt: "2026-10-08T18:30:00.000Z",
  }),
  connection({
    id: "conn_ruth_nora",
    left: "user_ruth",
    right: "user_nora",
    requestedBy: "user_nora",
    eventId: "event_studio_night",
    createdAt: "2026-12-03T18:00:00.000Z",
    confirmedAt: "2026-12-03T18:30:00.000Z",
  }),
  connection({
    id: "conn_lina_ines",
    left: "user_lina",
    right: "user_ines",
    requestedBy: "user_lina",
    eventId: "event_kitchen_table",
    createdAt: "2026-11-28T18:00:00.000Z",
    confirmedAt: "2026-11-28T18:30:00.000Z",
    leftPublic: false,
    rightPublic: false,
    leftClose: true,
  }),
  connection({
    id: "conn_lina_marco",
    left: "user_lina",
    right: "user_marco",
    requestedBy: "user_marco",
    eventId: "event_kitchen_table",
    createdAt: "2026-11-28T19:00:00.000Z",
    confirmedAt: "2026-11-28T19:30:00.000Z",
    leftPublic: false,
    rightPublic: false,
  }),
  connection({
    id: "conn_lina_yasmin",
    left: "user_lina",
    right: "user_yasmin",
    requestedBy: "user_lina",
    eventId: "event_kitchen_table",
    createdAt: "2026-11-29T15:00:00.000Z",
    confirmedAt: "2026-11-29T15:30:00.000Z",
    leftPublic: false,
    rightPublic: false,
  }),
  connection({
    id: "conn_sarah_ruth",
    left: "user_sarah",
    right: "user_ruth",
    requestedBy: "user_sarah",
    eventId: null,
    createdAt: "2026-12-04T18:00:00.000Z",
    confirmedAt: null,
    status: "pending",
  }),
  connection({
    id: "conn_owen_john",
    left: "user_owen",
    right: "user_john",
    requestedBy: "user_owen",
    eventId: null,
    createdAt: "2026-11-16T22:00:00.000Z",
    confirmedAt: null,
    status: "pending",
  }),
  connection({
    id: "conn_sarah_nina",
    left: "user_sarah",
    right: "user_nina",
    requestedBy: "user_sarah",
    eventId: null,
    createdAt: "2026-12-04T19:00:00.000Z",
    confirmedAt: null,
    status: "pending",
  }),
  connection({
    id: "conn_sarah_declan",
    left: "user_sarah",
    right: "user_declan",
    requestedBy: "user_sarah",
    eventId: null,
    createdAt: "2026-10-10T18:00:00.000Z",
    confirmedAt: null,
    status: "declined",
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
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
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
        row.user_a_public,
        row.user_b_public,
        row.user_a_close,
        row.user_b_close,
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
    if (!row.user_a_public || !row.user_b_public) continue;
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
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        row.id,
        row.user_a_id,
        row.user_b_id,
        row.requested_by,
        row.status,
        row.event_id,
        row.created_at,
        row.confirmed_at,
        row.user_a_public,
        row.user_b_public,
        row.user_a_close,
        row.user_b_close,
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
  eventId: string | null;
  createdAt: string;
  confirmedAt: string | null;
  status?: "pending" | "confirmed" | "declined";
  leftPublic?: boolean;
  rightPublic?: boolean;
  leftClose?: boolean;
  rightClose?: boolean;
}) {
  if (input.left === input.right) {
    throw new Error(`Connection ${input.id} pairs a person with themselves`);
  }
  const status = input.status ?? "confirmed";
  const [userAId, userBId] =
    input.left < input.right ? [input.left, input.right] : [input.right, input.left];
  const leftIsA = input.left < input.right;
  const leftPublic = input.leftPublic ?? status === "confirmed";
  const rightPublic = input.rightPublic ?? status === "confirmed";
  const leftClose = input.leftClose ?? false;
  const rightClose = input.rightClose ?? false;

  return {
    id: input.id,
    user_a_id: userAId,
    user_b_id: userBId,
    requested_by: input.requestedBy,
    status,
    event_id: input.eventId,
    created_at: input.createdAt,
    confirmed_at: status === "confirmed" ? input.confirmedAt : null,
    user_a_public: leftIsA ? leftPublic : rightPublic,
    user_b_public: leftIsA ? rightPublic : leftPublic,
    user_a_close: leftIsA ? leftClose : rightClose,
    user_b_close: leftIsA ? rightClose : leftClose,
  };
}
