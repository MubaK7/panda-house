import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Check,
  ChefHat,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  LogOut,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { PandaLogo } from '../components/PandaLogo';
import { apiRequest, formatMoney, formatTimeAgo } from '../lib/api';
import { generateBrandedQrCardPng } from '../lib/qr-card';
import type {
  ActivityLog,
  AuthUser,
  Category,
  DiningTable,
  MenuItem,
  SettingsMap,
} from '../types';

type TabKey = 'reports' | 'menu' | 'tables' | 'staff' | 'activity' | 'settings';

interface ReportPayload {
  period: 'today' | 'week' | 'month';
  summary: {
    total_orders: number;
    cancelled_orders: number;
    valid_orders: number;
    total_sales: number;
    avg_order_value: number;
    total_waiter_calls: number;
    pending_waiter_calls: number;
  };
  bestSelling: Array<{ name: string; total_qty: number; total_revenue: number }>;
  busiestHours: Array<{ hour: string; order_count: number; revenue: number }>;
}

export const ManagerDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tab, setTab] = useState<TabKey>('menu');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Data state
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [staffList, setStaffList] = useState<AuthUser[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [settings, setSettings] = useState<SettingsMap>({});
  const [reportPeriod, setReportPeriod] = useState<'today' | 'week' | 'month'>('today');
  const [report, setReport] = useState<ReportPayload | null>(null);

  // Menu filter state
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<number | 'all'>('all');

  // Item modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemForm, setItemForm] = useState({
    category_id: 0,
    name_en: '',
    name_am: '',
    description: '',
    price: '',
    image_url: '',
    is_available: true,
    is_active: true,
    is_addon: false,
    needs_price_confirm: false,
  });

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name_en: '', name_am: '', sort_order: '10' });

  // Table modal + QR preview
  const [newTableNumber, setNewTableNumber] = useState('');
  const [qrPreview, setQrPreview] = useState<{ table: DiningTable; dataUrl: string; url: string } | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Staff modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({
    name: '',
    username: '',
    phone: '',
    password: '',
    role: 'staff' as 'staff' | 'manager',
  });
  const [resetPwdUser, setResetPwdUser] = useState<AuthUser | null>(null);
  const [newPwdValue, setNewPwdValue] = useState('');

  const loadAll = useCallback(async (periodOverride?: 'today' | 'week' | 'month') => {
    const p = periodOverride || reportPeriod;
    try {
      const [catRes, itemRes, tblRes, staffRes, logRes, setRes, repRes] = await Promise.all([
        apiRequest<{ categories: Category[] }>('/api/admin/categories'),
        apiRequest<{ items: MenuItem[] }>('/api/admin/items'),
        apiRequest<{ tables: DiningTable[] }>('/api/admin/tables'),
        apiRequest<{ staff: AuthUser[] }>('/api/admin/staff'),
        apiRequest<{ logs: ActivityLog[] }>('/api/admin/activity-logs'),
        apiRequest<{ settings: SettingsMap }>('/api/admin/settings'),
        apiRequest<ReportPayload>(`/api/admin/reports?period=${p}`),
      ]);
      setCategories(catRes.categories);
      setItems(itemRes.items);
      setTables(tblRes.tables);
      setStaffList(staffRes.staff);
      setLogs(logRes.logs);
      setSettings(setRes.settings);
      setReport(repRes);
      if (catRes.categories.length > 0 && itemForm.category_id === 0) {
        setItemForm((prev) => ({ ...prev, category_id: catRes.categories[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [reportPeriod]);

  useEffect(() => {
    let active = true;
    apiRequest<{ user: AuthUser }>('/api/auth/me')
      .then((res) => {
        if (!active) return;
        if (res.user.role !== 'manager') {
          navigate('/staff', { replace: true });
          return;
        }
        setUser(res.user);
        loadAll();
      })
      .catch(() => {
        if (active) navigate('/login', { replace: true });
      });

    return () => {
      active = false;
    };
  }, [navigate, loadAll]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setError(null);
    setTimeout(() => setFeedback(null), 3500);
  };

  const currency = settings.currency_label || 'ETB';

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    navigate('/login', { replace: true });
  };

  // --- Menu Item Actions ---
  const openAddItem = () => {
    setEditingItem(null);
    setItemForm({
      category_id: categories[0]?.id || 0,
      name_en: '',
      name_am: '',
      description: '',
      price: '',
      image_url: '',
      is_available: true,
      is_active: true,
      is_addon: false,
      needs_price_confirm: false,
    });
    setItemModalOpen(true);
  };

  const openEditItem = (item: MenuItem) => {
    setEditingItem(item);
    setItemForm({
      category_id: item.category_id,
      name_en: item.name_en,
      name_am: item.name_am,
      description: item.description,
      price: String(item.price),
      image_url: item.image_url,
      is_available: item.is_available,
      is_active: item.is_active !== false,
      is_addon: item.is_addon,
      needs_price_confirm: item.needs_price_confirm,
    });
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...itemForm,
        price: Number(itemForm.price),
      };
      if (editingItem) {
        await apiRequest(`/api/admin/items/${editingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify(`Updated "${itemForm.name_en}".`);
      } else {
        await apiRequest('/api/admin/items', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify(`Added "${itemForm.name_en}" to menu.`);
      }
      setItemModalOpen(false);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save menu item.');
    }
  };

  const handleQuickPatchItem = async (item: MenuItem, patch: Record<string, unknown>, msg: string) => {
    try {
      await apiRequest(`/api/admin/items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      notify(msg);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDeleteItem = async (item: MenuItem) => {
    if (!window.confirm(`Remove "${item.name_en}" permanently from the menu?`)) return;
    try {
      await apiRequest(`/api/admin/items/${item.id}`, { method: 'DELETE' });
      notify(`Removed "${item.name_en}".`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete item.');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({
          name_en: catForm.name_en,
          name_am: catForm.name_am,
          sort_order: Number(catForm.sort_order),
        }),
      });
      setCatModalOpen(false);
      setCatForm({ name_en: '', name_am: '', sort_order: '10' });
      notify('Category created.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create category.');
    }
  };

  // --- Table & QR Actions ---
  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/tables', {
        method: 'POST',
        body: JSON.stringify({ number: Number(newTableNumber) }),
      });
      setNewTableNumber('');
      notify('New table & QR token created.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add table.');
    }
  };

  const handleRegenerateToken = async (tbl: DiningTable) => {
    try {
      await apiRequest(`/api/admin/tables/${tbl.id}/regenerate-token`, { method: 'POST' });
      notify(`Regenerated QR token for ${tbl.label}. Old QR code is now invalid.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to regenerate token.');
    }
  };

  const handleToggleTable = async (tbl: DiningTable) => {
    try {
      await apiRequest(`/api/admin/tables/${tbl.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !tbl.is_active }),
      });
      notify(`${tbl.label} ${tbl.is_active ? 'disabled' : 'enabled'}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update table.');
    }
  };

  const openQrModal = async (tbl: DiningTable) => {
    const url = `${window.location.origin}/t/${tbl.qr_token}`;
    const dataUrl = await generateBrandedQrCardPng({
      url,
      tableLabel: tbl.label,
      restaurantName: settings.restaurant_name || 'Panda House',
      subtitle: `ፓንዳ ሃውስ • ${settings.tagline || 'Home of Juicy Burgers'}`,
    });
    setQrPreview({ table: tbl, dataUrl, url });
  };

  const copyTableUrl = async (tbl: DiningTable) => {
    const url = `${window.location.origin}/t/${tbl.qr_token}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(tbl.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // --- Staff Actions ---
  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify(staffForm),
      });
      setStaffModalOpen(false);
      setStaffForm({ name: '', username: '', phone: '', password: '', role: 'staff' });
      notify('Staff account created.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    }
  };

  const handleToggleStaffActive = async (account: AuthUser) => {
    try {
      await apiRequest(`/api/admin/staff/${account.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !account.is_active }),
      });
      notify(`${account.username} ${account.is_active ? 'disabled' : 'enabled'}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update staff account.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwdUser) return;
    try {
      await apiRequest(`/api/admin/staff/${resetPwdUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ new_password: newPwdValue }),
      });
      setResetPwdUser(null);
      setNewPwdValue('');
      notify(`Password updated for ${resetPwdUser.username}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    }
  };

  // --- Settings Actions ---
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
      notify('Restaurant settings saved.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 p-6">
        <div className="h-16 animate-pulse rounded-2xl bg-white/5" />
        <div className="h-96 animate-pulse rounded-3xl bg-white/5" />
      </div>
    );
  }

  return (
    <div className="dark-grid-bg min-h-dvh bg-[#0f0f12] pb-16 text-[#f5f5f7]">
      <header className="sticky top-0 z-20 border-b border-white/8 bg-[#0f0f12]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <PandaLogo size={38} />
            <div>
              <h1 className="font-display text-lg font-bold text-white">Panda House Manager Console</h1>
              <p className="text-xs text-zinc-400">
                Signed in as <strong className="text-zinc-200">{user?.name}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/staff"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#17171c] px-3.5 py-2 text-xs font-bold text-white hover:border-[#E5A024]/50"
            >
              <ChefHat className="h-4 w-4 text-[#E5A024]" />
              <span>Staff Order Board</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#17171c] px-3.5 py-2 text-xs font-bold text-zinc-300 hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" />
              <span>Log out</span>
            </button>
          </div>
        </div>

        <div className="no-scrollbar mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 pb-3 sm:px-6">
          {[
            { key: 'menu', label: 'Menu & Categories', icon: UtensilsCrossed },
            { key: 'tables', label: 'Tables & QR Codes', icon: QrCode },
            { key: 'reports', label: 'Reports & Sales', icon: BarChart3 },
            { key: 'staff', label: 'Staff Accounts', icon: Users },
            { key: 'activity', label: 'Activity Log', icon: Activity },
            { key: 'settings', label: 'Settings', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key as TabKey)}
                className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-[#E5A024] text-[#0f0f12]'
                    : 'border border-white/10 bg-[#17171c] text-zinc-200 hover:border-[#E5A024]/50'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {feedback && (
          <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm font-semibold text-emerald-200">
            {feedback}
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-sm font-semibold text-rose-200">
            {error}
          </div>
        )}

        {/* TAB 1: MENU & CATEGORIES */}
        {tab === 'menu' && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Menu Items ({items.length})</h2>
                <p className="text-sm text-zinc-400">
                  Add, edit, hide, mark sold out, or remove items. Changes appear immediately on customer QR menus.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-white/12 bg-[#17171c] px-4 py-2 text-sm font-bold text-white hover:border-[#E5A024]/50"
                >
                  <Plus className="h-4 w-4 text-[#E5A024]" />
                  <span>Add Category</span>
                </button>
                <button
                  type="button"
                  onClick={openAddItem}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#E5A024] px-5 py-2 text-sm font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Item</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Search menu items..."
                  aria-label="Search menu items"
                  className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#17171c] pr-4 pl-10 text-sm text-white placeholder:text-zinc-500 focus:border-[#E5A024] focus:outline-none focus:ring-2 focus:ring-[#E5A024]/25"
                />
              </div>
              <select
                aria-label="Filter by category"
                value={menuCategoryFilter}
                onChange={(e) =>
                  setMenuCategoryFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                className="h-11 rounded-2xl border border-white/10 bg-[#17171c] px-4 py-2 text-sm font-semibold text-white"
              >
                <option value="all">All categories ({items.length})</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_en}
                  </option>
                ))}
              </select>
            </div>

            <div className="luxury-card overflow-x-auto rounded-[22px]">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead className="border-b border-white/10 bg-[#121216] text-xs font-bold tracking-wider text-zinc-400 uppercase">
                  <tr>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Availability</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {items
                    .filter((item) => {
                      if (menuCategoryFilter !== 'all' && item.category_id !== menuCategoryFilter) {
                        return false;
                      }
                      const q = menuSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        item.name_en.toLowerCase().includes(q) ||
                        item.name_am.toLowerCase().includes(q) ||
                        (item.category_name || '').toLowerCase().includes(q)
                      );
                    })
                    .map((item) => (
                    <tr key={item.id} className={!item.is_active ? 'bg-white/[0.02] opacity-60' : 'hover:bg-white/[0.02]'}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {item.image_url ? (
                            <img
                              src={item.image_url}
                              alt={item.name_en}
                              className="h-11 w-11 shrink-0 rounded-xl border border-white/10 object-cover"
                            />
                          ) : null}
                          <div>
                            <p className="font-bold text-white">
                              {item.name_en}
                              {item.needs_price_confirm && (
                                <span className="ml-1.5 rounded border border-[#E5A024]/40 bg-[#E5A024]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F5C55B]">
                                  Confirm *
                                </span>
                              )}
                              {item.is_addon && (
                                <span className="ml-1.5 rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                                  Add-on
                                </span>
                              )}
                            </p>
                            {item.name_am && <p className="text-xs text-zinc-400">{item.name_am}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-zinc-300">{item.category_name}</td>
                      <td className="font-display px-4 py-3 font-bold text-[#E5A024]">
                        {formatMoney(item.price, currency)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickPatchItem(
                              item,
                              { is_available: !item.is_available },
                              `${item.name_en} marked ${item.is_available ? 'Sold Out' : 'Available'}.`
                            )
                          }
                          className={`rounded-full border px-3 py-1 text-xs font-bold ${
                            item.is_available
                              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {item.is_available ? 'Available' : 'Sold Out'}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickPatchItem(
                              item,
                              { is_active: !item.is_active },
                              `${item.name_en} ${item.is_active ? 'hidden' : 'shown'}.`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-[#1c1c23] px-2.5 py-1 text-xs font-semibold text-zinc-300 hover:border-[#E5A024]/50"
                        >
                          {item.is_active ? (
                            <>
                              <Eye className="h-3.5 w-3.5 text-emerald-400" />
                              <span>Visible</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3.5 w-3.5 text-zinc-500" />
                              <span>Hidden</span>
                            </>
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => openEditItem(item)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#1c1c23] px-3.5 text-xs font-bold text-white hover:border-[#E5A024]/50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item)}
                            aria-label={`Delete ${item.name_en}`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 2: TABLES & QR CODES */}
        {tab === 'tables' && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Tables &amp; QR Codes ({tables.length})</h2>
                <p className="text-sm text-zinc-400">
                  Each table uses a random 24-character QR token. Regenerating a token immediately invalidates the old card.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <form onSubmit={handleAddTable} className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={newTableNumber}
                    onChange={(e) => setNewTableNumber(e.target.value)}
                    placeholder="Table #"
                    className="min-h-[44px] w-28 rounded-xl border border-white/10 bg-[#17171c] px-3 text-sm text-white placeholder:text-zinc-500"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-xl border border-white/15 bg-[#1c1c23] px-4 text-xs font-bold text-white hover:border-[#E5A024]/50"
                  >
                    + Add Table
                  </button>
                </form>

                <Link
                  to="/admin/qr-sheet"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E5A024] px-5 py-2 text-sm font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
                >
                  <Printer className="h-4 w-4" />
                  <span>Printable QR Sheet (PDF)</span>
                </Link>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {tables.map((tbl) => (
                <div
                  key={tbl.id}
                  className={`flex flex-col justify-between rounded-[20px] border p-4 ${
                    tbl.is_active
                      ? 'luxury-card'
                      : 'border-white/5 bg-[#131317] opacity-65'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-display text-lg font-bold text-white">
                        {tbl.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleTable(tbl)}
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                          tbl.is_active
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-white/10 bg-white/10 text-zinc-400'
                        }`}
                      >
                        {tbl.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </div>
                    <p className="mt-1 truncate font-mono text-xs text-zinc-500">
                      /t/{tbl.qr_token}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openQrModal(tbl)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E5A024] px-3 text-xs font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
                    >
                      <QrCode className="h-4 w-4" />
                      <span>QR / PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copyTableUrl(tbl)}
                      aria-label={`Copy link for ${tbl.label}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/12 bg-[#1c1c23] px-2.5 text-xs font-bold text-white hover:border-[#E5A024]/50"
                    >
                      {copiedId === tbl.id ? (
                        <Check className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRegenerateToken(tbl)}
                      title="Regenerate QR token"
                      aria-label={`Regenerate QR token for ${tbl.label}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E5A024]/40 bg-[#E5A024]/15 px-2.5 text-xs font-bold text-[#F5C55B] hover:bg-[#E5A024]/25"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 3: REPORTS & SALES */}
        {tab === 'reports' && report && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {(['today', 'week', 'month'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setReportPeriod(p);
                      loadAll(p);
                    }}
                    className={`min-h-[42px] rounded-full px-4 text-xs font-bold capitalize transition ${
                      reportPeriod === p
                        ? 'bg-[#E5A024] text-[#0f0f12]'
                        : 'border border-white/10 bg-[#17171c] text-zinc-200 hover:border-[#E5A024]/50'
                    }`}
                  >
                    {p === 'today' ? 'Today' : p === 'week' ? 'Last 7 Days' : 'Last 30 Days'}
                  </button>
                ))}
              </div>

              <a
                href={`/api/admin/reports/export?period=${reportPeriod}`}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-[#0f0f12] hover:bg-emerald-400"
              >
                <Download className="h-4 w-4" />
                <span>Export CSV (Excel)</span>
              </a>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="luxury-card rounded-[22px] p-5">
                <p className="text-xs font-bold text-zinc-400 uppercase">Valid Orders</p>
                <p className="font-display mt-2 text-3xl font-bold text-white">{report.summary.valid_orders}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {report.summary.cancelled_orders} cancelled
                </p>
              </div>
              <div className="luxury-card rounded-[22px] p-5">
                <p className="text-xs font-bold text-zinc-400 uppercase">Total Sales</p>
                <p className="font-display mt-2 text-3xl font-bold text-[#E5A024]">
                  {formatMoney(report.summary.total_sales, currency)}
                </p>
              </div>
              <div className="luxury-card rounded-[22px] p-5">
                <p className="text-xs font-bold text-zinc-400 uppercase">Avg Order Value</p>
                <p className="font-display mt-2 text-3xl font-bold text-white">
                  {formatMoney(report.summary.avg_order_value, currency)}
                </p>
              </div>
              <div className="luxury-card rounded-[22px] p-5">
                <p className="text-xs font-bold text-zinc-400 uppercase">Waiter Requests</p>
                <p className="font-display mt-2 text-3xl font-bold text-white">
                  {report.summary.total_waiter_calls}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {report.summary.pending_waiter_calls} currently pending
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="luxury-card rounded-[22px] p-5">
                <h3 className="font-display text-lg font-bold text-white">Best-Selling Items</h3>
                {report.bestSelling.length === 0 ? (
                  <p className="mt-3 text-sm text-zinc-400">No sales recorded in this period yet.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {report.bestSelling.map((row) => (
                      <div key={row.name} className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-white">{row.name}</span>
                        <span className="font-display font-bold text-[#E5A024]">
                          {row.total_qty} sold · {formatMoney(row.total_revenue, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="luxury-card rounded-[22px] p-5">
                <h3 className="font-display text-lg font-bold text-white">Busiest Hours</h3>
                {report.busiestHours.length === 0 ? (
                  <p className="mt-3 text-sm text-zinc-400">No hourly order data yet.</p>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {report.busiestHours.map((h) => (
                      <div key={h.hour} className="flex items-center gap-3 text-sm">
                        <span className="font-mono w-14 text-xs font-bold text-zinc-400">
                          {h.hour}:00
                        </span>
                        <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-[#E5A024]"
                            style={{
                              width: `${Math.min(100, Math.max(12, h.order_count * 20))}%`,
                            }}
                          />
                        </div>
                        <span className="font-display w-24 text-right text-xs font-bold text-zinc-200">
                          {h.order_count} orders
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: STAFF ACCOUNTS */}
        {tab === 'staff' && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Staff &amp; Manager Accounts</h2>
                <p className="text-sm text-zinc-400">
                  Create accounts, reset passwords, or disable access immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStaffModalOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#E5A024] px-5 py-2 text-sm font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Staff Account</span>
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {staffList.map((acc) => (
                <div
                  key={acc.id}
                  className="luxury-card flex flex-col justify-between rounded-[22px] p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-bold text-white">{acc.name}</span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase ${
                          acc.role === 'manager'
                            ? 'border-purple-400/40 bg-purple-500/15 text-purple-300'
                            : 'border-sky-400/40 bg-sky-500/15 text-sky-300'
                        }`}
                      >
                        {acc.role}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-zinc-400">@{acc.username}</p>
                    {acc.phone && <p className="text-xs text-zinc-500">{acc.phone}</p>}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setResetPwdUser(acc);
                        setNewPwdValue('');
                      }}
                      className="min-h-[40px] flex-1 rounded-xl border border-white/12 bg-[#1c1c23] px-3 text-xs font-bold text-white hover:border-[#E5A024]/50"
                    >
                      Reset Password
                    </button>
                    {acc.id !== user?.id && (
                      <button
                        type="button"
                        onClick={() => handleToggleStaffActive(acc)}
                        className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold ${
                          acc.is_active
                            ? 'border-rose-400/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                            : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        }`}
                      >
                        {acc.is_active ? 'Disable' : 'Enable'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 5: ACTIVITY LOG */}
        {tab === 'activity' && (
          <section className="luxury-card rounded-[22px] p-5">
            <h2 className="font-display mb-4 text-xl font-bold text-white">Recent Activity Log</h2>
            <div className="divide-y divide-white/8">
              {logs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <span className="font-bold text-white">{log.actor_name}</span>{' '}
                    <span className="rounded border border-white/10 bg-white/10 px-2 py-0.5 font-mono text-xs text-[#F5C55B]">
                      {log.action}
                    </span>{' '}
                    <span className="text-zinc-400">
                      {log.entity} #{log.entity_id}
                    </span>
                    {(log.old_value || log.new_value) && (
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {log.old_value ? `${log.old_value} → ` : ''}
                        {log.new_value}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-zinc-500">{formatTimeAgo(log.created_at)}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 6: SETTINGS */}
        {tab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="luxury-card max-w-2xl space-y-4 rounded-[22px] p-6"
          >
            <h2 className="font-display text-xl font-bold text-white">Restaurant &amp; Payment Settings</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-300">Restaurant Name</label>
                <input
                  type="text"
                  value={settings.restaurant_name || ''}
                  onChange={(e) => setSettings({ ...settings, restaurant_name: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-300">Tagline</label>
                <input
                  type="text"
                  value={settings.tagline || ''}
                  onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-300">Phone</label>
                <input
                  type="text"
                  value={settings.phone || ''}
                  onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-300">Currency Label</label>
                <input
                  type="text"
                  value={settings.currency_label || 'ETB'}
                  onChange={(e) => setSettings({ ...settings, currency_label: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3.5 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-300">Payment Instructions Shown to Customers</label>
              <textarea
                rows={2}
                value={settings.payment_instruction || ''}
                onChange={(e) => setSettings({ ...settings, payment_instruction: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-[#1c1c23] p-3 text-sm text-white"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-300">Telebirr Display Details</label>
                <input
                  type="text"
                  value={settings.telebirr_account || ''}
                  onChange={(e) => setSettings({ ...settings, telebirr_account: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-300">CBE Account Details</label>
                <input
                  type="text"
                  value={settings.cbe_account || ''}
                  onChange={(e) => setSettings({ ...settings, cbe_account: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3.5 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-300">Menu Top Notice</label>
              <input
                type="text"
                value={settings.menu_notice || ''}
                onChange={(e) => setSettings({ ...settings, menu_notice: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3.5 text-sm text-white"
              />
            </div>

            <label className="flex min-h-[44px] items-center gap-3 rounded-2xl border border-white/10 bg-[#1c1c23] px-4 py-2 text-sm font-bold text-white">
              <input
                type="checkbox"
                checked={settings.service_open !== 'false'}
                onChange={(e) =>
                  setSettings({ ...settings, service_open: e.target.checked ? 'true' : 'false' })
                }
                className="h-4 w-4 accent-[#E5A024]"
              />
              <span>Service Open (allow customers to submit new QR orders)</span>
            </label>

            <button
              type="submit"
              className="min-h-[48px] rounded-2xl bg-[#E5A024] px-6 py-3 font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
            >
              Save Settings
            </button>
          </form>
        )}
      </main>

      {/* Add/Edit Menu Item Modal */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingItem ? `Edit ${editingItem.name_en}` : 'Add Menu Item'}
      >
        <form onSubmit={handleSaveItem} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-300">Category</label>
            <select
              required
              value={itemForm.category_id}
              onChange={(e) => setItemForm({ ...itemForm, category_id: Number(e.target.value) })}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_en}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-300">Item Name (English)</label>
              <input
                type="text"
                required
                value={itemForm.name_en}
                onChange={(e) => setItemForm({ ...itemForm, name_en: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-300">Item Name (Amharic)</label>
              <input
                type="text"
                value={itemForm.name_am}
                onChange={(e) => setItemForm({ ...itemForm, name_am: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-300">Price ({currency})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={itemForm.price}
                onChange={(e) => setItemForm({ ...itemForm, price: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-300">Photo URL or Upload (optional)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={itemForm.image_url.startsWith('data:image/') ? 'Uploaded image ready' : itemForm.image_url}
                  onChange={(e) => setItemForm({ ...itemForm, image_url: e.target.value })}
                  readOnly={itemForm.image_url.startsWith('data:image/')}
                  placeholder="https://... or upload"
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white placeholder:text-zinc-500"
                />
                <label className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5A024]/40 bg-[#E5A024]/15 px-3 text-xs font-bold text-[#F5C55B] hover:bg-[#E5A024]/25">
                  <ImagePlus className="h-4 w-4 text-[#E5A024]" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        const img = new Image();
                        img.onload = () => {
                          const maxDim = 480;
                          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                          const canvas = document.createElement('canvas');
                          canvas.width = Math.max(1, Math.round(img.width * scale));
                          canvas.height = Math.max(1, Math.round(img.height * scale));
                          const ctx = canvas.getContext('2d');
                          if (!ctx) return;
                          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                          const compressed = canvas.toDataURL('image/webp', 0.82);
                          setItemForm((prev) => ({
                            ...prev,
                            image_url: compressed.startsWith('data:image/webp')
                              ? compressed
                              : canvas.toDataURL('image/jpeg', 0.82),
                          }));
                        };
                        img.src = String(reader.result || '');
                      };
                      reader.readAsDataURL(file);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {itemForm.image_url && (
                <div className="mt-2 flex items-center gap-3 rounded-xl border border-white/10 bg-[#1c1c23] p-2">
                  <img
                    src={itemForm.image_url}
                    alt="Item preview"
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                  <span className="flex-1 truncate text-xs text-zinc-400">Preview</span>
                  <button
                    type="button"
                    onClick={() => setItemForm({ ...itemForm, image_url: '' })}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-300 hover:bg-rose-500/15"
                    aria-label="Remove item photo"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-300">Description</label>
            <textarea
              rows={2}
              value={itemForm.description}
              onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#1c1c23] p-3 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-zinc-200">
            <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#1c1c23] p-2.5">
              <input
                type="checkbox"
                checked={itemForm.is_available}
                onChange={(e) => setItemForm({ ...itemForm, is_available: e.target.checked })}
                className="accent-[#E5A024]"
              />
              <span>Available now</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#1c1c23] p-2.5">
              <input
                type="checkbox"
                checked={itemForm.is_active}
                onChange={(e) => setItemForm({ ...itemForm, is_active: e.target.checked })}
                className="accent-[#E5A024]"
              />
              <span>Visible on menu</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#1c1c23] p-2.5">
              <input
                type="checkbox"
                checked={itemForm.is_addon}
                onChange={(e) => setItemForm({ ...itemForm, is_addon: e.target.checked })}
                className="accent-[#E5A024]"
              />
              <span>Use as Add-on</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#1c1c23] p-2.5">
              <input
                type="checkbox"
                checked={itemForm.needs_price_confirm}
                onChange={(e) =>
                  setItemForm({ ...itemForm, needs_price_confirm: e.target.checked })
                }
                className="accent-[#E5A024]"
              />
              <span>Needs price confirm *</span>
            </label>
          </div>
          <button
            type="submit"
            className="min-h-[48px] w-full rounded-2xl bg-[#E5A024] font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
          >
            {editingItem ? 'Save Changes' : 'Create Menu Item'}
          </button>
        </form>
      </Modal>

      {/* Add Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Add Menu Category"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-300">Category Name (English)</label>
            <input
              type="text"
              required
              value={catForm.name_en}
              onChange={(e) => setCatForm({ ...catForm, name_en: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-300">Category Name (Amharic)</label>
            <input
              type="text"
              value={catForm.name_am}
              onChange={(e) => setCatForm({ ...catForm, name_am: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="min-h-[48px] w-full rounded-2xl bg-[#E5A024] font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
          >
            Create Category
          </button>
        </form>
      </Modal>

      {/* Single Table QR Preview & Download Modal */}
      <Modal
        open={Boolean(qrPreview)}
        onClose={() => setQrPreview(null)}
        title={qrPreview ? `${qrPreview.table.label} QR Code` : 'QR Code'}
      >
        {qrPreview && (
          <div className="space-y-4 text-center">
            <img
              src={qrPreview.dataUrl}
              alt={`Panda House branded QR card for ${qrPreview.table.label}`}
              className="mx-auto max-h-[440px] w-auto rounded-3xl border border-white/10 shadow-2xl"
            />
            <p className="break-all rounded-xl border border-white/10 bg-[#1c1c23] p-2.5 font-mono text-xs text-zinc-400">
              {qrPreview.url}
            </p>
            <a
              href={qrPreview.dataUrl}
              download={`panda-house-${qrPreview.table.label.toLowerCase().replace(/\s+/g, '-')}-card.png`}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E5A024] font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
            >
              <Download className="h-4 w-4" />
              <span>Download QR Card PNG</span>
            </a>
          </div>
        )}
      </Modal>

      {/* Add Staff Modal */}
      <Modal
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title="Add Staff Account"
      >
        <form onSubmit={handleCreateStaff} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-300">Full Name</label>
            <input
              type="text"
              required
              value={staffForm.name}
              onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-300">Username</label>
            <input
              type="text"
              required
              value={staffForm.username}
              onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-300">Phone (optional)</label>
            <input
              type="text"
              value={staffForm.phone}
              onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-300">Initial Password (min 6 chars)</label>
            <input
              type="password"
              required
              minLength={6}
              value={staffForm.password}
              onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-300">Role</label>
            <select
              value={staffForm.role}
              onChange={(e) =>
                setStaffForm({ ...staffForm, role: e.target.value as 'staff' | 'manager' })
              }
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3 text-sm text-white"
            >
              <option value="staff">Staff (Waiter / Kitchen / Cashier)</option>
              <option value="manager">Manager (Full Access)</option>
            </select>
          </div>
          <button
            type="submit"
            className="min-h-[48px] w-full rounded-2xl bg-[#E5A024] font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
          >
            Create Account
          </button>
        </form>
      </Modal>

      {/* Reset Staff Password Modal */}
      <Modal
        open={Boolean(resetPwdUser)}
        onClose={() => setResetPwdUser(null)}
        title={`Reset Password for ${resetPwdUser?.username || ''}`}
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <input
            type="password"
            required
            minLength={6}
            value={newPwdValue}
            onChange={(e) => setNewPwdValue(e.target.value)}
            placeholder="Enter new password (min 6 chars)"
            className="min-h-[46px] w-full rounded-xl border border-white/10 bg-[#1c1c23] px-3.5 text-sm text-white placeholder:text-zinc-500"
          />
          <button
            type="submit"
            className="min-h-[48px] w-full rounded-2xl bg-[#E5A024] font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
          >
            Update Password
          </button>
        </form>
      </Modal>
    </div>
  );
};
