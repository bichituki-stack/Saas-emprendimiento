const currency = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactCurrency = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const numberFormat = new Intl.NumberFormat('es-MX');

export function formatMoney(cents: number): string {
  return currency.format(cents / 100);
}

export function formatMoneyCompact(cents: number): string {
  if (Math.abs(cents) < 100_000) return formatMoney(cents);
  return compactCurrency.format(cents / 100);
}

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

export function formatPct(value: number, withSign = false): string {
  const rounded = Math.round(value * 100) / 100;
  const text = `${numberFormat.format(rounded)}%`;
  return withSign && rounded > 0 ? `+${text}` : text;
}

/**
 * Convierte lo que escribe el usuario a centavos exactos, sin punto flotante.
 * Acepta "65", "65.5", "1,250.75", "$65.00".
 */
export function parseMoneyInput(raw: string): number | null {
  const cleaned = raw
    .replace(/\s/g, '')
    .replace(/\$/g, '')
    .replace(/,/g, '');
  if (!cleaned) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [whole, decimals = ''] = cleaned.split('.');
  const cents = Number(whole) * 100 + Number((decimals + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents)) return null;
  return cents;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function marginPct(priceCents: number, costCents: number): number {
  if (priceCents <= 0) return 0;
  return Math.round(((priceCents - costCents) / priceCents) * 10_000) / 100;
}

export function deltaPct(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}
