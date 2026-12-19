import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BellRing,
  ChefHat,
  ChevronDown,
  Flame,
  QrCode,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  UtensilsCrossed,
} from 'lucide-react';
import { PandaLogo } from '../components/PandaLogo';
import { apiRequest } from '../lib/api';
import type { DiningTable, SettingsMap } from '../types';

const EASE = [0.22, 1, 0.36, 1] as const;

const FAQ_ITEMS = [
  {
    q: 'Do customers need to download an app or create an account?',
    a: 'No. Simply scan the QR code on your table with any smartphone camera. The Panda House menu opens straight in your browser, already linked to your exact table.',
  },
  {
    q: 'How does payment work at Panda House?',
    a: 'You can browse and place orders with zero online prepayment. When you are ready, tap Request Bill from your table menu and pay your waiter or at the counter via Cash, Telebirr, or CBE.',
  },
  {
    q: 'Can I customize burgers or add notes for the kitchen?',
    a: 'Yes. Every eligible item lets you pick preferences (like No Onions or Extra Spicy), attach add-ons (Extra Cheese, Extra Mayo, Extra Beef, or Takeaway Box), and write special kitchen notes.',
  },
  {
    q: 'Can I switch between English and Amharic?',
    a: 'Yes. Tap the language pill at the top of the menu anytime to switch between English and አማርኛ.',
  },
  {
    q: 'How do staff know which table ordered or called a waiter?',
    a: 'Every table QR encodes a unique 24-character token. Orders, waiter calls, and bill requests automatically attach your exact table number and appear immediately on the Staff Board.',
  },
];

export const LandingPage: React.FC = () => {
  const [settings, setSettings] = useState<SettingsMap>({});
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    apiRequest<{ settings: SettingsMap; tables: DiningTable[] }>('/api/public/overview')
      .then((res) => {
        setSettings(res.settings);
        setTables(res.tables);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const primaryTable = tables[0];

  return (
    <div className="dark-grid-bg min-h-dvh bg-[#0f0f12] text-[#f5f5f7]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0f0f12]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <a href="#top" className="flex items-center gap-3">
            <PandaLogo size={40} />
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight text-white">
                {settings.restaurant_name || 'Panda House'}
              </h1>
              <p className="text-[11px] font-medium tracking-wide text-zinc-400">
                {settings.tagline || 'Home of Juicy Burgers'}
              </p>
            </div>
          </a>

          <nav aria-label="Primary navigation" className="hidden items-center gap-7 text-sm font-medium text-zinc-300 md:flex">
            <a href="#experience" className="transition hover:text-[#E5A024]">Experience</a>
            <a href="#features" className="transition hover:text-[#E5A024]">Features</a>
            <a href="#tables" className="transition hover:text-[#E5A024]">Tables &amp; QR</a>
            <a href="#how-it-works" className="transition hover:text-[#E5A024]">How It Works</a>
            <a href="#faq" className="transition hover:text-[#E5A024]">FAQ</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-white/12 bg-[#17171c] px-4 py-2 text-xs font-semibold text-[#f5f5f7] transition hover:border-[#E5A024]/60 hover:text-[#E5A024] sm:text-sm"
            >
              <ChefHat className="h-4 w-4 text-[#E5A024]" />
              <span className="hidden sm:inline">Staff / Manager</span>
              <span className="sm:hidden">Login</span>
            </Link>
            {primaryTable && (
              <Link
                to={`/t/${primaryTable.qr_token}`}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#E5A024] px-4 py-2 text-xs font-bold text-[#0f0f12] transition hover:bg-[#F2B43B] sm:text-sm"
              >
                <span>Open Menu</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        {/* 1. Split Hero Section */}
        <section className="mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16 lg:pt-20 lg:pb-24">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE }}
              className="space-y-6 lg:col-span-6"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-[#E5A024]/30 bg-[#E5A024]/10 px-3.5 py-1.5 text-xs font-bold tracking-[0.14em] text-[#F5C55B] uppercase">
                <QrCode className="h-3.5 w-3.5" />
                Table QR Ordering Experience
              </span>

              <h2 className="font-display text-4xl leading-[1.06] font-bold tracking-[-0.03em] text-white sm:text-5xl lg:text-6xl">
                Crafted juicy burgers.{' '}
                <span className="bg-gradient-to-r from-[#F5C55B] to-[#E5A024] bg-clip-text text-transparent">
                  Ordered straight from your table.
                </span>
              </h2>

              <p className="max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
                Scan your unique table QR code to explore freshly grilled burgers, sandwiches,
                juices, shakes, and mojitos in your phone browser. Customize every bite, track your
                order live, call a waiter, or request the bill in one tap.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {primaryTable && (
                  <Link
                    to={`/t/${primaryTable.qr_token}`}
                    className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[#E5A024] px-6 py-3 text-sm font-bold text-[#0f0f12] shadow-[0_12px_32px_-8px_rgba(229,160,36,0.45)] transition hover:bg-[#F2B43B] sm:text-base"
                  >
                    <Smartphone className="h-5 w-5" />
                    <span>Open {primaryTable.label} Menu</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
                <Link
                  to="/staff"
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-white/12 bg-[#17171c] px-5 py-3 text-sm font-semibold text-white transition hover:border-[#E5A024]/50 hover:bg-[#1e1e26]"
                >
                  <UtensilsCrossed className="h-4 w-4 text-[#E5A024]" />
                  <span>Staff Order Board</span>
                </Link>
                <Link
                  to="/admin"
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-white/12 bg-[#17171c] px-5 py-3 text-sm font-semibold text-white transition hover:border-[#E5A024]/50 hover:bg-[#1e1e26]"
                >
                  <ShieldCheck className="h-4 w-4 text-[#E5A024]" />
                  <span>Manager Console</span>
                </Link>
              </div>

              <div className="grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
                <div>
                  <p className="font-display text-2xl font-bold text-white">20</p>
                  <p className="text-xs text-zinc-400">QR-linked tables</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-bold text-white">9</p>
                  <p className="text-xs text-zinc-400">Menu categories</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-bold text-white">2</p>
                  <p className="text-xs text-zinc-400">Languages (EN / አማ)</p>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.08, ease: EASE }}
              className="relative lg:col-span-6"
            >
              <div className="relative overflow-hidden rounded-[22px] border border-white/12 bg-[#15151a] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)]">
                <img
                  src="/images/hero-burger.jpg"
                  alt="Panda House signature double cheeseburger"
                  className="aspect-[4/3] w-full object-cover sm:aspect-[16/11]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0f0f12]/80 via-transparent to-transparent" />

                {/* Floating dark-glass trust badge */}
                <div className="absolute right-4 bottom-4 left-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-[#0f0f12]/80 p-3.5 backdrop-blur-md">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5A024]/20 text-[#E5A024]">
                      <Flame className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-white">Home of Juicy Burgers</p>
                      <p className="text-xs text-zinc-300">No app install · Pay Cash, Telebirr or CBE</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 rounded-full border border-[#E5A024]/30 bg-[#E5A024]/15 px-3 py-1 text-xs font-bold text-[#F5C55B]">
                    <Star className="h-3.5 w-3.5 fill-[#E5A024] text-[#E5A024]" />
                    <span>Fresh to Order</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 2. Dark Editorial Visual Showcase */}
        <section id="experience" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: EASE }}
            className="mb-10 flex flex-wrap items-end justify-between gap-4"
          >
            <div>
              <p className="text-xs font-bold tracking-[0.18em] text-[#E5A024] uppercase">
                The Panda House Craft
              </p>
              <h3 className="font-display mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Dark atmosphere. Bold flavor. Effortless service.
              </h3>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-zinc-400">
              Built for busy lunch and dinner hours — removing menu waits and keeping every table
              connected straight to the kitchen and floor team.
            </p>
          </motion.div>

          <div className="grid gap-5 md:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, ease: EASE }}
              className="group relative overflow-hidden rounded-[20px] border border-white/10 bg-[#15151a] md:col-span-7"
            >
              <img
                src="/images/editorial-spread.jpg"
                alt="Artisan craft burgers, crispy fries, strawberry mojito and mango juice"
                className="h-72 w-full object-cover transition duration-500 group-hover:scale-[1.03] sm:h-96"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0f0f12] via-[#0f0f12]/60 to-transparent p-6">
                <p className="text-xs font-bold tracking-wider text-[#E5A024] uppercase">Signature Kitchen</p>
                <p className="font-display mt-1 text-xl font-bold text-white">
                  Juicy Burgers, Fries, Mojitos &amp; Fresh Juices
                </p>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, delay: 0.08, ease: EASE }}
              className="group relative overflow-hidden rounded-[20px] border border-white/10 bg-[#15151a] md:col-span-5"
            >
              <img
                src="/images/interior-dark.jpg"
                alt="Panda House dark-toned modern craft burger dining interior"
                className="h-72 w-full object-cover transition duration-500 group-hover:scale-[1.03] sm:h-96"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0f0f12] via-[#0f0f12]/60 to-transparent p-6">
                <p className="text-xs font-bold tracking-wider text-[#E5A024] uppercase">Dine-In Experience</p>
                <p className="font-display mt-1 text-xl font-bold text-white">
                  Instant Table Service Without the Wait
                </p>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 3. Three Role Portals / Features */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="mb-10">
            <p className="text-xs font-bold tracking-[0.18em] text-[#E5A024] uppercase">
              Built for Every Role
            </p>
            <h3 className="font-display mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Three seamless experiences in one system
            </h3>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Smartphone,
                tag: 'Customer · /t/:token',
                title: 'Mobile QR Menu',
                desc: 'Table-locked menu with English & Amharic toggle, custom options, add-ons, live status tracker, Call Waiter & Request Bill.',
                to: primaryTable ? `/t/${primaryTable.qr_token}` : '#tables',
                cta: 'Preview Menu',
              },
              {
                icon: BellRing,
                tag: 'Staff · /staff',
                title: 'Live Order & Call Board',
                desc: 'Real-time order queue with audio alerts, status transitions, highlighted waiter & bill requests, quick Sold Out toggle, and walk-in entry.',
                to: '/staff',
                cta: 'Open Staff Board',
              },
              {
                icon: ShieldCheck,
                tag: 'Manager · /admin',
                title: 'Executive Console & QRs',
                desc: 'Menu CRUD with manual photo uploads, staff account control, printable branded QR poster cards, sales reports & Excel/CSV export.',
                to: '/admin',
                cta: 'Open Manager Console',
              },
            ].map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.title}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.5, delay: idx * 0.06, ease: EASE }}
                  className="luxury-card luxury-card-hover flex flex-col justify-between rounded-[20px] p-6"
                >
                  <div>
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5A024]/30 bg-[#E5A024]/12 text-[#E5A024]">
                      <Icon className="h-6 w-6" />
                    </div>
                    <p className="mt-5 font-mono text-xs font-semibold text-zinc-400">{card.tag}</p>
                    <h4 className="font-display mt-1.5 text-xl font-bold text-white">{card.title}</h4>
                    <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">{card.desc}</p>
                  </div>
                  <Link
                    to={card.to}
                    className="mt-6 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-[#E5A024] transition hover:text-[#F2B43B]"
                  >
                    <span>{card.cta}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* 4. How It Works */}
        <section id="how-it-works" className="border-y border-white/8 bg-[#121216] py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-10 text-center">
              <p className="text-xs font-bold tracking-[0.18em] text-[#E5A024] uppercase">
                How It Works
              </p>
              <h3 className="font-display mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                From QR scan to table in four steps
              </h3>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { step: '01', icon: QrCode, title: 'Scan Table QR', desc: 'Open the menu directly from your table’s branded card — no app or signup.' },
                { step: '02', icon: Sparkles, title: 'Customize Order', desc: 'Choose burgers, juices, add-ons, preferences, and kitchen notes in EN or አማ.' },
                { step: '03', icon: ChefHat, title: 'Kitchen Prepares', desc: 'Staff receive your exact table number instantly and update order status live.' },
                { step: '04', icon: Receipt, title: 'Call or Request Bill', desc: 'One tap calls a waiter or requests your bill via Cash, Telebirr, or CBE.' },
              ].map((s, idx) => {
                const Icon = s.icon;
                return (
                  <motion.div
                    key={s.step}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.45, delay: idx * 0.05, ease: EASE }}
                    className="rounded-[20px] border border-white/8 bg-[#17171c] p-5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-[#E5A024]">{s.step}</span>
                      <Icon className="h-5 w-5 text-zinc-400" />
                    </div>
                    <h4 className="font-display mt-4 text-lg font-bold text-white">{s.title}</h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{s.desc}</p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. Live Table QR Grid */}
        <section id="tables" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-[0.18em] text-[#E5A024] uppercase">
                Live Table Links
              </p>
              <h3 className="font-display mt-2 text-3xl font-bold tracking-tight text-white">
                Test any table QR menu
              </h3>
              <p className="mt-1 text-sm text-zinc-400">
                Each table has its own unique unguessable QR token backed by Postgres.
              </p>
            </div>
            <Link
              to="/admin/qr-sheet"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/12 bg-[#17171c] px-4 py-2 text-xs font-bold text-white transition hover:border-[#E5A024]/60 hover:text-[#E5A024]"
            >
              <QrCode className="h-4 w-4 text-[#E5A024]" />
              <span>Printable Branded QR Cards</span>
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div key={idx} className="h-20 animate-pulse rounded-2xl bg-white/5" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {tables.map((tbl) => (
                <Link
                  key={tbl.id}
                  to={`/t/${tbl.qr_token}`}
                  className="luxury-card luxury-card-hover group flex min-h-[78px] flex-col justify-between rounded-2xl p-4"
                >
                  <span className="font-display text-lg font-bold text-white transition group-hover:text-[#E5A024]">
                    {tbl.label}
                  </span>
                  <span className="truncate font-mono text-xs text-zinc-500">
                    /t/{tbl.qr_token.slice(0, 10)}…
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* 6. FAQ Accordion */}
        <section id="faq" className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="mb-8 text-center">
            <p className="text-xs font-bold tracking-[0.18em] text-[#E5A024] uppercase">FAQ</p>
            <h3 className="font-display mt-2 text-3xl font-bold tracking-tight text-white">
              Common questions
            </h3>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-[#15151a]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex min-h-[58px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-white sm:text-base"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[#E5A024] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.24, ease: EASE }}
                        className="overflow-hidden"
                      >
                        <p className="border-t border-white/8 px-5 py-4 text-sm leading-relaxed text-zinc-400">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>

        {/* 7. Final CTA Banner */}
        <section className="mx-auto max-w-7xl px-4 pt-6 pb-20 sm:px-6">
          <div className="relative overflow-hidden rounded-[24px] border border-[#E5A024]/30 bg-gradient-to-br from-[#1d1c16] via-[#15151a] to-[#111115] p-8 text-center shadow-[0_28px_80px_-24px_rgba(0,0,0,0.9)] sm:p-12">
            <h3 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Ready to take an order?
            </h3>
            <p className="mx-auto mt-3 max-w-lg text-sm text-zinc-300 sm:text-base">
              Open a live table menu to place a test order, or sign into the Staff &amp; Manager
              portals to manage kitchen flow and printable QR cards.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {primaryTable && (
                <Link
                  to={`/t/${primaryTable.qr_token}`}
                  className="inline-flex min-h-[50px] items-center gap-2 rounded-2xl bg-[#E5A024] px-6 py-3 font-bold text-[#0f0f12] transition hover:bg-[#F2B43B]"
                >
                  <span>Explore {primaryTable.label} Menu</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
              <Link
                to="/login"
                className="inline-flex min-h-[50px] items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-6 py-3 font-semibold text-white transition hover:border-[#E5A024]/60"
              >
                <ChefHat className="h-4 w-4 text-[#E5A024]" />
                <span>Staff / Manager Login</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/8 bg-[#0b0b0e] py-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <PandaLogo size={36} />
            <div>
              <p className="font-display text-sm font-bold text-white">
                {settings.restaurant_name || 'Panda House'}
              </p>
              <p className="text-xs text-zinc-500">
                {settings.tagline || 'Home of Juicy Burgers'}
                {settings.phone ? ` · ${settings.phone}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-zinc-400">
            <Link to="/staff" className="hover:text-[#E5A024]">Staff Board</Link>
            <Link to="/admin" className="hover:text-[#E5A024]">Manager Console</Link>
            <Link to="/admin/qr-sheet" className="hover:text-[#E5A024]">QR Poster Sheet</Link>
            <span className="text-zinc-600">© {new Date().getFullYear()} Panda House</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
