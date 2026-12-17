# Panda House — QR Table Ordering System

Mobile-first QR code table ordering website for **Panda House ("Home of Juicy Burgers")** with three roles:
- **Customer (`/t/:token`)**: Table-locked menu, English/Amharic toggle, search, options & add-ons, basket, live order tracking, **Call Waiter**, and **Request Bill**.
- **Staff (`/staff`)**: Live order board (SSE + 5s polling fallback), audio alerts, status updates (`New` → `Accepted` → `Preparing` → `Ready` → `Served` / `Cancelled`), waiter & bill requests, quick Sold Out toggle, and manual walk-in orders.
- **Manager (`/admin`, `/admin/qr-sheet`)**: Menu & category management with photo upload, table QR token management + printable 8×8 cm `SCAN ME TO ORDER` QR cards, staff accounts, sales reports & CSV export, activity log, and restaurant settings.

## Local Development

```bash
npm install
npm run dev
```

- Frontend dev server: `http://localhost:5173`
- Backend API server: `http://localhost:3001` (uses local SQLite `./data/panda-house.db` automatically)

## Production Build & Tests

```bash
npm run typecheck
npm run build
npm test
npm start
```

## Seeded Demo Accounts

Change these immediately in the Manager Console before live service:
- **Manager:** `manager` / `panda-manager`
- **Staff:** `staff1` / `panda-staff`

## Deploying on Vercel (with Neon Postgres)

1. Push this repository to GitHub (`MubaK7/panda-house`).
2. In [Vercel Dashboard](https://vercel.com/new), import **`MubaK7/panda-house`** (Vercel detects `vercel.json` + `api/index.js` automatically).
3. Before or right after importing, open the project's **Storage** tab → **Create Database** → **Neon** (Free Postgres tier) and connect it to the project (this sets `DATABASE_URL`).
4. Under **Settings → Environment Variables**, add `SESSION_SECRET` (any long random string).
5. Trigger a **Redeploy** once `DATABASE_URL` is connected. On the first request, Panda House automatically creates the Postgres tables and seeds the 20 tables, menu items, and accounts.

## Deploying on Render / VPS

- Includes `render.yaml` (`NODE_VERSION=24.0.0`, `npm install --include=dev && npm run build`, `npm start`, `/api/health`).
- Supports either SQLite (`DB_PATH`) or Postgres (`DATABASE_URL`).
