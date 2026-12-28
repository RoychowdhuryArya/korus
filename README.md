# Korus

Paid listings for shows, spaces and artists. Run `npm install`, then `npm run seed` for fictional demo listings and `npm start`. `npm test` runs the tests.

A paid show stays listed until its event date; spaces and artists run for `LISTING_DAYS`. Settings live in `.env` (see `.env.example`): fees, payment credentials and `SEED_PASSWORD`. Set `KORUS_DATA_DIR` to keep the database and uploads somewhere other than `data/`.

Without Razorpay keys, development runs in demo payment mode. Production refuses payments until keys are set.
