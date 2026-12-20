# ApexJEE Maths

Run `bun install --frozen-lockfile`, then `bun run dev` on port 3000. Use Node 22 or newer with Bun. Run `bun test`, `bun run typecheck` and `bun run build` before deployment. Start a production build with `bun run start`.

## Accounts

For admin access set ADMIN_EMAIL and ADMIN_PASSWORD in .env.local before the first request. Use a unique email and strong password. Provisioning creates an administrator only if none exists. Subsequent changes to these variables do not rotate an existing password.

Students enrol at /enroll. To provision staff or parents, have them create accounts and verify their identities before changing access at /admin. For parents, provide the linked student's email. Changes sign the affected account out. Faculty publish lectures, materials, assignments, announcements and classes from /teacher/toolkit.

## Operating limits

- Use a single Next.js server with a persistent writable working directory. Keep .data private and back it up. It contains account records, sessions, activity and uploaded files. Do not use ephemeral storage or multiple replicas.
- The classroom is shared by signed-in accounts. Screen sharing sends periodic JPEG frames and requires a secure browser context. There is no audio channel. Use only with trusted groups. The board and chat show the latest 300 messages.
- The practice bank generates variations of twelve question templates across six chapters. Mocks use twelve numerical questions with +4 / −1 marking. Study days follow Indian Standard Time.
- Plan selections record interest only. There is no checkout or paid access enforcement.
- The library links to providers. Run `node scripts/scrape-library.mjs` to refresh catalogue metadata from the seed list. Inspect the changes before committing. Edition rights, lending and availability depend on the provider.
- Before public deployment, add abuse protection, upload scanning, retention controls and independent security review. The bundled JSON store targets small groups.
