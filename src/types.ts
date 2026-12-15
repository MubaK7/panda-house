export type UserRole = 'manager' | 'staff';

export type OrderStatus = 'new' | 'accepted' | 'preparing' | 'ready' | 'served' | 'cancelled';

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  phone: string;
  role: UserRole;
  is_active?: boolean;
  last_login_at?: string | null;
  created_at?: string;
}

export interface DiningTable {
  id: number;
  number: number;
  label: string;
  qr_token: string;
  is_active: boolean;
  created_at?: string;
}

export interface Category {
  id: number;
  name_en: string;
  name_am: string;
  sort_order: number;
  is_active?: boolean;
}

export interface ItemOption {
  id: string;
  label: string;
  priceDelta: number;
  group?: string;
}

export interface MenuItem {
  id: number;
  category_id: number;
  category_name?: string;
  name_en: string;
  name_am: string;
  description: string;
  price: number;
  image_url: string;
  is_available: boolean;
  is_active?: boolean;
  is_addon: boolean;
  needs_price_confirm: boolean;
  options: ItemOption[];
  sort_order: number;
}

export interface AppliedAddon {
  type: 'option' | 'addon';
  id: string | number;
  name: string;
  price: number;
}

export interface OrderItem {
  id: number;
  order_id: number;
  menu_item_id: number | null;
  name_snapshot: string;
  price_snapshot: number;
  quantity: number;
  note: string;
  addons: AppliedAddon[];
  line_total: number;
}

export interface OrderStatusLog {
  id: number;
  order_id: number;
  from_status: string | null;
  to_status: OrderStatus;
  user_id: number | null;
  actor_name: string | null;
  note: string;
  created_at: string;
}

export interface Order {
  id: number;
  order_no: string;
  table_id: number;
  table_number: number;
  table_label: string;
  table_token: string;
  status: OrderStatus;
  customer_note: string;
  subtotal: number;
  total: number;
  is_takeaway: boolean;
  placed_at: string;
  accepted_by: number | null;
  accepted_by_name: string | null;
  created_by_name: string | null;
  served_at: string | null;
  cancelled_reason: string;
  items: OrderItem[];
  status_logs: OrderStatusLog[];
}

export interface WaiterCall {
  id: number;
  table_id: number;
  table_number: number;
  table_label: string;
  reason: string;
  note: string;
  status: 'pending' | 'answered';
  answered_by: number | null;
  answered_by_name: string | null;
  created_at: string;
  answered_at: string | null;
}

export interface ActivityLog {
  id: number;
  user_id: number | null;
  actor_name: string;
  action: string;
  entity: string;
  entity_id: string;
  old_value: string;
  new_value: string;
  created_at: string;
}

export type SettingsMap = Record<string, string>;

export interface CartEntry {
  key: string;
  item: MenuItem;
  quantity: number;
  optionIds: string[];
  addonIds: number[];
  note: string;
}
