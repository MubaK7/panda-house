import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BellRing, CheckCircle2, Clock, Receipt, RefreshCw, XCircle } from 'lucide-react';
import { CallWaiterModal } from '../components/CallWaiterModal';
import { LanguageToggle } from '../components/LanguageToggle';
import { PandaLogo } from '../components/PandaLogo';
import { StatusBadge } from '../components/StatusBadge';
import { t, type Lang } from '../i18n';
import { apiRequest, formatClockTime, formatMoney } from '../lib/api';
import type { Order, OrderStatus, SettingsMap } from '../types';

const PIPELINE: Array<{ status: OrderStatus; labelKey: 'statusNew' | 'statusAccepted' | 'statusPreparing' | 'statusReady' | 'statusServed' }> = [
  { status: 'new', labelKey: 'statusNew' },
  { status: 'accepted', labelKey: 'statusAccepted' },
  { status: 'preparing', labelKey: 'statusPreparing' },
  { status: 'ready', labelKey: 'statusReady' },
  { status: 'served', labelKey: 'statusServed' },
];

export const OrderTrackingPage: React.FC = () => {
  const { token = '', orderNo = '' } = useParams();
  const [lang, setLang] = useState<Lang>('en');
  const [order, setOrder] = useState<Order | null>(null);
  const [settings, setSettings] = useState<SettingsMap>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveMode, setLiveMode] = useState<'live' | 'polling'>('polling');
  const [waiterOpen, setWaiterOpen] = useState(false);
  const [waiterMode, setWaiterMode] = useState<'waiter' | 'bill'>('waiter');

  const fetchOrder = async () => {
    try {
      const res = await apiRequest<{ order: Order; settings: SettingsMap }>(
        `/api/t/${encodeURIComponent(token)}/orders/${encodeURIComponent(orderNo)}`
      );
      setOrder(res.order);
      setSettings(res.settings);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load order.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrder();

    const es = new EventSource(
      `/api/t/${encodeURIComponent(token)}/orders/${encodeURIComponent(orderNo)}/stream`
    );
    es.addEventListener('connected', () => setLiveMode('live'));
    es.addEventListener('order_updated', (evt) => {
      try {
        const updated = JSON.parse((evt as MessageEvent).data) as Order;
        setOrder(updated);
      } catch {
        fetchOrder();
      }
    });
    es.onerror = () => {
      setLiveMode('polling');
    };

    const pollTimer = setInterval(fetchOrder, 5000);
    return () => {
      es.close();
      clearInterval(pollTimer);
    };
  }, [token, orderNo]);

  const currency = settings.currency_label || 'ETB';
  const currentStepIndex = order
    ? PIPELINE.findIndex((p) => p.status === order.status)
    : 0;

  if (loading) {
    return (
      <div className="mx-auto max-w-lg space-y-4 px-4 py-10">
        <div className="h-44 animate-pulse rounded-3xl bg-stone-200" />
        <div className="h-56 animate-pulse rounded-3xl bg-stone-200" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <div className="rounded-3xl border border-[#E7E0D5] bg-white p-8">
          <p className="font-display text-xl font-bold text-rose-700">{error || 'Order not found'}</p>
          <Link
            to={`/t/${encodeURIComponent(token)}`}
            className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#171717] px-6 py-3 font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t(lang, 'backToMenu')}</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-16">
      <header className="border-b border-[#E7E0D5] bg-white">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <PandaLogo size={36} />
            <div>
              <h1 className="font-display text-base font-bold">{settings.restaurant_name || 'Panda House'}</h1>
              <span className="text-xs font-semibold text-stone-500">{order.table_label}</span>
            </div>
          </div>
          <LanguageToggle lang={lang} onChange={setLang} />
        </div>
      </header>

      <main className="mx-auto max-w-lg space-y-5 px-4 pt-6">
        <section className="rounded-3xl border border-[#E7E0D5] bg-white p-6 text-center shadow-xs">
          {order.status === 'cancelled' ? (
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <XCircle className="h-8 w-8" />
            </div>
          ) : (
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" />
            </div>
          )}

          <p className="text-xs font-bold tracking-wider text-stone-500 uppercase">
            {order.table_label} · {formatClockTime(order.placed_at)}
          </p>
          <h2 className="font-display mt-1 text-2xl font-bold text-[#171717]">
            {order.status === 'cancelled' ? t(lang, 'statusCancelled') : t(lang, 'orderSent')}
          </h2>
          <p className="mt-1 font-mono text-sm font-bold text-[#C83E1B]">
            Order #{order.order_no}
          </p>
          <p className="mt-2 text-sm text-stone-600">
            {order.status === 'cancelled'
              ? order.cancelled_reason || 'This order was cancelled by staff.'
              : t(lang, 'orderSentDesc')}
          </p>

          <div className="mt-4 flex items-center justify-center gap-2">
            <StatusBadge status={order.status} />
            <span className="inline-flex items-center gap-1 text-xs text-stone-500">
              <RefreshCw className={`h-3 w-3 ${liveMode === 'live' ? 'text-emerald-600' : ''}`} />
              {liveMode === 'live' ? 'Live updates' : 'Auto-refreshing'}
            </span>
          </div>

          {order.status !== 'cancelled' && (
            <div className="mt-6 grid grid-cols-5 gap-1.5 text-center">
              {PIPELINE.map((step, idx) => {
                const reached = idx <= currentStepIndex;
                return (
                  <div key={step.status} className="space-y-1.5">
                    <div
                      className={`h-2 rounded-full transition-colors ${
                        reached ? 'bg-[#C83E1B]' : 'bg-stone-200'
                      }`}
                    />
                    <span
                      className={`block text-[11px] font-semibold ${
                        reached ? 'text-[#171717]' : 'text-stone-400'
                      }`}
                    >
                      {t(lang, step.labelKey)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-[#E7E0D5] bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#171717]">Order Summary</h3>
            <span className="inline-flex items-center gap-1 text-xs text-stone-500">
              <Clock className="h-3.5 w-3.5" />
              {formatClockTime(order.placed_at)}
            </span>
          </div>

          <div className="divide-y divide-[#E7E0D5]">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between gap-3 py-2.5 text-sm">
                <div>
                  <p className="font-semibold text-[#171717]">
                    {item.quantity} × {item.name_snapshot}
                  </p>
                  {item.addons.length > 0 && (
                    <p className="text-xs text-stone-500">
                      + {item.addons.map((a) => a.name).join(', ')}
                    </p>
                  )}
                  {item.note && (
                    <p className="text-xs font-medium text-[#A53013]">Note: {item.note}</p>
                  )}
                </div>
                <span className="font-display shrink-0 font-bold text-[#171717]">
                  {formatMoney(item.line_total, currency)}
                </span>
              </div>
            ))}
          </div>

          {order.customer_note && (
            <div className="mt-3 rounded-xl bg-[#FAF7F2] px-3.5 py-2.5 text-xs text-stone-700">
              <strong>Kitchen note:</strong> {order.customer_note}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-[#E7E0D5] pt-3">
            <span className="font-bold text-stone-700">{t(lang, 'total')}</span>
            <span className="font-display text-xl font-bold text-[#C83E1B]">
              {formatMoney(order.total, currency)}
            </span>
          </div>
        </section>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Link
            to={`/t/${encodeURIComponent(token)}`}
            className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#171717] px-5 py-3 font-bold text-white transition hover:bg-stone-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t(lang, 'orderAnother')}</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setWaiterMode('waiter');
              setWaiterOpen(true);
            }}
            className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#171717] bg-white px-5 py-3 font-bold text-[#171717] transition hover:bg-stone-100"
          >
            <BellRing className="h-4 w-4 text-[#C83E1B]" />
            <span>{t(lang, 'callWaiter')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setWaiterMode('bill');
              setWaiterOpen(true);
            }}
            className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-emerald-700 bg-emerald-50 px-5 py-3 font-bold text-emerald-900 transition hover:bg-emerald-100"
          >
            <Receipt className="h-4 w-4 text-emerald-700" />
            <span>{t(lang, 'requestBill')}</span>
          </button>
        </div>
      </main>

      <CallWaiterModal
        open={waiterOpen}
        onClose={() => setWaiterOpen(false)}
        token={token}
        tableLabel={order.table_label}
        lang={lang}
        initialMode={waiterMode}
        settings={settings}
      />
    </div>
  );
};
