import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  BellRing,
  Check,
  Loader2,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { CallWaiterModal } from '../components/CallWaiterModal';
import { LanguageToggle } from '../components/LanguageToggle';
import { Modal } from '../components/Modal';
import { PandaLogo } from '../components/PandaLogo';
import { t, type Lang } from '../i18n';
import { apiRequest, formatMoney } from '../lib/api';
import type { CartEntry, Category, DiningTable, MenuItem, Order, SettingsMap } from '../types';

interface TableMenuPayload {
  table: DiningTable;
  settings: SettingsMap;
  categories: Category[];
  items: MenuItem[];
  addons: MenuItem[];
}

export const CustomerMenuPage: React.FC = () => {
  const { token = '' } = useParams();
  const navigate = useNavigate();

  const [lang, setLang] = useState<Lang>('en');
  const [data, setData] = useState<TableMenuPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [draftQty, setDraftQty] = useState(1);
  const [draftOptionIds, setDraftOptionIds] = useState<string[]>([]);
  const [draftAddonIds, setDraftAddonIds] = useState<number[]>([]);
  const [draftNote, setDraftNote] = useState('');

  const [cartOpen, setCartOpen] = useState(false);
  const [customerNote, setCustomerNote] = useState('');
  const [isTakeaway, setIsTakeaway] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const [waiterModalOpen, setWaiterModalOpen] = useState(false);
  const [waiterModalMode, setWaiterModalMode] = useState<'waiter' | 'bill'>('waiter');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    apiRequest<TableMenuPayload>(`/api/t/${encodeURIComponent(token)}`)
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : t(lang, 'invalidQrDesc'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const currency = data?.settings.currency_label || 'ETB';
  const serviceClosed = data?.settings.service_open === 'false';

  const filteredItems = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.items.filter((item) => {
      if (selectedCategoryId !== 'all' && item.category_id !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        item.name_en.toLowerCase().includes(q) ||
        item.name_am.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [data, selectedCategoryId, searchQuery]);

  const groupedSections = useMemo(() => {
    if (!data) return [];
    return data.categories
      .map((cat) => ({
        category: cat,
        items: filteredItems.filter((item) => item.category_id === cat.id),
      }))
      .filter((section) => section.items.length > 0);
  }, [data, filteredItems]);

  const addonById = useMemo(() => {
    const map = new Map<number, MenuItem>();
    for (const a of data?.addons || []) {
      map.set(a.id, a);
    }
    return map;
  }, [data]);

  const calculateEntryUnitPrice = (entry: {
    item: MenuItem;
    optionIds: string[];
    addonIds: number[];
  }) => {
    let total = entry.item.price;
    for (const optId of entry.optionIds) {
      const opt = entry.item.options.find((o) => o.id === optId);
      if (opt) total += opt.priceDelta || 0;
    }
    for (const addonId of entry.addonIds) {
      const addon = addonById.get(addonId);
      if (addon) total += addon.price;
    }
    return total;
  };

  const cartSummary = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const entry of cart) {
      count += entry.quantity;
      total += calculateEntryUnitPrice(entry) * entry.quantity;
    }
    return { count, total: Math.round(total * 100) / 100 };
  }, [cart, addonById]);

  const openCustomize = (item: MenuItem) => {
    if (!item.is_available || serviceClosed) return;
    setCustomizingItem(item);
    setDraftQty(1);
    setDraftOptionIds([]);
    setDraftAddonIds([]);
    setDraftNote('');
  };

  const quickAddToCart = (item: MenuItem) => {
    if (!item.is_available || serviceClosed) return;
    // Open customization modal if item has options or is a main food/drink category with add-ons
    if (item.options.length > 0 || (!item.is_addon && (data?.addons.length || 0) > 0)) {
      openCustomize(item);
      return;
    }
    addCartEntry(item, 1, [], [], '');
  };

  const addCartEntry = (
    item: MenuItem,
    quantity: number,
    optionIds: string[],
    addonIds: number[],
    note: string
  ) => {
    const sortedOpts = [...optionIds].sort().join(',');
    const sortedAddons = [...addonIds].sort((a, b) => a - b).join(',');
    const key = `${item.id}|${sortedOpts}|${sortedAddons}|${note.trim()}`;

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(30, next[idx].quantity + quantity) };
        return next;
      }
      return [...prev, { key, item, quantity, optionIds, addonIds, note: note.trim() }];
    });
  };

  const handleConfirmCustomize = () => {
    if (!customizingItem) return;
    addCartEntry(customizingItem, draftQty, draftOptionIds, draftAddonIds, draftNote);
    setCustomizingItem(null);
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((entry) =>
          entry.key === key ? { ...entry, quantity: entry.quantity + delta } : entry
        )
        .filter((entry) => entry.quantity > 0)
    );
  };

  const handlePlaceOrder = async () => {
    if (!data || cart.length === 0 || submittingOrder) return;
    setSubmittingOrder(true);
    setOrderError(null);
    try {
      const payload = {
        customerNote,
        isTakeaway,
        items: cart.map((entry) => ({
          menuItemId: entry.item.id,
          quantity: entry.quantity,
          optionIds: entry.optionIds,
          addonIds: entry.addonIds,
          note: entry.note,
        })),
      };
      const res = await apiRequest<{ order: Order }>(
        `/api/t/${encodeURIComponent(token)}/orders`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setCart([]);
      setCartOpen(false);
      navigate(`/t/${encodeURIComponent(token)}/orders/${encodeURIComponent(res.order.order_no)}`);
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Failed to submit your order.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-8">
        <div className="h-16 animate-pulse rounded-2xl bg-stone-200" />
        <div className="h-12 animate-pulse rounded-2xl bg-stone-200" />
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-stone-200" />
          ))}
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-[#E7E0D5] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-800">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#171717]">
            {t(lang, 'invalidQrTitle')}
          </h1>
          <p className="mt-2 text-base text-stone-600">{loadError || t(lang, 'invalidQrDesc')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="customer-menu min-h-dvh bg-[#FAF7F2] pb-36">
      <a
        href="#menu-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[#171717] focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to menu
      </a>
      {/* Top Header */}
      <header className="border-b border-[#171717] bg-[#FAF7F2]">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <PandaLogo size={40} className="shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display truncate text-lg font-bold tracking-tight text-[#171717]">
                  {data.settings.restaurant_name || 'Panda House'}
                </h1>
              </div>
              <p className="truncate text-xs font-medium text-stone-600">
                {data.settings.tagline || 'Home of Juicy Burgers'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              data-testid="table-badge"
              className="font-display inline-flex min-h-[40px] items-center border border-[#171717] bg-[#171717] px-3.5 py-1.5 text-sm font-bold text-white"
            >
              {data.table.label}
            </span>
            <LanguageToggle lang={lang} onChange={setLang} />
          </div>
        </div>

      </header>

      {/* Sticky Search + Category Rail */}
      <div className="sticky top-0 z-20 border-b border-[#171717] bg-[#FAF7F2]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-4xl space-y-2.5 px-4 py-3 sm:px-6">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#171717]" />
            <input
              type="text"
              inputMode="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, 'searchPlaceholder')}
              aria-label={t(lang, 'searchPlaceholder')}
              className="min-h-[48px] w-full border border-[#171717] bg-white pr-12 pl-11 text-base text-[#171717] placeholder:text-stone-600 focus:border-[#C83E1B] focus:outline-none focus:ring-2 focus:ring-[#C83E1B]/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-1 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-stone-700 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`min-h-[44px] shrink-0 rounded-full px-4 py-1.5 text-sm font-bold transition ${
                selectedCategoryId === 'all'
                  ? 'bg-[#C83E1B] text-white'
                  : 'border border-[#171717] bg-[#FAF7F2] text-[#171717]'
              }`}
            >
              {t(lang, 'allCategories')}
            </button>
            {data.categories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`min-h-[44px] shrink-0 rounded-full px-4 py-1.5 text-sm font-bold transition ${
                    active
                      ? 'bg-[#C83E1B] text-white'
                      : 'border border-[#171717] bg-[#FAF7F2] text-[#171717]'
                  }`}
                >
                  {lang === 'am' && cat.name_am ? cat.name_am : cat.name_en}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Menu Sections */}
      <main id="menu-main" className="mx-auto max-w-4xl px-4 pt-5 sm:px-6">
        <section className="customer-hero mb-8 border-b border-[#171717] pb-6" aria-label="Panda House menu introduction">
          <div className="grid items-center gap-5 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <p className="mb-2 text-xs font-black tracking-[0.18em] text-[#C83E1B] uppercase">
                {data.table.label}
              </p>
              <h2 className="font-display text-[clamp(2.15rem,7.5vw,4.5rem)] leading-[0.88] font-black tracking-[-0.06em] text-[#171717] uppercase">
                Hungry looks good on you.
              </h2>
              {data.settings.menu_notice && (
                <p className="mt-4 border-l-4 border-[#C83E1B] pl-3 text-sm font-medium leading-relaxed text-stone-700">
                  {data.settings.menu_notice}
                </p>
              )}
            </div>
            <div className="sm:col-span-5">
              <div className="overflow-hidden rounded-2xl border-2 border-[#171717] bg-[#171717] shadow-md">
                <img
                  src="/images/hero-burger.jpg"
                  alt="Panda House signature double cheeseburger"
                  className="h-44 w-full object-cover sm:h-52"
                />
              </div>
            </div>
          </div>
          {serviceClosed && (
            <div role="alert" className="mt-4 border-2 border-[#C83E1B] bg-[#FFF1EB] px-4 py-3 text-sm font-bold text-[#8E240B]">
              {t(lang, 'servicePaused')}
            </div>
          )}
        </section>
        {groupedSections.length === 0 ? (
          <div className="rounded-3xl border border-[#E7E0D5] bg-white p-10 text-center">
            <UtensilsCrossed className="mx-auto h-10 w-10 text-stone-400" />
            <p className="mt-3 text-base font-medium text-stone-600">
              No menu items match your search.
            </p>
          </div>
        ) : (
          groupedSections.map(({ category, items }, sectionIndex) => (
            <section key={category.id} className="mb-9" aria-labelledby={`cat-${category.id}`}>
              <div className="mb-4 flex items-end justify-between border-b-2 border-[#171717] pb-2">
                <h2
                  id={`cat-${category.id}`}
                  className="font-display text-2xl font-black tracking-[-0.04em] text-[#171717] uppercase"
                >
                  {lang === 'am' && category.name_am ? category.name_am : category.name_en}
                </h2>
                <span className="font-display text-xs font-black text-[#C83E1B]">
                  {String(sectionIndex + 1).padStart(2, '0')} / {items.length}
                </span>
              </div>

              <div className="menu-grid grid gap-3 sm:grid-cols-2">
                {items.map((item, itemIndex) => {
                  const displayName =
                    lang === 'am' && item.name_am ? item.name_am : item.name_en;
                  const unavailable = !item.is_available;
                  const isPandaPick = sectionIndex === 0 && itemIndex === 0;

                  return (
                    <article
                      key={item.id}
                      className={`menu-card flex gap-3.5 border p-4 transition ${
                        unavailable
                          ? 'border-stone-300 bg-stone-100 opacity-70'
                          : isPandaPick
                            ? 'menu-card-featured border-[#171717] bg-[#FFF8F3]'
                            : 'border-[#171717] bg-white'
                      }`}
                    >
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={displayName}
                          loading="lazy"
                          className="h-20 w-20 shrink-0 rounded-xl object-cover"
                        />
                      ) : null}

                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-display text-base font-bold text-[#171717]">
                              {displayName}
                            </h3>
                            <div className="shrink-0 text-right">
                              <span className="font-display text-base font-bold text-[#C83E1B]">
                                {formatMoney(item.price, currency)}
                              </span>
                              {item.needs_price_confirm && (
                                <span className="ml-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                  *
                                </span>
                              )}
                            </div>
                          </div>

                          {item.description && (
                            <p className="mt-1 text-sm leading-snug text-stone-600">
                              {item.description}
                            </p>
                          )}
                          {isPandaPick && (
                            <span className="mt-2 inline-block border border-[#C83E1B] px-2 py-0.5 text-[10px] font-black tracking-[0.12em] text-[#C83E1B] uppercase">
                              Panda pick
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          {unavailable ? (
                            <span className="inline-flex items-center rounded-full bg-stone-300 px-3 py-1 text-xs font-bold text-stone-800 uppercase">
                              {t(lang, 'soldOut')}
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-emerald-800">
                              {item.options.length > 0 ? 'Customizable' : t(lang, 'available')}
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={unavailable || serviceClosed}
                            onClick={() => quickAddToCart(item)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#171717] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#C83E1B] disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
                          >
                            <Plus className="h-4 w-4" />
                            <span>{t(lang, 'add')}</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </main>

      {/* Fixed Bottom Action Dock (Cart + Always-Visible Call Waiter & Request Bill) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E7E0D5] bg-white/95 px-3 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.06)] backdrop-blur-md sm:px-4">
        <div className="mx-auto flex max-w-4xl items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setWaiterModalMode('waiter');
              setWaiterModalOpen(true);
            }}
            className="inline-flex min-h-[50px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border-2 border-[#171717] bg-white px-3 py-2.5 text-xs font-bold text-[#171717] transition hover:bg-stone-100 sm:px-4 sm:text-sm"
          >
            <BellRing className="h-4 w-4 text-[#C83E1B]" />
            <span>{t(lang, 'callWaiter')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setWaiterModalMode('bill');
              setWaiterModalOpen(true);
            }}
            className="inline-flex min-h-[50px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border-2 border-emerald-700 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 sm:px-4 sm:text-sm"
          >
            <Receipt className="h-4 w-4 text-emerald-700" />
            <span>{t(lang, 'requestBill')}</span>
          </button>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            disabled={cartSummary.count === 0}
            className="flex min-h-[50px] flex-1 items-center justify-between rounded-2xl bg-[#C83E1B] px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#A53013] disabled:bg-stone-300 disabled:text-stone-600 sm:px-5 sm:text-sm"
          >
            <span className="inline-flex items-center gap-1.5 sm:gap-2">
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {t(lang, 'viewOrder')} · {cartSummary.count}{' '}
                {cartSummary.count === 1 ? t(lang, 'itemCount') : t(lang, 'itemsCount')}
              </span>
            </span>
            <span className="font-display shrink-0 pl-1 text-sm sm:text-base">
              {formatMoney(cartSummary.total, currency)}
            </span>
          </button>
        </div>
      </div>

      {/* Item Customization Modal */}
      <Modal
        open={Boolean(customizingItem)}
        onClose={() => setCustomizingItem(null)}
        title={
          customizingItem
            ? lang === 'am' && customizingItem.name_am
              ? customizingItem.name_am
              : customizingItem.name_en
            : t(lang, 'customizeItem')
        }
      >
        {customizingItem && (
          <div className="space-y-5">
            <div className="flex items-baseline justify-between">
              <p className="text-sm text-stone-600">{customizingItem.description}</p>
              <span className="font-display shrink-0 pl-3 text-lg font-bold text-[#C83E1B]">
                {formatMoney(customizingItem.price, currency)}
              </span>
            </div>

            {customizingItem.options.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-bold text-[#171717]">{t(lang, 'optionsLabel')}</p>
                <div className="flex flex-wrap gap-2">
                  {customizingItem.options.map((opt) => {
                    const selected = draftOptionIds.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setDraftOptionIds((prev) =>
                            prev.includes(opt.id)
                              ? prev.filter((id) => id !== opt.id)
                              : [...prev, opt.id]
                          )
                        }
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                          selected
                            ? 'border-[#C83E1B] bg-[#C83E1B]/10 text-[#8E240B]'
                            : 'border-[#E7E0D5] bg-white text-[#171717]'
                        }`}
                      >
                        {selected && <Check className="h-4 w-4" />}
                        <span>{opt.label}</span>
                        {opt.priceDelta > 0 && (
                          <span className="text-xs text-stone-500">
                            +{formatMoney(opt.priceDelta, currency)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!customizingItem.is_addon && data.addons.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-bold text-[#171717]">{t(lang, 'addonsLabel')}</p>
                <div className="space-y-2">
                  {data.addons.map((addon) => {
                    const selected = draftAddonIds.includes(addon.id);
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        onClick={() =>
                          setDraftAddonIds((prev) =>
                            prev.includes(addon.id)
                              ? prev.filter((id) => id !== addon.id)
                              : [...prev, addon.id]
                          )
                        }
                        className={`flex min-h-[46px] w-full items-center justify-between rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                          selected
                            ? 'border-[#C83E1B] bg-[#C83E1B]/10 text-[#8E240B]'
                            : 'border-[#E7E0D5] bg-white text-[#171717]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded border ${
                              selected
                                ? 'border-[#C83E1B] bg-[#C83E1B] text-white'
                                : 'border-stone-300'
                            }`}
                          >
                            {selected && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <span>{lang === 'am' && addon.name_am ? addon.name_am : addon.name_en}</span>
                        </span>
                        <span className="font-display text-sm">
                          +{formatMoney(addon.price, currency)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="item-note" className="mb-1.5 block text-sm font-bold text-[#171717]">
                {t(lang, 'itemNoteLabel')}
              </label>
              <input
                id="item-note"
                type="text"
                maxLength={160}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder={t(lang, 'itemNotePlaceholder')}
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D5] bg-white px-3.5 py-2 text-base text-[#171717] focus:border-[#C83E1B] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[#E7E0D5] pt-4">
              <div className="flex items-center gap-2 rounded-2xl border border-[#E7E0D5] bg-white p-1">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setDraftQty((q) => Math.max(1, q - 1))}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-[#171717] hover:bg-stone-100"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="font-display min-w-[2rem] text-center text-lg font-bold">
                  {draftQty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setDraftQty((q) => Math.min(30, q + 1))}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-[#171717] hover:bg-stone-100"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleConfirmCustomize}
                className="flex min-h-[48px] flex-1 items-center justify-between rounded-2xl bg-[#C83E1B] px-5 py-3 font-bold text-white transition hover:bg-[#A53013]"
              >
                <span>{t(lang, 'addToOrder')}</span>
                <span className="font-display">
                  {formatMoney(
                    calculateEntryUnitPrice({
                      item: customizingItem,
                      optionIds: draftOptionIds,
                      addonIds: draftAddonIds,
                    }) * draftQty,
                    currency
                  )}
                </span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Order Review / Basket Modal */}
      <Modal
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title={`${t(lang, 'yourOrder')} · ${data.table.label}`}
      >
        {cart.length === 0 ? (
          <p className="py-8 text-center text-stone-600">{t(lang, 'emptyCart')}</p>
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-[#E7E0D5] rounded-2xl border border-[#E7E0D5] bg-white">
              {cart.map((entry) => {
                const unitPrice = calculateEntryUnitPrice(entry);
                const addonNames = [
                  ...entry.optionIds
                    .map((id) => entry.item.options.find((o) => o.id === id)?.label)
                    .filter(Boolean),
                  ...entry.addonIds
                    .map((id) => addonById.get(id)?.name_en)
                    .filter(Boolean),
                ];

                return (
                  <div key={entry.key} className="flex items-start justify-between gap-3 p-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold text-[#171717]">
                        {lang === 'am' && entry.item.name_am
                          ? entry.item.name_am
                          : entry.item.name_en}
                      </p>
                      {addonNames.length > 0 && (
                        <p className="mt-0.5 text-xs text-stone-600">+ {addonNames.join(', ')}</p>
                      )}
                      {entry.note && (
                        <p className="mt-0.5 text-xs font-medium text-[#A53013]">
                          Note: {entry.note}
                        </p>
                      )}
                      <p className="mt-1 text-sm font-semibold text-stone-700">
                        {formatMoney(unitPrice * entry.quantity, currency)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 rounded-xl border border-[#E7E0D5] bg-[#FAF7F2] p-0.5">
                      <button
                        type="button"
                        aria-label="Decrease item quantity"
                        onClick={() => updateCartQty(entry.key, -1)}
                        className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white"
                      >
                        {entry.quantity === 1 ? (
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        ) : (
                          <Minus className="h-4 w-4" />
                        )}
                      </button>
                      <span className="font-display min-w-[1.5rem] text-center text-sm font-bold">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase item quantity"
                        onClick={() => updateCartQty(entry.key, 1)}
                        className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <label className="flex min-h-[44px] items-center gap-3 rounded-2xl border border-[#E7E0D5] bg-white px-4 py-2.5 text-sm font-semibold text-[#171717]">
              <input
                type="checkbox"
                checked={isTakeaway}
                onChange={(e) => setIsTakeaway(e.target.checked)}
                className="h-4 w-4 accent-[#C83E1B]"
              />
              <span>{t(lang, 'takeawayToggle')}</span>
            </label>

            <div>
              <label htmlFor="kitchen-note" className="mb-1.5 block text-sm font-bold text-[#171717]">
                {t(lang, 'notesForKitchen')}
              </label>
              <textarea
                id="kitchen-note"
                rows={2}
                maxLength={300}
                value={customerNote}
                onChange={(e) => setCustomerNote(e.target.value)}
                placeholder={t(lang, 'notesPlaceholder')}
                className="w-full rounded-2xl border border-[#E7E0D5] bg-white px-4 py-3 text-base text-[#171717] focus:border-[#C83E1B] focus:outline-none"
              />
            </div>

            {data.settings.payment_instruction && (
              <div className="rounded-2xl border border-[#E7E0D5] bg-white p-3.5 text-xs leading-relaxed text-stone-600">
                <strong className="block text-[#171717]">Payment Info</strong>
                {data.settings.payment_instruction}
                {data.settings.telebirr_enabled === 'true' && data.settings.telebirr_account && (
                  <span className="mt-1 block">Telebirr: {data.settings.telebirr_account}</span>
                )}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[#E7E0D5] pt-3">
              <span className="text-base font-bold text-stone-700">{t(lang, 'total')}</span>
              <span className="font-display text-2xl font-bold text-[#171717]">
                {formatMoney(cartSummary.total, currency)}
              </span>
            </div>

            {orderError && (
              <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                {orderError}
              </div>
            )}

            <button
              type="button"
              disabled={submittingOrder || serviceClosed}
              onClick={handlePlaceOrder}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#C83E1B] px-6 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-[#A53013] disabled:opacity-60"
            >
              {submittingOrder && <Loader2 className="h-5 w-5 animate-spin" />}
              <span>{submittingOrder ? t(lang, 'placingOrder') : t(lang, 'placeOrder')}</span>
            </button>
          </div>
        )}
      </Modal>

      <CallWaiterModal
        open={waiterModalOpen}
        onClose={() => setWaiterModalOpen(false)}
        token={token}
        tableLabel={data.table.label}
        lang={lang}
        initialMode={waiterModalMode}
        settings={data.settings}
      />
    </div>
  );
};
