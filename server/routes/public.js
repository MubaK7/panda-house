import express from 'express';
import { asyncHandler, createRateLimiter } from '../auth.js';
import { getSettingsMap } from '../db.js';
import { createOrderInDb, getOrderWithDetails, HttpError, safeParseJson } from '../orders-service.js';

export function createPublicRouter(db, hub, options = {}) {
  const router = express.Router();

  const orderLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    maxRequests: options.orderMaxRequests ?? 10,
    message: 'Too many orders placed from this table in a short time. Please ask a waiter for assistance.',
  });

  const waiterCallLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: options.waiterCallMaxRequests ?? 3,
    message: 'A waiter has already been notified. Please wait a moment.',
  });

  async function resolveActiveTable(token) {
    const table = await db.get(
      'SELECT id, number, label, qr_token, is_active FROM dining_tables WHERE qr_token = ?',
      [String(token || '').trim()]
    );
    if (!table || !table.is_active) return null;
    return table;
  }

  // Public restaurant info & demo table links for landing page
  router.get(
    '/public/overview',
    asyncHandler(async (req, res) => {
      const [settings, tables] = await Promise.all([
        getSettingsMap(db),
        db.all(
          'SELECT id, number, label, qr_token, is_active FROM dining_tables WHERE is_active = 1 ORDER BY number ASC'
        ),
      ]);
      return res.json({
        settings,
        tables: tables.map((t) => ({ ...t, is_active: Boolean(t.is_active) })),
      });
    })
  );

  // Resolve QR token -> table + menu categories + items + add-ons + settings
  router.get(
    '/t/:token',
    asyncHandler(async (req, res) => {
      const [table, settings] = await Promise.all([
        resolveActiveTable(req.params.token),
        getSettingsMap(db),
      ]);

      if (!table) {
        return res.status(404).json({
          error: 'This QR code is invalid or the table is currently disabled. Please call a waiter for help.',
          code: 'INVALID_TABLE_QR',
          settings: {
            restaurant_name: settings.restaurant_name,
            phone: settings.phone,
          },
        });
      }

      const [categories, rawItems] = await Promise.all([
        db.all(
          'SELECT id, name_en, name_am, sort_order FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
        ),
        db.all(
          `SELECT m.id, m.category_id, m.name_en, m.name_am, m.description, m.price, m.image_url,
                  m.is_available, m.is_addon, m.needs_price_confirm, m.options_json, m.sort_order
           FROM menu_items m
           JOIN categories c ON c.id = m.category_id
           WHERE m.is_active = 1 AND c.is_active = 1
           ORDER BY c.sort_order ASC, m.sort_order ASC, m.id ASC`
        ),
      ]);

      const items = rawItems.map((item) => ({
        ...item,
        price: Number(item.price),
        is_available: Boolean(item.is_available),
        is_addon: Boolean(item.is_addon),
        needs_price_confirm: Boolean(item.needs_price_confirm),
        options: safeParseJson(item.options_json, []),
      }));

      const addons = items.filter((i) => i.is_addon && i.is_available);

      return res.json({
        table: {
          id: table.id,
          number: table.number,
          label: table.label,
          qr_token: table.qr_token,
        },
        settings,
        categories,
        items,
        addons,
      });
    })
  );

  // Place a new order for the resolved table
  router.post(
    '/t/:token/orders',
    orderLimiter((req) => `order:${req.params.token}`),
    asyncHandler(async (req, res) => {
      const table = await resolveActiveTable(req.params.token);
      if (!table) {
        throw new HttpError(404, 'Table QR code is invalid or disabled. Please call a waiter.', 'INVALID_TABLE_QR');
      }
      const settings = await getSettingsMap(db);
      if (settings.service_open === 'false') {
        throw new HttpError(
          503,
          'Panda House ordering is currently paused. Please ask a waiter for assistance.',
          'SERVICE_CLOSED'
        );
      }

      const order = await createOrderInDb(db, {
        tableId: table.id,
        items: req.body?.items,
        customerNote: req.body?.customerNote,
        isTakeaway: Boolean(req.body?.isTakeaway),
        createdByUser: null,
      });

      hub.broadcastStaff('new_order', order);
      return res.status(201).json({ order });
    })
  );

  // Track order status for a specific table token & order number
  router.get(
    '/t/:token/orders/:orderNo',
    asyncHandler(async (req, res) => {
      const table = await resolveActiveTable(req.params.token);
      if (!table) {
        return res.status(404).json({ error: 'Invalid or disabled table QR code.' });
      }
      const row = await db.get('SELECT id FROM orders WHERE order_no = ? AND table_id = ?', [
        req.params.orderNo,
        table.id,
      ]);
      if (!row) {
        return res.status(404).json({ error: 'Order not found for this table.' });
      }
      const [order, settings] = await Promise.all([
        getOrderWithDetails(db, row.id),
        getSettingsMap(db),
      ]);
      return res.json({ order, settings });
    })
  );

  // Live SSE stream for a single customer order
  router.get(
    '/t/:token/orders/:orderNo/stream',
    asyncHandler(async (req, res) => {
      if (process.env.VERCEL === '1') {
        return res.status(204).end();
      }
      const table = await resolveActiveTable(req.params.token);
      if (!table) {
        return res.status(404).end();
      }
      const row = await db.get('SELECT id, order_no FROM orders WHERE order_no = ? AND table_id = ?', [
        req.params.orderNo,
        table.id,
      ]);
      if (!row) {
        return res.status(404).end();
      }

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      res.write(`event: connected\ndata: ${JSON.stringify({ orderNo: row.order_no })}\n\n`);

      hub.addOrderClient(row.order_no, res);
      const heartbeat = setInterval(() => {
        res.write(': keepalive\n\n');
      }, 25000);
      res.on('close', () => clearInterval(heartbeat));
    })
  );

  async function submitTableCall(table, reason, note) {
    const info = await db.run(
      "INSERT INTO waiter_calls (table_id, reason, note, status) VALUES (?, ?, ?, 'pending') RETURNING id",
      [table.id, reason, note]
    );

    const callRecord = await db.get(
      `SELECT wc.*, dt.number AS table_number, dt.label AS table_label
       FROM waiter_calls wc
       JOIN dining_tables dt ON dt.id = wc.table_id
       WHERE wc.id = ?`,
      [Number(info.lastInsertRowid)]
    );

    hub.broadcastStaff('waiter_call', callRecord);
    return callRecord;
  }

  // Call a waiter from the table
  router.post(
    '/t/:token/call-waiter',
    waiterCallLimiter((req) => `call:${req.params.token}`),
    asyncHandler(async (req, res) => {
      const table = await resolveActiveTable(req.params.token);
      if (!table) {
        return res.status(404).json({ error: 'Table QR code is invalid or disabled.' });
      }
      const reason = String(req.body?.reason || 'Need help').trim().slice(0, 80);
      const note = String(req.body?.note || '').trim().slice(0, 200);
      if (!reason) {
        return res.status(400).json({ error: 'Please select a reason for calling the waiter.' });
      }

      const callRecord = await submitTableCall(table, reason, note);
      return res.status(201).json({ call: callRecord });
    })
  );

  // Request the bill from the table (with optional payment preference and note)
  router.post(
    '/t/:token/request-bill',
    waiterCallLimiter((req) => `call:${req.params.token}`),
    asyncHandler(async (req, res) => {
      const table = await resolveActiveTable(req.params.token);
      if (!table) {
        return res.status(404).json({ error: 'Table QR code is invalid or disabled.' });
      }
      const paymentMethod = String(req.body?.paymentMethod || '').trim().slice(0, 40);
      const rawNote = String(req.body?.note || '').trim().slice(0, 150);
      const combinedNote = [paymentMethod ? `Pay via ${paymentMethod}` : '', rawNote]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 200);

      const callRecord = await submitTableCall(table, 'Bill Request', combinedNote);
      return res.status(201).json({ call: callRecord });
    })
  );

  return router;
}
