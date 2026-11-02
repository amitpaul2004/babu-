# Fredo All of The

Responsive salon website and owner workspace for Fredo All of The. The customer site, admin workspace, Express API, and Prisma schema are in this repository.

## Requirements

- Node.js 20 or later and npm
- PostgreSQL 14 or later
- A Cloudinary account for persistent gallery uploads (optional until photos are uploaded)

## Local setup

1. Copy `.env.example` to `.env` and set `DATABASE_URL`, `JWT_SECRET`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD`. Use a long random `JWT_SECRET` and a unique admin password.
2. Create a PostgreSQL database named `fredo_salon` (or update `DATABASE_URL`).
3. Install dependencies: `npm install`
4. Generate Prisma client: `npm run db:generate`
5. Apply the checked in initial schema migration: `npm run db:migrate`
6. Seed the initial service catalogue and admin: `npm run db:seed`
7. Run frontend and API together: `npm run dev`

The customer site runs at `http://localhost:5173` and the API at `http://localhost:4000`. `ADMIN_USERNAME` and `ADMIN_PASSWORD` are read when seeding the first admin user; changing these environment variables later does not update the stored password. No sample customer bookings are seeded.

## Production configuration

Set the environment variables in the hosting provider. Build the frontend with `npm run build`, run migrations with `npx prisma migrate deploy`, seed initial rows once with `npm run db:seed`, and start the API with `npm start`. Serve the Vite `dist` directory from a static host and route `/api/*` to the Express service, or configure the frontend origin through `CLIENT_ORIGIN`. Use HTTPS so admin cookies are marked secure. Keep database credentials and Cloudinary secrets server-side.

Gallery uploads are held in memory while validated, then uploaded to Cloudinary using a signed request. Configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` to enable uploads. Uploads are JPG, PNG, or WebP and capped at 5 MB. Without Cloudinary, the public gallery and admin manager remain usable for viewing, but upload returns a clear configuration error. Deleting an entry hides it from the gallery; remove unused Cloudinary assets during routine storage cleanup.

## Main routes

Customer routes: `/`, `/services`, `/gallery`, `/booking`, `/profile`.

Owner workspace: `/admin` (sign in with the seeded admin account).

Public API: `GET /api/services`, `/api/gallery`, `/api/announcements`, `/api/settings`, `/api/availability`; `POST /api/bookings`; `GET /api/bookings/confirmation/:reference`.

Admin API routes are under `/api/admin/*` and require the HTTP-only admin cookie.

## Booking behavior

Prices and durations are read from active database services and snapshotted on each booking. Availability uses the salon's `Asia/Kolkata` local clock and is calculated from opening hours, holidays, lead time, capacity, service duration, and existing reservations. Booking creation repeats the conflict check in a serializable PostgreSQL transaction while holding a per-date advisory lock, so concurrent requests cannot both reserve the same capacity. Custom times are marked `PENDING`; regular appointments are confirmed only after persistence succeeds. A booking reference is required to fetch confirmation details; public confirmation responses mask customer phone numbers.

Configure `openingHours` as a weekday-keyed JSON object (for example `{"Monday":{"open":"10:00","close":"20:00"},"Sunday":{"closed":true}}`), and use `holidays` as an array of `YYYY-MM-DD` dates. Service durations are in minutes; appointment capacity is configurable in Salon settings.

## Checks

- `npm run build` builds frontend and backend TypeScript.
- `npm test` runs Vitest (workflow tests should run against a disposable PostgreSQL database configured in `.env`).
- `npm run db:generate` verifies Prisma schema generation.

The supplied visual references are in `designs/`. Temporary salon photos use Unsplash image URLs until the owner publishes gallery photos.
