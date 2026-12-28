# Korus: build spec

Paid listings site for performing arts in India: shows, spaces, artists. A mobile app will later reuse the same JSON API.

## Stack (no other dependencies)
Node 26 ESM, express 5, multer, `node:sqlite` (DatabaseSync), `node:crypto`, `node:test`. Frontend: plain HTML/CSS/ES modules in `public/`, no build step, History API routing.
Files: `server/{index,app,db,auth,listings,payments,seed}.js`, `public/{index.html,styles.css,app.js,...}`, `test/api.test.js`, `.env.example`, `.gitignore`, `README.md` (short).
`createApp({dbPath, uploadDir, env})` in app.js is testable; index.js listens on PORT (3000). Data lives in `data/` (gitignored).

## Accounts
Roles: `visitor` and `lister`, chosen at sign-up, immutable. Browsing is public. Visitors can save listings; only listers create listings.
Email + password (min 8), scrypt with per-user salt, timing-safe compare. Random session token, stored SHA-256 hashed, 30-day expiry. Send as httpOnly SameSite=Lax cookie (Secure in production); also accept `Authorization: Bearer` (login/signup return the token only if body has `client:"app"`). Rate limit auth routes in memory. Reject cross-origin state-changing requests when Origin host differs from Host (webhook exempt).

## Listings
Kinds and fields (* required):
- show: name*, organization*, date* (YYYY-MM-DD), time, location*, map_url*, contact*, ticket (URL or phone; optional), category* (theater, music, dance, jatra, exhibition, others), 1-2 images* (poster), description
- space: name*, location*, map_url, contact*, category* (gallery, rehearsal_space), area_sqft* (positive integer), 4-5 images*, description
- artist: name*, contact*, category* (same list as show), 0-1 image, description
Validate server-side with field-level errors `{error, fields:{name:"..."}}`. map_url and URL tickets must be http/https. Images: JPEG/PNG/WebP, max 5 MB each, checked by magic bytes, random filenames, remove files on failed validation or replacement. Serve uploads with nosniff.
Status is derived: `draft` (never paid), `live` (paid_until in future), `expired`. Only live listings are public; owner can view own in any state. Owner can edit and delete. Edit keeps old images if none are uploaded. Never expose user_id/email of owners.

## API
POST /api/auth/signup, /login, /logout; GET /api/me
GET /api/config (fees, days, categories, payment mode, razorpay key id)
GET /api/listings?kind=&q=&name=&organization=&location=&category=&contact=&ticket=&from=&to=&min_area=&max_area=&page= ; parameterised SQL, escape LIKE wildcards. Shows: ordered by date ascending, past dates hidden unless from/to given. Page size 24, returns {items,total,page,pages}.
GET /api/listings/:id ; GET /api/my/listings ; POST /api/listings and PUT /api/listings/:id (multipart, field `images`) ; DELETE /api/listings/:id
GET /api/saved ; PUT and DELETE /api/saved/:id (visitor)
POST /api/payments/order {listing_id} ; POST /api/payments/verify ; POST /api/payments/webhook

## Payments: Razorpay
Call REST API with fetch and basic auth. Amount computed only on server, in paise. Env: FEE_SHOW=499, FEE_SPACE=999, FEE_ARTIST=299 (rupees), LISTING_DAYS=30, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET.
Verify: HMAC-SHA256 of `order_id|payment_id` against OUR stored order that belongs to this user. Webhook: HMAC of the raw body, handle `payment.captured`/`order.paid`. Both go through one idempotent transactional `markPaid(order)`: an order extends paid_until exactly once, from max(now, paid_until), by LISTING_DAYS (spaces and artists). Shows are instead live until the end of their event date (Asia/Kolkata): no renewing while live, no paying for a past date, and changing a live show's date moves its end date.
Without keys and when NODE_ENV != production: demo mode; order returns mode:"demo", and verify accepts {order_id, demo:true} and marks paid. UI clearly says no money is taken. Without keys in production: 503, demo never accepted. Load checkout.razorpay.com script only in razorpay mode, only when paying.

## Pages
/ , /shows , /spaces , /artists , /listing/:id , /login , /signup (role choice first; honours ?role=lister), /saved , /dashboard (own listings with status, paid until, edit, delete with confirm, pay or renew), /dashboard/new?kind= , /dashboard/edit/:id , /pricing.
Shows filter: one search box (name, group, location, contact, ticket) plus category chips, name, organization, location, date from/to, contact, ticket. On mobile extra fields collapse behind a "Filters" button. Filters live in the URL. Spaces filter: search, location, category, area range. Artists: search, category.
After saving a new listing go straight to the pay step. Handle loading, empty and error states; keep form input after errors, show errors beside fields. Escape ALL user content (build DOM with textContent or an escaping helper). Ticket renders as "Book tickets" link or a tel: link. Contact renders as tel:/mailto: when it is one.

## Design
Reference: loud, flat-ink Bengali jatra and theatre street posters. Flat colour, no gradients, no shadows, no glass, no emoji.
Tokens: ink #1b1440, paper #ffffff, marigold #ffc21a, magenta #d3145a, sky #bfe3f2, line rgba(27,20,64,.18). Ink on marigold for main CTA; magenta for active/links on white. Square corners (2px max).
Type: "Anek Latin" variable from Google Fonts with wdth 75..125 and wght 400..800, `display=swap`, fallback system-ui. Headings weight 800, wdth 75 (condensed, big, tight line height .95). Body 17px wdth 100. No all-caps labels, no eyebrow text above headings.
Home: first screen is a marigold band with the wordmark-size line "What's on, where to stage it, who to call." beside a search box that goes to /shows, with the next upcoming shows' posters directly below as a poster wall. Then spaces, artists, then one ink band inviting listers with the real fees. No invented statistics or testimonials.
Show card: poster 3:4 image first, then name, group, date as "Sat 14 Feb", location. Spaces: landscape 4:3 with area. Artists: compact text-led rows with small square picture or initial.
Listing page: poster beside details; facts in a definition list; gallery for multiple photos.
Accessible: labels, visible focus, aria-live errors, 44px targets, alt text, prefers-reduced-motion, works at 360px with no horizontal scroll. Copy is plain and specific. Add manifest.webmanifest and an SVG icon.

## Seed
`npm run seed`: refuses in production, idempotent. Accounts lister@example.test and visitor@example.test, password from SEED_PASSWORD (in .env.example). 8 shows across all categories with dates relative to today, 4 spaces, 5 artists, clearly fictional, set around Kolkata, all live, contacts like 00000 00001. Posters: seed writes varied bold flat-colour SVG posters to `public/demo/` with geometric shapes and the title (local, bypassing upload validation); spaces get 4 simple SVG interior drawings each.

## Tests
Cover: role enforcement, ownership, draft not public, each filter, required fields and image counts, fake image rejected, javascript: URL rejected, demo payment, replayed payment extends once, valid/invalid Razorpay signature (stub fetch), webhook, demo refused in production, cross-user order refused.

## JSON contract (exact)
- User: `{id,email,name,role}`. signup body `{email,password,name,role}`; login `{email,password}`; signup, login and GET /api/me return `{user}` (`user:null` when signed out). Logout and deletes return `{ok:true}`.
- Listing: `{id,kind,name,organization,date,time,location,map_url,contact,ticket,category,area_sqft,description,images:[url]}`; absent values null. Owner views add `status`, `paid_until` (ISO or null), `owned:true`. Visitor views add `saved:true|false`.
- GET /api/listings/:id, POST and PUT return `{listing}`. /api/my/listings and /api/saved return `{items}`.
- Config: `{fees:{show,space,artist},listing_days,categories:{show:[{value,label}],space:[...],artist:[...]},payment_mode:"demo"|"razorpay"|"unavailable",razorpay_key_id}` (rupees).
- Order: `{mode,order_id,amount,currency,key_id}` (paise). Verify body: demo `{order_id,demo:true}`; Razorpay `{razorpay_order_id,razorpay_payment_id,razorpay_signature}`. Returns `{listing}`.
- Errors: proper HTTP status with `{error,fields?}`.
- app.js serves `public/`, and falls back to index.html for non-/api GETs without a file extension.
