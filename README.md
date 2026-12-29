# ApexJEE Maths

Run `bun install --frozen-lockfile`, then `bun run dev` on port 3000. Use Node 22 or newer with Bun. Run `bun run prepare:tutor` before the first test run. Run `bun test`, `bun run typecheck` and `bun run build` before deployment. Start a production build with `bun run start`.

After building, run `python tests/live.py` with Python Playwright and Chromium installed to exercise the classroom. It uses an isolated database, separate browser sessions and an automatically selected test tab for screen capture.

## Chapter-wise previous-year practice

Open [/pyq](https://apexjee-maths.vercel.app/pyq) as a guest or a signed-in learner. Use /pyq?exam=Main, /pyq?exam=Advanced or /pyq?q=mp9u5cn0 for a specific question. Questions are grouped by chapter. The browser fetches the index and the selected chapter, with diagrams served locally. Bookmarks and the most recent practice result stay in browser storage under a per-account or guest key. Practice in this public collection has no effect on competitive standings.

The 2013–2026 snapshot contains 5,331 Main and 508 Advanced questions in 33 chapters, including historical topics. Of 215 indexed papers, 185 Main papers and all 28 Advanced papers reach the expected maths question count. Two Main 2022 shifts remain incomplete. The 30 June morning paper has 29 of 30 questions and the 30 July evening paper has 22 of 30. Counts do not certify official coverage or correctness. See the [paper breakdown](public/past-papers/coverage.csv) and [source credits](public/past-papers/sources.txt). The third-party datasets have separate provenance. Check redistribution terms before commercial use.

The archive includes 92 redrawn diagrams. Of 5,839 items, 5,619 final answers match a second reference, 68 have a separate calculation check and 114 have an original worked answer. These are distinct categories. The remaining 38 items include 30 previously disputed questions and eight more flagged in the review. Each has a reason and a worked explanation. Use Progress → Review only to find them.

The [question review](public/past-papers/review.csv) lists all 390 previously unmatched answers and 30 previous disputes. The NTA shift keys corroborate 19 numerical values in the two incomplete 2022 papers, using a multiset comparison. One June numerical prompt and eight July multiple-choice prompts are still missing. An answer alone cannot identify a question.

Run `node scripts/check-pyq.mjs` to parse every worked step and compare supported standalone numeric equalities. On this snapshot the routine finds 2,454 agreeing pairs in 1,371 questions. It skips symbolic identities, unsupported expressions and semantic inferences. Key matching and arithmetic agreement cannot establish the correctness of all derivations.

The metadata in public/past-papers/index.json indexes each question by stable source ID, chapter index, paper index, response type, offset into the numbered chapter file and topic. Each chapter contains the question, options, ordered solution blocks and accepted answers. Numeric keys use a list or an inclusive range. Missing keys are unscored. Plain text and TeX are rendered without importing upstream HTML. Diagrams reference local WebP files. Run bun test tests/pyq.test.js for cross-file, answer and formula validation. These checks cannot establish that a derivation is mathematically valid.

### Public question bank on Supabase

Only the public /pyq archive goes to Supabase. Keep DATABASE_URL and POSTGRES_URL pointed at Neon. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY on the Next.js server. No service role key is needed. The API reads ordered chapters and the index with a publishable key, without forwarding student cookies, tokens or search terms. Diagrams and reports remain static. The site uses the bundled JSON when the settings are absent, a request fails or the result differs from the archive at build time.

For a new database, apply the migration in supabase/migrations, then run `node scripts/seed-question-bank.mjs | psql -X -v ON_ERROR_STOP=1 "$SUPABASE_DB_URL"` with a privileged connection to the empty Supabase bank. This one-time seed only inserts public data and aborts on conflicts. Keep that connection out of the app. For content updates, update both the bundled archive and Supabase together, then rebuild. Verify that /api/question-bank/index and /api/question-bank/0 return HTTP 200 and an X-ApexJEE-Source header of supabase. A 204 tells the browser to use the bundled files.

## Learning centre

Student scans run on the device. Review the photo, rotate and rescan if needed, then correct the text before accepting it. Poor handwriting, fractions and superscripts can still be misread.

Sign in at /learn. Dashboards link to the same role-specific workspace.

- Students can select Class 11 or Class 12 under Syllabus. The 31 topic groups have recall cards, worked applications and two parameterised exercise families per group. Regenerating practice varies the questions and numbers, and variants can repeat. The original practice bank remains available. Exams links to the chapter bank and a separate eight-question timed sampler. Main and Advanced are 60-minute maths practice formats using simplified +4/−1/0 scoring. Saving, changing questions or confirming submission records the current answer. The server measures elapsed time between navigations, including idle time. Exam time continues while the page is closed.
- Weekly challenges reset on Monday in India. Rankings show aliases for opted-in entries only. Weekly rank and percentile use actual opted-in entries. Ties share rank and percentile. These figures apply only to the weekly group. Duel codes are single-use, expire after ten minutes and start a common five-minute paper after a five-second countdown.
- Faculty create batches and publish homework or schedule classes. Import the first worksheet of an Excel .xlsx file with columns Name and Email. Preview up to 100 student rows. Faculty can add only students assigned to them by the owner. Only the owner can invite new learners, who must verify the matching email and create their own password within seven days. Share the link only with its intended recipient. Removing a learner affects future work. For existing classes use the class roster. Paper maker opens the browser print dialog for PDF export with an optional key. Insights estimates stored account data and class media and counts recent tutor requests. Refer to the provider dashboards for actual resource usage.
- Linked parents have eight calendar weeks of printable reports. Attendance rolls breakout time into its main session. Study time is distinct from connected time.
- The tutor supports progressive reveals, similar chapter practice, optional saved history (20 most recent saved questions and solutions per student), and English, Hindi and Hinglish explanations. Translations can contain mistakes. Students should correct OCR text before submitting working, particularly handwriting and powers. Checking is limited to supported arithmetic, polynomial equation transformations and substitution of explicit numerical roots. A matching line does not certify an entire proof.
- In a live lesson the teacher can divide admitted learners into private breakout classrooms, visit groups and bring the class back. Recording and breakouts are separate. Anonymous doubts hide the author from peers, while teachers see the name. Automatic notes use the published summary, relevant formulas, recording chapters, closed quizzes and answered shared questions. They do not transcribe audio. In Recap, seek before saving a chapter or asking a timestamped question. Low data reduces outgoing resolution and disables remote camera subscriptions in LiveKit while keeping screen sharing.
- Installation, push and offline sync need HTTPS or localhost. The service worker caches public study material. Students can opt into a separate device-local notebook. Anyone with the device can read these notes offline. Clear offline copies before sharing the device. Background Sync is browser-dependent. Reconnect and use Sync now if needed. Optional push alerts use browser subscriptions and a server-generated VAPID key pair persisted in the app database. Use Send test alert to check delivery on an enrolled device. Push service acceptance and device receipt are displayed separately. No push provider account is required. Back up the database securely.

Run bun test and python -m unittest discover -s tests, then bun run build. With Python Playwright, Firefox and SymPy installed, python tests/learn.py runs the portal and offline-browser checks with temporary local accounts. It uses loopback port 3291 for the maths worker. python tests/studio.py exercises classroom media separately.


## Teaching a live class

Open **Live classes → Schedule a class** with a teacher or administrator account. Choose an IST start, duration and specific student accounts. A class with an empty roster stays private to the creator. A one-to-one class accepts one learner. Previously created rooms without an owner are managed by an administrator and start with no roster. The shared standalone whiteboard at `/whiteboard` is separate from these rooms.

- Students see their invitations in Live classes and Notifications. Calendar reminder downloads an iCalendar event with a ten-minute alarm. The alarm depends on importing the file into a calendar that honors alarms. The scheduled time is advisory. A teacher starts each session explicitly.
- Check the camera and mic in the private lobby. Enter with both devices off. The People panel handles the waiting room, invitations to speak, drawing permissions, muting, removal, locking and attendance export. An invitation never opens a device. Students unmute themselves. Locking blocks new arrivals. Removing a student blocks rejoining until the teacher permits it. Unenrollment also revokes replay access.
- Attendance is connected time after admission, measured by the server. It reflects presence, not attention. A successful heartbeat every ten seconds extends a 35-second lease. A clean departure credits the last interval. Unexpected exits are counted only through the last observed heartbeat. A replacement tab cannot double-count a visit. The teacher can download CSV in People and after class. Parents see linked-student totals on their dashboard.
- Use the drawing selector to place equations, graphs, surfaces, shapes and an imported image or PDF page. PDFs are rasterized in the browser one selected page at a time. The class can download the annotated pages as a PDF. Use Quiz for timed MCQs and Doubts for private or shared photo questions. Ending class closes entry and adds incorrect quiz responses to revision. Recap contains the published summary and replays.
- Select Record and confirm consent before recording teaching material. The client composites only teacher strokes, the teacher camera, the shared screen if active, and teacher microphone. Anything visible on the shared screen can be captured. Share a teaching window and obtain any required permissions. Avoid displaying private questions or participants. Students see a recording indicator. Recording requires a supported browser, HTTPS or localhost, a foreground tab and a stable connection. When Web Audio mixing is unavailable, the active mic is captured directly and changing it stops the recording. Without an active mic in this mode, the recording is silent.
- Stop recording and wait for it to appear in Recap before leaving or ending class. The teacher can delete a replay or remove an interrupted upload after one minute. Recordings use browser-native WebM or MP4, are stored in private chunks of at most 1 MB in the existing file store and have a 1 GB limit per capture. Replays remain available until deleted. Budget for database storage, backups and bandwidth. Deletion cannot revoke a downloaded copy. Use a compatible browser for playback.
- Small rooms use WebRTC directly. To route camera, microphone and screen tracks through an SFU, configure all three server variables `LIVEKIT_URL` (wss), `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`. This is optional. Configure the LiveKit service and its network relays separately. The server issues short-lived room grants and updates participant permissions. LiveKit transports media only. Profiles, attendance, polls, whiteboard, messages and replay storage remain in the app database. Load test the database, signaling and media service together before scaling. In direct mode mute enforcement depends on the app clients.
- Run `python -m playwright install firefox` and `python tests/studio.py` after a production build for an isolated simulated-device session with admission, media, a recorded screen, replay authorization, attendance, board export/import, polls, doubts and exam grading. If ffprobe is installed the test checks both recorded stream types. External services and real devices require separate checks.

## Study and reporting

The existing numerical mock is joined by timed Main and Advanced maths practice sets and a curated subset of JEE Advanced Paper 1 questions from 2022–25. The archive links to the original papers. Generated practice sets use simplified marking and are not official exam replicas. The server grades only saved answers once a timer expires. Reopening an overdue paper finishes grading. Accuracy calculations use practice, timed and mixed mocks and completed live quizzes recorded since this feature was added. A suggested daily plan uses chapter accuracy and revision due dates. Student coaching uses the local practice bank and indexed lessons. Gemini is limited to configured private adult testing.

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

Use `python tests/launch.py --room /live/ROOM-ID` instead to include WebRTC. Use a dedicated direct-mode test classroom owned by the test teacher with only the test student enrolled. The check starts the class, handles admission, grants microphone permission and updates attendance and signaling. The test sends synthetic audio, video and a generated screen pattern over a direct connection and excludes TURN servers. It does not post chat, draw on the board, create rooms or change coursework. A restricted network can fail this direct-only test even if a configured relay would work.

Before relying on a live class, verify a call on separate devices using the actual student and faculty networks for at least six minutes. Confirm uninterrupted audio, camera video and native tab sharing through the first renewal. Only use a relay if its availability and cost are approved. Default media transport is a peer-to-peer mesh. A two-person test does not establish capacity for a full class.

## Accounts

The sole owner manages access at /admin. In a new installation, set ADMIN_EMAIL and a unique random ADMIN_PASSWORD before the first database mutation to provision the first owner. Existing installations preserve their admin. In production, use /recover with the owner email to set the initial password. Changing environment variables does not rotate an existing password.

On Vercel and Postgres, configure server-only AGENTMAIL_API_KEY and AGENTMAIL_INBOX_ID, or RESEND_API_KEY and ACCOUNT_EMAIL_FROM for a verified Resend sender. Redeploy after changing variables. /enroll and /invitation verify the email before creating an account. /recover verifies existing users and revokes prior sessions and push registrations. Codes expire after ten minutes, allow five attempts, and are single use. The sender limits requests to one per minute and five per hour per address. The recovery response does not identify registered addresses. Local file storage is for disposable test accounts. Set APEX_VERIFY_EMAIL=1 to enable the same checks locally. Run python tests/account_email.py against a production build for a simulated inbox test.

Students enrol at /enroll. To provision staff or parents, have them create accounts and verify their identities before changing access at /admin. For parents, provide the linked student's email. Changes sign the affected account out. Faculty publish lectures, materials, assignments, announcements and classes from /teacher/toolkit. After granting a teacher role, select assigned students on that teacher’s card and save. This signs the teacher out. Existing batches and past classes do not grant access. Revoking a student hides affected class history from that teacher, including group recordings. Use a new class for the remaining roster. The standalone whiteboard is personal. Shared teaching boards remain available in scheduled classes.

For an AgentMail agent organization, the owner first sets an ApexJEE password at /recover using the eight-digit account code. Sign in and use **Enable student emails** in /admin with AgentMail’s separate six-digit sender confirmation. The app submits it directly to AgentMail’s verification API on behalf of the signed-in owner. The sender code expires after 24 hours. Only the verified owner can request another one. AgentMail applies initial recipient limits even after confirmation.

A deployment with APEX_STUDENT_TRANSITION=1 retains the previous student self-study login while the sender is pending. The option has no effect when a sender is configured. It never allows unverified staff or parent access. Omit the flag for regular production deployments. After email activation, existing unverified learners must use /recover to verify their address and set a new password.

## Operating limits

- For local JSON storage without a database URL, use a single Next.js server with a persistent writable working directory. Keep .data private and back it up. It contains account records, sessions, activity and uploaded files. Do not use ephemeral storage or multiple replicas.
- Disable proxy buffering for /api/live. The board persists until cleared. Chat displays the last 100 messages. Only faculty can clear or share a screen. Reloading stops capture.
- WebRTC signaling requires an unbuffered event stream. The polling fallback covers chat, hands and the board only. STUN_URL defaults to Google's public STUN server. Set it to an empty string for local networks. For restrictive networks configure a reachable coturn server with REST authentication. Put comma-separated relay URLs in TURN_URL and the matching shared secret in TURN_SECRET in .env.local. Restart the server. Only short-lived credentials go to signed-in clients. For tests on networks blocking direct UDP export these two variables in the test shell as well.
- The practice bank generates variations of twelve question templates across six chapters. The original mixed mock uses twelve numerical questions with +4 / −1 marking. Study days follow Indian Standard Time.
- Plan selections record interest only. There is no checkout or paid access enforcement.
- The library links to providers. Run `node scripts/scrape-library.mjs` to refresh catalogue metadata from the seed list. Inspect the changes before committing. Edition rights, lending and availability depend on the provider.
- Before public deployment, add abuse protection, upload scanning, retention controls and independent security review. The bundled JSON store targets small groups.

## AI classroom

Visit /classroom for the public interactive board or /classroom?mode=doubt for the question composer. Use the topic menu to switch lessons. In 2D, drag horizontally or use the range input and zoom controls. In 3D, drag to orbit and pinch or scroll to zoom. The 2D integral uses sampled shading with an analytic readout. Its 3D columns illustrate a midpoint approximation. The graph alongside an AI answer uses the model's supplied quadratic, linear or constant coefficients for supported differentiation and integration questions. All other topic diagrams are labelled as related examples. Without WebGL 2 the board keeps the SVG view. The torus has a projected illustration.

### Student tutor

Students sign in and press **Ask** for a worked solution. No model installation, paid model API or student API key is needed. The server checks the session and allows up to 30 requests per account per hour, with a two-second wait between requests. Hosting and CPU quotas still apply.

- Exact matches to the 240 practice variations and eight archived JEE Advanced questions use the corresponding worked solutions.
- MathJS and a private SymPy worker handle equations, limits, integrals, determinants, systems and selected word problems. For concept questions [MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2) can locate a related lesson, labelled as a worked example.
- When those methods cannot solve the problem, a private Python worker runs [Qwen3.5-2B Q4_K_M](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF) (Apache 2.0) on the server. It returns a concept, formula, worked steps and a suggested answer. Generation can take a few minutes. The tutor can make mistakes or miss a condition. Check the answer before relying on it.

Try “Solve x³ − 6x² + 11x − 6 = 0”, “Integrate x sin(x) dx”, “Two positive numbers have sum 14 and product 45. Find both numbers.” or “Explain Bayes’ theorem”.

**Deployment.** Use Vercel Fluid Compute, enable large functions with VERCEL_SUPPORT_LARGE_FUNCTIONS=1 and keep Vercel system variables enabled. Set TUTOR_COMPUTE_KEY to a long random secret in Production. The tutor and its two private workers use this server-only key. The production build verifies pinned weights and bundles the 1.28 GB file privately for /api/explain. Only the build machine contacts Hugging Face. The symbolic worker runs at /api/compute. Neither worker accepts direct student requests.

**Local development.** Run bun run prepare:tutor to build the MiniLM index and copy the photo scanner files. To enable generation locally on Linux set PREPARE_REASONER=1 during that step. Install requirements.txt, then start HTTPServer on 127.0.0.1 using api.compute.handler on port 3291 and api.explain.handler on port 3292. Give the workers and Next.js the same TUTOR_COMPUTE_KEY. Run python -m unittest discover -s tests and bun test to check the tutor without downloading the generation model.

Photos are scanned on the student's device. Check the extracted text before submitting. Ask sends the question and up to six previous questions to ApexJEE for follow-ups. The app records quota timestamps. Students can separately opt in to save their most recent 20 questions and solutions. Speech input depends on the browser and may use its own remote service. The study coach uses the practice bank and the lesson index.

### Gemini setup for private adult testing

The board works without a key. [Google’s Gemini API terms](https://ai.google.dev/gemini-api/terms) prohibit use in apps directed at or likely to be accessed by anyone under 18. **Leave GEMINI_API_KEY unset on the Class 11 and 12 student site.** Test Gemini only in an isolated development environment restricted to adults in an eligible region. A confirmation checkbox alone does not make a public student app eligible. The free tier is unavailable for serving users in the EEA, Switzerland and the UK under these terms.

1. In [Google AI Studio](https://aistudio.google.com/api-keys), select or create a project marked **Free tier** without billing. Create a Gemini API key. Rotate any key exposed in chat, Git or logs.
2. From a private terminal in this repository, run `npm run setup:gemini`. Paste the new key at the hidden prompt and press Enter. This writes only the server setting `GEMINI_API_KEY` in the ignored .env.local file. Restart Next.js if it has not reloaded automatically. Never put the key in client code, NEXT_PUBLIC_ variables, .env.example or chat.
3. For a **separate access-controlled adult-only deployment** on Vercel, set GEMINI_API_KEY in Project Settings → Environment Variables for the protected environment only, then redeploy. The Cloud preview and Vercel have independent settings.
4. Sign in as a teacher or administrator, visit /classroom, confirm adult access and try a quadratic derivative. Check the tangent, attach a non-sensitive handwritten question and ask a follow-up. The setup prompt saves the key without validating it remotely. Automated tests use provider fixtures.

The server uses Gemini 3.1 Flash-Lite with structured JSON responses. Google determines [free-tier eligibility and pricing](https://ai.google.dev/gemini-api/docs/pricing) by project. There is no paid fallback. A billing-enabled project can incur charges. Check [project limits](https://aistudio.google.com/rate-limit) if Gemini returns 429.

The browser compresses a selected image to JPEG, at most 1600 pixels on the longest edge. Files must be under 16 MB and the encoded image below 3 million characters. Camera capture uses the mobile file picker. Dictation and read-aloud depend on browser support, device permissions and HTTPS or localhost. Browser speech services may process audio remotely. Read-aloud is plain speech and may mispronounce mathematical notation.

In the private adult Gemini flow only, the server sends the current question, optional photo and up to six recent textual turns to Google Gemini. On the free tier Google may use submitted content and answers to improve its products, and human reviewers may read them. Do not submit personal, confidential or sensitive material. Earlier images are not resent. Reloading clears the conversation. The app stores quota timestamps on the existing user record, with 30 requests per rolling hour and a two-second cooldown per account. AI output can contain errors.
