import express from 'express';
import { generateQrToken, hashPassword } from '../auth.js';
import { getSettingsMap, logActivity } from '../db.js';
import { safeParseJson } from '../orders-service.js';
import { requireRole } from './auth.js';

export function createAdminRouter(db, hub) {
  const router = express.Router();
  router.use(requireRole(db, ['manager']));

  // --- Categories CRUD ---
  router.get('/categories', (req, res) => {
    const categories = db
      .prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC')
      .all()
      .map((c) => ({ ...c, is_active: Boolean(c.is_active) }));
    return res.json({ categories });
  });

  router.post('/categories', (req, res) => {
    const nameEn = String(req.body?.name_en || '').trim().slice(0, 80);
    const nameAm = String(req.body?.name_am || '').trim().slice(0, 80);
    const sortOrder = Number(req.body?.sort_order ?? 10);
    if (!nameEn) {
      return res.status(400).json({ error: 'Category name is required.' });
    }
    try {
      const info = db
        .prepare('INSERT INTO categories (name_en, name_am, sort_order, is_active) VALUES (?, ?, ?, 1)')
        .run(nameEn, nameAm, Number.isFinite(sortOrder) ? sortOrder : 10);
      logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'create_category',
        entity: 'category',
        entityId: Number(info.lastInsertRowid),
        newValue: nameEn,
      });
      const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(info.lastInsertRowid));
      return res.status(201).json({ category: { ...category, is_active: Boolean(category.is_active) } });
    } catch {
      return res.status(409).json({ error: 'A category with that name already exists.' });
    }
  });

  router.patch('/categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Category not found.' });

    const nameEn = req.body?.name_en !== undefined ? String(req.body.name_en).trim().slice(0, 80) : existing.name_en;
    const nameAm = req.body?.name_am !== undefined ? String(req.body.name_am).trim().slice(0, 80) : existing.name_am;
    const sortOrder =
      req.body?.sort_order !== undefined && Number.isFinite(Number(req.body.sort_order))
        ? Number(req.body.sort_order)
        : existing.sort_order;
    const isActive =
      req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

    if (!nameEn) return res.status(400).json({ error: 'Category name cannot be empty.' });

    db.prepare('UPDATE categories SET name_en = ?, name_am = ?, sort_order = ?, is_active = ? WHERE id = ?').run(
      nameEn,
      nameAm,
      sortOrder,
      isActive,
      id
    );

    logActivity(db, {
      userId: req.user.id,
      actorName: req.user.name,
      action: 'update_category',
      entity: 'category',
      entityId: id,
      oldValue: existing.name_en,
      newValue: nameEn,
    });

    const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    return res.json({ category: { ...updated, is_active: Boolean(updated.is_active) } });
  });

  router.delete('/categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Category not found.' });
    const count = db.prepare('SELECT COUNT(*) AS cnt FROM menu_items WHERE category_id = ?').get(id).cnt;
    if (count > 0) {
      return res.status(409).json({ error: 'Move or delete items in this category before deleting it.' });
    }
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    logActivity(db, {
      userId: req.user.id,
      actorName: req.user.name,
      action: 'delete_category',
      entity: 'category',
      entityId: id,
      oldValue: existing.name_en,
    });
    return res.json({ ok: true });
  });

  // --- Menu Items CRUD ---
  router.get('/items', (req, res) => {
    const items = db
      .prepare(
        `SELECT m.*, c.name_en AS category_name
         FROM menu_items m
         JOIN categories c ON c.id = m.category_id
         ORDER BY c.sort_order ASC, m.sort_order ASC, m.id ASC`
      )
      .all()
      .map((item) => ({
        ...item,
        is_available: Boolean(item.is_available),
        is_active: Boolean(item.is_active),
        is_addon: Boolean(item.is_addon),
        needs_price_confirm: Boolean(item.needs_price_confirm),
        options: safeParseJson(item.options_json, []),
      }));
    return res.json({ items });
  });

  function sanitizeImageUrl(raw) {
    const val = String(raw || '').trim();
    if (!val) return '';
    if (val.startsWith('data:image/')) {
      return val.length <= 450000 ? val : val.slice(0, 450000);
    }
    return val.slice(0, 1000);
  }

  router.post('/items', (req, res) => {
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

    const cat = db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId);
    if (!cat) return res.status(400).json({ error: 'Selected category does not exist.' });

    const info = db
      .prepare(
        `INSERT INTO menu_items (
          category_id, name_en, name_am, description, price, image_url,
          is_available, is_active, is_addon, needs_price_confirm, options_json, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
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
        Number.isFinite(sortOrder) ? sortOrder : 10
      );

    const newId = Number(info.lastInsertRowid);
    logActivity(db, {
      userId: req.user.id,
      actorName: req.user.name,
      action: 'create_menu_item',
      entity: 'menu_item',
      entityId: newId,
      newValue: `${nameEn} (${price})`,
    });
    hub.broadcastStaff('item_updated', { id: newId });

    const created = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(newId);
    return res.status(201).json({
      item: {
        ...created,
        is_available: Boolean(created.is_available),
        is_active: Boolean(created.is_active),
        is_addon: Boolean(created.is_addon),
        needs_price_confirm: Boolean(created.needs_price_confirm),
        options: safeParseJson(created.options_json, []),
      },
    });
  });

  router.patch('/items/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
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

    db.prepare(
      `UPDATE menu_items
       SET category_id = ?, name_en = ?, name_am = ?, description = ?, price = ?, image_url = ?,
           is_available = ?, is_active = ?, is_addon = ?, needs_price_confirm = ?, options_json = ?, sort_order = ?
       WHERE id = ?`
    ).run(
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
      id
    );

    logActivity(db, {
      userId: req.user.id,
      actorName: req.user.name,
      action: 'update_menu_item',
      entity: 'menu_item',
      entityId: id,
      oldValue: `${existing.name_en} (${existing.price}, active:${existing.is_active}, avail:${existing.is_available})`,
      newValue: `${nameEn} (${price}, active:${isActive}, avail:${isAvailable})`,
    });

    hub.broadcastStaff('item_updated', { id });
    const updated = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
    return res.json({
      item: {
        ...updated,
        is_available: Boolean(updated.is_available),
        is_active: Boolean(updated.is_active),
        is_addon: Boolean(updated.is_addon),
        needs_price_confirm: Boolean(updated.needs_price_confirm),
        options: safeParseJson(updated.options_json, []),
      },
    });
  });

  router.delete('/items/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Menu item not found.' });

    db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
    logActivity(db, {
      userId: req.user.id,
      actorName: req.user.name,
      action: 'delete_menu_item',
      entity: 'menu_item',
      entityId: id,
      oldValue: `${existing.name_en} (${existing.price})`,
    });
    hub.broadcastStaff('item_updated', { id });
    return res.json({ ok: true });
  });

  // --- Tables & QR Token Management ---
  router.get('/tables', (req, res) => {
    const tables = db
      .prepare('SELECT * FROM dining_tables ORDER BY number ASC')
      .all()
      .map((t) => ({ ...t, is_active: Boolean(t.is_active) }));
    return res.json({ tables });
  });

  router.post('/tables', (req, res) => {
    const number = Number(req.body?.number);
    if (!Number.isInteger(number) || number < 1 || number > 500) {
      return res.status(400).json({ error: 'Table number must be a whole number between 1 and 500.' });
    }
    const label = String(req.body?.label || `Table ${String(number).padStart(2, '0')}`).trim().slice(0, 40);
    const token = generateQrToken();
    try {
      const info = db
        .prepare('INSERT INTO dining_tables (number, label, qr_token, is_active) VALUES (?, ?, ?, 1)')
        .run(number, label, token);
      logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'create_table',
        entity: 'dining_table',
        entityId: Number(info.lastInsertRowid),
        newValue: label,
      });
      const created = db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(Number(info.lastInsertRowid));
      return res.status(201).json({ table: { ...created, is_active: Boolean(created.is_active) } });
    } catch {
      return res.status(409).json({ error: `Table ${number} already exists.` });
    }
  });

  router.patch('/tables/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Table not found.' });

    const label = req.body?.label !== undefined ? String(req.body.label).trim().slice(0, 40) : existing.label;
    const isActive =
      req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

    db.prepare('UPDATE dining_tables SET label = ?, is_active = ? WHERE id = ?').run(label || existing.label, isActive, id);
    logActivity(db, {
      userId: req.user.id,
      actorName: req.user.name,
      action: 'update_table',
      entity: 'dining_table',
      entityId: id,
      oldValue: `${existing.label} (active:${existing.is_active})`,
      newValue: `${label || existing.label} (active:${isActive})`,
    });

    const updated = db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(id);
    return res.json({ table: { ...updated, is_active: Boolean(updated.is_active) } });
  });

  router.post('/tables/:id/regenerate-token', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Table not found.' });

    const nextToken = generateQrToken();
    db.prepare('UPDATE dining_tables SET qr_token = ? WHERE id = ?').run(nextToken, id);
    logActivity(db, {
      userId: req.user.id,
      actorName: req.user.name,
      action: 'regenerate_qr_token',
      entity: 'dining_table',
      entityId: id,
      oldValue: existing.qr_token.slice(0, 8) + '...',
      newValue: nextToken.slice(0, 8) + '...',
    });

    const updated = db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(id);
    return res.json({ table: { ...updated, is_active: Boolean(updated.is_active) } });
  });

  // --- Staff Management ---
  router.get('/staff', (req, res) => {
    const users = db
      .prepare('SELECT id, name, username, phone, role, is_active, last_login_at, created_at FROM users ORDER BY role ASC, id ASC')
      .all()
      .map((u) => ({ ...u, is_active: Boolean(u.is_active) }));
    return res.json({ staff: users });
  });

  router.post('/staff', (req, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const username = String(req.body?.username || '').trim().slice(0, 60);
    const phone = String(req.body?.phone || '').trim().slice(0, 40);
    const password = String(req.body?.password || '');
    const role = req.body?.role === 'manager' ? 'manager' : 'staff';

    if (!name || !username || password.length < 6) {
      return res.status(400).json({ error: 'Name, username, and a password (min 6 chars) are required.' });
    }

    try {
      const info = db
        .prepare(
          'INSERT INTO users (name, username, phone, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, 1)'
        )
        .run(name, username, phone, hashPassword(password), role);

      const newId = Number(info.lastInsertRowid);
      logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'create_staff_account',
        entity: 'user',
        entityId: newId,
        newValue: `${username} (${role})`,
      });
      const created = db
        .prepare('SELECT id, name, username, phone, role, is_active, last_login_at, created_at FROM users WHERE id = ?')
        .get(newId);
      return res.status(201).json({ user: { ...created, is_active: Boolean(created.is_active) } });
    } catch {
      return res.status(409).json({ error: 'Username is already taken.' });
    }
  });

  router.patch('/staff/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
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

    db.prepare('UPDATE users SET name = ?, phone = ?, role = ?, is_active = ?, password_hash = ? WHERE id = ?').run(
      name || existing.name,
      phone,
      role,
      isActive,
      passwordHash,
      id
    );

    logActivity(db, {
      userId: req.user.id,
      actorName: req.user.name,
      action: passwordChanged ? 'reset_staff_password' : 'update_staff_account',
      entity: 'user',
      entityId: id,
      oldValue: `${existing.role}, active:${existing.is_active}`,
      newValue: `${role}, active:${isActive}`,
    });

    const updated = db
      .prepare('SELECT id, name, username, phone, role, is_active, last_login_at, created_at FROM users WHERE id = ?')
      .get(id);
    return res.json({ user: { ...updated, is_active: Boolean(updated.is_active) } });
  });

  // --- Reports & Activity ---
  router.get('/reports', (req, res) => {
    const period = ['today', 'week', 'month'].includes(req.query.period) ? req.query.period : 'today';
    const whereClause =
      period === 'today'
        ? "date(placed_at, 'localtime') = date('now', 'localtime')"
        : period === 'week'
          ? "placed_at >= datetime('now', '-7 days')"
          : "placed_at >= datetime('now', '-30 days')";

    const summary = db
      .prepare(
        `SELECT
           COUNT(*) AS total_orders,
           SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_orders,
           SUM(CASE WHEN status != 'cancelled' THEN 1 ELSE 0 END) AS valid_orders,
           COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END), 0) AS total_sales,
           COALESCE(AVG(CASE WHEN status != 'cancelled' THEN total END), 0) AS avg_order_value
         FROM orders
         WHERE ${whereClause}`
      )
      .get();

    const bestSelling = db
      .prepare(
        `SELECT oi.name_snapshot AS name,
                SUM(oi.quantity) AS total_qty,
                SUM(oi.line_total) AS total_revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status != 'cancelled' AND ${whereClause.replace(/placed_at/g, 'o.placed_at')}
         GROUP BY oi.name_snapshot
         ORDER BY total_qty DESC, total_revenue DESC
         LIMIT 10`
      )
      .all();

    const busiestHours = db
      .prepare(
        `SELECT strftime('%H', placed_at, 'localtime') AS hour,
                COUNT(*) AS order_count,
                COALESCE(SUM(total), 0) AS revenue
         FROM orders
         WHERE status != 'cancelled' AND ${whereClause}
         GROUP BY hour
         ORDER BY hour ASC`
      )
      .all();

    const waiterStats = db
      .prepare(
        `SELECT
           COUNT(*) AS total_calls,
           SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_calls
         FROM waiter_calls
         WHERE ${whereClause.replace(/placed_at/g, 'created_at')}`
      )
      .get();

    return res.json({
      period,
      summary: {
        total_orders: summary.total_orders || 0,
        cancelled_orders: summary.cancelled_orders || 0,
        valid_orders: summary.valid_orders || 0,
        total_sales: Math.round((summary.total_sales || 0) * 100) / 100,
        avg_order_value: Math.round((summary.avg_order_value || 0) * 100) / 100,
        total_waiter_calls: waiterStats.total_calls || 0,
        pending_waiter_calls: waiterStats.pending_calls || 0,
      },
      bestSelling,
      busiestHours,
    });
  });

  // Export CSV (Excel-friendly UTF-8 BOM)
  router.get('/reports/export', (req, res) => {
    const period = ['today', 'week', 'month'].includes(req.query.period) ? req.query.period : 'month';
    const whereClause =
      period === 'today'
        ? "date(o.placed_at, 'localtime') = date('now', 'localtime')"
        : period === 'week'
          ? "o.placed_at >= datetime('now', '-7 days')"
          : "o.placed_at >= datetime('now', '-30 days')";

    const rows = db
      .prepare(
        `SELECT o.order_no, dt.label AS table_label, o.status, o.total, o.customer_note,
                o.cancelled_reason, o.placed_at,
                GROUP_CONCAT(oi.quantity || 'x ' || oi.name_snapshot, '; ') AS items_summary
         FROM orders o
         JOIN dining_tables dt ON dt.id = o.table_id
         LEFT JOIN order_items oi ON oi.order_id = o.id
         WHERE ${whereClause}
         GROUP BY o.id
         ORDER BY o.placed_at DESC`
      )
      .all();

    const csvEscape = (v) => {
      const s = String(v ?? '');
      if (/[",\n\r]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const header = ['Order No', 'Table', 'Status', 'Total', 'Items', 'Customer Note', 'Cancel Reason', 'Placed At'];
    const lines = [header.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.order_no,
          r.table_label,
          r.status,
          r.total,
          r.items_summary,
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
  });

  // Activity Log
  router.get('/activity-logs', (req, res) => {
    const logs = db
      .prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 120')
      .all();
    return res.json({ logs });
  });

  // Settings
  router.get('/settings', (req, res) => {
    return res.json({ settings: getSettingsMap(db) });
  });

  router.patch('/settings', (req, res) => {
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

    const current = getSettingsMap(db);
    const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');

    const changed = [];
    for (const key of allowedKeys) {
      if (req.body?.[key] !== undefined) {
        const nextVal = String(req.body[key]).trim().slice(0, 400);
        if (current[key] !== nextVal) {
          upsert.run(key, nextVal);
          changed.push(`${key}: ${nextVal}`);
        }
      }
    }

    if (changed.length > 0) {
      logActivity(db, {
        userId: req.user.id,
        actorName: req.user.name,
        action: 'update_settings',
        entity: 'settings',
        entityId: 'global',
        newValue: changed.join(' | ').slice(0, 300),
      });
    }

    return res.json({ settings: getSettingsMap(db) });
  });

  return router;
}
