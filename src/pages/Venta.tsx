import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Minus,
  Package,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { PageHeader } from '../components/Layout';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingBlock,
  Modal,
  cn,
  useToast,
} from '../components/ui';
import { api } from '../lib/api';
import { useApiData } from '../lib/useApiData';
import { formatMoney, parseMoneyInput } from '../lib/money';
import { formatTime, todayISO } from '../lib/dates';
import { useApp } from '../lib/store';
import { PAYMENT_METHODS } from '../lib/types';
import type { PaymentMethod, Product, Sale } from '../lib/types';

interface Line {
  product: Product;
  qty: number;
}

interface TicketProps {
  lines: Line[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  costCents: number;
  method: PaymentMethod;
  onMethod: (method: PaymentMethod) => void;
  discountInput: string;
  onDiscountInput: (value: string) => void;
  showDiscount: boolean;
  onToggleDiscount: () => void;
  notes: string;
  onNotes: (value: string) => void;
  cashOpen: boolean;
  submitting: boolean;
  onConfirm: () => void;
  onQty: (id: string, qty: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  compact?: boolean;
}

function TicketPanel({
  lines,
  subtotalCents,
  discountCents,
  totalCents,
  costCents,
  method,
  onMethod,
  discountInput,
  onDiscountInput,
  showDiscount,
  onToggleDiscount,
  notes,
  onNotes,
  cashOpen,
  submitting,
  onConfirm,
  onQty,
  onRemove,
  onClear,
  compact,
}: TicketProps) {
  const units = lines.reduce((sum, line) => sum + line.qty, 0);
  const profit = totalCents - costCents;
  const invalidDiscount = discountInput.trim() !== '' && parseMoneyInput(discountInput) === null;

  return (
    <div className={cn('flex h-full min-h-0 flex-col', compact ? '' : 'max-h-[calc(100vh-6rem)]')}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="text-[13px] font-semibold text-ink">Ticket actual</p>
          <p className="text-[11px] text-muted">
            {units === 0 ? 'Sin productos' : `${units} ${units === 1 ? 'artículo' : 'artículos'}`}
          </p>
        </div>
        {lines.length > 0 ? (
          <button
            type="button"
            onClick={onClear}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium text-muted transition hover:bg-canvas hover:text-negative"
          >
            <Trash2 className="size-3.5" />
            Vaciar
          </button>
        ) : null}
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4">
        {lines.length === 0 ? (
          <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-2 py-8 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-canvas text-muted">
              <ShoppingCart className="size-4" />
            </span>
            <p className="text-[13px] font-medium text-ink-soft">El ticket está vacío</p>
            <p className="max-w-[220px] text-[11.5px] leading-relaxed text-muted">
              Toca los productos de la izquierda para agregarlos.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line/70">
            {lines.map(({ product, qty }) => (
              <li key={product.id} className="flex items-start gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-ink">{product.name}</p>
                  <p className="num text-[11px] text-muted">{formatMoney(product.priceCents)} c/u</p>
                </div>

                <div className="flex items-center rounded-lg border border-line">
                  <button
                    type="button"
                    onClick={() => onQty(product.id, qty - 1)}
                    className="flex size-7 items-center justify-center rounded-l-lg text-ink-soft transition hover:bg-canvas"
                    aria-label={`Quitar una unidad de ${product.name}`}
                  >
                    <Minus className="size-3.5" />
                  </button>
                  <input
                    value={qty}
                    inputMode="numeric"
                    aria-label={`Cantidad de ${product.name}`}
                    onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, '');
                      onQty(product.id, digits === '' ? 0 : Math.min(999, Number(digits)));
                    }}
                    className="num w-8 bg-transparent text-center text-[12.5px] font-semibold text-ink outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => onQty(product.id, qty + 1)}
                    className="flex size-7 items-center justify-center rounded-r-lg text-ink-soft transition hover:bg-canvas"
                    aria-label={`Agregar una unidad de ${product.name}`}
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>

                <span className="num w-[68px] shrink-0 pt-1 text-right text-[13px] font-semibold text-ink">
                  {formatMoney(product.priceCents * qty)}
                </span>

                <button
                  type="button"
                  onClick={() => onRemove(product.id)}
                  className="mt-0.5 text-muted transition hover:text-negative"
                  aria-label={`Eliminar ${product.name}`}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-line px-4 py-3">
        <div className="mb-2.5 flex items-center justify-between">
          <button
            type="button"
            onClick={onToggleDiscount}
            className={cn(
              'flex items-center gap-1 text-[11.5px] font-semibold transition',
              showDiscount ? 'text-brand' : 'text-muted hover:text-ink',
            )}
          >
            <Receipt className="size-3.5" />
            {showDiscount ? 'Quitar descuento' : 'Agregar descuento'}
          </button>
          {discountCents > 0 ? (
            <span className="num text-[11.5px] font-semibold text-brand">−{formatMoney(discountCents)}</span>
          ) : null}
        </div>

        {showDiscount ? (
          <div className="mb-3 space-y-2 rounded-lg bg-canvas/70 p-2.5">
            <Input
              value={discountInput}
              onChange={(event) => onDiscountInput(event.target.value)}
              placeholder="0.00"
              prefix="$"
              inputMode="decimal"
              invalid={invalidDiscount}
              className="h-9 bg-white py-0 text-[13px]"
              aria-label="Descuento en pesos"
            />
            <div className="flex gap-1.5">
              {[5, 10, 15].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    const amount = Math.round((subtotalCents * pct) / 100);
                    onDiscountInput((amount / 100).toFixed(2));
                  }}
                  className="flex-1 rounded-md border border-line bg-white py-1 text-[11px] font-semibold text-ink-soft transition hover:border-brand/40 hover:text-brand"
                >
                  {pct}%
                </button>
              ))}
            </div>
            {invalidDiscount ? (
              <p className="text-[11px] font-medium text-negative">Escribe un monto como 15 o 15.50.</p>
            ) : null}
          </div>
        ) : null}

        <div className="mb-3">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
            Método de pago
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {PAYMENT_METHODS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => onMethod(option.id)}
                className={cn(
                  'rounded-lg border px-2 py-2 text-left transition',
                  method === option.id
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-white text-ink-soft hover:border-line-strong',
                )}
              >
                <span className="block text-[12px] font-semibold">{option.label}</span>
                <span
                  className={cn(
                    'block text-[10px] leading-tight',
                    method === option.id ? 'text-white/55' : 'text-muted',
                  )}
                >
                  {option.id === 'cash' ? (cashOpen ? 'Entra a la caja' : 'Caja cerrada') : 'No entra al efectivo'}
                </span>
              </button>
            ))}
          </div>
        </div>

        <input
          value={notes}
          onChange={(event) => onNotes(event.target.value)}
          placeholder="Nota del ticket (opcional)"
          maxLength={200}
          className="mb-3 w-full rounded-lg border border-transparent bg-canvas/70 px-2.5 py-1.5 text-[12px] text-ink placeholder:text-muted/70 focus:border-line focus:bg-white focus:outline-none"
        />

        <div className="space-y-1 border-t border-dashed border-line pt-2.5 text-[12.5px]">
          <div className="flex justify-between text-muted">
            <span>Subtotal</span>
            <span className="num font-medium text-ink-soft">{formatMoney(subtotalCents)}</span>
          </div>
          {discountCents > 0 ? (
            <div className="flex justify-between text-muted">
              <span>Descuento</span>
              <span className="num font-medium text-brand">−{formatMoney(discountCents)}</span>
            </div>
          ) : null}
          {lines.length > 0 ? (
            <div className="flex justify-between text-muted">
              <span>Ganancia estimada</span>
              <span className="num font-medium text-positive">{formatMoney(profit)}</span>
            </div>
          ) : null}
        </div>

        <div className="mt-2 flex items-end justify-between border-t border-line pt-3">
          <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">Total</span>
          <span className="num text-[26px] font-bold leading-none tracking-[-0.02em] text-ink">
            {formatMoney(totalCents)}
          </span>
        </div>

        <Button
          block
          size="lg"
          className="mt-3"
          onClick={onConfirm}
          disabled={lines.length === 0 || invalidDiscount}
          loading={submitting}
        >
          {submitting ? 'Registrando…' : `Cobrar ${formatMoney(totalCents)}`}
        </Button>

        {method === 'cash' && !cashOpen && lines.length > 0 ? (
          <Link
            to="/caja"
            className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] font-medium leading-snug text-amber-800"
          >
            <Wallet className="mt-0.5 size-3.5 shrink-0" />
            <span>
              No hay caja abierta. La venta se registra, pero no se sumará a un corte hasta que abras caja.
            </span>
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export default function Venta() {
  const { cashOpen, refreshCash } = useApp();
  const { push } = useToast();
  const { data, loading, error } = useApiData('pos-products', () => api.products(false));
  const [cart, setCart] = useState<Record<string, number>>({});
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [discountInput, setDiscountInput] = useState('');
  const [showDiscount, setShowDiscount] = useState(false);
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [submitting, setSubmitting] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [lastSale, setLastSale] = useState<Sale | null>(null);

  const products = data?.items ?? [];
  const productMap = useMemo(() => new Map(products.map((item) => [item.id, item])), [products]);

  const lines: Line[] = Object.entries(cart)
    .map(([id, qty]) => {
      const product = productMap.get(id);
      return product && qty > 0 ? { product, qty } : null;
    })
    .filter((line): line is Line => line !== null);

  const subtotalCents = lines.reduce((sum, line) => sum + line.product.priceCents * line.qty, 0);
  const parsedDiscount = parseMoneyInput(discountInput) ?? 0;
  const discountCents = Math.min(parsedDiscount, subtotalCents);
  const totalCents = subtotalCents - discountCents;
  const costCents = lines.reduce((sum, line) => sum + line.product.costCents * line.qty, 0);
  const units = lines.reduce((sum, line) => sum + line.qty, 0);

  const categories = useMemo(
    () => Array.from(new Set(products.map((product) => product.category))).sort((a, b) => a.localeCompare(b, 'es')),
    [products],
  );

  const visibleProducts = products.filter((product) => {
    const matchesCategory = category === 'all' || product.category === category;
    const matchesSearch = search.trim() === '' || product.name.toLowerCase().includes(search.trim().toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const addToCart = (productId: string) => {
    setCart((current) => ({ ...current, [productId]: Math.min(999, (current[productId] ?? 0) + 1) }));
    setLastSale(null);
  };

  const setQty = (productId: string, qty: number) => {
    setCart((current) => {
      const next = { ...current };
      if (qty <= 0) delete next[productId];
      else next[productId] = Math.min(999, qty);
      return next;
    });
  };

  const removeLine = (productId: string) => {
    setCart((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
  };

  const clearCart = () => {
    setCart({});
    setDiscountInput('');
    setShowDiscount(false);
    setNotes('');
  };

  const confirmSale = async () => {
    if (lines.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const result = await api.createSale({
        items: lines.map((line) => ({ productId: line.product.id, quantity: line.qty })),
        paymentMethod: method,
        discountCents,
        notes: notes.trim() || null,
        businessDate: todayISO(),
      });
      setLastSale(result.sale);
      push(
        `Venta #${result.sale.number} registrada`,
        'success',
        `${formatMoney(result.sale.totalCents)} · ganancia ${formatMoney(result.sale.profitCents)}`,
      );
      clearCart();
      setTicketOpen(false);
      await refreshCash();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo registrar la venta.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const ticketProps: TicketProps = {
    lines,
    subtotalCents,
    discountCents,
    totalCents,
    costCents,
    method,
    onMethod: setMethod,
    discountInput,
    onDiscountInput: setDiscountInput,
    showDiscount,
    onToggleDiscount: () => setShowDiscount((value) => !value),
    notes,
    onNotes: setNotes,
    cashOpen,
    submitting,
    onConfirm: () => void confirmSale(),
    onQty: setQty,
    onRemove: removeLine,
    onClear: clearCart,
  };

  return (
    <div>
      <PageHeader
        title="Calculadora de ventas"
        subtitle="Toca los productos, ajusta cantidades y cobra. Todo queda guardado al confirmar."
        actions={
          <Link to="/ventas">
            <Button variant="secondary" size="sm">
              <Receipt className="size-4" />
              Historial
            </Button>
          </Link>
        }
      />

      {error ? (
        <Card className="mb-3 border-negative/30 bg-negative-soft p-3 text-[12.5px] font-medium text-negative">
          {error}
        </Card>
      ) : null}

      {lastSale ? (
        <Card className="mb-3 flex items-center gap-3 border-positive/25 bg-positive-soft/70 p-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-positive text-white">
            <CheckCircle2 className="size-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-ink">
              Venta #{lastSale.number} cobrada · {formatMoney(lastSale.totalCents)}
            </p>
            <p className="text-[11.5px] text-muted">
              {lastSale.paymentLabel} · {formatTime(lastSale.createdAt)} · ganancia {formatMoney(lastSale.profitCents)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLastSale(null)}
            className="text-muted transition hover:text-ink"
            aria-label="Cerrar confirmación"
          >
            <X className="size-4" />
          </button>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_392px]">
        <div className="min-w-0">
          <div className="mb-3 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar producto…"
                className="h-11 bg-white pl-9"
                aria-label="Buscar producto"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </div>

            <div className="-mx-0.5 flex gap-1.5 overflow-x-auto px-0.5 pb-0.5">
              <button
                type="button"
                onClick={() => setCategory('all')}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-medium transition',
                  category === 'all'
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-white text-ink-soft hover:border-line-strong',
                )}
              >
                Todos
              </button>
              {categories.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setCategory(name)}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-medium transition',
                    category === name
                      ? 'border-ink bg-ink text-white'
                      : 'border-line bg-white text-ink-soft hover:border-line-strong',
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          {loading && products.length === 0 ? (
            <LoadingBlock label="Cargando productos…" />
          ) : products.length === 0 ? (
            <Card className="p-6">
              <EmptyState
                icon={<Package className="size-5" />}
                title="Aún no tienes productos"
                description="Agrega tus productos con su costo y precio de venta para poder cobrar en segundos."
                action={
                  <Link to="/productos">
                    <Button>
                      <Plus className="size-4" />
                      Agregar productos
                    </Button>
                  </Link>
                }
              />
            </Card>
          ) : visibleProducts.length === 0 ? (
            <Card className="p-6">
              <EmptyState title="Sin resultados" description="Prueba con otra búsqueda o categoría." />
            </Card>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {visibleProducts.map((product) => {
                const qty = cart[product.id] ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addToCart(product.id)}
                    className={cn(
                      'group relative flex min-h-[104px] flex-col justify-between rounded-xl border bg-surface p-3 text-left transition',
                      'hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_6px_18px_rgba(23,26,30,0.07)] active:translate-y-0 active:scale-[0.99]',
                      qty > 0 ? 'border-brand/50 ring-1 ring-brand/20' : 'border-line',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-[9.5px] font-semibold uppercase tracking-[0.07em] text-muted">
                        {product.category}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[13.5px] font-semibold leading-snug text-ink">
                        {product.name}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-1">
                      <span className="num text-[15px] font-bold text-ink">{formatMoney(product.priceCents)}</span>
                      <span className="flex size-7 items-center justify-center rounded-lg bg-canvas text-ink-soft transition group-hover:bg-brand group-hover:text-white">
                        <Plus className="size-4" />
                      </span>
                    </div>
                    {qty > 0 ? (
                      <span
                        key={qty}
                        className="animate-pop absolute -right-1.5 -top-1.5 flex min-w-6 items-center justify-center rounded-full bg-brand px-1.5 py-0.5 text-[11px] font-bold text-white shadow-sm"
                      >
                        {qty}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}

          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
            <Badge tone="neutral">Tip</Badge>
            Los precios y costos se guardan al momento de cobrar: cambiar un producto después no altera ventas anteriores.
          </p>
        </div>

        <div className="hidden lg:block">
          <Card className="sticky top-6 overflow-hidden p-0">
            <TicketPanel {...ticketProps} />
          </Card>
        </div>
      </div>

      {lines.length > 0 ? (
        <div className="fixed inset-x-0 bottom-[68px] z-20 border-t border-line bg-white/95 px-3 py-2.5 backdrop-blur-md lg:hidden">
          <Button block size="lg" onClick={() => setTicketOpen(true)}>
            <ShoppingCart className="size-4" />
            Ver ticket · {units} art.
            <span className="num ml-auto font-bold">{formatMoney(totalCents)}</span>
            <ArrowRight className="size-4" />
          </Button>
        </div>
      ) : null}

      <Modal
        open={ticketOpen}
        onClose={() => setTicketOpen(false)}
        title="Ticket de venta"
        description="Revisa antes de cobrar"
        size="md"
      >
        <div className="-mx-5 -my-4">
          <TicketPanel {...ticketProps} compact />
        </div>
      </Modal>
    </div>
  );
}
