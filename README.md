# Panda House — QR Table Ordering System

Mobile-first QR code table ordering website for **Panda House ("Home of Juicy Burgers")** with three roles:
- **Customer (`/t/:token`)**: Table-locked menu, English/Amharic toggle, search, options & add-ons, basket, live order tracking, and Call Waiter.
- **Staff (`/staff`)**: Live SSE order board with 5s polling fallback, audio alerts, status updates (`New` → `Accepted` → `Preparing` → `Ready` → `Served` / `Cancelled`), waiter calls, quick Sold Out toggle, and manual walk-in orders.
- **Manager (`/admin`, `/admin/qr-sheet`)**: Menu & category management, table QR token management + printable 8×8 cm QR sheets, staff accounts, sales reports & CSV export, activity log, and restaurant settings.

## Local Development

```bash
npm install
npm run dev
```

- Frontend dev server: `http://localhost:5173`
- Backend API server: `http://localhost:3001`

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

## Deploying on Render

1. Push this repository to GitHub (includes `render.yaml`).
2. In Render Dashboard, choose **New + → Blueprint** (or **Web Service**) and connect `MubaK7/panda-house`.
3. Render uses Node `24.0.0` (for built-in `node:sqlite`), runs `npm install --include=dev && npm run build`, starts with `npm start`, and checks `/api/health`.
4. **Important for production:** On Render's Free plan, the local filesystem resets on redeploy/sleep. For permanent order history, menu edits, and table QR tokens, upgrade to a paid Render instance with a **Persistent Disk** mounted at `/var/data` and set `DB_PATH=/var/data/panda-house.db`.
