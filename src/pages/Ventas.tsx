import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Receipt,
  Search,
  Undo2,
} from 'lucide-react';
import { PageHeader } from '../components/Layout';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Segmented,
  Select,
  TextArea,
  cn,
  useToast,
} from '../components/ui';
import { DateRangeFilter, useDateRange } from '../components/DateRangeFilter';
import { api } from '../lib/api';
import { useApiData } from '../lib/useApiData';
import { formatMoney } from '../lib/money';
import { formatDateShort, formatTime, rangeCaption } from '../lib/dates';
import { PAYMENT_METHODS } from '../lib/types';
import type { PaymentMethod, Sale } from '../lib/types';

type StatusFilter = 'all' | 'completed' | 'cancelled';

export default function Ventas() {
  const { push } = useToast();
  const { preset, range, setPreset, setCustom } = useDateRange('today');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [rawQuery, setRawQuery] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(rawQuery.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [rawQuery]);

  const { data, loading, error, reload, setData } = useApiData(
    `sales:${range.from}:${range.to}:${status}:${query}`,
    () => api.sales({ from: range.from, to: range.to, status, q: query || undefined, limit: 150 }),
  );

  const [detail, setDetail] = useState<Sale | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Sale | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [returnTarget, setReturnTarget] = useState<Sale | null>(null);
  const [returnQty, setReturnQty] = useState<Record<string, number>>({});
  const [returnReason, setReturnReason] = useState('');
  const [returnMethod, setReturnMethod] = useState<PaymentMethod>('cash');
  const [returnBusy, setReturnBusy] = useState(false);

  const sales = data?.items ?? [];
  const summary = data?.summary;

  const patchSale = (sale: Sale) => {
    if (!data) return;
    setData({ ...data, items: data.items.map((item) => (item.id === sale.id ? sale : item)) });
    if (detail?.id === sale.id) setDetail(sale);
  };

  const cancelSale = async () => {
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 3) {
      push('Escribe el motivo de la cancelación.', 'error');
      return;
    }
    setCancelBusy(true);
    try {
      const response = await api.cancelSale(cancelTarget.id, cancelReason.trim());
      patchSale(response.sale);
      push('Venta cancelada', 'success', `Se descontó ${formatMoney(cancelTarget.totalCents)}`);
      setCancelTarget(null);
      setCancelReason('');
      reload();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo cancelar la venta.', 'error');
    } finally {
      setCancelBusy(false);
    }
  };

  const openReturn = (sale: Sale) => {
    setReturnTarget(sale);
    setReturnQty({});
    setReturnReason('');
    setReturnMethod(sale.paymentMethod);
  };

  const returnUnits = useMemo(
    () => Object.values(returnQty).reduce((sum, value) => sum + value, 0),
    [returnQty],
  );

  const submitReturn = async () => {
    if (!returnTarget) return;
    const items = Object.entries(returnQty)
      .filter(([, quantity]) => quantity > 0)
      .map(([saleItemId, quantity]) => ({ saleItemId, quantity }));
    if (items.length === 0) {
      push('Indica qué productos se devuelven.', 'error');
      return;
    }
    if (returnReason.trim().length < 3) {
      push('Escribe el motivo de la devolución.', 'error');
      return;
    }
    setReturnBusy(true);
    try {
      const response = await api.returnSale(returnTarget.id, {
        items,
        reason: returnReason.trim(),
        method: returnMethod,
      });
      patchSale(response.sale);
      push('Devolución registrada', 'success', `${returnUnits} unidad(es)`);
      setReturnTarget(null);
      reload();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo registrar la devolución.', 'error');
    } finally {
      setReturnBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Ventas"
        subtitle="Cada ticket con sus productos, importes y ganancia del momento. Puedes cancelar o devolver de forma controlada."
        actions={
          <Badge tone="neutral">
            <Receipt className="size-3" />
            {rangeCaption(range)}
          </Badge>
        }
      />

      <div className="mb-3 flex flex-col gap-2.5">
        <DateRangeFilter preset={preset} range={range} onPreset={setPreset} onCustom={setCustom} />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              value={rawQuery}
              onChange={(event) => setRawQuery(event.target.value)}
              placeholder="Buscar por folio o producto…"
              className="h-10 bg-white pl-9"
              aria-label="Buscar ventas"
            />
          </div>
          <Segmented
            value={status}
            onChange={(next) => setStatus(next)}
            size="sm"
            options={[
              { id: 'all', label: 'Todas' },
              { id: 'completed', label: 'Completadas' },
              { id: 'cancelled', label: 'Canceladas' },
            ]}
            className="self-start"
          />
        </div>
      </div>

      {summary ? (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Ventas', value: String(summary.tickets) },
            { label: 'Ingresos', value: formatMoney(summary.revenueCents) },
            { label: 'Ganancia bruta', value: formatMoney(summary.profitCents) },
            { label: 'Canceladas', value: String(summary.cancelledCount) },
          ].map((item) => (
            <Card key={item.label} className="px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-muted">{item.label}</p>
              <p className="num mt-0.5 text-[15px] font-semibold text-ink">{item.value}</p>
            </Card>
          ))}
        </div>
      ) : null}

      <Card className="overflow-hidden">
        {loading && sales.length === 0 ? (
          <LoadingBlock label="Cargando ventas…" />
        ) : error && sales.length === 0 ? (
          <EmptyState
            title="No pudimos cargar las ventas"
            description={error}
            action={<Button onClick={reload}>Intentar de nuevo</Button>}
          />
        ) : sales.length === 0 ? (
          <EmptyState
            icon={<Receipt className="size-5" />}
            title="No hay ventas en este periodo"
            description="Cambia el rango de fechas o registra una venta desde la calculadora."
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line bg-canvas/50 text-[10.5px] uppercase tracking-[0.06em] text-muted">
                    <th className="px-4 py-2.5 font-semibold">Folio</th>
                    <th className="px-3 py-2.5 font-semibold">Hora</th>
                    <th className="px-3 py-2.5 font-semibold">Productos</th>
                    <th className="px-3 py-2.5 font-semibold">Pago</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Ganancia</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((sale) => (
                    <tr
                      key={sale.id}
                      onClick={() => setDetail(sale)}
                      className="table-row-hover cursor-pointer border-b border-line/60 last:border-0"
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="num font-semibold text-ink">#{sale.number}</span>
                          {sale.isDemo ? <Badge tone="warning">Demo</Badge> : null}
                        </div>
                        <p className="text-[10.5px] text-muted">{formatDateShort(sale.businessDate)}</p>
                      </td>
                      <td className="num px-3 py-2.5 text-ink-soft">{formatTime(sale.createdAt)}</td>
                      <td className="max-w-[260px] px-3 py-2.5">
                        <p className="truncate text-ink-soft">
                          {sale.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')}
                        </p>
                        <p className="text-[10.5px] text-muted">
                          {sale.units} artículos
                          {sale.returnedUnits > 0 ? ` · ${sale.returnedUnits} devueltos` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-ink-soft">{sale.paymentLabel}</td>
                      <td className="num px-3 py-2.5 text-right font-semibold text-ink">
                        {formatMoney(sale.totalCents)}
                        {sale.refundedCents > 0 ? (
                          <span className="block text-[10px] font-normal text-negative">
                            −{formatMoney(sale.refundedCents)} devuelto
                          </span>
                        ) : null}
                      </td>
                      <td
                        className={cn(
                          'num px-3 py-2.5 text-right font-medium',
                          sale.status === 'cancelled'
                            ? 'text-muted line-through'
                            : sale.netProfitCents >= 0
                              ? 'text-positive'
                              : 'text-negative',
                        )}
                      >
                        {formatMoney(sale.netProfitCents)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {sale.status === 'cancelled' ? (
                          <Badge tone="negative">Cancelada</Badge>
                        ) : sale.returnedUnits > 0 ? (
                          <Badge tone="warning">Con devolución</Badge>
                        ) : (
                          <Badge tone="positive">
                            <CheckCircle2 className="size-2.5" /> Completada
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-line md:hidden">
              {sales.map((sale) => (
                <li key={sale.id}>
                  <button
                    type="button"
                    onClick={() => setDetail(sale)}
                    className="flex w-full items-start gap-3 px-3.5 py-3 text-left"
                  >
                    <span className="num flex size-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-[11px] font-semibold text-ink-soft">
                      #{sale.number}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-medium text-ink">
                          {sale.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')}
                        </span>
                        {sale.isDemo ? <Badge tone="warning">Demo</Badge> : null}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-muted">
                        {formatTime(sale.createdAt)} · {sale.paymentLabel} · {sale.units} art.
                        {sale.status === 'cancelled' ? ' · cancelada' : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="num block text-[13px] font-semibold text-ink">
                        {formatMoney(sale.totalCents)}
                      </span>
                      <span
                        className={cn(
                          'num block text-[10.5px] font-medium',
                          sale.status === 'cancelled' ? 'text-muted' : 'text-positive',
                        )}
                      >
                        {formatMoney(sale.netProfitCents)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {/* Detalle */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Venta #${detail.number}` : 'Venta'}
        description={
          detail
            ? `${formatDateShort(detail.businessDate)} · ${formatTime(detail.createdAt)} · ${detail.paymentLabel}`
            : undefined
        }
        size="lg"
        footer={
          detail && detail.status === 'completed' ? (
            <>
              <Button
                variant="secondary"
                onClick={() => openReturn(detail)}
                disabled={detail.units === detail.returnedUnits}
              >
                <Undo2 className="size-4" />
                Devolver
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setCancelTarget(detail);
                  setCancelReason('');
                }}
                disabled={detail.returnedUnits > 0}
              >
                <Ban className="size-4" />
                Cancelar venta
              </Button>
            </>
          ) : null
        }
      >
        {detail ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-line">
              <table className="w-full text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 text-[10px] uppercase tracking-wide text-muted">
                    <th className="px-3 py-2 font-semibold">Producto</th>
                    <th className="px-2 py-2 text-center font-semibold">Cant.</th>
                    <th className="px-2 py-2 text-right font-semibold">Precio</th>
                    <th className="px-3 py-2 text-right font-semibold">Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((item) => (
                    <tr key={item.id} className="border-b border-line/50 last:border-0">
                      <td className="px-3 py-2">
                        <p className="font-medium text-ink">{item.name}</p>
                        <p className="text-[10.5px] text-muted">
                          costo unitario {formatMoney(item.unitCostCents)}
                          {item.returnedQty > 0 ? ` · ${item.returnedQty} devuelto(s)` : ''}
                        </p>
                      </td>
                      <td className="num px-2 py-2 text-center text-ink-soft">{item.quantity}</td>
                      <td className="num px-2 py-2 text-right text-ink-soft">{formatMoney(item.unitPriceCents)}</td>
                      <td className="num px-3 py-2 text-right font-medium text-ink">{formatMoney(item.lineTotalCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-1 rounded-xl bg-canvas p-3 text-[12.5px]">
              <div className="flex justify-between">
                <span className="text-muted">Subtotal</span>
                <span className="num text-ink-soft">{formatMoney(detail.subtotalCents)}</span>
              </div>
              {detail.discountCents > 0 ? (
                <div className="flex justify-between">
                  <span className="text-muted">Descuento</span>
                  <span className="num text-brand">−{formatMoney(detail.discountCents)}</span>
                </div>
              ) : null}
              {detail.refundedCents > 0 ? (
                <div className="flex justify-between">
                  <span className="text-muted">Devuelto</span>
                  <span className="num text-negative">−{formatMoney(detail.refundedCents)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-line pt-1.5">
                <span className="font-medium text-ink">Total cobrado</span>
                <span className="num font-semibold text-ink">{formatMoney(detail.totalCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Costo de producción</span>
                <span className="num text-ink-soft">{formatMoney(detail.costCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Ganancia bruta neta</span>
                <span
                  className={cn(
                    'num font-semibold',
                    detail.netProfitCents >= 0 ? 'text-positive' : 'text-negative',
                  )}
                >
                  {formatMoney(detail.netProfitCents)}
                </span>
              </div>
            </div>

            {detail.status === 'cancelled' ? (
              <div className="rounded-xl border border-negative/20 bg-negative-soft/60 p-3">
                <p className="text-[12px] font-semibold text-negative">Venta cancelada</p>
                <p className="text-[11.5px] text-negative/80">{detail.cancelReason}</p>
              </div>
            ) : null}

            {detail.notes ? (
              <div className="rounded-lg bg-canvas p-2.5 text-[12px] text-ink-soft">{detail.notes}</div>
            ) : null}

            <div className="flex flex-wrap gap-3 text-[11px] text-muted">
              <span className="flex items-center gap-1">
                <CreditCard className="size-3.5" /> {detail.paymentLabel}
              </span>
              <span>Sin impuestos ni propinas</span>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Cancelar */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancelar venta"
        description="La venta quedará marcada como cancelada y saldrá de los totales del negocio."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelTarget(null)} disabled={cancelBusy}>
              Volver
            </Button>
            <Button variant="danger" onClick={() => void cancelSale()} loading={cancelBusy}>
              Cancelar venta
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-lg bg-canvas p-3 text-[12.5px]">
            <p className="flex justify-between">
              <span className="text-muted">Venta</span>
              <span className="num font-semibold text-ink">#{cancelTarget?.number}</span>
            </p>
            <p className="flex justify-between">
              <span className="text-muted">Importe</span>
              <span className="num font-semibold text-ink">{formatMoney(cancelTarget?.totalCents ?? 0)}</span>
            </p>
            <p className="flex justify-between">
              <span className="text-muted">Pago</span>
              <span className="font-medium text-ink">{cancelTarget?.paymentLabel}</span>
            </p>
          </div>
          <Field label="Motivo">
            <TextArea
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              placeholder="Ej. Cliente canceló el pedido"
              rows={2}
              maxLength={200}
            />
          </Field>
          {cancelTarget?.items.some((item) => item.returnedQty > 0) ? (
            <p className="text-[11.5px] font-medium text-negative">
              Esta venta tiene devoluciones: regístralas como devolución en lugar de cancelar.
            </p>
          ) : null}
        </div>
      </Modal>

      {/* Devolución */}
      <Modal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title="Registrar devolución"
        description="Elige las unidades que regresan y cómo se reembolsa el dinero."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReturnTarget(null)} disabled={returnBusy}>
              Cancelar
            </Button>
            <Button onClick={() => void submitReturn()} loading={returnBusy} disabled={returnUnits === 0}>
              Devolver {returnUnits > 0 ? `${returnUnits} unid.` : ''}
            </Button>
          </>
        }
      >
        {returnTarget ? (
          <div className="space-y-4">
            <div className="divide-y divide-line rounded-xl border border-line">
              {returnTarget.items.map((item) => {
                const available = item.quantity - item.returnedQty;
                const selected = returnQty[item.id] ?? 0;
                return (
                  <div key={item.id} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium text-ink">{item.name}</p>
                      <p className="text-[10.5px] text-muted">
                        {item.quantity} vendidos · {available} disponibles · {formatMoney(item.unitPriceCents)} c/u
                      </p>
                    </div>
                    <div className={cn('flex items-center rounded-lg border border-line', available === 0 && 'opacity-40')}>
                      <button
                        type="button"
                        disabled={available === 0 || selected === 0}
                        onClick={() =>
                          setReturnQty((current) => ({ ...current, [item.id]: Math.max(0, selected - 1) }))
                        }
                        className="flex size-7 items-center justify-center text-ink-soft disabled:opacity-40"
                        aria-label={`Quitar una devolución de ${item.name}`}
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="num w-8 text-center text-[12.5px] font-semibold text-ink">{selected}</span>
                      <button
                        type="button"
                        disabled={available === 0 || selected >= available}
                        onClick={() =>
                          setReturnQty((current) => ({
                            ...current,
                            [item.id]: Math.min(available, selected + 1),
                          }))
                        }
                        className="flex size-7 items-center justify-center text-ink-soft disabled:opacity-40"
                        aria-label={`Agregar una devolución de ${item.name}`}
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <Field label="Método de reembolso" hint="Sólo el efectivo afecta la caja">
              <Select value={returnMethod} onChange={(event) => setReturnMethod(event.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method.id} value={method.id}>
                    {method.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Motivo">
              <TextArea
                value={returnReason}
                onChange={(event) => setReturnReason(event.target.value)}
                placeholder="Ej. El cliente devolvió una hamburguesa"
                rows={2}
                maxLength={200}
              />
            </Field>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
