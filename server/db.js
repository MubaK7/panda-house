import { generateQrToken, hashPassword } from './auth.js';
import { openDatabase } from './db-adapter.js';

const DEFAULT_CATEGORIES = [
  { name_en: 'Burgers', name_am: 'በርገሮች', sort_order: 1 },
  { name_en: 'Snacks & Sandwiches', name_am: 'ሳንድዊች እና መክሰስ', sort_order: 2 },
  { name_en: 'Juices', name_am: 'ጁሶች', sort_order: 3 },
  { name_en: 'Shakes', name_am: 'ሼኮች', sort_order: 4 },
  { name_en: 'Mojitos', name_am: 'ሞሂቶ', sort_order: 5 },
  { name_en: 'Protein Shakes', name_am: 'ፕሮቲን ሼክ', sort_order: 6 },
  { name_en: 'Frappes', name_am: 'ፍራፔ', sort_order: 7 },
  { name_en: 'Drinks', name_am: 'መጠጦች', sort_order: 8 },
  { name_en: 'Extras & Takeaway', name_am: 'ተጨማሪዎች', sort_order: 9 },
];

// Initial menu data from Panda House QR Table Ordering System PDF (Section 13).
// Items flagged with needs_price_confirm: true were marked with * as blurry on the printed menu photo.
const DEFAULT_ITEMS = [
  // Burgers
  { category: 'Burgers', name_en: 'Normal Burger', name_am: 'ኖርማል በርገር', description: 'Classic Panda House grilled beef patty with house sauce and fresh toppings.', price: 360, sort_order: 1 },
  { category: 'Burgers', name_en: 'Fasting Burger', name_am: 'የጾም በርገር', description: 'Plant-based spiced patty with crisp greens and signature dressing.', price: 400, sort_order: 2 },
  { category: 'Burgers', name_en: 'Egg Burger', name_am: 'ኤግ በርገር', description: 'Juicy beef burger topped with a freshly fried egg.', price: 400, sort_order: 3 },
  { category: 'Burgers', name_en: 'Cheese Burger', name_am: 'ቺዝ በርገር', description: 'Grilled beef patty with melted cheddar cheese and house pickles.', price: 400, sort_order: 4 },
  { category: 'Burgers', name_en: 'Mini Burger', name_am: 'ሚኒ በርገር', description: 'Bite-sized signature burger served warm on a soft toasted bun.', price: 420, sort_order: 5 },
  { category: 'Burgers', name_en: 'Mini Trio', name_am: 'ሚኒ ትሪዮ', description: 'Three mini burgers ideal for tasting or sharing at the table.', price: 550, sort_order: 6 },
  { category: 'Burgers', name_en: 'Double Burger', name_am: 'ደብል በርገር', description: 'Two grilled beef patties stacked with crisp lettuce and house sauce.', price: 580, sort_order: 7 },
  { category: 'Burgers', name_en: 'Panda Special', name_am: 'ፓንዳ ስፔሻል', description: 'Our signature house special loaded with double toppings and secret sauce.', price: 610, sort_order: 8 },
  { category: 'Burgers', name_en: 'Double Cheese', name_am: 'ደብል ቺዝ', description: 'Two juicy patties layered with double melted cheese.', price: 680, sort_order: 9 },
  { category: 'Burgers', name_en: 'Classic 2', name_am: 'ክላሲክ 2', description: 'Hearty house classic combo burger prepared fresh to order.', price: 720, sort_order: 10 },
  { category: 'Burgers', name_en: 'Jumbo', name_am: 'ጃምቦ በርገር', description: 'Oversized Panda House burger crafted for big appetites.', price: 760, sort_order: 11 },
  { category: 'Burgers', name_en: 'Classic 1', name_am: 'ክላሲክ 1', description: 'Top-tier classic feast burger (sample/printed menu price marked * for confirmation).', price: 920, needs_price_confirm: true, sort_order: 12 },

  // Snacks & Sandwiches
  { category: 'Snacks & Sandwiches', name_en: 'Vegetable Sandwich', name_am: 'የአትክልት ሳንድዊች', description: 'Fresh seasonal vegetables and crisp greens on toasted bread.', price: 200, sort_order: 1 },
  { category: 'Snacks & Sandwiches', name_en: 'Egg Sandwich', name_am: 'የእንቁላል ሳንድዊች', description: 'Fluffy seasoned omelet sandwich served warm.', price: 200, sort_order: 2 },
  { category: 'Snacks & Sandwiches', name_en: 'Chips', name_am: 'ቺፕስ', description: 'Golden crispy potato fries lightly salted.', price: 250, sort_order: 3 },
  { category: 'Snacks & Sandwiches', name_en: 'Cheese Egg Sandwich', name_am: 'ቺዝ እና እንቁላል ሳንድዊች', description: 'Warm egg sandwich melted with rich cheddar cheese.', price: 300, sort_order: 4 },
  { category: 'Snacks & Sandwiches', name_en: 'Beef Sandwich', name_am: 'የስጋ ሳንድዊች', description: 'Tender grilled beef strips with sautéed onions and house sauce.', price: 330, sort_order: 5 },
  { category: 'Snacks & Sandwiches', name_en: 'Fruit Punch', name_am: 'ፍሩት ፓንች', description: 'Layered fresh cut fruit medley served chilled.', price: 400, sort_order: 6 },
  { category: 'Snacks & Sandwiches', name_en: 'Yogurt Bowl', name_am: 'ዮገርት ቦውል', description: 'Creamy yogurt bowl topped with fresh fruits and crunch.', price: 620, sort_order: 7 },

  // Juices
  { category: 'Juices', name_en: 'Mango Juice', name_am: 'የማንጎ ጁስ', description: 'Freshly pressed thick ripe mango juice.', price: 220, sort_order: 1 },
  { category: 'Juices', name_en: 'Avocado Juice', name_am: 'የአቮካዶ ጁስ', description: 'Rich creamy avocado juice blended fresh.', price: 220, sort_order: 2 },
  { category: 'Juices', name_en: 'Sprice Juice', name_am: 'ስፕራይስ ጁስ', description: 'Layered multi-fruit house juice blend.', price: 220, sort_order: 3 },
  { category: 'Juices', name_en: 'Papaya Juice', name_am: 'የፓፓያ ጁስ', description: 'Smooth fresh papaya juice served cold.', price: 220, sort_order: 4 },
  { category: 'Juices', name_en: 'Watermelon Juice', name_am: 'የሐብሐብ ጁስ', description: 'Refreshing chilled watermelon juice.', price: 220, sort_order: 5 },

  // Shakes
  { category: 'Shakes', name_en: 'Mixed Shake', name_am: 'ሚክስድ ሼክ', description: 'Creamy blended house mixed fruit shake.', price: 250, sort_order: 1 },
  { category: 'Shakes', name_en: 'Special Shake', name_am: 'ስፔሻል ሼክ', description: 'Panda House signature rich creamy shake.', price: 250, sort_order: 2 },
  { category: 'Shakes', name_en: 'Mango Shake', name_am: 'ማንጎ ሼክ', description: 'Sweet mango blended with chilled milk and cream.', price: 250, sort_order: 3 },
  { category: 'Shakes', name_en: 'Banana Shake', name_am: 'ሙዝ ሼክ', description: 'Velvety fresh banana milkshake.', price: 250, sort_order: 4 },
  { category: 'Shakes', name_en: 'Chocolate Shake', name_am: 'ቾኮሌት ሼክ', description: 'Rich cocoa milkshake topped smooth.', price: 300, sort_order: 5 },
  { category: 'Shakes', name_en: 'Strawberry Shake', name_am: 'ስትሮውቤሪ ሼክ', description: 'Creamy sweet strawberry milkshake.', price: 300, sort_order: 6 },

  // Mojitos
  { category: 'Mojitos', name_en: 'Strawberry Mojito', name_am: 'ስትሮውቤሪ ሞሂቶ', description: 'Sparkling mint & lime refresher with sweet strawberry.', price: 200, sort_order: 1 },
  { category: 'Mojitos', name_en: 'Ocean Blue Mojito', name_am: 'ኦሽን ብሉ ሞሂቶ', description: 'Chilled citrus mint cooler with signature blue splash.', price: 200, sort_order: 2 },

  // Protein Shakes
  { category: 'Protein Shakes', name_en: 'Jiffar Bulk Shake', name_am: 'ጂፋር ባልክ ሼክ', description: 'High-calorie protein shake blended for recovery and energy.', price: 259, sort_order: 1 },
  { category: 'Protein Shakes', name_en: 'Mega Mass Shake', name_am: 'ሜጋ ማስ ሼክ', description: 'Rich nutrient-dense mass & protein shake.', price: 349, sort_order: 2 },

  // Frappes
  { category: 'Frappes', name_en: 'Strawberry Frappuccino', name_am: 'ስትሮውቤሪ ፍራፑቺኖ', description: 'Iced blended strawberry cream frappe.', price: 350, sort_order: 1 },
  { category: 'Frappes', name_en: 'Oreo Frappuccino', name_am: 'ኦሪዮ ፍራፑቺኖ', description: 'Blended cookies-and-cream iced frappe.', price: 410, needs_price_confirm: true, sort_order: 2 },

  // Drinks
  { category: 'Drinks', name_en: 'Water 1/2 L', name_am: 'ውሃ 1/2 ሊትር', description: 'Chilled 500 ml bottled spring water.', price: 50, needs_price_confirm: true, sort_order: 1 },
  { category: 'Drinks', name_en: 'Water 1 L', name_am: 'ውሃ 1 ሊትር', description: 'Chilled 1 liter bottled spring water.', price: 70, needs_price_confirm: true, sort_order: 2 },
  { category: 'Drinks', name_en: 'Soda (Glass)', name_am: 'ለስላሳ (ጠርሙስ)', description: 'Cold glass bottle soft drink.', price: 70, needs_price_confirm: true, sort_order: 3 },
  { category: 'Drinks', name_en: 'Plastic Soda', name_am: 'ለስላሳ (ፕላስቲክ)', description: 'Chilled PET bottle soft drink.', price: 100, needs_price_confirm: true, sort_order: 4 },

  // Extras & Takeaway (also attachable as item add-ons)
  { category: 'Extras & Takeaway', name_en: 'Extra Mayo', name_am: 'ተጨማሪ ማዮኔዝ', description: 'Side portion of Panda House creamy mayo.', price: 50, is_addon: true, sort_order: 1 },
  { category: 'Extras & Takeaway', name_en: 'Extra Cheese', name_am: 'ተጨማሪ ቺዝ', description: 'Additional melted cheddar slice.', price: 50, is_addon: true, sort_order: 2 },
  { category: 'Extras & Takeaway', name_en: 'Extra Beef', name_am: 'ተጨማሪ ስጋ', description: 'Additional grilled beef patty.', price: 60, is_addon: true, needs_price_confirm: true, sort_order: 3 },
  { category: 'Extras & Takeaway', name_en: 'Burger Takeaway Box', name_am: 'የበርገር ቴክአዌይ', description: 'Insulated takeaway packaging for burgers/snacks.', price: 70, is_addon: true, needs_price_confirm: true, sort_order: 4 },
  { category: 'Extras & Takeaway', name_en: 'Juice Takeaway Cup', name_am: 'የጁስ ቴክአዌይ', description: 'Sealed takeaway cup and straw for drinks/juices.', price: 20, is_addon: true, needs_price_confirm: true, sort_order: 5 },
];

const DEFAULT_SETTINGS = {
  restaurant_name: 'Panda House',
  tagline: 'Home of Juicy Burgers',
  phone: '+251 910 111 159',
  currency_label: 'ETB',
  payment_mode: 'pay_at_counter',
  payment_instruction: 'Pay at the counter or to your waiter (Cash, Telebirr, or CBE). No online prepayment required.',
  telebirr_enabled: 'true',
  telebirr_account: '+251 910 111 159 (Panda House)',
  cbe_enabled: 'true',
  cbe_account: 'Ask waiter for printed CBE account slip',
  service_open: 'true',
  allow_add_after_submit: 'true',
  menu_notice: 'Initial menu seeded from Panda House printed menu draft. Items marked * should be confirmed by management.',
};

/**
 * Initialize SQLite or Postgres schema and seed initial Panda House data if empty.
 * @param {string} dbPath
 */
export async function initDatabase(dbPath) {
  const db = await openDatabase(dbPath);
  const idType = db.isPostgres ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const tsType = db.isPostgres
    ? 'TIMESTAMPTZ NOT NULL DEFAULT NOW()'
    : "TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))";
  const nullableTsType = db.isPostgres ? 'TIMESTAMPTZ' : 'TEXT';
  const realType = db.isPostgres ? 'DOUBLE PRECISION' : 'REAL';

  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id ${idType},
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('manager', 'staff')),
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at ${nullableTsType},
      created_at ${tsType}
    );

    CREATE TABLE IF NOT EXISTS dining_tables (
      id ${idType},
      number INTEGER NOT NULL UNIQUE,
      label TEXT NOT NULL,
      qr_token TEXT NOT NULL UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at ${tsType}
    );

    CREATE TABLE IF NOT EXISTS categories (
      id ${idType},
      name_en TEXT NOT NULL UNIQUE,
      name_am TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id ${idType},
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      name_en TEXT NOT NULL,
      name_am TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      price ${realType} NOT NULL CHECK(price >= 0),
      image_url TEXT NOT NULL DEFAULT '',
      is_available INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_addon INTEGER NOT NULL DEFAULT 0,
      needs_price_confirm INTEGER NOT NULL DEFAULT 0,
      options_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at ${tsType}
    );

    CREATE TABLE IF NOT EXISTS orders (
      id ${idType},
      order_no TEXT NOT NULL UNIQUE,
      table_id INTEGER NOT NULL REFERENCES dining_tables(id),
      status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new', 'accepted', 'preparing', 'ready', 'served', 'cancelled')),
      customer_note TEXT NOT NULL DEFAULT '',
      subtotal ${realType} NOT NULL DEFAULT 0,
      total ${realType} NOT NULL DEFAULT 0,
      is_takeaway INTEGER NOT NULL DEFAULT 0,
      placed_at ${tsType},
      accepted_by INTEGER REFERENCES users(id),
      served_at ${nullableTsType},
      cancelled_reason TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id ${idType},
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
      name_snapshot TEXT NOT NULL,
      price_snapshot ${realType} NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      note TEXT NOT NULL DEFAULT '',
      addons_json TEXT NOT NULL DEFAULT '[]',
      line_total ${realType} NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_status_logs (
      id ${idType},
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      from_status TEXT,
      to_status TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id),
      note TEXT NOT NULL DEFAULT '',
      created_at ${tsType}
    );

    CREATE TABLE IF NOT EXISTS waiter_calls (
      id ${idType},
      table_id INTEGER NOT NULL REFERENCES dining_tables(id),
      reason TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'answered')),
      answered_by INTEGER REFERENCES users(id),
      created_at ${tsType},
      answered_at ${nullableTsType}
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id ${idType},
      user_id INTEGER REFERENCES users(id),
      actor_name TEXT NOT NULL DEFAULT 'System',
      action TEXT NOT NULL,
      entity TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      old_value TEXT NOT NULL DEFAULT '',
      new_value TEXT NOT NULL DEFAULT '',
      created_at ${tsType}
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_status_placed ON orders(status, placed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_table ON orders(table_id);
    CREATE INDEX IF NOT EXISTS idx_waiter_calls_status ON waiter_calls(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items(category_id, sort_order);
  `);

  await seedInitialData(db);
  return db;
}

async function seedInitialData(db) {
  await db.transaction(async (tx) => {
    const userCount = Number((await tx.get('SELECT COUNT(*) AS cnt FROM users')).cnt);
    if (userCount === 0) {
      await tx.run(
        'INSERT INTO users (name, username, phone, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT (username) DO NOTHING',
        ['Panda Manager', 'manager', '+251 910 111 159', hashPassword('panda-manager'), 'manager']
      );
      await tx.run(
        'INSERT INTO users (name, username, phone, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT (username) DO NOTHING',
        ['Kitchen & Counter Staff', 'staff1', '+251 911 000 101', hashPassword('panda-staff'), 'staff']
      );
      await tx.run(
        'INSERT INTO users (name, username, phone, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT (username) DO NOTHING',
        ['Floor Waiter 1', 'waiter1', '+251 911 000 102', hashPassword('panda-staff'), 'staff']
      );
    }

    const tableCount = Number((await tx.get('SELECT COUNT(*) AS cnt FROM dining_tables')).cnt);
    if (tableCount === 0) {
      for (let i = 1; i <= 20; i += 1) {
        const padded = String(i).padStart(2, '0');
        await tx.run(
          'INSERT INTO dining_tables (number, label, qr_token, is_active) VALUES (?, ?, ?, 1) ON CONFLICT (number) DO NOTHING',
          [i, `Table ${padded}`, generateQrToken()]
        );
      }
    }

    const catCount = Number((await tx.get('SELECT COUNT(*) AS cnt FROM categories')).cnt);
    if (catCount === 0) {
      const catIds = new Map();
      for (const cat of DEFAULT_CATEGORIES) {
        const info = await tx.run(
          'INSERT INTO categories (name_en, name_am, sort_order, is_active) VALUES (?, ?, ?, 1) RETURNING id',
          [cat.name_en, cat.name_am, cat.sort_order]
        );
        catIds.set(cat.name_en, Number(info.lastInsertRowid));
      }

      for (const item of DEFAULT_ITEMS) {
        const catId = catIds.get(item.category);
        const defaultOptions =
          item.category === 'Burgers'
            ? JSON.stringify([
                { id: 'size-regular', label: 'Regular', priceDelta: 0, group: 'Serving' },
                { id: 'spicy', label: 'Extra Spicy', priceDelta: 0, group: 'Preference' },
                { id: 'no-onion', label: 'No Onions', priceDelta: 0, group: 'Preference' },
              ])
            : item.category === 'Juices' || item.category === 'Shakes'
              ? JSON.stringify([
                  { id: 'no-sugar', label: 'No Added Sugar', priceDelta: 0, group: 'Preference' },
                  { id: 'extra-chilled', label: 'Extra Chilled', priceDelta: 0, group: 'Preference' },
                ])
              : '[]';

        await tx.run(
          `INSERT INTO menu_items (
            category_id, name_en, name_am, description, price, image_url,
            is_available, is_active, is_addon, needs_price_confirm, options_json, sort_order
          ) VALUES (?, ?, ?, ?, ?, '', 1, 1, ?, ?, ?, ?)`,
          [
            catId,
            item.name_en,
            item.name_am,
            item.description,
            item.price,
            item.is_addon ? 1 : 0,
            item.needs_price_confirm ? 1 : 0,
            defaultOptions,
            item.sort_order,
          ]
        );
      }
    }

    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      await tx.run(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING',
        [k, v]
      );
    }
  });
}

export async function getSettingsMap(db) {
  const rows = await db.all('SELECT key, value FROM settings');
  const map = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

export async function logActivity(
  db,
  { userId = null, actorName = 'System', action, entity, entityId = '', oldValue = '', newValue = '' }
) {
  await db.run(
    'INSERT INTO activity_logs (user_id, actor_name, action, entity, entity_id, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [userId, actorName, action, entity, String(entityId), String(oldValue), String(newValue)]
  );
}
