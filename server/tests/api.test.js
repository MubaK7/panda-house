import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { toPostgresSql } from '../db-adapter.js';

let server;
let db;
let baseUrl;
let tempDir;

async function jsonFetch(urlPath, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, data: json, cookie: setCookie ? setCookie.split(';')[0] : null };
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panda-house-test-'));
  const dbPath = path.join(tempDir, 'test.db');
  const created = await createApp({
    dbPath,
    rateLimits: { orderMaxRequests: 100, waiterCallMaxRequests: 100, loginMaxRequests: 100 },
  });
  db = created.db;
  const app = created.app;
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (db) {
    await db.close();
  }
  if (tempDir) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe('Panda House QR Ordering API', () => {
  let table8Token = '';
  let burgerId = 0;
  let addonMayoId = 0;
  let createdOrderId = 0;
  let createdOrderNo = '';
  let staffCookie = '';
  let managerCookie = '';

  it('seeds 20 active tables with unique 24-char tokens and initial menu', async () => {
    const overview = await jsonFetch('/api/public/overview');
    assert.equal(overview.status, 200);
    assert.equal(overview.data.tables.length, 20);
    const tokens = new Set(overview.data.tables.map((t) => t.qr_token));
    assert.equal(tokens.size, 20);
    for (const tok of tokens) {
      assert.ok(tok.length >= 24, `Expected >=24 char token, got ${tok.length}`);
    }
    const table8 = overview.data.tables.find((t) => t.number === 8);
    assert.ok(table8);
    table8Token = table8.qr_token;

    const menuRes = await jsonFetch(`/api/t/${table8Token}`);
    assert.equal(menuRes.status, 200);
    assert.equal(menuRes.data.table.number, 8);
    assert.ok(menuRes.data.categories.length >= 9);
    const cheeseBurger = menuRes.data.items.find((i) => i.name_en === 'Cheese Burger');
    const extraMayo = menuRes.data.items.find((i) => i.name_en === 'Extra Mayo');
    assert.ok(cheeseBurger);
    assert.ok(extraMayo);
    burgerId = cheeseBurger.id;
    addonMayoId = extraMayo.id;
  });

  it('rejects invalid table QR tokens with 404', async () => {
    const res = await jsonFetch('/api/t/non-existent-table-token');
    assert.equal(res.status, 404);
    assert.equal(res.data.code, 'INVALID_TABLE_QR');
  });

  it('places customer order with server-calculated totals and tracks status', async () => {
    const orderRes = await jsonFetch(`/api/t/${table8Token}/orders`, {
      method: 'POST',
      body: {
        customerNote: 'Bring ketchup please',
        isTakeaway: false,
        items: [
          {
            menuItemId: burgerId,
            quantity: 2,
            optionIds: ['no-onion'],
            addonIds: [addonMayoId],
            note: 'Well done',
            // Attempted price tampering should be ignored by server
            price: 1,
          },
        ],
      },
    });
    assert.equal(orderRes.status, 201);
    const order = orderRes.data.order;
    assert.equal(order.table_number, 8);
    assert.equal(order.status, 'new');
    // Cheese Burger (400) + Extra Mayo (50) = 450 * 2 = 900
    assert.equal(order.total, 900);
    createdOrderId = order.id;
    createdOrderNo = order.order_no;

    const trackRes = await jsonFetch(`/api/t/${table8Token}/orders/${createdOrderNo}`);
    assert.equal(trackRes.status, 200);
    assert.equal(trackRes.data.order.order_no, createdOrderNo);
  });

  it('creates waiter and bill requests for table 8 and enforces staff auth on protected routes', async () => {
    const callRes = await jsonFetch(`/api/t/${table8Token}/call-waiter`, {
      method: 'POST',
      body: { reason: 'Ready for the bill', note: 'Telebirr' },
    });
    assert.equal(callRes.status, 201);
    assert.equal(callRes.data.call.table_number, 8);
    assert.equal(callRes.data.call.status, 'pending');

    const billRes = await jsonFetch(`/api/t/${table8Token}/request-bill`, {
      method: 'POST',
      body: { paymentMethod: 'Telebirr', note: 'Bring receipt' },
    });
    assert.equal(billRes.status, 201);
    assert.equal(billRes.data.call.table_number, 8);
    assert.equal(billRes.data.call.reason, 'Bill Request');
    assert.equal(billRes.data.call.note, 'Pay via Telebirr · Bring receipt');

    const unauth = await jsonFetch('/api/staff/board');
    assert.equal(unauth.status, 401);
  });

  it('authenticates staff, prevents staff from opening /api/admin, and updates order + waiter call', async () => {
    const login = await jsonFetch('/api/auth/login', {
      method: 'POST',
      body: { username: 'staff1', password: 'panda-staff' },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.role, 'staff');
    staffCookie = login.cookie;

    const adminForbidden = await jsonFetch('/api/admin/tables', { cookie: staffCookie });
    assert.equal(adminForbidden.status, 403);

    const board = await jsonFetch('/api/staff/board', { cookie: staffCookie });
    assert.equal(board.status, 200);
    assert.ok(board.data.orders.some((o) => o.order_no === createdOrderNo));
    const pendingCall = board.data.waiterCalls.find((c) => c.table_number === 8 && c.status === 'pending');
    assert.ok(pendingCall);

    // Move order new -> accepted -> preparing -> ready -> served
    for (const nextStatus of ['accepted', 'preparing', 'ready', 'served']) {
      const upd = await jsonFetch(`/api/staff/orders/${createdOrderId}/status`, {
        method: 'PATCH',
        cookie: staffCookie,
        body: { status: nextStatus },
      });
      assert.equal(upd.status, 200);
      assert.equal(upd.data.order.status, nextStatus);
    }

    // Answer waiter call
    const ans = await jsonFetch(`/api/staff/calls/${pendingCall.id}/answer`, {
      method: 'PATCH',
      cookie: staffCookie,
    });
    assert.equal(ans.status, 200);
    assert.equal(ans.data.call.status, 'answered');

    // Mark Cheese Burger sold out and verify customer cannot order it
    const soldOut = await jsonFetch(`/api/staff/items/${burgerId}/availability`, {
      method: 'PATCH',
      cookie: staffCookie,
      body: { is_available: false },
    });
    assert.equal(soldOut.status, 200);
    assert.equal(soldOut.data.is_available, false);

    const rejectedOrder = await jsonFetch(`/api/t/${table8Token}/orders`, {
      method: 'POST',
      body: { items: [{ menuItemId: burgerId, quantity: 1 }] },
    });
    assert.equal(rejectedOrder.status, 409);
    assert.equal(rejectedOrder.data.code, 'ITEM_UNAVAILABLE');
  });

  it('authenticates manager, manages menu/reports, and invalidates old QR token upon regeneration', async () => {
    const login = await jsonFetch('/api/auth/login', {
      method: 'POST',
      body: { username: 'manager', password: 'panda-manager' },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.role, 'manager');
    managerCookie = login.cookie;

    // Create new menu item with uploaded image data URL
    const samplePhoto = 'data:image/webp;base64,' + 'A'.repeat(1200);
    const createItem = await jsonFetch('/api/admin/items', {
      method: 'POST',
      cookie: managerCookie,
      body: {
        category_id: 1,
        name_en: 'Panda Crispy Chicken',
        price: 450,
        description: 'Crispy fried chicken breast burger',
        image_url: samplePhoto,
      },
    });
    assert.equal(createItem.status, 201);
    assert.equal(createItem.data.item.name_en, 'Panda Crispy Chicken');
    assert.equal(createItem.data.item.image_url, samplePhoto);

    // Reports & CSV export
    const reports = await jsonFetch('/api/admin/reports?period=today', { cookie: managerCookie });
    assert.equal(reports.status, 200);
    assert.equal(reports.data.summary.valid_orders, 1);
    assert.equal(reports.data.summary.total_sales, 900);

    const csv = await jsonFetch('/api/admin/reports/export?period=today', { cookie: managerCookie });
    assert.equal(csv.status, 200);
    assert.ok(String(csv.data).includes(createdOrderNo));

    // Regenerate Table 8 QR token and verify old token stops working immediately
    const tablesRes = await jsonFetch('/api/admin/tables', { cookie: managerCookie });
    const table8 = tablesRes.data.tables.find((t) => t.number === 8);
    const regen = await jsonFetch(`/api/admin/tables/${table8.id}/regenerate-token`, {
      method: 'POST',
      cookie: managerCookie,
    });
    assert.equal(regen.status, 200);
    assert.notEqual(regen.data.table.qr_token, table8Token);

    const oldQrCheck = await jsonFetch(`/api/t/${table8Token}`);
    assert.equal(oldQrCheck.status, 404);

    const newQrCheck = await jsonFetch(`/api/t/${regen.data.table.qr_token}`);
    assert.equal(newQrCheck.status, 200);
    assert.equal(newQrCheck.data.table.number, 8);
  });

  it('converts SQLite ? placeholders to Postgres $N outside string literals', () => {
    const converted = toPostgresSql(
      "SELECT * FROM menu_items WHERE name_en = ? AND description != 'What?' AND id = ?"
    );
    assert.equal(
      converted,
      "SELECT * FROM menu_items WHERE name_en = $1 AND description != 'What?' AND id = $2"
    );
  });
});
