import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChefHat, QrCode, ShieldCheck, Smartphone, UtensilsCrossed } from 'lucide-react';
import { PandaLogo } from '../components/PandaLogo';
import { apiRequest } from '../lib/api';
import type { DiningTable, SettingsMap } from '../types';

export const LandingPage: React.FC = () => {
  const [settings, setSettings] = useState<SettingsMap>({});
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ settings: SettingsMap; tables: DiningTable[] }>('/api/public/overview')
      .then((res) => {
        setSettings(res.settings);
        setTables(res.tables);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#171717]">
      <header className="border-b border-[#E7E0D5] bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <PandaLogo size={42} />
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight">
                {settings.restaurant_name || 'Panda House'}
              </h1>
              <p className="text-xs font-medium text-stone-600">
                {settings.tagline || 'Home of Juicy Burgers'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#E7E0D5] bg-white px-4 py-2 text-sm font-semibold text-[#171717] transition hover:border-[#171717]"
            >
              <ChefHat className="h-4 w-4 text-[#C83E1B]" />
              <span>Staff / Manager Login</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <section className="grid items-center gap-8 rounded-3xl border border-[#E7E0D5] bg-white p-6 shadow-xs sm:p-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#C83E1B]/10 px-3.5 py-1.5 text-xs font-bold tracking-wider text-[#A53013] uppercase">
              <QrCode className="h-3.5 w-3.5" />
              Table QR Ordering System
            </span>
            <h2 className="font-display text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
              Scan at your table. Order fresh in seconds.
            </h2>
            <p className="max-w-xl text-base leading-relaxed text-stone-600">
              Every table at Panda House has its own secure QR token. Customers browse burgers,
              snacks, juices, shakes, and extras right in their phone browser—no app install or
              sign-up required.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              {tables[0] && (
                <Link
                  to={`/t/${tables[0].qr_token}`}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#C83E1B] px-6 py-3 font-bold text-white shadow-sm transition hover:bg-[#A53013]"
                >
                  <Smartphone className="h-5 w-5" />
                  <span>Open {tables[0].label} Menu</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
              <Link
                to="/staff"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#E7E0D5] bg-[#FAF7F2] px-5 py-3 font-semibold text-[#171717] transition hover:border-[#171717]"
              >
                <UtensilsCrossed className="h-4 w-4 text-[#C83E1B]" />
                <span>Staff Order Board</span>
              </Link>
              <Link
                to="/admin"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#E7E0D5] bg-[#FAF7F2] px-5 py-3 font-semibold text-[#171717] transition hover:border-[#171717]"
              >
                <ShieldCheck className="h-4 w-4 text-[#C83E1B]" />
                <span>Manager Dashboard</span>
              </Link>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="relative overflow-hidden rounded-2xl border border-[#E7E0D5] bg-[#171717] shadow-sm">
              <img
                src="/images/hero-burger.jpg"
                alt="Panda House signature double cheeseburger"
                className="h-56 w-full object-cover sm:h-64"
              />
              <div className="flex items-center justify-between bg-[#171717]/95 px-4 py-2.5 text-xs text-white">
                <span className="font-display font-bold tracking-wide uppercase">
                  Home of Juicy Burgers
                </span>
                <span className="rounded-full bg-[#C83E1B] px-2.5 py-0.5 font-bold">
                  Fresh to Order
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E7E0D5] bg-[#FAF7F2] p-5">
              <h3 className="font-display text-sm font-bold tracking-wider text-stone-500 uppercase">
                Three Role Portals
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm">
                <li className="rounded-xl border border-[#E7E0D5] bg-white p-3">
                  <strong className="block text-[#171717]">1. Customer Mobile Menu (/t/:token)</strong>
                  <span className="text-stone-600">
                    Table-locked QR menu, EN/አማ toggle, options &amp; add-ons, Call Waiter &amp; Bill Request.
                  </span>
                </li>
                <li className="rounded-xl border border-[#E7E0D5] bg-white p-3">
                  <strong className="block text-[#171717]">2. Staff Live Board (/staff)</strong>
                  <span className="text-stone-600">
                    Real-time order alerts with chime, status updates, waiter &amp; bill calls, walk-in orders.
                  </span>
                </li>
                <li className="rounded-xl border border-[#E7E0D5] bg-white p-3">
                  <strong className="block text-[#171717]">3. Manager Console (/admin)</strong>
                  <span className="text-stone-600">
                    Menu &amp; photo uploads, staff accounts, printable 8×8 cm QR cards, sales reports &amp; CSV export.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-xl font-bold">Quick Table QR Links (Live Preview)</h3>
              <p className="text-sm text-stone-600">
                Each table uses a unique unguessable QR token. Tap any table to test customer ordering.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div key={idx} className="h-20 animate-pulse rounded-2xl bg-stone-200" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {tables.map((tbl) => (
                <Link
                  key={tbl.id}
                  to={`/t/${tbl.qr_token}`}
                  className="group flex min-h-[76px] flex-col justify-between rounded-2xl border border-[#E7E0D5] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#C83E1B] hover:shadow-md"
                >
                  <span className="font-display text-lg font-bold text-[#171717] group-hover:text-[#C83E1B]">
                    {tbl.label}
                  </span>
                  <span className="truncate font-mono text-xs text-stone-500">
                    /t/{tbl.qr_token.slice(0, 10)}…
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
