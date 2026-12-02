# 1S5 HUB

Educational class space with Arabic, English and French support, approval-based accounts, an administrator dashboard, study groups and a study assistant.

## Source download

The archive contains the current application source, public assets, configuration, dependency lockfile, tests, database change scripts, and the unfinished-work checklist in `roadmap.md`.

It is a source snapshot, not an installed application or a database backup. It excludes credentials, `.env`, repository history, installed dependencies, generated build output, internal editor metadata, live student accounts, private records, and stored files. The connected Lovable Cloud service is not embedded in the download.

## Development

Use Bun and a current Node.js runtime:

```sh
bun install
bun run dev
```

Configure the application's own environment before starting it. The client requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; server code requires `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Privileged registration and AI operations also require the appropriate server-only credentials supplied by the hosting environment. Never put server credentials into `VITE_*` variables or commit them. Lovable Cloud manages its private credentials; they are not included in this export.

The code targets TanStack Start's server runtime. The source includes migration history for reference; copying it does not apply it or duplicate the existing backend. Configure a compatible hosting and backend environment when running outside Lovable.

```sh
bun run test
```

## Admin dashboard

`/admin` is available only to approved administrators whose roles are stored in the protected role records. New registrations remain pending in the registration inbox until an administrator approves or rejects them. Pending requests appear as registration orders, and the open dashboard refreshes every 15 seconds. New requests produce an in-app alert. These are in-app notifications, not email or operating-system push notifications.

Administrator bootstrap is a one-time privileged operation through `public.bootstrap_admin` for an already email-confirmed account, only when no administrator exists. No password or public administrator signup is included.

## Vercel

See `دليل_النشر_على_Vercel.md`. AI uses `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`.

## Incomplete work and verification limits

See `roadmap.md` for outstanding work. Official lessons have not been supplied or verified. Full curriculum/source editors, PDF intake, resource details/filtering, publishing and moderation, challenges, and subject discussions/reporting are incomplete.

The latest dashboard changes passed compilation and six focused policy/inbox/routing tests. Authenticated end-to-end checks for this snapshot could not run because temporary test-account creation failed and the database then became unavailable. Permanent owner administrator access remains ungranted pending email confirmation.

## Stack

TanStack Start, React, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, Zod, and Lovable Cloud.
