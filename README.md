# Korus

Paid listings for shows, spaces and artists. Run `npm install`, then `npm run seed` for fictional demo listings and `npm start`. `npm test` runs the tests.

A paid show stays listed until its event date; spaces and artists run for `LISTING_DAYS`. Settings live in `.env` (see `.env.example`): fees, payment credentials and `SEED_PASSWORD`. Set `KORUS_DATA_DIR` to keep the database and uploads somewhere other than `data/`.

Without Razorpay keys, development runs in demo payment mode. Production refuses payments until keys are set.

## Demo on Vercel

1. Create a free Turso database and copy its URL and an auth token.
2. Create `.env.hosted` (ignored by git) with `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and your own `SEED_PASSWORD`. Run `npm run seed:hosted` to add the sample listings. Run it again whenever their dates pass.
3. Import the GitHub repository in Vercel. Add `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and `DEMO_PAYMENTS=true` as environment variables.
4. In the project's Storage tab, create a **public** Blob store and connect it. Redeploy.

`index.js` is the Vercel entry point. Keep each upload under Vercel's 4.5 MB request limit; the browser shrinks photos to fit.
