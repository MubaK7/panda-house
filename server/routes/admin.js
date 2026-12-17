import express from 'express';
import { asyncHandler, generateQrToken, hashPassword } from '../auth.js';
import { getSettingsMap, logActivity } from '../db.js';
import { safeParseJson } from '../orders-service.js';
import { requireRole } from './auth.js';

function getPeriodStartIso(period) {
  const now = new Date();
  if (period === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return start.toISOString();
  }
  const days = period === 'week' ? 7 : 30;
  return new Date(now.getTime() - days * 24 * 3600 * 1000).toISOString();
}

export function createAdminRouter(db, hub) {
  const router = express.Router();
  router.use(requireRole(db, ['manager']));

  function sanitizeImageUrl(raw) {
    const val = String(raw || '').trim();
    if (!val) return '';
    if (val.startsWith('data:image/')) {
      return val.length <= 450000 ? val : val.slice(0, 450000);
    }
    return val.slice(0, 1000);
  }

  function formatMenuItem(item) {
    return {
      ...item,
      price: Number(item.price),
      is_available: Boolean(item.is_available),
      is_active: Boolean(item.is_active),
      is_addon: Boolean(item.is_addon),
      needs_price_confirm: Boolean(item.needs_price_confirm),
      options: safeParseJson(item.options_json, []),
    };
  }

  // --- Categories CRUD ---
  router.get(
    '/categories',
    asyncHandler(async (req, res) => {
      const categories = (await db.all('SELECT * FROM categories ORDER BY sort_order ASC, id ASC')).map(
        (c) => ({ ...c, is_active: Boolean(c.is_active) })
      );
      return res.json({ categories });
    })
  );

  router.post(
    '/categories',
    asyncHandler(async (req, res) => {
      const nameEn = String(req.body?.name_en || '').trim().slice(0, 80);
      const nameAm = String(req.body?.name_am || '').trim().slice(0, 80);
      const sortOrder = Number(req.body?.sort_order ?? 10);
      if (!nameEn) {
        return res.status(400).json({ error: 'Category name is required.' });
      }
      try {
        const info = await db.run(
          'INSERT INTO categories (name_en, name_am, sort_order, is_active) VALUES (?, ?, ?, 1) RETURNING id',
          [nameEn, nameAm, Number.isFinite(sortOrder) ? sortOrder : 10]
        );
        const newId = Number(info.lastInsertRowid);
        await logActivity(db, {
          userId: req.user.id,
          actorName: req.user.name,
          action: 'create_category',
          entity: 'category',
          entityId: newId,
          newValue: nameEn,
        });
        const category = await db.get('SELECT * FROM categories WHERE id = ?', [newId]);
        return res.status(201).json({ category: { ...category, is_active: Boolean(category.is_active) } });
      } catch {
        return res.status(409).json({ error: 'A category with that name already exists.' });
      }
    })
  );

  router.patch(
    '/categories/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const existing = await db.get('SELECT * FROM categories WHERE id = ?', [id]);
      if (!existing) return res.status(404).json({ error: 'Category not found.' });

      const nameEn =
        req.body?.name_en !== undefined ? String(req.body.name_en).trim().slice(0, 80) : existing.name_en;
      const nameAm =
        req.body?.name_am !== undefined ? String(req.body.name_am).trim().slice(0, 80) : existing.name_am;
      const sortOrder =
        req.body?.sort_order !== undefined && Number.isFinite(Number(req.body.sort_order))
          ? Number(req.body.sort_order)
          : existing.sort_order;
      const isActive =
        req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

      if (!nameEn) return res.status(400).json({ error: 'Category name cannot be empty.' });

      await db.run(
        'UPDATE categories SET name_en = ?, name_am = ?, sort_order = ?, is_active = ? WHERE id = ?',
        [nameEn, nameAm, sortOrder, isActive, id]
      );

      await logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'update_category',
        entity: 'category',
        entityId: id,
        oldValue: existing.name_en,
        newValue: nameEn,
      });

      const updated = await db.get('SELECT * FROM categories WHERE id = ?', [id]);
      return res.json({ category: { ...updated, is_active: Boolean(updated.is_active) } });
    })
  );

  router.delete(
    '/categories/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const existing = await db.get('SELECT * FROM categories WHERE id = ?', [id]);
      if (!existing) return res.status(404).json({ error: 'Category not found.' });
      const count = Number(
        (await db.get('SELECT COUNT(*) AS cnt FROM menu_items WHERE category_id = ?', [id])).cnt
      );
      if (count > 0) {
        return res.status(409).json({ error: 'Move or delete items in this category before deleting it.' });
      }
      await db.run('DELETE FROM categories WHERE id = ?', [id]);
      await logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'delete_category',
        entity: 'category',
        entityId: id,
        oldValue: existing.name_en,
      });
      return res.json({ ok: true });
    })
  );

  // --- Menu Items CRUD ---
  router.get(
    '/items',
    asyncHandler(async (req, res) => {
      const rows = await db.all(
        `SELECT m.*, c.name_en AS category_name
         FROM menu_items m
         JOIN categories c ON c.id = m.category_id
         ORDER BY c.sort_order ASC, m.sort_order ASC, m.id ASC`
      );
      return res.json({ items: rows.map(formatMenuItem) });
    })
  );

  router.post(
    '/items',
    asyncHandler(async (req, res) => {
      const categoryId = Number(req.body?.category_id);
      const nameEn = String(req.body?.name_en || '').trim().slice(0, 100);
      const nameAm = String(req.body?.name_am || '').trim().slice(0, 100);
      const description = String(req.body?.description || '').trim().slice(0, 300);
      const price = Number(req.body?.price);
      const imageUrl = sanitizeImageUrl(req.body?.image_url);
      const isAvailable = req.body?.is_available !== false ? 1 : 0;
      const isActive = req.body?.is_active !== false ? 1 : 0;
      const isAddon = req.body?.is_addon ? 1 : 0;
      const needsPriceConfirm = req.body?.needs_price_confirm ? 1 : 0;
      const sortOrder = Number(req.body?.sort_order ?? 10);
      const options = Array.isArray(req.body?.options) ? req.body.options : [];

      if (!Number.isInteger(categoryId) || !nameEn || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ error: 'Valid category, item name, and non-negative price are required.' });
      }

      const cat = await db.get('SELECT id FROM categories WHERE id = ?', [categoryId]);
      if (!cat) return res.status(400).json({ error: 'Selected category does not exist.' });

      const info = await db.run(
        `INSERT INTO menu_items (
          category_id, name_en, name_am, description, price, image_url,
          is_available, is_active, is_addon, needs_price_confirm, options_json, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING id`,
        [
          categoryId,
          nameEn,
          nameAm,
          description,
          price,
          imageUrl,
          isAvailable,
          isActive,
          isAddon,
          needsPriceConfirm,
          JSON.stringify(options),
          Number.isFinite(sortOrder) ? sortOrder : 10,
        ]
      );

      const newId = Number(info.lastInsertRowid);
      await logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'create_menu_item',
        entity: 'menu_item',
        entityId: newId,
        newValue: `${nameEn} (${price})`,
      });
      hub.broadcastStaff('item_updated', { id: newId });

      const created = await db.get('SELECT * FROM menu_items WHERE id = ?', [newId]);
      return res.status(201).json({ item: formatMenuItem(created) });
    })
  );

  router.patch(
    '/items/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const existing = await db.get('SELECT * FROM menu_items WHERE id = ?', [id]);
      if (!existing) return res.status(404).json({ error: 'Menu item not found.' });

      const categoryId =
        req.body?.category_id !== undefined ? Number(req.body.category_id) : existing.category_id;
      const nameEn =
        req.body?.name_en !== undefined ? String(req.body.name_en).trim().slice(0, 100) : existing.name_en;
      const nameAm =
        req.body?.name_am !== undefined ? String(req.body.name_am).trim().slice(0, 100) : existing.name_am;
      const description =
        req.body?.description !== undefined
          ? String(req.body.description).trim().slice(0, 300)
          : existing.description;
      const price = req.body?.price !== undefined ? Number(req.body.price) : Number(existing.price);
      const imageUrl =
        req.body?.image_url !== undefined ? sanitizeImageUrl(req.body.image_url) : existing.image_url;
      const isAvailable =
        req.body?.is_available !== undefined ? (req.body.is_available ? 1 : 0) : existing.is_available;
      const isActive =
        req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
      const isAddon =
        req.body?.is_addon !== undefined ? (req.body.is_addon ? 1 : 0) : existing.is_addon;
      const needsPriceConfirm =
        req.body?.needs_price_confirm !== undefined
          ? req.body.needs_price_confirm
            ? 1
            : 0
          : existing.needs_price_confirm;
      const sortOrder =
        req.body?.sort_order !== undefined && Number.isFinite(Number(req.body.sort_order))
          ? Number(req.body.sort_order)
          : existing.sort_order;
      const optionsJson =
        req.body?.options !== undefined
          ? JSON.stringify(Array.isArray(req.body.options) ? req.body.options : [])
          : existing.options_json;

      if (!nameEn || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ error: 'Valid name and non-negative price are required.' });
      }

      await db.run(
        `UPDATE menu_items
         SET category_id = ?, name_en = ?, name_am = ?, description = ?, price = ?, image_url = ?,
             is_available = ?, is_active = ?, is_addon = ?, needs_price_confirm = ?, options_json = ?, sort_order = ?
         WHERE id = ?`,
        [
          categoryId,
          nameEn,
          nameAm,
          description,
          price,
          imageUrl,
          isAvailable,
          isActive,
          isAddon,
          needsPriceConfirm,
          optionsJson,
          sortOrder,
          id,
        ]
      );

      await logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'update_menu_item',
        entity: 'menu_item',
        entityId: id,
        oldValue: `${existing.name_en} (${existing.price}, active:${existing.is_active}, avail:${existing.is_available})`,
        newValue: `${nameEn} (${price}, active:${isActive}, avail:${isAvailable})`,
      });

      hub.broadcastStaff('item_updated', { id });
      const updated = await db.get('SELECT * FROM menu_items WHERE id = ?', [id]);
      return res.json({ item: formatMenuItem(updated) });
    })
  );

  router.delete(
    '/items/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const existing = await db.get('SELECT * FROM menu_items WHERE id = ?', [id]);
      if (!existing) return res.status(404).json({ error: 'Menu item not found.' });

      await db.run('DELETE FROM menu_items WHERE id = ?', [id]);
      await logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'delete_menu_item',
        entity: 'menu_item',
        entityId: id,
        oldValue: `${existing.name_en} (${existing.price})`,
      });
      hub.broadcastStaff('item_updated', { id });
      return res.json({ ok: true });
    })
  );

  // --- Tables & QR Token Management ---
  router.get(
    '/tables',
    asyncHandler(async (req, res) => {
      const tables = (await db.all('SELECT * FROM dining_tables ORDER BY number ASC')).map((t) => ({
        ...t,
        is_active: Boolean(t.is_active),
      }));
      return res.json({ tables });
    })
  );

  router.post(
    '/tables',
    asyncHandler(async (req, res) => {
      const number = Number(req.body?.number);
      if (!Number.isInteger(number) || number < 1 || number > 500) {
        return res.status(400).json({ error: 'Table number must be a whole number between 1 and 500.' });
      }
      const label = String(req.body?.label || `Table ${String(number).padStart(2, '0')}`).trim().slice(0, 40);
      const token = generateQrToken();
      try {
        const info = await db.run(
          'INSERT INTO dining_tables (number, label, qr_token, is_active) VALUES (?, ?, ?, 1) RETURNING id',
          [number, label, token]
        );
        const newId = Number(info.lastInsertRowid);
        await logActivity(db, {
          userId: req.user.id,
          actorName: req.user.name,
          action: 'create_table',
          entity: 'dining_table',
          entityId: newId,
          newValue: label,
        });
        const created = await db.get('SELECT * FROM dining_tables WHERE id = ?', [newId]);
        return res.status(201).json({ table: { ...created, is_active: Boolean(created.is_active) } });
      } catch {
        return res.status(409).json({ error: `Table ${number} already exists.` });
      }
    })
  );

  router.patch(
    '/tables/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const existing = await db.get('SELECT * FROM dining_tables WHERE id = ?', [id]);
      if (!existing) return res.status(404).json({ error: 'Table not found.' });

      const label = req.body?.label !== undefined ? String(req.body.label).trim().slice(0, 40) : existing.label;
      const isActive =
        req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

      await db.run('UPDATE dining_tables SET label = ?, is_active = ? WHERE id = ?', [
        label || existing.label,
        isActive,
        id,
      ]);
      await logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'update_table',
        entity: 'dining_table',
        entityId: id,
        oldValue: `${existing.label} (active:${existing.is_active})`,
        newValue: `${label || existing.label} (active:${isActive})`,
      });

      const updated = await db.get('SELECT * FROM dining_tables WHERE id = ?', [id]);
      return res.json({ table: { ...updated, is_active: Boolean(updated.is_active) } });
    })
  );

  router.post(
    '/tables/:id/regenerate-token',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const existing = await db.get('SELECT * FROM dining_tables WHERE id = ?', [id]);
      if (!existing) return res.status(404).json({ error: 'Table not found.' });

      const nextToken = generateQrToken();
      await db.run('UPDATE dining_tables SET qr_token = ? WHERE id = ?', [nextToken, id]);
      await logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'regenerate_qr_token',
        entity: 'dining_table',
        entityId: id,
        oldValue: existing.qr_token.slice(0, 8) + '...',
        newValue: nextToken.slice(0, 8) + '...',
      });

      const updated = await db.get('SELECT * FROM dining_tables WHERE id = ?', [id]);
      return res.json({ table: { ...updated, is_active: Boolean(updated.is_active) } });
    })
  );

  // --- Staff Management ---
  router.get(
    '/staff',
    asyncHandler(async (req, res) => {
      const users = (
        await db.all(
          'SELECT id, name, username, phone, role, is_active, last_login_at, created_at FROM users ORDER BY role ASC, id ASC'
        )
      ).map((u) => ({ ...u, is_active: Boolean(u.is_active) }));
      return res.json({ staff: users });
    })
  );

  router.post(
    '/staff',
    asyncHandler(async (req, res) => {
      const name = String(req.body?.name || '').trim().slice(0, 80);
      const username = String(req.body?.username || '').trim().slice(0, 60);
      const phone = String(req.body?.phone || '').trim().slice(0, 40);
      const password = String(req.body?.password || '');
      const role = req.body?.role === 'manager' ? 'manager' : 'staff';

      if (!name || !username || password.length < 6) {
        return res.status(400).json({ error: 'Name, username, and a password (min 6 chars) are required.' });
      }

      try {
        const info = await db.run(
          'INSERT INTO users (name, username, phone, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, 1) RETURNING id',
          [name, username, phone, hashPassword(password), role]
        );

        const newId = Number(info.lastInsertRowid);
        await logActivity(db, {
          userId: req.user.id,
          actorName: req.user.name,
          action: 'create_staff_account',
          entity: 'user',
          entityId: newId,
          newValue: `${username} (${role})`,
        });
        const created = await db.get(
          'SELECT id, name, username, phone, role, is_active, last_login_at, created_at FROM users WHERE id = ?',
          [newId]
        );
        return res.status(201).json({ user: { ...created, is_active: Boolean(created.is_active) } });
      } catch {
        return res.status(409).json({ error: 'Username is already taken.' });
      }
    })
  );

  router.patch(
    '/staff/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const existing = await db.get('SELECT * FROM users WHERE id = ?', [id]);
      if (!existing) return res.status(404).json({ error: 'Staff account not found.' });

      const name = req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 80) : existing.name;
      const phone = req.body?.phone !== undefined ? String(req.body.phone).trim().slice(0, 40) : existing.phone;
      const role =
        req.body?.role === 'manager' || req.body?.role === 'staff' ? req.body.role : existing.role;
      const isActive =
        req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

      if (id === req.user.id && (!isActive || role !== 'manager')) {
        return res.status(400).json({ error: 'You cannot disable or demote your own active manager account.' });
      }

      let passwordHash = existing.password_hash;
      let passwordChanged = false;
      if (req.body?.new_password) {
        const pwd = String(req.body.new_password);
        if (pwd.length < 6) {
          return res.status(400).json({ error: 'New password must be at least 6 characters.' });
        }
        passwordHash = hashPassword(pwd);
        passwordChanged = true;
      }

      await db.run(
        'UPDATE users SET name = ?, phone = ?, role = ?, is_active = ?, password_hash = ? WHERE id = ?',
        [name || existing.name, phone, role, isActive, passwordHash, id]
      );

      await logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: passwordChanged ? 'reset_staff_password' : 'update_staff_account',
        entity: 'user',
        entityId: id,
        oldValue: `${existing.role}, active:${existing.is_active}`,
        newValue: `${role}, active:${isActive}`,
      });

      const updated = await db.get(
        'SELECT id, name, username, phone, role, is_active, last_login_at, created_at FROM users WHERE id = ?',
        [id]
      );
      return res.json({ user: { ...updated, is_active: Boolean(updated.is_active) } });
    })
  );

  // --- Reports & Activity ---
  router.get(
    '/reports',
    asyncHandler(async (req, res) => {
      const period = ['today', 'week', 'month'].includes(req.query.period) ? req.query.period : 'today';
      const sinceIso = getPeriodStartIso(period);

      const [orders, bestSellingRows, waiterStats] = await Promise.all([
        db.all('SELECT status, total, placed_at FROM orders WHERE placed_at >= ?', [sinceIso]),
        db.all(
          `SELECT oi.name_snapshot AS name,
                  SUM(oi.quantity) AS total_qty,
                  SUM(oi.line_total) AS total_revenue
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           WHERE o.status != 'cancelled' AND o.placed_at >= ?
           GROUP BY oi.name_snapshot
           ORDER BY total_qty DESC, total_revenue DESC
           LIMIT 10`,
          [sinceIso]
        ),
        db.get(
          `SELECT
             COUNT(*) AS total_calls,
             SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_calls
           FROM waiter_calls
           WHERE created_at >= ?`,
          [sinceIso]
        ),
      ]);

      let cancelledOrders = 0;
      let validOrders = 0;
      let totalSales = 0;
      const hoursMap = new Map();

      for (const o of orders) {
        if (o.status === 'cancelled') {
          cancelledOrders += 1;
          continue;
        }
        validOrders += 1;
        const amt = Number(o.total || 0);
        totalSales += amt;

        const dt = new Date(o.placed_at);
        if (!Number.isNaN(dt.getTime())) {
          const hour = String(dt.getHours()).padStart(2, '0');
          const cur = hoursMap.get(hour) || { hour, order_count: 0, revenue: 0 };
          cur.order_count += 1;
          cur.revenue += amt;
          hoursMap.set(hour, cur);
        }
      }

      const avgOrderValue = validOrders > 0 ? totalSales / validOrders : 0;
      const busiestHours = [...hoursMap.values()]
        .sort((a, b) => a.hour.localeCompare(b.hour))
        .map((h) => ({ ...h, revenue: Math.round(h.revenue * 100) / 100 }));

      return res.json({
        period,
        summary: {
          total_orders: orders.length,
          cancelled_orders: cancelledOrders,
          valid_orders: validOrders,
          total_sales: Math.round(totalSales * 100) / 100,
          avg_order_value: Math.round(avgOrderValue * 100) / 100,
          total_waiter_calls: Number(waiterStats?.total_calls || 0),
          pending_waiter_calls: Number(waiterStats?.pending_calls || 0),
        },
        bestSelling: bestSellingRows.map((r) => ({
          name: r.name,
          total_qty: Number(r.total_qty || 0),
          total_revenue: Math.round(Number(r.total_revenue || 0) * 100) / 100,
        })),
        busiestHours,
      });
    })
  );

  // Export CSV (Excel-friendly UTF-8 BOM)
  router.get(
    '/reports/export',
    asyncHandler(async (req, res) => {
      const period = ['today', 'week', 'month'].includes(req.query.period) ? req.query.period : 'month';
      const sinceIso = getPeriodStartIso(period);

      const [orders, orderItems] = await Promise.all([
        db.all(
          `SELECT o.id, o.order_no, dt.label AS table_label, o.status, o.total, o.customer_note,
                  o.cancelled_reason, o.placed_at
           FROM orders o
           JOIN dining_tables dt ON dt.id = o.table_id
           WHERE o.placed_at >= ?
           ORDER BY o.placed_at DESC`,
          [sinceIso]
        ),
        db.all(
          `SELECT oi.order_id, oi.quantity, oi.name_snapshot
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           WHERE o.placed_at >= ?
           ORDER BY oi.id ASC`,
          [sinceIso]
        ),
      ]);

      const itemsByOrder = new Map();
      for (const item of orderItems) {
        if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
        itemsByOrder.get(item.order_id).push(`${item.quantity}x ${item.name_snapshot}`);
      }

      const csvEscape = (v) => {
        const s = String(v ?? '');
        if (/[",\n\r]/.test(s)) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };

      const header = ['Order No', 'Table', 'Status', 'Total', 'Items', 'Customer Note', 'Cancel Reason', 'Placed At'];
      const lines = [header.join(',')];
      for (const r of orders) {
        lines.push(
          [
            r.order_no,
            r.table_label,
            r.status,
            r.total,
            (itemsByOrder.get(r.id) || []).join('; '),
            r.customer_note,
            r.cancelled_reason,
            r.placed_at,
          ]
            .map(csvEscape)
            .join(',')
        );
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="panda-house-orders-${period}.csv"`);
      return res.send('\uFEFF' + lines.join('\r\n'));
    })
  );

  // Activity Log
  router.get(
    '/activity-logs',
    asyncHandler(async (req, res) => {
      const logs = await db.all('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 120');
      return res.json({ logs });
    })
  );

  // Settings
  router.get(
    '/settings',
    asyncHandler(async (req, res) => {
      return res.json({ settings: await getSettingsMap(db) });
    })
  );

  router.patch(
    '/settings',
    asyncHandler(async (req, res) => {
      const allowedKeys = [
        'restaurant_name',
        'tagline',
        'phone',
        'currency_label',
        'payment_mode',
        'payment_instruction',
        'telebirr_enabled',
        'telebirr_account',
        'cbe_enabled',
        'cbe_account',
        'service_open',
        'allow_add_after_submit',
        'menu_notice',
      ];

      const current = await getSettingsMap(db);
      const changed = [];
      for (const key of allowedKeys) {
        if (req.body?.[key] !== undefined) {
          const nextVal = String(req.body[key]).trim().slice(0, 400);
          if (current[key] !== nextVal) {
            await db.run(
              'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
              [key, nextVal]
            );
            changed.push(`${key}: ${nextVal}`);
          }
        }
      }

      if (changed.length > 0) {
        await logActivity(db, {
          userId: req.user.id,
          actorName: req.user.name,
          action: 'update_settings',
          entity: 'settings',
          entityId: 'global',
          newValue: changed.join(' | ').slice(0, 300),
        });
      }

      return res.json({ settings: await getSettingsMap(db) });
    })
  );

  return router;
}
