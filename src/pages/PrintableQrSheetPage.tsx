import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { ArrowLeft, Printer } from 'lucide-react';
import { PandaLogo } from '../components/PandaLogo';
import { apiRequest } from '../lib/api';
import type { AuthUser, DiningTable, SettingsMap } from '../types';

interface TableQrCard {
  table: DiningTable;
  qrDataUrl: string;
  url: string;
}

export const PrintableQrSheetPage: React.FC = () => {
  const navigate = useNavigate();
  const [cards, setCards] = useState<TableQrCard[]>([]);
  const [settings, setSettings] = useState<SettingsMap>({});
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
        setSettings(setRes.settings);

        const origin = window.location.origin;
        const activeTables = tblRes.tables.filter((t) => t.is_active);
        const generated = await Promise.all(
          activeTables.map(async (table) => {
            const url = `${origin}/t/${table.qr_token}`;
            const qrDataUrl = await QRCode.toDataURL(url, {
              width: 320,
              margin: 1,
              color: { dark: '#171717', light: '#FFFFFF' },
            });
            return { table, qrDataUrl, url };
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
      <div className="mx-auto max-w-4xl p-8 text-center text-stone-600">
        Generating printable QR cards...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] px-4 py-8">
      <div className="no-print mx-auto mb-6 flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E0D5] bg-white p-4">
        <div className="flex items-center gap-3">
          <Link
            to="/admin"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E7E0D5] px-3.5 py-2 text-sm font-bold text-[#171717] hover:bg-stone-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Manager</span>
          </Link>
          <div>
            <h1 className="font-display text-lg font-bold">Printable Table QR Sheet</h1>
            <p className="text-xs text-stone-500">
              Formatted at 8×8 cm per card for printing &amp; laminating ({cards.length} active tables).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#C83E1B] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#A53013]"
        >
          <Printer className="h-4 w-4" />
          <span>Print / Save as PDF</span>
        </button>
      </div>

      <div className="qr-sheet-grid mx-auto grid max-w-4xl grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
        {cards.map(({ table, qrDataUrl }) => (
          <div
            key={table.id}
            className="qr-card mx-auto flex h-[8cm] w-[8cm] flex-col items-center justify-between rounded-2xl border-2 border-[#171717] bg-white p-3.5 text-center shadow-xs"
          >
            <div className="flex items-center gap-2">
              <PandaLogo size={26} />
              <span className="font-display text-sm font-bold tracking-tight text-[#171717]">
                {settings.restaurant_name || 'Panda House'}
              </span>
            </div>

            <img
              src={qrDataUrl}
              alt={`QR code for ${table.label}`}
              className="h-40 w-40 object-contain"
            />

            <div>
              <p className="text-[11px] font-semibold tracking-wide text-stone-600 uppercase">
                Scan to see the menu and order
              </p>
              <p className="font-display mt-0.5 text-2xl font-extrabold text-[#171717]">
                {table.label}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
