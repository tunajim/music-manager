# Music Manager

Music library and chart-link manager for band rehearsals and shows.

## Stack

- Frontend: React + Vite, hosted on GitHub Pages
- Backend: Cloudflare Worker
- Database: Cloudflare D1

## Current frontend flow

- Songs are imported from [songs.csv](/Users/James/Documents/Music/music_manager/music_manager/src/music/songs.csv)
- Live song-title search uses a public catalog lookup and groups results by artist
- Pending additions can be exported as CSV

## Safer split

The frontend can keep using public catalog lookups for song discovery.
The Worker should own all writes to your app data:

- `GET /songs`
- `POST /pending-additions`
- `GET /health`

This avoids writing directly to `songs.csv` from the browser.

## Frontend setup

Optional environment variable:

```bash
cp .env.example .env
```

Set:

```bash
VITE_API_BASE_URL="https://<your-worker-subdomain>.workers.dev"
```

The client scaffold lives in [musicManagerApi.ts](/Users/James/Documents/Music/music_manager/music_manager/src/api/musicManagerApi.ts).

## GitHub Pages deployment

GitHub Pages should use `GitHub Actions` as the source, not branch publishing.

Workflow:

- [deploy-pages.yml](/Users/James/Documents/Music/music_manager/music_manager/.github/workflows/deploy-pages.yml)

This workflow:

- installs dependencies
- runs `npm run build`
- deploys `dist/` to GitHub Pages

## Worker setup

Scaffold lives under [worker/src/index.ts](/Users/James/Documents/Music/music_manager/music_manager/worker/src/index.ts).

1. Copy `worker/wrangler.toml.example` to `worker/wrangler.toml`
2. Set your GitHub Pages origin in `FRONTEND_ORIGIN`
3. Create a D1 database:

```bash
cd worker
wrangler d1 create music-manager
```

4. Paste the returned `database_id` into `worker/wrangler.toml`
5. Apply the schema:

```bash
cd worker
wrangler d1 execute music-manager --local --file=schema.sql
```

For remote setup, run:

```bash
cd worker
wrangler d1 execute music-manager --remote --file=schema.sql
```

6. Install worker dependencies:

```bash
cd worker
npm install
```

7. Run locally:

```bash
npm run dev
```

## D1 tables

Schema file:

- [schema.sql](/Users/James/Documents/Music/music_manager/music_manager/worker/schema.sql)

Tables:

- `songs`
- `pending_additions`

## Next implementation steps

1. Import the current CSV into D1 so `songs` becomes the source of truth.
2. Wire the frontend to `GET /songs` when `VITE_API_BASE_URL` is present.
3. Change “Add song” to call `POST /pending-additions` and show server-backed status.
4. Add a simple approval flow to promote pending additions into `songs`.

## Auth

This project now supports a simple shared admin access code for write actions.

Set the Worker secret:

```bash
cd worker
npx wrangler secret put ADMIN_TOKEN
```

The frontend stores the code in browser local storage and sends it as
`X-Admin-Token` for:

- `GET /pending-additions`
- `POST /pending-additions`
- `POST /pending-additions/:id/approve`

This is appropriate for a small private band tool, but it is not equivalent to
real user accounts or SSO.

## Seed D1 From CSV

Generate SQL from the current CSV:

```bash
npm run seed:d1:generate
```

This writes a local file:

- `worker/seed.sql`

Then apply it to D1:

```bash
cd worker
npx wrangler d1 execute music-manager --remote --file=seed.sql
```
