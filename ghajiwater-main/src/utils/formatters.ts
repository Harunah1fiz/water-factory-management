import { DateFilterState } from '../types';

export const DEMO_TODAY = '2026-10-27';

export function formatNaira(amount: number, showDecimals = false): string {
  const isNegative = amount < 0;
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-NG', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${isNegative ? '-' : ''}₦${formatted}`;
}

export function formatNumber(value: number, decimals = 0): string {
  return value.toLocaleString('en-NG', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatKg(kg: number): string {
  return `${formatNumber(kg, kg % 1 === 0 ? 0 : 1)} kg`;
}

export function formatTonnes(kg: number): string {
  return `${(kg / 1000).toFixed(2)} t`;
}

export function formatLagosDate(dateStr: string): string {
  if (!dateStr) return '—';
  const normalized = dateStr.length === 10 ? `${dateStr}T12:00:00+01:00` : dateStr;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-NG', {
    timeZone: 'Africa/Lagos',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatLagosDateTime(dateTimeStr: string): string {
  if (!dateTimeStr) return '—';
  const normalized =
    dateTimeStr.length === 10 ? `${dateTimeStr}T09:00:00+01:00` : dateTimeStr;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateTimeStr;
  return new Intl.DateTimeFormat('en-NG', {
    timeZone: 'Africa/Lagos',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function getPresetDateRange(preset: DateFilterState['preset']): {
  startDate: string;
  endDate: string;
} {
  const end = DEMO_TODAY;
  if (preset === 'today') {
    return { startDate: DEMO_TODAY, endDate: end };
  }
  if (preset === 'week') {
    return { startDate: '2026-10-21', endDate: end };
  }
  if (preset === 'month') {
    return { startDate: '2026-10-01', endDate: end };
  }
  return { startDate: '2026-09-01', endDate: '2026-12-31' };
}

export function isWithinDateFilter(dateStr: string, filter: DateFilterState): boolean {
  if (!dateStr) return true;
  if (filter.preset === 'all') return true;
  const dayPart = dateStr.slice(0, 10);
  return dayPart >= filter.startDate && dayPart <= filter.endDate;
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
