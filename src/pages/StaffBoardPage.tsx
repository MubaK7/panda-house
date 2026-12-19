import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BellRing,
  Check,
  Clock,
  LogOut,
  PlusCircle,
  Radio,
  Receipt,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { PandaLogo } from '../components/PandaLogo';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest, formatClockTime, formatMoney, formatTimeAgo } from '../lib/api';
import { playAlertChime } from '../lib/sound';
import type {
  AuthUser,
  DiningTable,
  MenuItem,
  Order,
  OrderStatus,
  SettingsMap,
  WaiterCall,
} from '../types';

interface StaffBoardPayload {
  orders: Order[];
  waiterCalls: WaiterCall[];
  tables: DiningTable[];
  menuItems: MenuItem[];
  settings: SettingsMap;
}

const STATUS_TABS: Array<{ key: 'active' | OrderStatus | 'today'; label: string }> = [
  { key: 'active', label: 'Active Queue' },
  { key: 'new', label: 'New' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready' },
  { key: 'served', label: 'Served' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'today', label: "Today's History" },
];

export const StaffBoardPage: React.FC = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [board, setBoard] = useState<StaffBoardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'active' | OrderStatus | 'today'>('active');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundRef = useRef(true);
  soundRef.current = soundEnabled;

  const [streamStatus, setStreamStatus] = useState<'live' | 'polling'>('polling');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [availabilityOpen, setAvailabilityOpen] = useState(false);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualTableId, setManualTableId] = useState<number>(0);
  const [manualQuantities, setManualQuantities] = useState<Record<number, number>>({});
  const [manualNote, setManualNote] = useState('');
  const [manualSubmitting, setManualSubmitting] = useState(false);

  const loadBoard = useCallback(async (scopeOverride?: 'live' | 'today') => {
    const scope = scopeOverride || (statusFilter === 'today' ? 'today' : 'live');
    try {
      const data = await apiRequest<StaffBoardPayload>(`/api/staff/board?scope=${scope}`);
      setBoard(data);
      if (data.tables.length > 0) {
        setManualTableId((prev) => prev || data.tables[0].id);
      }
      setActionError(null);
    } catch (err) {
      if ((err as { status?: number })?.status === 401) {
        navigate('/login', { replace: true });
      }
    } finally {
      setLoading(false);
    }
  }, [navigate, statusFilter]);

  useEffect(() => {
    let active = true;
    apiRequest<{ user: AuthUser }>('/api/auth/me')
      .then((res) => {
        if (!active) return;
        setUser(res.user);
        loadBoard();
      })
      .catch(() => {
        if (active) navigate('/login', { replace: true });
      });

    return () => {
      active = false;
    };
  }, [navigate, loadBoard]);

  useEffect(() => {
    if (!user) return;
    const es = new EventSource('/api/staff/stream');

    es.addEventListener('connected', () => setStreamStatus('live'));
    es.addEventListener('new_order', () => {
      if (soundRef.current) playAlertChime('order');
      loadBoard();
    });
    es.addEventListener('order_updated', () => loadBoard());
    es.addEventListener('waiter_call', () => {
      if (soundRef.current) playAlertChime('call');
      loadBoard();
    });
    es.addEventListener('call_updated', () => loadBoard());
    es.addEventListener('item_updated', () => loadBoard());
    es.onerror = () => setStreamStatus('polling');

    const pollTimer = setInterval(() => loadBoard(), 5000);
    return () => {
      es.close();
      clearInterval(pollTimer);
    };
  }, [user, loadBoard]);

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    navigate('/login', { replace: true });
  };

  const handleStatusChange = async (orderId: number, status: OrderStatus, reason = '') => {
    setBusyId(orderId);
    setActionError(null);
    try {
      await apiRequest(`/api/staff/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason }),
      });
      await loadBoard();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update order status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingOrder) return;
    await handleStatusChange(cancellingOrder.id, 'cancelled', cancelReason);
    setCancellingOrder(null);
    setCancelReason('');
  };

  const handleAnswerCall = async (callId: number) => {
    setActionError(null);
    try {
      await apiRequest(`/api/staff/calls/${callId}/answer`, { method: 'PATCH' });
      await loadBoard();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to mark waiter call handled.');
    }
  };

  const handleToggleItemAvailability = async (item: MenuItem) => {
    try {
      await apiRequest(`/api/staff/items/${item.id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ is_available: !item.is_available }),
      });
      await loadBoard();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to toggle item availability.');
    }
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = Object.entries(manualQuantities)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => ({ menuItemId: Number(id), quantity: qty }));

    if (items.length === 0) {
      setActionError('Select at least one item for the manual order.');
      return;
    }

    setManualSubmitting(true);
    try {
      await apiRequest('/api/staff/orders/manual', {
        method: 'POST',
        body: JSON.stringify({
          tableId: manualTableId,
          items,
          customerNote: manualNote,
        }),
      });
      setManualOpen(false);
      setManualQuantities({});
      setManualNote('');
      await loadBoard();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create manual order.');
    } finally {
      setManualSubmitting(false);
    }
  };

  const currency = board?.settings.currency_label || 'ETB';
  const pendingCalls = useMemo(
    () => (board?.waiterCalls || []).filter((c) => c.status === 'pending'),
    [board]
  );
  const recentAnsweredCalls = useMemo(
    () => (board?.waiterCalls || []).filter((c) => c.status === 'answered').slice(0, 6),
    [board]
  );

  const visibleOrders = useMemo(() => {
    const list = board?.orders || [];
    if (statusFilter === 'active') {
      return list.filter((o) => ['new', 'accepted', 'preparing', 'ready'].includes(o.status));
    }
    if (statusFilter === 'today') {
      return list;
    }
    return list.filter((o) => o.status === statusFilter);
  }, [board, statusFilter]);

  const counts = useMemo(() => {
    const list = board?.orders || [];
    return {
      new: list.filter((o) => o.status === 'new').length,
      accepted: list.filter((o) => o.status === 'accepted').length,
      preparing: list.filter((o) => o.status === 'preparing').length,
      ready: list.filter((o) => o.status === 'ready').length,
      active: list.filter((o) => ['new', 'accepted', 'preparing', 'ready'].includes(o.status)).length,
    };
  }, [board]);

  if (loading || !board) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 p-6">
        <div className="h-16 animate-pulse rounded-2xl bg-white/6" />
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl bg-white/6" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="dark-grid-bg min-h-dvh bg-[#0f0f12] pb-14 text-[#f5f5f7]">
      <header className="sticky top-0 z-20 border-b border-white/8 bg-[#0f0f12]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <PandaLogo size={38} />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold text-white">Panda House Staff Board</h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    streamStatus === 'live'
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-[#E5A024]/40 bg-[#E5A024]/15 text-[#F5C55B]'
                  }`}
                >
                  <Radio className="h-3 w-3" />
                  {streamStatus === 'live' ? 'Live' : 'Polling 5s'}
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Signed in as <strong className="text-zinc-200">{user?.name}</strong> ({user?.role})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#17171c] px-3 py-2 text-xs font-bold text-white hover:border-[#E5A024]/50"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <VolumeX className="h-4 w-4 text-zinc-500" />
              )}
              <span>{soundEnabled ? 'Alerts On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAvailabilityOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#17171c] px-3.5 py-2 text-xs font-bold text-white hover:border-[#E5A024]/50"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#E5A024]" />
              <span>Sold Out Toggle</span>
            </button>

            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#E5A024] px-3.5 py-2 text-xs font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Walk-in Order</span>
            </button>

            {user?.role === 'manager' && (
              <Link
                to="/admin"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E5A024]/40 bg-[#E5A024]/15 px-3.5 py-2 text-xs font-bold text-[#F5C55B] hover:bg-[#E5A024]/25"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Manager Console</span>
              </Link>
            )}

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
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {actionError && (
          <div role="alert" className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-sm font-semibold text-rose-200">
            {actionError}
          </div>
        )}

        {/* Waiter & Bill Requests Section */}
        <section
          aria-label="Waiter requests"
          className={`rounded-[22px] border p-5 ${
            pendingCalls.length > 0
              ? 'border-[#E5A024]/50 bg-[#E5A024]/8 shadow-[0_0_0_1px_rgba(229,160,36,0.2)]'
              : 'border-white/10 bg-[#15151a]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <BellRing
                className={`h-5 w-5 ${
                  pendingCalls.length > 0 ? 'text-[#E5A024]' : 'text-zinc-500'
                }`}
              />
              <h2 className="font-display text-lg font-bold text-white">
                Waiter &amp; Bill Requests ({pendingCalls.length} pending)
              </h2>
              {pendingCalls.length > 0 && (
                <span className="rounded-full bg-[#E5A024] px-2.5 py-0.5 text-xs font-bold text-[#0f0f12]">
                  Action Needed
                </span>
              )}
            </div>
            {recentAnsweredCalls.length > 0 && (
              <span className="text-xs font-medium text-zinc-400">
                {recentAnsweredCalls.length} recently handled
              </span>
            )}
          </div>

          {pendingCalls.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-400">
              No pending waiter or bill requests right now.
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {pendingCalls.map((call) => {
                const isBill =
                  call.reason === 'Bill Request' || call.reason === 'Ready for the bill';
                return (
                  <div
                    key={call.id}
                    className={`flex items-start justify-between gap-3 rounded-2xl border bg-[#1a1a22] p-4 ${
                      isBill
                        ? 'border-emerald-400/50 ring-1 ring-emerald-400/20'
                        : 'border-[#E5A024]/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display rounded-lg bg-[#0f0f12] px-2.5 py-1 text-sm font-bold text-white border border-white/10">
                          {call.table_label}
                        </span>
                        {isBill && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 uppercase">
                            <Receipt className="h-3 w-3" />
                            Bill Request
                          </span>
                        )}
                        <span className="text-xs font-semibold text-zinc-400">
                          {formatTimeAgo(call.created_at)}
                        </span>
                      </div>
                      <p className="mt-2 font-semibold text-white">{call.reason}</p>
                      {call.note && <p className="mt-0.5 text-xs text-zinc-400">Note: {call.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAnswerCall(call.id)}
                      className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-[#0f0f12] hover:bg-emerald-400"
                    >
                      <Check className="h-4 w-4" />
                      <span>Mark Handled</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Order Status Tabs */}
        <section className="space-y-4">
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              const badgeCount =
                tab.key in counts ? counts[tab.key as keyof typeof counts] : undefined;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    if (tab.key === 'today') loadBoard('today');
                    else loadBoard('live');
                  }}
                  className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition ${
                    active
                      ? 'bg-[#E5A024] text-[#0f0f12]'
                      : 'border border-white/10 bg-[#17171c] text-zinc-200 hover:border-[#E5A024]/50'
                  }`}
                >
                  <span>{tab.label}</span>
                  {badgeCount !== undefined && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        active ? 'bg-black/15 text-[#0f0f12]' : 'bg-white/10 text-zinc-300'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {visibleOrders.length === 0 ? (
            <div className="luxury-card rounded-[22px] p-10 text-center text-zinc-400">
              No orders in this view.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleOrders.map((order) => (
                <article
                  key={order.id}
                  className={`luxury-card flex flex-col justify-between rounded-[22px] p-5 ${
                    order.status === 'new'
                      ? 'border-[#E5A024]/70 ring-1 ring-[#E5A024]/40'
                      : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display rounded-xl bg-[#0f0f12] border border-white/15 px-3 py-1 text-base font-bold text-white">
                            {order.table_label}
                          </span>
                          <span className="font-mono text-xs font-bold text-zinc-400">
                            {order.order_no}
                          </span>
                        </div>
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-400">
                          <Clock className="h-3.5 w-3.5" />
                          <span>
                            {formatClockTime(order.placed_at)} ({formatTimeAgo(order.placed_at)})
                          </span>
                          {order.is_takeaway && (
                            <span className="rounded border border-purple-400/40 bg-purple-500/15 px-1.5 py-0.5 font-bold text-purple-300">
                              Takeaway
                            </span>
                          )}
                        </p>
                      </div>
                      <StatusBadge status={order.status} />
                    </div>

                    <ul className="mt-4 divide-y divide-white/8 border-t border-b border-white/8 py-1">
                      {order.items.map((item) => (
                        <li key={item.id} className="py-2 text-sm">
                          <div className="flex justify-between gap-2 font-semibold text-white">
                            <span>
                              {item.quantity} × {item.name_snapshot}
                            </span>
                            <span className="font-display text-[#E5A024]">
                              {formatMoney(item.line_total, currency)}
                            </span>
                          </div>
                          {item.addons.length > 0 && (
                            <p className="text-xs text-zinc-400">
                              + {item.addons.map((a) => a.name).join(', ')}
                            </p>
                          )}
                          {item.note && (
                            <p className="mt-0.5 text-xs font-semibold text-[#F5C55B]">
                              Item note: {item.note}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>

                    {order.customer_note && (
                      <p className="mt-3 rounded-xl border border-[#E5A024]/30 bg-[#E5A024]/10 px-3 py-2 text-xs font-semibold text-[#F5C55B]">
                        Kitchen note: {order.customer_note}
                      </p>
                    )}

                    {order.cancelled_reason && (
                      <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
                        Cancelled: {order.cancelled_reason}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 space-y-3 pt-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-zinc-400">Total</span>
                      <span className="font-display text-lg font-bold text-white">
                        {formatMoney(order.total, currency)}
                      </span>
                    </div>

                    {['new', 'accepted', 'preparing', 'ready'].includes(order.status) && (
                      <div className="flex flex-wrap gap-2">
                        {order.status === 'new' && (
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleStatusChange(order.id, 'accepted')}
                            className="min-h-[44px] flex-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-[#0f0f12] hover:bg-sky-400 disabled:opacity-60"
                          >
                            Accept
                          </button>
                        )}
                        {(order.status === 'new' || order.status === 'accepted') && (
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleStatusChange(order.id, 'preparing')}
                            className="min-h-[44px] flex-1 rounded-xl bg-[#E5A024] px-3 py-2 text-xs font-bold text-[#0f0f12] hover:bg-[#F2B43B] disabled:opacity-60"
                          >
                            Preparing
                          </button>
                        )}
                        {(order.status === 'accepted' || order.status === 'preparing') && (
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleStatusChange(order.id, 'ready')}
                            className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-[#0f0f12] hover:bg-emerald-400 disabled:opacity-60"
                          >
                            Ready
                          </button>
                        )}
                        {order.status === 'ready' && (
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleStatusChange(order.id, 'served')}
                            className="min-h-[44px] flex-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#0f0f12] hover:bg-zinc-200 disabled:opacity-60"
                          >
                            Mark Served
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          aria-label={`Cancel order ${order.order_no}`}
                          onClick={() => {
                            setCancellingOrder(order);
                            setCancelReason('');
                          }}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Cancel Order Reason Modal */}
      <Modal
        open={Boolean(cancellingOrder)}
        onClose={() => setCancellingOrder(null)}
        title={`Cancel ${cancellingOrder?.order_no || ''}`}
      >
        <form onSubmit={handleConfirmCancel} className="space-y-4">
          <p className="text-sm text-zinc-400">
            Enter a reason for cancelling this order ({cancellingOrder?.table_label}). This is
            recorded in the activity log.
          </p>
          <input
            type="text"
            required
            maxLength={200}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g., Customer walked out / Duplicate prank order"
            className="min-h-[46px] w-full rounded-2xl border border-white/10 bg-[#1c1c23] px-4 py-2 text-base text-white placeholder:text-zinc-500 focus:border-[#E5A024] focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCancellingOrder(null)}
              className="min-h-[46px] flex-1 rounded-2xl border border-white/15 bg-[#1c1c23] font-bold text-white"
            >
              Keep Order
            </button>
            <button
              type="submit"
              className="min-h-[46px] flex-1 rounded-2xl bg-rose-500 font-bold text-white hover:bg-rose-400"
            >
              Confirm Cancel
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Item Availability Toggle Modal */}
      <Modal
        open={availabilityOpen}
        onClose={() => setAvailabilityOpen(false)}
        title="Quick Availability (Sold Out Toggle)"
        maxWidthClass="max-w-2xl"
      >
        <div className="divide-y divide-white/8 rounded-2xl border border-white/10 bg-[#1c1c23]">
          {board.menuItems.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 p-3.5">
              <div>
                <p className="font-semibold text-white">{item.name_en}</p>
                <p className="text-xs text-zinc-400">
                  {item.category_name} · {formatMoney(item.price, currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleToggleItemAvailability(item)}
                className={`min-h-[40px] rounded-xl border px-4 py-1.5 text-xs font-bold transition ${
                  item.is_available
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'border-rose-400/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                }`}
              >
                {item.is_available ? 'Available' : 'Sold Out'}
              </button>
            </div>
          ))}
        </div>
      </Modal>

      {/* Manual Walk-In Order Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Create Manual Walk-In Order"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateManualOrder} className="space-y-4">
          <div>
            <label htmlFor="manual-table" className="mb-1.5 block text-sm font-bold text-white">
              Select Table
            </label>
            <select
              id="manual-table"
              value={manualTableId}
              onChange={(e) => setManualTableId(Number(e.target.value))}
              className="min-h-[46px] w-full rounded-2xl border border-white/10 bg-[#1c1c23] px-4 py-2 text-base text-white"
            >
              {board.tables
                .filter((t) => t.is_active)
                .map((tbl) => (
                  <option key={tbl.id} value={tbl.id}>
                    {tbl.label}
                  </option>
                ))}
            </select>
          </div>

          <div className="max-h-72 space-y-2 overflow-y-auto rounded-2xl border border-white/10 bg-[#1c1c23] p-3">
            {board.menuItems
              .filter((m) => m.is_available)
              .map((item) => {
                const qty = manualQuantities[item.id] || 0;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-white/5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">{item.name_en}</p>
                      <p className="text-xs text-[#E5A024]">{formatMoney(item.price, currency)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name_en}`}
                        onClick={() =>
                          setManualQuantities((prev) => ({
                            ...prev,
                            [item.id]: Math.max(0, (prev[item.id] || 0) - 1),
                          }))
                        }
                        className="h-11 w-11 rounded-xl border border-white/12 bg-[#15151a] font-bold text-white hover:border-[#E5A024]/50"
                      >
                        −
                      </button>
                      <span className="font-display w-7 text-center text-sm font-bold text-white">{qty}</span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name_en}`}
                        onClick={() =>
                          setManualQuantities((prev) => ({
                            ...prev,
                            [item.id]: Math.min(30, (prev[item.id] || 0) + 1),
                          }))
                        }
                        className="h-11 w-11 rounded-xl border border-white/12 bg-[#15151a] font-bold text-white hover:border-[#E5A024]/50"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>

          <div>
            <label htmlFor="manual-note" className="mb-1.5 block text-sm font-bold text-white">
              Kitchen Note (optional)
            </label>
            <input
              id="manual-note"
              type="text"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Walk-in customer note..."
              className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#1c1c23] px-4 py-2 text-base text-white placeholder:text-zinc-500"
            />
          </div>

          <button
            type="submit"
            disabled={manualSubmitting}
            className="min-h-[48px] w-full rounded-2xl bg-[#E5A024] px-6 py-3 font-bold text-[#0f0f12] hover:bg-[#F2B43B] disabled:opacity-60"
          >
            {manualSubmitting ? 'Creating Order...' : 'Submit Walk-In Order'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
