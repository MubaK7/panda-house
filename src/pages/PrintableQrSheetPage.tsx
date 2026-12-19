import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { generateBrandedQrCardPng } from '../lib/qr-card';
import type { AuthUser, DiningTable, SettingsMap } from '../types';

interface TableQrCard {
  table: DiningTable;
  cardPngUrl: string;
  url: string;
}

export const PrintableQrSheetPage: React.FC = () => {
  const navigate = useNavigate();
  const [cards, setCards] = useState<TableQrCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const me = await apiRequest<{ user: AuthUser }>('/api/auth/me');
        if (me.user.role !== 'manager') {
          navigate('/staff', { replace: true });
          return;
        }
        const [tblRes, setRes] = await Promise.all([
          apiRequest<{ tables: DiningTable[] }>('/api/admin/tables'),
          apiRequest<{ settings: SettingsMap }>('/api/admin/settings'),
        ]);
        if (!active) return;

        const origin = window.location.origin;
        const activeTables = tblRes.tables.filter((t) => t.is_active);
        const restaurantName = setRes.settings.restaurant_name || 'Panda House';
        const subtitle = `ፓንዳ ሃውስ • ${setRes.settings.tagline || 'Home of Juicy Burgers'}`;

        const generated = await Promise.all(
          activeTables.map(async (table) => {
            const url = `${origin}/t/${table.qr_token}`;
            const cardPngUrl = await generateBrandedQrCardPng({
              url,
              tableLabel: table.label,
              restaurantName,
              subtitle,
            });
            return { table, cardPngUrl, url };
          })
        );
        if (active) setCards(generated);
      } catch {
        if (active) navigate('/login', { replace: true });
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [navigate]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0f0f12] p-10 text-center text-zinc-400">
        Generating branded Panda House QR cards...
      </div>
    );
  }

  return (
    <div className="dark-grid-bg min-h-dvh bg-[#0f0f12] px-4 py-8 text-[#f5f5f7]">
      <div className="no-print luxury-card mx-auto mb-8 flex max-w-5xl flex-wrap items-center justify-between gap-3 rounded-[20px] p-4">
        <div className="flex items-center gap-3">
          <Link
            to="/admin"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#1c1c23] px-3.5 py-2 text-sm font-bold text-white hover:border-[#E5A024]/60"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Manager</span>
          </Link>
          <div>
            <h1 className="font-display text-lg font-bold text-white">Printable Branded QR Cards</h1>
            <p className="text-xs text-zinc-400">
              High-resolution Panda House tabletop cards ready to print, laminate, or download individually ({cards.length} active tables).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E5A024] px-5 py-2.5 text-sm font-bold text-[#0f0f12] hover:bg-[#F2B43B]"
        >
          <Printer className="h-4 w-4" />
          <span>Print / Save as PDF</span>
        </button>
      </div>

      <div className="qr-sheet-grid mx-auto grid max-w-5xl grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ table, cardPngUrl }) => (
          <div key={table.id} className="qr-card mx-auto flex flex-col items-center gap-3">
            <img
              src={cardPngUrl}
              alt={`Panda House QR card for ${table.label}`}
              className="w-full max-w-[290px] rounded-3xl border border-white/10 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] print:max-w-none print:rounded-2xl print:border-0 print:shadow-none"
            />
            <a
              href={cardPngUrl}
              download={`panda-house-${table.label.toLowerCase().replace(/\s+/g, '-')}-card.png`}
              className="no-print inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#17171c] px-4 py-1.5 text-xs font-bold text-white transition hover:border-[#E5A024]/60 hover:text-[#E5A024]"
            >
              <Download className="h-3.5 w-3.5 text-[#E5A024]" />
              <span>Download {table.label} PNG</span>
            </a>
          </div>
        ))}
      </div>
    </div>
  );
};
