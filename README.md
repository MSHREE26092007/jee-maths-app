# ApexJEE Maths

Run `bun install --frozen-lockfile`, then `bun run dev` on port 3000. Use Node 22 or newer with Bun. Run `bun test`, `bun run typecheck` and `bun run build` before deployment. Start a production build with `bun run start`.

After building, run `python tests/live.py` with Python Playwright and Chromium installed to exercise the classroom. It uses an isolated database, separate browser sessions and an automatically selected test tab for screen capture.

## Vercel deployment

The production site uses the Vercel project apexjee-maths and a separate Neon PostgreSQL database. The deployment was made from source with the CLI. No GitHub integration is required. Keep DATABASE_URL or POSTGRES_URL in production environment settings. Never commit the value or include the private .data folder. The first request initializes the schema. Application updates take a row lock, so this design is suitable for small groups. Attachments are stored separately and Vercel uploads are limited to 4 MB.

The classroom uses shared database state for presence and signaling across function instances. After about 285 seconds the server schedules a stream renewal. The same session can resume its peer once and replay missed events. Media continues during a scheduled renewal for up to 10 seconds. An unexpected disconnection stops media. Reload to rejoin if renewal times out. A TURN server may still be required. The local browser test runners explicitly disable hosted storage.

## Live launch check

Use a computer with a graphical desktop, Python 3.10+ and the four existing test accounts. The operator enters each password directly on the HTTPS login page in a separate temporary Chromium window. The check signs in to **production**, creates sessions, can prune expired sessions and attempts to sign out all four windows when finished. Use only with permission. Check the displayed domain before entering credentials. Do not send passwords or cookies through chat.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/launch.py
```

Use `python tests/launch.py --room /live/ROOM-ID` instead to include WebRTC. Substitute an existing empty test classroom path. Joining updates attendance and signaling. The test sends synthetic audio, video and a generated screen pattern over a direct connection and excludes TURN servers. It does not post chat, draw on the board, create rooms or change coursework. A restricted network can fail this direct-only test even if a configured relay would work.

Before relying on a live class, verify a call on separate devices using the actual student and faculty networks for at least six minutes. Confirm uninterrupted audio, camera video and native tab sharing through the first renewal. Only use a relay if its availability and cost are approved. The classroom is a peer-to-peer mesh. A two-person test does not establish capacity for a full class.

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

## AI classroom

Visit /classroom for the public interactive board or /classroom?mode=doubt for the question composer. Use the topic menu to switch lessons. In 2D, drag horizontally or use the range input and zoom controls. In 3D, drag to orbit and pinch or scroll to zoom. The 2D integral uses sampled shading with an analytic readout. Its 3D columns illustrate a midpoint approximation. The graph alongside an AI answer uses the model's supplied quadratic, linear or constant coefficients for supported differentiation and integration questions. All other topic diagrams are labelled as related examples. Without WebGL 2 the board keeps the SVG view. The torus has a projected illustration.

AI answers require an account and a server-side OPENAI_API_KEY in .env.local or the hosting environment. Restart after configuration. OPENAI_TUTOR_MODEL optionally overrides gpt-4.1-mini. Choose a Chat Completions model supporting images and strict JSON schema. Keep these settings off the client. To verify live, sign in, ask for the derivative of a quadratic, compare the labelled graph and slope with the solution, then attach a non-sensitive handwritten example and ask a follow-up. Automated tutor tests use an isolated provider fixture. Without a key, the app displays its offline state.

The browser compresses a selected image to JPEG, at most 1600 pixels on the longest edge. Files must be under 16 MB and the encoded image below 3 million characters. Camera capture uses the mobile file picker. Dictation and read-aloud depend on browser support, device permissions and HTTPS or localhost. Browser speech services may process audio remotely. Read-aloud is plain speech and may mispronounce mathematical notation.

The server sends the current question, optional photo and up to six recent textual turns to OpenAI with store disabled. Provider retention policies still apply. Earlier images are not resent. Reloading clears the conversation. The app stores quota timestamps on the existing user record, with 30 requests per rolling hour and a two-second cooldown per account. Before public use, configure provider spending limits and enrolment abuse protection, and review student privacy and consent requirements. AI output can contain errors.
