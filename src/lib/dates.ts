const TIME_ZONE = 'America/Mexico_City';

const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const LONG_MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const SHORT_WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const LONG_WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Orden de la semana para gráficas: lunes a domingo. */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export interface DateRange {
  from: string;
  to: string;
}

export type RangePreset = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'prevMonth' | 'custom';

export const RANGE_PRESETS: { id: RangePreset; label: string }[] = [
  { id: 'today', label: 'Hoy' },
  { id: 'yesterday', label: 'Ayer' },
  { id: '7d', label: 'Últimos 7 días' },
  { id: '30d', label: 'Últimos 30 días' },
  { id: 'month', label: 'Este mes' },
  { id: 'prevMonth', label: 'Mes anterior' },
];

/** Fecha de hoy (YYYY-MM-DD) en la zona horaria del negocio. */
export function todayISO(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

function parseISODate(iso: string): Date {
  return new Date(`${iso}T12:00:00.000Z`);
}

export function addDaysISO(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "16 nov" */
export function formatDateShort(iso: string): string {
  const date = parseISODate(iso);
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]}`;
}

/** "16 de noviembre de 2026" */
export function formatDateLong(iso: string): string {
  const date = parseISODate(iso);
  return `${date.getUTCDate()} de ${LONG_MONTHS[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
}

/** "16 nov 2026" */
export function formatDateMedium(iso: string): string {
  const date = parseISODate(iso);
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function weekdayLabel(weekday: number, long = false): string {
  return long ? LONG_WEEKDAYS[weekday] : SHORT_WEEKDAYS[weekday];
}

/** "16 nov, 14:05" a partir de una marca de tiempo ISO. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const day = new Intl.DateTimeFormat('es-MX', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
  }).format(date);
  const time = formatTime(iso);
  return `${day}, ${time}`;
}

/** "14:05" */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

/** "16 nov 2026" (para fechas de calendario del negocio). */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const value = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '—';
  return formatDateMedium(value);
}

/** "hace 5 min", "ayer", "hace 3 días". */
export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return 'sin actividad';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'sin actividad';
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return 'hace un momento';
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ayer';
  if (days < 30) return `hace ${days} días`;
  return formatDateMedium(iso.slice(0, 10));
}

export function resolvePreset(preset: RangePreset, custom?: DateRange): DateRange {
  const today = todayISO();
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const day = addDaysISO(today, -1);
      return { from: day, to: day };
    }
    case '7d':
      return { from: addDaysISO(today, -6), to: today };
    case '30d':
      return { from: addDaysISO(today, -29), to: today };
    case 'month':
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case 'prevMonth': {
      const lastDayPrev = addDaysISO(`${today.slice(0, 7)}-01`, -1);
      return { from: `${lastDayPrev.slice(0, 7)}-01`, to: lastDayPrev };
    }
    default:
      return custom ?? { from: today, to: today };
  }
}

export function rangeCaption(range: DateRange): string {
  const today = todayISO();
  if (range.from === today && range.to === today) return 'Hoy';
  if (range.from === range.to) return formatDateLong(range.from);
  return `${formatDateShort(range.from)} – ${formatDateShort(range.to)} ${range.to.slice(0, 4)}`;
}

export function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('es-MX', { timeZone: TIME_ZONE, hour: '2-digit', hour12: false }).format(new Date()),
  );
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}
