import { DateFilterState } from '../types';

const lagosDateParts = new Intl.DateTimeFormat('en', {
  timeZone: 'Africa/Lagos',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).formatToParts(new Date());
const lagosDatePart = (type: 'year' | 'month' | 'day') =>
  lagosDateParts.find((part) => part.type === type)?.value ?? '';
export const CURRENT_LAGOS_DATE = `${lagosDatePart('year')}-${lagosDatePart('month')}-${lagosDatePart('day')}`;

export function formatNaira(amount: number, showDecimals = false): string {
  const isNegative = amount < 0;
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-NG', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${isNegative ? '-' : ''}₦${formatted}`;
}

export function formatCompactNaira(amount: number): string {
  const isNegative = amount < 0;
  const abs = Math.abs(amount);
  if (abs < 1000) return formatNaira(amount);

  const units = [
    { value: 1_000_000_000, suffix: 'B' },
    { value: 1_000_000, suffix: 'M' },
    { value: 1_000, suffix: 'K' },
  ];
  const unit = units.find(({ value }) => abs >= value);
  if (!unit) return formatNaira(amount);

  let scaled = abs / unit.value;
  let suffix = unit.suffix;
  if (Number(scaled.toFixed(1)) >= 1000 && suffix === 'K') {
    scaled = abs / 1_000_000;
    suffix = 'M';
  } else if (Number(scaled.toFixed(1)) >= 1000 && suffix === 'M') {
    scaled = abs / 1_000_000_000;
    suffix = 'B';
  }

  const formatted = scaled.toLocaleString('en-NG', {
    maximumFractionDigits: 1,
  });
  return `${isNegative ? '-' : ''}₦${formatted}${suffix}`;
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
  const end = CURRENT_LAGOS_DATE;
  const [year, month, day] = end.split('-').map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const formatDate = (date: Date) => date.toISOString().slice(0, 10);

  if (preset === 'today') {
    return { startDate: end, endDate: end };
  }
  if (preset === 'week') {
    today.setUTCDate(today.getUTCDate() - 6);
    return { startDate: formatDate(today), endDate: end };
  }
  if (preset === 'month') {
    return { startDate: `${year}-${String(month).padStart(2, '0')}-01`, endDate: end };
  }
  return { startDate: end, endDate: end };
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
