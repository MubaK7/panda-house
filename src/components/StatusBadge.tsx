import React from 'react';
import type { OrderStatus } from '../types';

const STATUS_STYLES: Record<OrderStatus, { label: string; classes: string }> = {
  new: {
    label: 'New',
    classes: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  accepted: {
    label: 'Accepted',
    classes: 'bg-sky-100 text-sky-900 border-sky-300',
  },
  preparing: {
    label: 'Preparing',
    classes: 'bg-orange-100 text-orange-900 border-orange-300',
  },
  ready: {
    label: 'Ready',
    classes: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  served: {
    label: 'Served',
    classes: 'bg-stone-200 text-stone-800 border-stone-300',
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'bg-rose-100 text-rose-900 border-rose-300',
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
