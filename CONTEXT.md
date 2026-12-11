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
- Scanning opens that person's LinkUp profile: name, email, a LinkedIn action labelled "View LinkedIn" when they have a URL, and their events grouped as Upcoming, Current, and Past. Declined events are hidden. The raw LinkedIn URL is not shown. Their own profile URL is a copy and share action, not a printed URL.
- One scan does not create a connection. Both people confirm. Until then there is no solid line.
- The graph belongs to the person, not to an event. Connections from event A are still there at event B. A new event is added to history. It does not replace the graph.
- A solid line is a confirmed connection.
- A dotted line is a potential. For each person Sarah is confirmed with, show up to five people that person has marked public, most recently confirmed first, excluding Sarah and anyone Sarah is already confirmed with. The demo case is John's five, who are seeded public. A brand-new confirmation is private on both sides until that person moves it to their public network.
- Clicking a person on the graph opens their profile. Looking does not connect them. After both confirm, that person is a solid line on Sarah's graph and leaves the dotted set.
- Pending and declined requests are not graph lines.
- Dotted people are computed. Do not store them as connections.
- If both people have accepted exactly one shared event when they confirm, store that event on the connection. If they share more than one, ask which event. If they share none, store no event.
- Accepting an event means Sarah chose to log it. It does not mean she met anyone there.
- Do not import Luma guest lists. Other registrants are not connections.
- Do not rank people, score them, or show popularity. Recency is the only order, and the label can say "most recently connected."
- Do not read a Gmail inbox, and do not turn Luma emails into connections. Google sign-in is written in Section 8 and is skipped. Do not build it.
- Do not add messaging, search, shortest-path lookup to a named person, or contact import. Section 11 adds Common Ground as a page of explainable opportunities from real connections and events. It is not a ranked feed.
- Do not invent an integration. If a Luma page cannot be parsed, show an error. The reliable demo input is the `.ics` file from the confirmation email.
- The LinkUp card in Section 12 is an Apple Wallet pass of the person's profile. The exchange is that pass's QR, scanned by LinkUp. Two Wallet passes cannot tap each other. Do not build or demo phone-to-phone NFC.
- Visual tone: personal, light, and quiet. Soft neutral background. Sparing blue, lavender, and teal. Rounded cards, subtle borders, generous space. No CRM dashboard, no gradients, no gamification.

## Stack

Sections 1–6 use this stack. Do not swap it before Section 7.

- Next.js (App Router) and TypeScript. Server code stays on the Node.js runtime.
- SQLite file at `data/linkup.sqlite`, accessed only from server code, through `better-sqlite3` in `lib/db.ts`.
- Tailwind for styling.
- Demo session: an httpOnly cookie `linkup_user` holding a seeded user id. The control is labelled "Demo view" and says which account you are using, for example "Viewing as Sarah Chen." It is not a way to open someone else's network.
- QR links use `LINKUP_ORIGIN` when it is set, otherwise the request origin.

Section 7 moves the app to the cloud. Vercel hosts Next.js. Supabase hosts Postgres. After that, local development uses the demo Supabase project too. The SQLite file is retired. Vercel does not keep `data/linkup.sqlite`.

Two Vercel projects share this repo. Each has its own Supabase project:

| Link | Vercel project | Supabase project | Sign-in |
| --- | --- | --- | --- |
| Demo | `linkup-demo` | Demo project, reseedable | Switcher for Sarah and John |
| Real | `linkup` | Real project, never reseeded | Deferred with Section 8. Do not build it now. |

The live app is the demo project. Set `DEMO_MODE=true` there. A reset of the demo project must not touch a real project. Preview deployments use the demo Supabase project.

Server queries use the Supabase Postgres transaction pooler (`DATABASE_URL`, port 6543) and stay in `lib/db.ts`. The browser never receives the database URL or the service role key. Tables match the data model in this file, in Postgres.

Section 8, Google sign-in, is skipped. Section 9, the phone, is done because the app already works on mobile. Sections 10 and 11 are already in the app. Section 12, the LinkUp card, is the next build. Do not build Section 8 or revisit Section 9 while doing that.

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
| `/common-ground` | Explainable opportunities from the people and events already in the database. Section 11. |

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
- Layout anchors are deterministic and stay put across refresh. Label dotted people so a judge can tell them from confirmed ones.

Do not show pending requests as lines. Section 11 adds a gentle float around these anchors, graph filters, and private shading. Do not add that in Section 5.

### Section 6 — Demo script

Write the judging script and a local reset. The public phone URL is Section 7.

Done when:

- `README.md` contains the demo script: start as Sarah, show Maya and Leo, add or point at Studio Night, scan John on a second session, both confirm, Avery through Elena appear dotted off John, click one and show their profile, then show that the tree is unchanged after another event is accepted.
- Seed reset is one command, so a rehearsal can return to Sarah not knowing John.
- The camera-failure path from Section 4 is still in that script.
- The `.ics` path and the confirm path use the database.

Do not deploy, add Google sign-in, or read a Gmail inbox in this section.

### Section 7 — Vercel and Supabase demo

Put the demo on the owner's Vercel account so a phone can open it over HTTPS. The database is the demo Supabase project. Localhost is not the judging URL, and the laptop is not the database.

Done when:

- The same tables exist in the demo Supabase Postgres project. `lib/db.ts` uses the `postgres` package against `DATABASE_URL` (Supabase transaction pooler, port 6543). Queries use `$1` parameters. `better-sqlite3` is gone.
- `npm run dev` reads that demo `DATABASE_URL`. There is no `data/linkup.sqlite` runtime.
- Seed runs from an explicit command. Opening the app does not reseed, and it does not wipe connections created during a rehearsal. The reset command refuses to run unless `DEMO_MODE=true`.
- The demo Vercel project has `DEMO_MODE=true`, `DATABASE_URL`, and `LINKUP_ORIGIN` set to its `https://…vercel.app` URL. QR codes use that origin. The database URL is a server env var only.
- A phone on cellular data can open Sarah's QR, the profile, and the camera scan on that URL. The paste-link path still works.
- The README names the Vercel project, the Supabase project, and the env vars. Both belong to the owner.

Do not add Google sign-in here. Do not point this project at the real Supabase project. Do not add a second database vendor.

### Section 8 — Real link and Google sign-in

Skipped. Do not implement this section. The demo link is the live app. Leave the notes below for a later pass.

When it is picked up again: add the second Vercel project and the second Supabase project, where a person signs in with Google and keeps their own graph.

Done when:

- The real Vercel project deploys from the same repo, with `DEMO_MODE` unset, `DATABASE_URL` for the real Supabase project, and `LINKUP_ORIGIN` set to that project's HTTPS URL.
- Google is enabled on the real Supabase project only. The app signs in with `@supabase/ssr` and `signInWithOAuth({ provider: 'google' })`. Google's authorized redirect URI is `https://<real-project-ref>.supabase.co/auth/v1/callback`. The real Vercel URL is on the Supabase auth redirect allow list, with an app callback at `/auth/callback`.
- The Google consent screen requests `openid email profile` only.
- The first sign-in creates a `users` row whose id is the Supabase auth user id, with the Google account's name and email. LinkedIn stays empty until they set it. Signing in again returns the same row and the same QR.
- The real project reads the Supabase Auth session. It does not accept a raw `linkup_user` id. The service role key stays on the server.
- The Sarah and John switcher is absent on the real project. Seed users exist only in the demo Supabase project.
- The demo link still opens Sarah and John with the switcher.
- The README lists both public URLs and both Supabase projects. Vercel env for the real project is `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `LINKUP_ORIGIN`. The demo project also has `DEMO_MODE=true`.

Do not request Gmail scopes. Do not read inbox mail. Do not copy the demo graph into a real account. Do not add Auth.js beside Supabase Auth.

### Section 9 — Phone

Done. The app already works on a phone browser: profile, QR, graph, events, and scan, with the paste-link path when the camera is unavailable. Do not add a home-screen install, a web manifest, or a native wrapper unless a later request asks for one.

### Section 10 — Welcome screen

Add a first-open welcome that explains why LinkUp exists. It is the screen someone sees before the graph, including while the app is still loading. Build it after the demo link works, so the judging script can skip it.

Done when:

- The first visit shows the welcome before the home graph. A control continues into the app and remembers that choice on this browser. Later visits go straight to the graph.
- The demo script from Section 6 can open the app with the welcome already passed, so a rehearsal is not blocked by it. A link on the real and demo sites can open the welcome again.
- The copy below is the source. Present it as a few short passes, in this order: the problem, propinquity, Aristotle, the core principle. Keep the wording. Do not turn it into tips, scores, or a feature tour.
- On the Aristotle pass, show a small original black-and-white outline drawing of Aristotle. A short line beside him says: "Friendship grows by sharing a life, not by collecting people." Draw it as simple line art on a transparent or white ground. Do not use a color portrait, a photo, or a copied engraving.
- The screen uses the same light, quiet visual tone as the rest of LinkUp. It stays readable on a phone. Section 9 is already done.

Source copy:

The problem. Networking is often treated as a transactional activity. People exchange contact information, collect connections, and leave events with a list of people they may never interact with again. At the same time, people often have access to networks they do not fully understand. They may know someone who could introduce them to someone else, share a community with someone they want to meet, or repeatedly encounter the same people without realizing the opportunity to build familiarity. LinkUp aims to bridge the gap between meeting someone, understanding the network around you, and creating opportunities for future interactions.

Propinquity. Propinquity refers to the role of proximity and repeated exposure in the development of interpersonal relationships. Being in shared environments, encountering people repeatedly, and having opportunities for interaction can contribute to familiarity and relationships forming. LinkUp builds on this idea by making shared environments and opportunities for repeated encounters more visible. Rather than encouraging people to collect contacts or message people, LinkUp can surface people you repeatedly encounter through shared events or communities, events where people in your network are participating, shared environments that create opportunities to reconnect, and connections who can help introduce you to people outside your immediate network. LinkUp cannot manufacture relationships or guarantee that familiarity will become friendship. It can make opportunities for interaction more visible.

Aristotle. In Nicomachean Ethics, Books VIII and IX, Aristotle explores friendship (philia) and its role in a flourishing life. He distinguishes friendships based on utility, pleasure, and goodness or virtue. While friendships based on usefulness or pleasure can be meaningful, he considers friendship between good people, who wish each other well for the other's sake, to be friendship in its fullest form. He also emphasizes shared activity and spending time together. Friendship is not simply a feeling or an intention. It develops and is sustained through participation in life together. LinkUp should not manufacture friendship, reduce relationships to metrics, or treat people as networking assets. It can make the opportunities for shared experiences, repeated interaction, and meaningful encounters more visible. The product can help people discover who is already part of their social world, who they could reach through their existing relationships, which communities and activities they share with others, and where opportunities for continued interaction might exist.

Core principle. Relationships should be captured as a byproduct of people interacting, not as a burden of manually maintaining a social database. LinkUp should help people use existing relationships to reach others while making opportunities for recurring encounters more visible.

Do not add this screen in Sections 1–9.

### Section 11 — Profile, graph, and visibility

Adjust the profile and graph that Sections 3–5 already built. Keep Scan a profile prominent in the header.

Done when:

- The signed-in profile shows two compact stats, not a sentence: a connection count and a reachable count. After Sarah confirms John, hers read 3 connections and 5 reachable. Connections count people she has confirmed with, private and public. Reachable counts the dotted people on her unfiltered graph.
- Her QR is slightly smaller than it is now and is labelled "My LinkUp QR." Someone else's QR is labelled with their name, for example "John Hale's LinkUp QR."
- The profile URL is a copy action and a share action. The raw URL is not printed on the profile or the graph card.
- LinkedIn, when present, is a link labelled "View LinkedIn." The full URL is not shown. When it is absent, the row is hidden.
- Accepted events are split into Upcoming, Current, and Past. Upcoming means now is before `starts_at`. Current means now is from `starts_at` through `ends_at`, or after `starts_at` when `ends_at` is empty. Past means `ends_at` is set and now is after it. Studio Night and River Walk are both past on 5 Dec 2026. Do not move their dates to fill a column.
- Viewing another person adds a Shared events section, separate from those three groups. It lists events you have both accepted. Studio Night is the shared event for Sarah and John.
- Viewing another person also lists mutual connections: people both of you have confirmed with and both have marked public. Looking at that list does not create a connection.
- A new confirmed connection is private on each person's side. On the owner's graph, a private line and node are shaded so they are visibly different from a public one. A control on that connection moves it to the public network, and another marks it a close friend. Close friend does not make someone public.
- Other people see only the connections you have marked public. They do not see your private lines, those people on your profile, or those people as mutuals. Dotted potentials use the other person's public connections only. Seed Maya, Leo, and John's five as public on both sides, so the existing demo tree still appears. Sarah and John start private to each other when they confirm during the demo.
- The graph can be filtered without changing the stored graph. Degree is 1st or 2nd, default 2nd. People is Everyone or Close friends, default Everyone. Scope is All or In this event, default All. In this event shows confirmed connections whose stored event is the one the viewer selects. Clearing the filters restores the same anchors.
- Nodes float gently in three dimensions around those fixed anchors. A refresh does not rearrange who is connected to whom. If the viewer prefers reduced motion, the nodes stay still.
- The header keeps Scan a profile as a primary action. A smaller nav item, Common Ground, opens `/common-ground`.
- Common Ground lists two kinds of rows from the database, each with a plain reason. An event a confirmed connection has accepted and you have not, reasoned by that person's name. A reachable person, reasoned "via John" or whoever the link is. No scores, no popularity order, no invented events. An empty list says there is nothing to show yet.

Do not add this pass in Sections 1–10.

### Section 12 — LinkUp card

Give each person a digital card they can keep in Apple Wallet and pull out at an event instead of opening LinkedIn. Build it after Section 11.

The card holds the profile they already have: name, photo, email, the best way to contact them, industry, and title. Its QR is the same stable profile link the app already uses. After two people confirm, the card's back lists that meeting the way a bank card lists activity, and the open LinkUp graph shows the new line without a manual reload.

Done when:

- A profile can store a photo, a phone number, and a preferred contact of email, phone, or LinkedIn. Industry and title stay the fields already on the user. The pass shows those values. An empty optional field is left off the pass.
- The signed-in person can add their card to Apple Wallet from their profile. The demo accounts can do this too. Sign-up does not wait on Google. The button stays available after the first add.
- The pass is a signed `.pkpass`. The QR on it encodes `{origin}/u/{userId}` and nothing else. Scanning it with the existing LinkUp scanner opens that profile. It does not confirm a connection by itself.
- Both people still confirm, by the Section 4 rules. The new connection still starts private on each side, per Section 11.
- When they confirm, each open graph updates on its own. A refresh of the page is not required.
- The back of each pass lists the newest confirmed meetings, up to five, newest first. A line names the person and the shared event when there is one, for example "John Hale · Studio Night." There is no amount, score, or count styled like a balance. Updating a pass goes through the PassKit web service.
- The README says this needs an Apple Developer pass type certificate and the matching env vars. If those are missing, the profile explains that the card cannot be added yet. Do not offer a fake Add to Wallet button.

Do not use NFC, NameDrop, or phone-to-phone beaming. Apple Wallet does not let a third-party pass tap another phone. Do not add Google Wallet in this section.

## Demo beat

1. Sarah is signed in. Her tree already has Maya and Leo. Studio Night is on her history. Her QR is on screen.
2. John is signed in on a second session and has accepted Studio Night. He is not on Sarah's graph.
3. Sarah scans John. Both confirm. A solid line appears. Avery, Ben, Camille, Diego, and Elena appear dotted off John.
4. She clicks Avery and sees Avery's profile, including event history.
5. The next event she accepts lengthens her history and leaves the tree in place.
