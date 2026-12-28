# CourtReady

Court-ready kid expense and receipt tracker for single moms and co-parents.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The app stores each visitor's ledger in Postgres when `DATABASE_URL` is set, and in a local PGlite database otherwise.

## Scripts

- `npm run dev` — start the app
- `npm run build` — production build and migrations
- `npm start` — serve the production build
