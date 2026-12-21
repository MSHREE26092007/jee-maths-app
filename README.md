# ApexJEE Maths

Run `bun install --frozen-lockfile`, then `bun run dev` on port 3000. Use Node 22 or newer with Bun. Run `bun test`, `bun run typecheck` and `bun run build` before deployment. Start a production build with `bun run start`.

After building, run `python tests/live.py` with Python Playwright and Chromium installed to exercise the classroom. It uses an isolated database, separate browser sessions and an automatically selected test tab for screen capture.

## Vercel deployment

The production site uses the Vercel project apexjee-maths and a separate Neon PostgreSQL database. The deployment was made from source with the CLI. No GitHub integration is required. Keep DATABASE_URL or POSTGRES_URL in production environment settings. Never commit the value or include the private .data folder. The first request initializes the schema. Application updates take a row lock, so this design is suitable for small groups. Attachments are stored separately and Vercel uploads are limited to 4 MB.

The classroom uses shared database state for presence and signaling across function instances. Vercel streams reconnect after about 285 seconds and participants may need to turn media back on. A TURN server may still be required. The local browser test runners explicitly disable hosted storage.

## Accounts

For admin access set ADMIN_EMAIL and ADMIN_PASSWORD in .env.local before the first request. Use a unique email and strong password. Provisioning creates an administrator only if none exists. Subsequent changes to these variables do not rotate an existing password.

Students enrol at /enroll. To provision staff or parents, have them create accounts and verify their identities before changing access at /admin. For parents, provide the linked student's email. Changes sign the affected account out. Faculty publish lectures, materials, assignments, announcements and classes from /teacher/toolkit.

## Operating limits

- For local JSON storage without a database URL, use a single Next.js server with a persistent writable working directory. Keep .data private and back it up. It contains account records, sessions, activity and uploaded files. Do not use ephemeral storage or multiple replicas.
- The classroom is shared by signed-in accounts. Use only with trusted groups. The live classroom uses server-sent events with a polling fallback. Disable proxy buffering for /api/live. The board persists until cleared and the chat displays the last 100 messages. Only staff can clear the board or share a screen. Camera, microphone and faculty screen sharing require HTTPS or localhost and browser permission. Select Unmute and Camera on to start publishing. Screen sharing requests up to 30 fps and uses microphone audio only. Each browser sends its own WebRTC streams to each participant in the room, so use small classes. Media is not recorded. Reloading or reconnecting turns off capture.
- WebRTC signaling requires an unbuffered event stream. The polling fallback covers chat, hands and the board only. STUN_URL defaults to Google's public STUN server. Set it to an empty string for local networks. For restrictive networks configure a reachable coturn server with REST authentication. Put comma-separated relay URLs in TURN_URL and the matching shared secret in TURN_SECRET in .env.local. Restart the server. Only short-lived credentials go to signed-in clients. For tests on networks blocking direct UDP export these two variables in the test shell as well.
- The practice bank generates variations of twelve question templates across six chapters. Mocks use twelve numerical questions with +4 / −1 marking. Study days follow Indian Standard Time.
- Plan selections record interest only. There is no checkout or paid access enforcement.
- The library links to providers. Run `node scripts/scrape-library.mjs` to refresh catalogue metadata from the seed list. Inspect the changes before committing. Edition rights, lending and availability depend on the provider.
- Before public deployment, add abuse protection, upload scanning, retention controls and independent security review. The bundled JSON store targets small groups.
