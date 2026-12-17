import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { initDatabase } from './db.js';
import { HttpError } from './orders-service.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createPublicRouter } from './routes/public.js';
import { createStaffRouter } from './routes/staff.js';
import { EventHub } from './sse.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

/**
 * Create a configured Express application with SQLite or Postgres DB and SSE hub.
 * @param {{ dbPath?: string, serveStatic?: boolean, rateLimits?: { orderMaxRequests?: number, waiterCallMaxRequests?: number, loginMaxRequests?: number } }} [options]
 */
export async function createApp(options = {}) {
  const dbPath =
    options.dbPath ||
    process.env.DB_PATH ||
    path.join(projectRoot, 'data', 'panda-house.db');

  const db = await initDatabase(dbPath);
  const hub = new EventHub();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, service: 'panda-house', db: db.isPostgres ? 'postgres' : 'sqlite' });
  });

  app.use('/api/auth', createAuthRouter(db, options.rateLimits));
  app.use('/api', createPublicRouter(db, hub, options.rateLimits));
  app.use('/api/staff', createStaffRouter(db, hub));
  app.use('/api/admin', createAdminRouter(db, hub));

  // Serve built Vite client when running as a standalone Node server (skip on Vercel CDN)
  const shouldServeStatic = options.serveStatic !== false && process.env.VERCEL !== '1';
  const distDir = path.join(projectRoot, 'dist');
  if (shouldServeStatic && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler (never leaks internal stack traces to client)
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    console.error('[server error]', err);
    return res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return { app, db, hub };
}
