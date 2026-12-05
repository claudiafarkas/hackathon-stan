# LinkUp

Personal connection graph for a live demo. Product rules, data model, and the build sections are in [CONTEXT.md](./CONTEXT.md). Sections 7–9 are the Vercel and Supabase demo, Google sign-in, and the iPhone home-screen app.

Each new chat should read that file and implement one section only.

## Run locally

```bash
npm install
```

Copy `.env.example` to `.env.local`. Set `DATABASE_URL` to the demo project's transaction pooler URL (port 6543) and `DEMO_MODE=true`. The database URL is a server variable. Do not prefix it with `NEXT_PUBLIC_`. Leave `LINKUP_ORIGIN` unset locally so a QR code uses the browser origin.

```bash
npm run seed
npm run dev
```

Open the URL Next prints. The app reads and writes the demo Supabase Postgres database named by `DATABASE_URL`. There is no `data/linkup.sqlite`. Accepting an `.ics` file and confirming a connection both go through that database. `npm run seed` creates the tables and the demo people when Sarah is missing. It does not wipe connections. Opening the app does not reseed.

## Reset before a rehearsal

```bash
npm run reset
```

The command refuses to run unless `DEMO_MODE=true`, so a demo reset cannot touch the real Supabase project. When it runs, it clears the demo database and writes the seed again. Sarah Chen is confirmed with Maya Patel and Leo Kim, and not with John Hale. John stays confirmed with Avery Brooks, Ben Alvarez, Camille Nguyen, Diego Morales, and Elena Rossi. Studio Night and River Walk are the only events. A connection created while judging, and an event accepted from `data/sample-luma.ics`, are removed.

Leave the dev server running, then refresh each browser. The session cookie stays put, so a window signed in as Sarah is still Sarah.

## Judging script

Use two browsers, or a normal window and a private window, on the same local URL. The sign-in cookie belongs to one browser, so one window can stay Sarah while the other is John.

1. Run `npm run reset` if an earlier pass connected Sarah and John or added an event. Sign the first window in as **Sarah Chen**.
2. Sarah's graph shows **Maya Patel** and **Leo Kim** on solid lines. John is not on the graph, and neither are Avery, Ben, Camille, Diego, or Elena. On her profile, point at **Studio Night** under Accepted events. Her QR code is on that profile. The link under the QR is her profile URL.
3. In the second window, sign in as **John Hale**. His graph shows Avery, Ben, Camille, Diego, and Elena as solid lines, because he is already confirmed with them. Studio Night is on his history. His QR code is on his profile.
4. In Sarah's window, choose **Scan a profile** and scan John's QR code. If the camera is unavailable, the scanner says to paste the profile link. Copy the link under John's QR, paste it into **Profile link**, and choose **Open profile**. That opens the same profile a scan would. Scanning or pasting does not connect them.
5. On John's profile, choose **Connect**. The connection is **Pending**, waiting for John Hale. Sarah's graph does not gain a line.
6. In John's window, refresh Home. His graph stays Avery through Elena. A pending request is not a line. On his profile, under the connection count, Sarah's request is waiting. The page says accepting saves **Studio Night** with this connection, because that is the one event they have both accepted. Choose **Accept**. The status becomes **Confirmed**, and Studio Night is stored on the connection in the demo database. The Table view also lists her, and her name opens the same request.
7. Refresh Sarah's home. John is now a solid line. Dotted off John, and labeled **Potential**: Avery Brooks, Ben Alvarez, Camille Nguyen, Diego Morales, and Elena Rossi. Avery is the most recent. Click **Avery Brooks**. The card says **Most recently connected**. Choose **View profile**. Avery's profile shows her name, email, LinkedIn, and **River Walk** under accepted events. Do not choose Connect. Go back home. Sarah's connections are unchanged: Maya, Leo, and John are solid, and the five are still dotted off John.
8. On Sarah's profile, choose **Add an event**. Upload `data/sample-luma.ics` and choose **Read file**. The preview is **Winter Salon**, with its start, end, location, and `https://lu.ma/winter-salon`. Choose **Accept**. That writes her acceptance to the database. Home lists Winter Salon with Studio Night. Maya, Leo, and John are still on the graph, and Avery through Elena are still dotted off John.

To run it again, `npm run reset`, then refresh both windows.

## Demo host

The phone URL is the owner's Vercel project `linkup-demo`, on HTTPS, not localhost. The database is the owner's demo Supabase project, not the real project from Section 8. Preview deployments use that same demo database. Both accounts have to be the owner's. This checkout is not signed into Vercel or Supabase, so those projects are not created yet and there is no public URL.

When `linkup-demo` exists, its server environment is:

| Variable | Value |
| --- | --- |
| `DEMO_MODE` | `true` |
| `DATABASE_URL` | Demo Supabase transaction pooler, port 6543. Server only. |
| `LINKUP_ORIGIN` | The project's `https://….vercel.app` origin. QR codes encode `{origin}/u/{userId}`. |

`npm run dev` uses the same `DATABASE_URL`. A phone on cellular data opens that public origin for Sarah's QR, the profile, and the camera scan. The paste-link path on the scanner still works when the camera is unavailable.
