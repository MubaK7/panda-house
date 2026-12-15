export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error || `Request failed with status ${res.status}`,
      data?.code
    );
  }
  return data as T;
}

export function formatMoney(amount: number, currency = 'ETB'): string {
  const num = Number(amount || 0);
  const formatted = Number.isInteger(num) ? num.toLocaleString() : num.toFixed(2);
  return `${formatted} ${currency}`;
}

export function formatTimeAgo(isoOrSqliteDate: string): string {
  if (!isoOrSqliteDate) return '';
  // SQLite datetime('now') is UTC formatted as "YYYY-MM-DD HH:MM:SS"
  const normalized = isoOrSqliteDate.includes('T')
    ? isoOrSqliteDate
    : isoOrSqliteDate.replace(' ', 'T') + 'Z';
  const ts = Date.parse(normalized);
  if (Number.isNaN(ts)) return isoOrSqliteDate;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ${diffMin % 60}m ago`;
}

export function formatClockTime(isoOrSqliteDate: string): string {
  if (!isoOrSqliteDate) return '';
  const normalized = isoOrSqliteDate.includes('T')
    ? isoOrSqliteDate
    : isoOrSqliteDate.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return isoOrSqliteDate;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
