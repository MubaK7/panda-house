import { logActivity } from './db.js';

export const ALLOWED_TRANSITIONS = {
  new: ['accepted', 'preparing', 'cancelled'],
  accepted: ['preparing', 'ready', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['served', 'cancelled'],
  served: [],
  cancelled: [],
};

export class HttpError extends Error {
  constructor(status, message, code = 'BAD_REQUEST') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * Fetch full order details including table info, items, and status logs.
 * @param {any} db
 * @param {number} orderId
 */
export async function getOrderWithDetails(db, orderId) {
  const order = await db.get(
    `SELECT o.*, dt.number AS table_number, dt.label AS table_label, dt.qr_token AS table_token,
            u.name AS accepted_by_name, cu.name AS created_by_name
     FROM orders o
     JOIN dining_tables dt ON dt.id = o.table_id
     LEFT JOIN users u ON u.id = o.accepted_by
     LEFT JOIN users cu ON cu.id = o.created_by_user_id
     WHERE o.id = ?`,
    [orderId]
  );
  if (!order) return null;

  const [itemRows, statusLogs] = await Promise.all([
    db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [orderId]),
    db.all(
      `SELECT l.*, u.name AS actor_name
       FROM order_status_logs l
       LEFT JOIN users u ON u.id = l.user_id
       WHERE l.order_id = ?
       ORDER BY l.id ASC`,
      [orderId]
    ),
  ]);

  const items = itemRows.map((row) => ({
    ...row,
    price_snapshot: Number(row.price_snapshot),
    line_total: Number(row.line_total),
    addons: safeParseJson(row.addons_json, []),
  }));

  return {
    ...order,
    subtotal: Number(order.subtotal),
    total: Number(order.total),
    is_takeaway: Boolean(order.is_takeaway),
    items,
    status_logs: statusLogs,
  };
}

/**
 * Batch-load full order details for multiple order IDs (avoids N+1 queries on serverless DB).
 */
export async function getOrdersByIds(db, orderIds) {
  if (!orderIds || orderIds.length === 0) return [];
  const placeholders = orderIds.map(() => '?').join(', ');

  const [orders, allItems, allLogs] = await Promise.all([
    db.all(
      `SELECT o.*, dt.number AS table_number, dt.label AS table_label, dt.qr_token AS table_token,
              u.name AS accepted_by_name, cu.name AS created_by_name
       FROM orders o
       JOIN dining_tables dt ON dt.id = o.table_id
       LEFT JOIN users u ON u.id = o.accepted_by
       LEFT JOIN users cu ON cu.id = o.created_by_user_id
       WHERE o.id IN (${placeholders})`,
      orderIds
    ),
    db.all(`SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`, orderIds),
    db.all(
      `SELECT l.*, u.name AS actor_name
       FROM order_status_logs l
       LEFT JOIN users u ON u.id = l.user_id
       WHERE l.order_id IN (${placeholders})
       ORDER BY l.id ASC`,
      orderIds
    ),
  ]);

  const itemsByOrder = new Map();
  for (const row of allItems) {
    if (!itemsByOrder.has(row.order_id)) itemsByOrder.set(row.order_id, []);
    itemsByOrder.get(row.order_id).push({
      ...row,
      price_snapshot: Number(row.price_snapshot),
      line_total: Number(row.line_total),
      addons: safeParseJson(row.addons_json, []),
    });
  }

  const logsByOrder = new Map();
  for (const row of allLogs) {
    if (!logsByOrder.has(row.order_id)) logsByOrder.set(row.order_id, []);
    logsByOrder.get(row.order_id).push(row);
  }

  const byId = new Map();
  for (const o of orders) {
    byId.set(o.id, {
      ...o,
      subtotal: Number(o.subtotal),
      total: Number(o.total),
      is_takeaway: Boolean(o.is_takeaway),
      items: itemsByOrder.get(o.id) || [],
      status_logs: logsByOrder.get(o.id) || [],
    });
  }

  return orderIds.map((id) => byId.get(id)).filter(Boolean);
}

/**
 * Create an order inside a transaction, validating availability and recalculating all prices server-side.
 */
export async function createOrderInDb(
  db,
  { tableId, items, customerNote = '', isTakeaway = false, createdByUser = null }
) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Your cart is empty. Add at least one item.', 'EMPTY_CART');
  }
  if (items.length > 50) {
    throw new HttpError(400, 'Too many line items in a single order.', 'TOO_MANY_ITEMS');
  }

  const sanitizedCustomerNote = String(customerNote || '').trim().slice(0, 300);

  const selectItemSql =
    'SELECT id, name_en, price, is_available, is_active, is_addon, options_json FROM menu_items WHERE id = ?';

  const resolvedLines = [];
  let subtotal = 0;

  for (const rawLine of items) {
    const menuItemId = Number(rawLine?.menuItemId);
    const quantity = Number(rawLine?.quantity);
    if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
      throw new HttpError(400, 'Invalid menu item selected.', 'INVALID_ITEM');
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 30) {
      throw new HttpError(400, 'Quantity must be between 1 and 30.', 'INVALID_QUANTITY');
    }

    const dbItem = await db.get(selectItemSql, [menuItemId]);
    if (!dbItem || !dbItem.is_active) {
      throw new HttpError(400, 'One of the selected items is no longer on the menu.', 'ITEM_NOT_FOUND');
    }
    if (!dbItem.is_available) {
      throw new HttpError(
        409,
        `"${dbItem.name_en}" is currently sold out and cannot be ordered.`,
        'ITEM_UNAVAILABLE'
      );
    }

    const configuredOptions = safeParseJson(dbItem.options_json, []);
    const selectedOptionIds = Array.isArray(rawLine?.optionIds)
      ? rawLine.optionIds.map(String)
      : [];
    const selectedAddonIds = Array.isArray(rawLine?.addonIds)
      ? rawLine.addonIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
      : [];

    const appliedAddons = [];
    let addonsUnitSum = 0;

    // Resolve item-level options (e.g. spicy, no-onion, size)
    for (const optId of selectedOptionIds) {
      const opt = configuredOptions.find((o) => String(o.id) === optId);
      if (opt) {
        const delta = Number(opt.priceDelta || 0);
        addonsUnitSum += delta;
        appliedAddons.push({ type: 'option', id: opt.id, name: opt.label, price: delta });
      }
    }

    // Resolve menu add-ons (e.g. Extra Mayo, Extra Cheese, Takeaway Box)
    for (const addonId of selectedAddonIds) {
      const addonItem = await db.get(selectItemSql, [addonId]);
      if (!addonItem || !addonItem.is_active || !addonItem.is_addon) {
        throw new HttpError(400, 'Invalid add-on selected.', 'INVALID_ADDON');
      }
      if (!addonItem.is_available) {
        throw new HttpError(
          409,
          `Add-on "${addonItem.name_en}" is currently unavailable.`,
          'ADDON_UNAVAILABLE'
        );
      }
      addonsUnitSum += Number(addonItem.price);
      appliedAddons.push({
        type: 'addon',
        id: addonItem.id,
        name: addonItem.name_en,
        price: Number(addonItem.price),
      });
    }

    const unitPrice = Number(dbItem.price) + addonsUnitSum;
    const lineTotal = Math.round(unitPrice * quantity * 100) / 100;
    subtotal += lineTotal;

    resolvedLines.push({
      menuItemId: dbItem.id,
      nameSnapshot: dbItem.name_en,
      priceSnapshot: Number(dbItem.price),
      quantity,
      note: String(rawLine?.note || '').trim().slice(0, 160),
      addonsJson: JSON.stringify(appliedAddons),
      lineTotal,
    });
  }

  subtotal = Math.round(subtotal * 100) / 100;
  const total = subtotal;

  const orderId = await db.transaction(async (tx) => {
    if (tx.isPostgres) {
      await tx.exec('LOCK TABLE orders IN EXCLUSIVE MODE');
    }
    const nextIdRow = await tx.get('SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM orders');
    const orderNo = `PH-${String(nextIdRow.next_id).padStart(4, '0')}`;

    const info = await tx.run(
      `INSERT INTO orders (order_no, table_id, status, customer_note, subtotal, total, is_takeaway, created_by_user_id)
       VALUES (?, ?, 'new', ?, ?, ?, ?, ?)
       RETURNING id`,
      [
        orderNo,
        tableId,
        sanitizedCustomerNote,
        subtotal,
        total,
        isTakeaway ? 1 : 0,
        createdByUser ? createdByUser.id : null,
      ]
    );

    const newOrderId = Number(info.lastInsertRowid);

    for (const line of resolvedLines) {
      await tx.run(
        `INSERT INTO order_items (order_id, menu_item_id, name_snapshot, price_snapshot, quantity, note, addons_json, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newOrderId,
          line.menuItemId,
          line.nameSnapshot,
          line.priceSnapshot,
          line.quantity,
          line.note,
          line.addonsJson,
          line.lineTotal,
        ]
      );
    }

    await tx.run(
      'INSERT INTO order_status_logs (order_id, from_status, to_status, user_id, note) VALUES (?, NULL, ?, ?, ?)',
      [
        newOrderId,
        'new',
        createdByUser ? createdByUser.id : null,
        createdByUser ? 'Manual walk-in order created by staff' : 'Placed via table QR code',
      ]
    );

    if (createdByUser) {
      await logActivity(tx, {
        userId: createdByUser.id,
        actorName: createdByUser.name,
        action: 'create_manual_order',
        entity: 'order',
        entityId: orderNo,
        newValue: `Table #${tableId}, Total ${total}`,
      });
    }

    return newOrderId;
  });

  return getOrderWithDetails(db, orderId);
}

/**
 * Transition an order's status with strict state-machine validation and logging.
 */
export async function updateOrderStatusInDb(db, { orderId, toStatus, user, reason = '' }) {
  const order = await db.get('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!order) {
    throw new HttpError(404, 'Order not found.', 'ORDER_NOT_FOUND');
  }
  const allowed = ALLOWED_TRANSITIONS[order.status] || [];
  if (!allowed.includes(toStatus)) {
    throw new HttpError(
      400,
      `Cannot move order from "${order.status}" to "${toStatus}".`,
      'INVALID_TRANSITION'
    );
  }

  const trimmedReason = String(reason || '').trim().slice(0, 200);
  if (toStatus === 'cancelled' && !trimmedReason) {
    throw new HttpError(400, 'Please enter a reason when cancelling an order.', 'REASON_REQUIRED');
  }

  await db.transaction(async (tx) => {
    const acceptedBy = order.accepted_by || (toStatus !== 'cancelled' ? user.id : null);
    const servedAtSql = toStatus === 'served' ? 'CURRENT_TIMESTAMP' : 'served_at';

    await tx.run(
      `UPDATE orders
       SET status = ?,
           accepted_by = ?,
           served_at = ${servedAtSql},
           cancelled_reason = CASE WHEN ? = 'cancelled' THEN ? ELSE cancelled_reason END
       WHERE id = ?`,
      [toStatus, acceptedBy, toStatus, trimmedReason, orderId]
    );

    await tx.run(
      'INSERT INTO order_status_logs (order_id, from_status, to_status, user_id, note) VALUES (?, ?, ?, ?, ?)',
      [orderId, order.status, toStatus, user.id, trimmedReason]
    );

    await logActivity(tx, {
      userId: user.id,
      actorName: user.name,
      action: 'update_order_status',
      entity: 'order',
      entityId: order.order_no,
      oldValue: order.status,
      newValue: toStatus + (trimmedReason ? ` (${trimmedReason})` : ''),
    });
  });

  return getOrderWithDetails(db, orderId);
}

export function safeParseJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}
