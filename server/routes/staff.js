import express from 'express';
import { asyncHandler } from '../auth.js';
import { getSettingsMap, logActivity } from '../db.js';
import {
  createOrderInDb,
  getOrdersByIds,
  HttpError,
  safeParseJson,
  updateOrderStatusInDb,
} from '../orders-service.js';
import { requireRole } from './auth.js';

function startOfTodayIso() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export function createStaffRouter(db, hub) {
  const router = express.Router();
  router.use(requireRole(db, ['staff', 'manager']));

  // Live SSE stream for staff board (5s polling fallback handles serverless environments)
  router.get('/stream', (req, res) => {
    if (process.env.VERCEL === '1') {
      return res.status(204).end();
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ userId: req.user.id })}\n\n`);

    hub.addStaffClient(res);
    const heartbeat = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 25000);
    res.on('close', () => clearInterval(heartbeat));
  });

  // Fetch live board data: active + today's orders, pending/recent waiter calls, tables, menu items
  router.get(
    '/board',
    asyncHandler(async (req, res) => {
      const scope = req.query.scope === 'today' ? 'today' : 'live';
      const todayIso = startOfTodayIso();
      const sixHoursAgoIso = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
      const fourHoursAgoIso = new Date(Date.now() - 4 * 3600 * 1000).toISOString();

      const orderRows =
        scope === 'today'
          ? await db.all(
              `SELECT id FROM orders
               WHERE placed_at >= ?
               ORDER BY placed_at DESC, id DESC
               LIMIT 150`,
              [todayIso]
            )
          : await db.all(
              `SELECT id FROM orders
               WHERE status IN ('new', 'accepted', 'preparing', 'ready')
                  OR (status IN ('served', 'cancelled') AND placed_at >= ?)
               ORDER BY
                 CASE status
                   WHEN 'new' THEN 1
                   WHEN 'accepted' THEN 2
                   WHEN 'preparing' THEN 3
                   WHEN 'ready' THEN 4
                   ELSE 5
                 END,
                 placed_at DESC, id DESC
               LIMIT 150`,
              [sixHoursAgoIso]
            );

      const [orders, waiterCalls, tables, rawMenuItems, settings] = await Promise.all([
        getOrdersByIds(
          db,
          orderRows.map((r) => r.id)
        ),
        db.all(
          `SELECT wc.*, dt.number AS table_number, dt.label AS table_label, u.name AS answered_by_name
           FROM waiter_calls wc
           JOIN dining_tables dt ON dt.id = wc.table_id
           LEFT JOIN users u ON u.id = wc.answered_by
           WHERE wc.status = 'pending' OR wc.created_at >= ?
           ORDER BY CASE wc.status WHEN 'pending' THEN 0 ELSE 1 END, wc.created_at DESC
           LIMIT 60`,
          [fourHoursAgoIso]
        ),
        db.all('SELECT id, number, label, is_active FROM dining_tables ORDER BY number ASC'),
        db.all(
          `SELECT m.id, m.category_id, c.name_en AS category_name, m.name_en, m.name_am, m.price,
                  m.is_available, m.is_active, m.is_addon, m.needs_price_confirm, m.options_json
           FROM menu_items m
           JOIN categories c ON c.id = m.category_id
           WHERE m.is_active = 1
           ORDER BY c.sort_order ASC, m.sort_order ASC, m.id ASC`
        ),
        getSettingsMap(db),
      ]);

      const menuItems = rawMenuItems.map((item) => ({
        ...item,
        price: Number(item.price),
        is_available: Boolean(item.is_available),
        is_active: Boolean(item.is_active),
        is_addon: Boolean(item.is_addon),
        needs_price_confirm: Boolean(item.needs_price_confirm),
        options: safeParseJson(item.options_json, []),
      }));

      return res.json({
        orders,
        waiterCalls,
        tables: tables.map((t) => ({ ...t, is_active: Boolean(t.is_active) })),
        menuItems,
        settings,
      });
    })
  );

  // Update order status
  router.patch(
    '/orders/:id/status',
    asyncHandler(async (req, res) => {
      const orderId = Number(req.params.id);
      const toStatus = String(req.body?.status || '').trim();
      const reason = String(req.body?.reason || '').trim();
      if (!Number.isInteger(orderId) || orderId <= 0) {
        throw new HttpError(400, 'Invalid order ID.');
      }

      const updated = await updateOrderStatusInDb(db, {
        orderId,
        toStatus,
        user: req.user,
        reason,
      });

      hub.broadcastStaff('order_updated', updated);
      hub.broadcastOrder(updated.order_no, 'order_updated', updated);
      return res.json({ order: updated });
    })
  );

  // Create manual order for walk-in customer without phone
  router.post(
    '/orders/manual',
    asyncHandler(async (req, res) => {
      const tableId = Number(req.body?.tableId);
      if (!Number.isInteger(tableId) || tableId <= 0) {
        throw new HttpError(400, 'Please select a valid table.');
      }
      const table = await db.get('SELECT id, is_active FROM dining_tables WHERE id = ?', [tableId]);
      if (!table) {
        throw new HttpError(404, 'Selected table does not exist.');
      }

      const order = await createOrderInDb(db, {
        tableId: table.id,
        items: req.body?.items,
        customerNote: req.body?.customerNote,
        isTakeaway: Boolean(req.body?.isTakeaway),
        createdByUser: req.user,
      });

      hub.broadcastStaff('new_order', order);
      return res.status(201).json({ order });
    })
  );

  // Mark waiter call as answered/handled
  router.patch(
    '/calls/:id/answer',
    asyncHandler(async (req, res) => {
      const callId = Number(req.params.id);
      if (!Number.isInteger(callId) || callId <= 0) {
        return res.status(400).json({ error: 'Invalid waiter call ID.' });
      }
      const existing = await db.get('SELECT * FROM waiter_calls WHERE id = ?', [callId]);
      if (!existing) {
        return res.status(404).json({ error: 'Waiter call not found.' });
      }

      await db.run(
        "UPDATE waiter_calls SET status = 'answered', answered_by = ?, answered_at = CURRENT_TIMESTAMP WHERE id = ?",
        [req.user.id, callId]
      );

      await logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'answer_waiter_call',
        entity: 'waiter_call',
        entityId: callId,
        oldValue: existing.status,
        newValue: 'answered',
      });

      const updated = await db.get(
        `SELECT wc.*, dt.number AS table_number, dt.label AS table_label, u.name AS answered_by_name
         FROM waiter_calls wc
         JOIN dining_tables dt ON dt.id = wc.table_id
         LEFT JOIN users u ON u.id = wc.answered_by
         WHERE wc.id = ?`,
        [callId]
      );

      hub.broadcastStaff('call_updated', updated);
      return res.json({ call: updated });
    })
  );

  // Quick toggle menu item availability (Available / Sold out)
  router.patch(
    '/items/:id/availability',
    asyncHandler(async (req, res) => {
      const itemId = Number(req.params.id);
      if (!Number.isInteger(itemId) || itemId <= 0) {
        return res.status(400).json({ error: 'Invalid menu item ID.' });
      }
      const item = await db.get('SELECT * FROM menu_items WHERE id = ?', [itemId]);
      if (!item) {
        return res.status(404).json({ error: 'Menu item not found.' });
      }

      const nextAvailable =
        typeof req.body?.is_available === 'boolean'
          ? req.body.is_available
            ? 1
            : 0
          : item.is_available
            ? 0
            : 1;

      await db.run('UPDATE menu_items SET is_available = ? WHERE id = ?', [nextAvailable, itemId]);

      await logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'toggle_availability',
        entity: 'menu_item',
        entityId: itemId,
        oldValue: item.is_available ? 'available' : 'sold_out',
        newValue: nextAvailable ? 'available' : 'sold_out',
      });

      hub.broadcastStaff('item_updated', { id: itemId, is_available: Boolean(nextAvailable) });
      return res.json({ id: itemId, is_available: Boolean(nextAvailable) });
    })
  );

  return router;
}
