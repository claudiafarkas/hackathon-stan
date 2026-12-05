# LinkUp — agent context

Read this file before writing code. It is the product and the build contract.

LinkUp helps someone use the people they already know to reach people they do not. The MVP has to run live in front of judges. The home screen is a personal connection graph on the left and the signed-in person's profile on the right: QR code, name, email, LinkedIn, and event history.

Work one section at a time. A new chat should implement exactly one section.

## How to start a section chat

Paste this, with the section number filled in:

```
Read CONTEXT.md in the project root and follow it.
Implement only Section N.
Do not implement later sections.
Keep the app runnable.
If something this section depends on is missing, stop and say so. Do not invent a second version of it.
```

## Product rules

- The QR code identifies the person. It stays the same when they accept events. It encodes only their profile URL: `{origin}/u/{userId}`.
- Scanning opens that person's LinkUp profile: name, email, LinkedIn, and every event they have accepted. Declined events are hidden. Each new acceptance shows up on the next scan.
- One scan does not create a connection. Both people confirm. Until then there is no solid line.
- The graph belongs to the person, not to an event. Connections from event A are still there at event B. A new event is added to history. It does not replace the graph.
- A solid line is a confirmed connection.
- A dotted line is a potential. For each person Sarah is confirmed with, show up to five people that person most recently confirmed with, excluding Sarah and anyone Sarah is already confirmed with. Order by that confirmation time, newest first. The demo case is John's five.
- Clicking a person on the graph opens their profile. Looking does not connect them. After both confirm, that person is a solid line on Sarah's graph and leaves the dotted set.
- Pending and declined requests are not graph lines.
- Dotted people are computed. Do not store them as connections.
- If both people have accepted exactly one shared event when they confirm, store that event on the connection. If they share more than one, ask which event. If they share none, store no event.
- Accepting an event means Sarah chose to log it. It does not mean she met anyone there.
- Do not import Luma guest lists. Other registrants are not connections.
- Do not rank people, score them, or show popularity. Recency is the only order, and the label can say "most recently connected."
- Do not add Gmail, messaging, search, shortest-path lookup, contact import, or a recommendation feed. Those are later.
- Do not invent an integration. If a Luma page cannot be parsed, show an error. The reliable demo input is the `.ics` file from the confirmation email.
- Visual tone: personal, light, and quiet. Soft neutral background. Sparing blue, lavender, and teal. Rounded cards, subtle borders, generous space. No CRM dashboard, no gradients, no gamification.

## Stack

These choices are already made. Do not swap them.

- Next.js (App Router) and TypeScript.
- SQLite file at `data/linkup.sqlite`, accessed only from server code.
- Tailwind for styling.
- Demo session: an httpOnly cookie `linkup_user` holding a seeded user id. A switcher can sign in as a seeded person. No passwords, no third-party auth.
- Run as one Node server so the SQLite file persists. Do not deploy this as serverless with a local database file.
- QR links must use the public origin the phones can reach, from `LINKUP_ORIGIN` when set, otherwise the request origin. Never hardcode `localhost` into a QR code when `LINKUP_ORIGIN` is set.

## Data model

Store ids as text. Store times as ISO-8601 UTC strings. Order the two user ids so `user_a_id < user_b_id` and the pair is unique.

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  linkedin_url TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE events (
  id TEXT PRIMARY KEY,
  luma_url TEXT,
  name TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  location TEXT,
  source TEXT NOT NULL CHECK (source IN ('ics', 'luma_url')),
  created_at TEXT NOT NULL
);

CREATE TABLE participations (
  user_id TEXT NOT NULL REFERENCES users(id),
  event_id TEXT NOT NULL REFERENCES events(id),
  status TEXT NOT NULL CHECK (status IN ('accepted', 'declined')),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, event_id)
);

CREATE TABLE connections (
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

CREATE UNIQUE INDEX connections_pair ON connections (user_a_id, user_b_id);
```

A profile history query is accepted participations only, newest `starts_at` first.

A graph query for viewer V:

- Solid: every user with a `confirmed` connection to V.
- Dotted, per solid neighbor N: N's `confirmed` connections, excluding V and excluding V's confirmed connections, sorted by `confirmed_at` descending, limited to 5. Draw those dots from N, not from V.

## Seed people

Use these ids so later sections can rely on them.

| Id | Role |
| --- | --- |
| `user_sarah` | Demo person. Starts connected to Maya and Leo. Not connected to John. |
| `user_john` | The person Sarah meets live. Confirmed with exactly five others. |
| `user_maya` | Sarah's existing solid connection. No further connections. |
| `user_leo` | Sarah's existing solid connection. No further connections. |
| `user_avery` `user_ben` `user_camille` `user_diego` `user_elena` | John's five, with confirmation times newest to oldest in that order. Not connected to Sarah. |

Events:

- `event_studio_night` — accepted by Sarah, John, Maya, and Leo. This is the shared event for the live scan.
- `event_river_walk` — accepted by John and his five only. Proves the graph does not reset when the event changes, and gives John's dots a second event on their histories.

Give every user a name, an email, and a LinkedIn URL. Sarah and John need recognizable names.

## App routes

| Route | Purpose |
| --- | --- |
| `/` | Home. Graph on the left. Signed-in profile, QR, and event history on the right. On a narrow screen, profile first, then graph. |
| `/u/[id]` | Profile opened by a QR code or a graph click. |
| `/events/new` | Add an event from an `.ics` file or a Luma URL, then accept or decline. |

Keep shared database access in `lib/db.ts`. Keep graph derivation in `lib/graph.ts`. Keep `.ics` parsing in `lib/ics.ts`. Keep Luma page reading in `lib/luma.ts`.

## Sections

Implement in order. Each section ends with the app still running and earlier behavior intact.

### Section 1 — Foundation

Build the app shell, database, seed, session switcher, and empty home layout.

Done when:

- `npm run dev` serves the home screen.
- The SQLite file matches the schema above and the seed people and events exist.
- The switcher signs in as Sarah or John, and the cookie survives a refresh.
- Home shows two regions: graph and profile. Both can be empty placeholders named for the signed-in person.
- Design tokens match the visual tone above.

Do not parse `.ics` files, draw a graph, or generate QR codes.

### Section 2 — Event import

Let the signed-in user add a Luma confirmation and log it on their history.

Done when:

- On `/events/new`, uploading an `.ics` file shows the event name, start, end, location, and URL from the file, then asks accept or decline.
- Pasting a public Luma event URL reads the same fields from the page's Event JSON-LD. If they are missing, show an error and save nothing.
- Accept creates the event if needed and an accepted participation. Decline stores declined and hides it from history.
- Accepting the same event twice updates the existing participation. It does not duplicate it.
- The home profile lists accepted events after this works.
- A sample `.ics` lives at `data/sample-luma.ics` for the demo.

Do not call Gmail. Do not call the Luma host API. Do not read guest lists.

### Section 3 — Profile and QR

Make the stable identity and the profile a scan will open.

Done when:

- The home panel shows the signed-in user's name, email, LinkedIn, accepted event history, and a QR code of `{origin}/u/{id}`.
- `/u/[id]` shows the same fields for that person, including history.
- Accepting another event in Section 2's flow changes that profile without changing the QR code.
- The page works signed out, so a phone that only scanned can still see the profile.

Do not implement the camera. Do not create a connection from this page yet, beyond a placeholder control marked as waiting on Section 4.

### Section 4 — Connect

Turn a scan into a confirmed relationship when both people agree.

Done when:

- The signed-in user can scan a QR code with the camera, and can also paste or open a profile link if the camera fails.
- From `/u/[id]`, Connect creates one pending connection for the ordered pair. A second request does not create a duplicate.
- The other person sees the pending request and can accept or decline.
- Accept makes it confirmed and sets `confirmed_at`. The shared-event rule above sets `event_id`.
- Decline stores declined. A later Connect from either person can ask again.
- Confirmed, pending, and declined states are visible on the profile. Nothing is drawn on the graph yet except what Section 5 already draws from `confirmed` rows.
- Sarah and John can complete this through the user switcher on one machine.

Do not draw dotted potentials. Do not auto-confirm on scan.

### Section 5 — Graph

Draw the personal graph from confirmed connections.

Done when:

- Sarah's home graph shows Maya and Leo as solid lines before she meets John.
- After Sarah and John are confirmed, John's five appear as dotted lines off John, Avery first.
- Those five do not appear before John is confirmed.
- Clicking any node opens `/u/[id]` for that person. Sarah's connections do not change.
- Switching events, or accepting `event_river_walk` as Sarah, does not remove Maya, Leo, or John.
- Signing in as John shows his five as solid lines, because he is confirmed with them.
- Layout is deterministic and stays still across refresh. Label dotted people so a judge can tell them from confirmed ones.

Do not add a physics simulation that rearranges the demo. Do not show pending requests as lines.

### Section 6 — Live demo

Make the judging script reliable on a phone.

Done when:

- `README.md` contains the demo script: start as Sarah, show Maya and Leo, add or point at Studio Night, scan John on a second session, both confirm, Avery through Elena appear dotted off John, click one and show their profile, then show that the tree is unchanged after another event is accepted.
- `LINKUP_ORIGIN` is documented. QR codes use it.
- A second browser or phone can open a QR code from the demo machine.
- Camera failure still has the paste-link path from Section 4.
- Seed reset is one command, so a rehearsal can return to Sarah not knowing John.
- No section is simulated. The `.ics` path and the confirm path use the real database.

Do not add Gmail or a new product feature in this section.

## Demo beat

1. Sarah is signed in. Her tree already has Maya and Leo. Studio Night is on her history. Her QR is on screen.
2. John is signed in on a second session and has accepted Studio Night. He is not on Sarah's graph.
3. Sarah scans John. Both confirm. A solid line appears. Avery, Ben, Camille, Diego, and Elena appear dotted off John.
4. She clicks Avery and sees Avery's profile, including event history.
5. The next event she accepts lengthens her history and leaves the tree in place.
