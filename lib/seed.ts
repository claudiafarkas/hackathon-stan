import type Database from "better-sqlite3";

export function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      linkedin_url TEXT,
      industry TEXT,
      title TEXT,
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
  ensureProfileFields(db);
}

export function seed(db: Database.Database) {
  const existing = db
    .prepare("SELECT 1 AS ok FROM users WHERE id = ?")
    .get("user_sarah");
  if (existing) return;

  const insertUsers = db.prepare(`
    INSERT INTO users (id, name, email, linkedin_url, industry, title, created_at)
    VALUES (@id, @name, @email, @linkedin_url, @industry, @title, @created_at)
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

/** Wipe rehearsal rows and write the demo seed again. Sarah is not connected to John. */
export function resetToSeed(db: Database.Database) {
  migrate(db);
  const reset = db.transaction(() => {
    db.exec(`
      DELETE FROM connections;
      DELETE FROM participations;
      DELETE FROM events;
      DELETE FROM users;
    `);
    seed(db);
  });
  reset();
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

export function ensureProfileFields(db: Database.Database) {
  const columns = db.prepare(`PRAGMA table_info(users)`).all() as { name: string }[];
  const names = new Set(columns.map((column) => column.name));
  if (!names.has("industry")) db.exec(`ALTER TABLE users ADD COLUMN industry TEXT`);
  if (!names.has("title")) db.exec(`ALTER TABLE users ADD COLUMN title TEXT`);

  const update = db.prepare(
    `UPDATE users
     SET industry = @industry, title = @title
     WHERE id = @id AND industry IS NULL AND title IS NULL`,
  );
  const write = db.transaction(() => {
    for (const user of USERS) update.run(user);
  });
  write();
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
