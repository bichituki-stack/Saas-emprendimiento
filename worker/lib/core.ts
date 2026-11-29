import type { Context } from 'hono';

/** Error de negocio con código HTTP. El mensaje se muestra al usuario tal cual. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (message: string) => new ApiError(400, message);
export const conflict = (message: string) => new ApiError(409, message);
export const notFoundError = (message = 'Recurso no encontrado') => new ApiError(404, message);

export function jsonError(status: number, message: string, code?: string): Response {
  return new Response(JSON.stringify(code ? { error: message, code } : { error: message }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export function uid(): string {
  return crypto.randomUUID();
}

export const nowIso = (): string => new Date().toISOString();

export async function readJson(c: Context): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw badRequest('El contenido enviado no es válido.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Se esperaba un objeto con los datos de la operación.');
  }
  return body as Record<string, unknown>;
}

export function reqText(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number } = {},
): string {
  const min = opts.min ?? 1;
  const max = opts.max ?? 120;
  if (typeof value !== 'string') throw badRequest(`${field} es obligatorio.`);
  const text = value.trim();
  if (text.length < min) throw badRequest(`${field} debe tener al menos ${min} caracteres.`);
  if (text.length > max) throw badRequest(`${field} no puede superar ${max} caracteres.`);
  return text;
}

export function optText(
  value: unknown,
  field: string,
  opts: { max?: number } = {},
): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw badRequest(`${field} debe ser texto.`);
  const text = value.trim();
  if (!text) return null;
  const max = opts.max ?? 300;
  if (text.length > max) throw badRequest(`${field} no puede superar ${max} caracteres.`);
  return text;
}

/** Montos: siempre centavos enteros. */
export function reqCents(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number } = {},
): number {
  const num = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof num !== 'number' || !Number.isSafeInteger(num)) {
    throw badRequest(`${field} debe ser un monto válido.`);
  }
  const min = opts.min ?? 0;
  const max = opts.max ?? 100_000_000;
  if (num < min) throw badRequest(`${field} no puede ser menor a ${min / 100}.`);
  if (num > max) throw badRequest(`${field} es demasiado grande.`);
  return num;
}

export function reqInt(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number } = {},
): number {
  const num = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof num !== 'number' || !Number.isInteger(num)) {
    throw badRequest(`${field} debe ser un número entero.`);
  }
  const min = opts.min ?? 1;
  const max = opts.max ?? 1000;
  if (num < min) throw badRequest(`${field} debe ser al menos ${min}.`);
  if (num > max) throw badRequest(`${field} debe ser como máximo ${max}.`);
  return num;
}

export function oneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw badRequest(`${field} no es válido.`);
  }
  return value as T;
}

export function boolFlag(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw badRequest(`${field} debe ser verdadero o falso.`);
  return value;
}

export const PAYMENT_METHODS = ['cash', 'transfer', 'card', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
  other: 'Otro',
};

const MONEY_FORMAT = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
});

export const formatCents = (cents: number): string => MONEY_FORMAT.format(cents / 100);

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function percentage(part: number, whole: number): number {
  if (!whole) return 0;
  return round2((part / whole) * 100);
}

/** Reparte un total entero entre pesos, sin perder ni inventar centavos. */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const floors = raw.map((r) => Math.floor(r));
  let remaining = total - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < order.length && remaining > 0; k += 1) {
    floors[order[k].i] += 1;
    remaining -= 1;
  }
  return floors;
}

/* ----------------------------- Fechas de negocio ---------------------------- */

export const APP_TIME_ZONE = 'America/Mexico_City';

/** Fecha local del negocio (YYYY-MM-DD), independiente de la zona del servidor. */
export function todayInTz(now: Date = new Date(), timeZone = APP_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function normalizeDate(value: unknown, field = 'La fecha'): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw badRequest(`${field} debe tener el formato AAAA-MM-DD.`);
  }
  const parsed = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw badRequest(`${field} no es una fecha válida.`);
  }
  return value;
}

export function addDays(date: string, days: number): string {
  const base = new Date(`${date}T12:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function diffDays(from: string, to: string): number {
  const a = Date.UTC(
    Number(from.slice(0, 4)),
    Number(from.slice(5, 7)) - 1,
    Number(from.slice(8, 10)),
  );
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}

/** Días entre dos fechas inclusivas, con tope de seguridad. */
export function eachDay(from: string, to: string, maxDays = 400): string[] {
  const span = diffDays(from, to);
  if (span < 0) throw badRequest('El rango de fechas está invertido: la fecha final es anterior a la inicial.');
  if (span > maxDays) throw badRequest(`El rango no puede ser mayor a ${maxDays} días.`);
  const days: string[] = [];
  for (let i = 0; i <= span; i += 1) days.push(addDays(from, i));
  return days;
}

export interface DateRange {
  from: string;
  to: string;
}

export function readRange(c: Context): DateRange {
  const today = todayInTz();
  const from = c.req.query('from') ? normalizeDate(c.req.query('from'), 'La fecha inicial') : today;
  const to = c.req.query('to') ? normalizeDate(c.req.query('to'), 'La fecha final') : today;
  const span = diffDays(from, to);
  if (span < 0) throw badRequest('La fecha final no puede ser anterior a la inicial.');
  if (span > 400) throw badRequest('El periodo no puede ser mayor a 400 días.');
  return { from, to };
}

export function previousRange({ from, to }: DateRange): DateRange {
  const span = diffDays(from, to);
  const prevTo = addDays(from, -1);
  return { from: addDays(prevTo, -span), to: prevTo };
}

export function weekdayOf(date: string): number {
  // 0 = domingo ... 6 = sábado, calculado en UTC para no depender de la zona local.
  return new Date(`${date}T12:00:00.000Z`).getUTCDay();
}
