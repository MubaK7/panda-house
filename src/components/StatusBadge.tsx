import React from 'react';
import type { OrderStatus } from '../types';

const STATUS_STYLES: Record<OrderStatus, { label: string; classes: string }> = {
  new: {
    label: 'New',
    classes: 'bg-[#E5A024]/15 text-[#F5C55B] border-[#E5A024]/45',
  },
  accepted: {
    label: 'Accepted',
    classes: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  },
  preparing: {
    label: 'Preparing',
    classes: 'bg-orange-500/15 text-orange-300 border-orange-400/40',
  },
  ready: {
    label: 'Ready',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
  },
  served: {
    label: 'Served',
    classes: 'bg-white/10 text-zinc-300 border-white/15',
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'bg-rose-500/15 text-rose-300 border-rose-400/40',
  },
};

export const StatusBadge: React.FC<{ status: OrderStatus; labelOverride?: string }> = ({
  status,
  labelOverride,
}) => {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.new;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold tracking-wide uppercase ${cfg.classes}`}
    >
      {labelOverride || cfg.label}
    </span>
  );
};
