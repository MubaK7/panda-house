import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Loader2, Receipt } from 'lucide-react';
import { t, type Lang } from '../i18n';
import { apiRequest } from '../lib/api';
import type { SettingsMap } from '../types';
import { Modal } from './Modal';

interface CallWaiterModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
  tableLabel: string;
  lang: Lang;
  initialMode?: 'waiter' | 'bill';
  settings?: SettingsMap;
}

const REASONS: Array<{ id: string; key: 'reasonHelp' | 'reasonBill' | 'reasonWater' | 'reasonOther' }> = [
  { id: 'Need help', key: 'reasonHelp' },
  { id: 'Ready for the bill', key: 'reasonBill' },
  { id: 'Need water / napkins', key: 'reasonWater' },
  { id: 'Other request', key: 'reasonOther' },
];

export const CallWaiterModal: React.FC<CallWaiterModalProps> = ({
  open,
  onClose,
  token,
  tableLabel,
  lang,
  initialMode = 'waiter',
  settings,
}) => {
  const [reason, setReason] = useState<string>(
    initialMode === 'bill' ? 'Ready for the bill' : 'Need help'
  );
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (open) {
      setReason(initialMode === 'bill' ? 'Ready for the bill' : 'Need help');
      setPaymentMethod('Cash');
      setNote('');
      setError(null);
      setSent(false);
    }
  }, [open, initialMode]);

  const isBillMode = initialMode === 'bill' || reason === 'Ready for the bill';

  const paymentMethods = [
    { id: 'Cash', label: t(lang, 'payCash') },
    ...(settings?.telebirr_enabled !== 'false' ? [{ id: 'Telebirr', label: t(lang, 'payTelebirr') }] : []),
    ...(settings?.cbe_enabled !== 'false' ? [{ id: 'CBE', label: t(lang, 'payCbe') }] : []),
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (isBillMode) {
        await apiRequest(`/api/t/${encodeURIComponent(token)}/request-bill`, {
          method: 'POST',
          body: JSON.stringify({ paymentMethod, note }),
        });
      } else {
        await apiRequest(`/api/t/${encodeURIComponent(token)}/call-waiter`, {
          method: 'POST',
          body: JSON.stringify({ reason, note }),
        });
      }
      setSent(true);
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setSent(false);
    setError(null);
    onClose();
  };

  const modalTitle =
    initialMode === 'bill'
      ? `${t(lang, 'billModalTitle')} · ${tableLabel}`
      : `${t(lang, 'waiterReasonTitle')} · ${tableLabel}`;

  return (
    <Modal open={open} onClose={handleClose} title={modalTitle}>
      {sent ? (
        <div className="space-y-4 py-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <p className="font-display text-xl font-bold text-[#171717]">
            {isBillMode ? t(lang, 'billSentTitle') : t(lang, 'waiterOnWay')}
          </p>
          <p className="text-sm text-stone-600">
            {tableLabel} · {isBillMode ? `${t(lang, 'requestBill')} (${paymentMethod})` : reason}
          </p>
          <button
            type="button"
            onClick={handleClose}
            className="mt-2 min-h-[48px] w-full rounded-2xl bg-[#171717] px-6 py-3 font-semibold text-white transition hover:bg-stone-800"
          >
            {t(lang, 'backToMenu')}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {initialMode !== 'bill' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {REASONS.map((r) => {
                const active = reason === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setReason(r.id)}
                    className={`flex min-h-[48px] items-center gap-2 rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${
                      active
                        ? 'border-[#C83E1B] bg-[#C83E1B]/10 text-[#8E240B]'
                        : 'border-[#E7E0D5] bg-white text-[#171717] hover:border-stone-400'
                    }`}
                  >
                    {r.id === 'Ready for the bill' ? (
                      <Receipt className={`h-4 w-4 shrink-0 ${active ? 'text-[#C83E1B]' : 'text-stone-400'}`} />
                    ) : (
                      <BellRing className={`h-4 w-4 shrink-0 ${active ? 'text-[#C83E1B]' : 'text-stone-400'}`} />
                    )}
                    <span>{t(lang, r.key)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {isBillMode && (
            <div className="space-y-2.5">
              <p className="text-sm font-semibold text-[#171717]">
                {t(lang, 'paymentMethodLabel')}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {paymentMethods.map((m) => {
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`min-h-[46px] rounded-2xl border px-3 py-2 text-center text-sm font-bold transition ${
                        active
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                          : 'border-[#E7E0D5] bg-white text-[#171717] hover:border-stone-400'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
              {paymentMethod === 'Telebirr' && settings?.telebirr_account && (
                <p className="rounded-xl bg-white px-3.5 py-2 text-xs text-stone-600 border border-[#E7E0D5]">
                  Telebirr: <strong className="text-[#171717]">{settings.telebirr_account}</strong>
                </p>
              )}
              {paymentMethod === 'CBE' && settings?.cbe_account && (
                <p className="rounded-xl bg-white px-3.5 py-2 text-xs text-stone-600 border border-[#E7E0D5]">
                  CBE: <strong className="text-[#171717]">{settings.cbe_account}</strong>
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="waiter-note" className="mb-1.5 block text-sm font-semibold text-[#171717]">
              {t(lang, 'waiterNoteLabel')}
            </label>
            <textarea
              id="waiter-note"
              rows={2}
              maxLength={150}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isBillMode ? t(lang, 'billNotePlaceholder') : t(lang, 'waiterNotePlaceholder')}
              className="w-full rounded-2xl border border-[#E7E0D5] bg-white px-4 py-3 text-base text-[#171717] placeholder:text-stone-400 focus:border-[#C83E1B] focus:outline-none"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl px-6 py-3 text-base font-bold text-white shadow-sm transition disabled:opacity-60 ${
              isBillMode ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-[#C83E1B] hover:bg-[#A53013]'
            }`}
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : isBillMode ? (
              <Receipt className="h-5 w-5" />
            ) : (
              <BellRing className="h-5 w-5" />
            )}
            <span>{isBillMode ? t(lang, 'sendBillRequest') : t(lang, 'sendWaiterCall')}</span>
          </button>
        </form>
      )}
    </Modal>
  );
};
