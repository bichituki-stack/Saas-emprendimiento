import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Info,
  Minus,
  Plus,
  Receipt,
  Wallet,
} from 'lucide-react';
import { PageHeader } from '../components/Layout';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  TextArea,
  cn,
  useToast,
} from '../components/ui';
import { api } from '../lib/api';
import { useApiData } from '../lib/useApiData';
import { centsToInput, formatMoney, parseMoneyInput } from '../lib/money';
import { formatDateMedium, formatDateTime } from '../lib/dates';
import { useApp } from '../lib/store';
import type { Closing, ClosingDetail } from '../lib/types';

function differenceTone(difference: number): { label: string; tone: 'positive' | 'negative' | 'neutral'; className: string } {
  if (difference === 0) return { label: 'Caja cuadrada', tone: 'neutral', className: 'text-ink' };
  if (difference > 0) return { label: 'Sobrante', tone: 'positive', className: 'text-positive' };
  return { label: 'Faltante', tone: 'negative', className: 'text-negative' };
}

export default function Cierre() {
  const { refreshCash } = useApp();
  const { push } = useToast();
  const { data, loading, error, reload } = useApiData('close-cash', () => api.cash());
  const closings = useApiData('closings-all', () => api.closings());

  const [counted, setCounted] = useState('');
  const [touched, setTouched] = useState(false);
  const [notes, setNotes] = useState('');
  const [closing, setClosing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<Closing | null>(null);
  const [detail, setDetail] = useState<ClosingDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const session = data?.session ?? null;
  const summary = data?.summary;
  const expected = summary?.expectedCents ?? 0;

  useEffect(() => {
    if (!touched && session) setCounted(centsToInput(expected));
  }, [expected, session, touched]);

  const countedCents = parseMoneyInput(counted);
  const difference = countedCents === null ? 0 : countedCents - expected;
  const tone = differenceTone(difference);
  const invalidCounted = counted.trim() !== '' && countedCents === null;

  const closeCash = async () => {
    if (countedCents === null) {
      push('Escribe cuánto dinero contaste.', 'error');
      return;
    }
    setClosing(true);
    try {
      const response = await api.closeCash(countedCents, notes.trim());
      setResult({ ...response.closing });
      setConfirmOpen(false);
      setNotes('');
      setTouched(false);
      reload();
      closings.reload();
      await refreshCash();
      push('Caja cerrada', 'success', `${tone.label} ${formatMoney(Math.abs(difference))}`);
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo cerrar la caja.', 'error');
    } finally {
      setClosing(false);
    }
  };

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const response = await api.closingDetail(id);
      setDetail(response);
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo cargar el cierre.', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  if (loading && !data) {
    return (
      <div>
        <PageHeader title="Cierre de caja" subtitle="Calculando el corte…" />
        <LoadingBlock />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Cierre de caja"
        subtitle="Al final del día cuenta el efectivo, compáralo con lo esperado y guarda el corte. Los cierres no se pueden editar."
        actions={
          session ? (
            <Badge tone="positive">
              <span className="size-1.5 rounded-full bg-positive" />
              Caja abierta
            </Badge>
          ) : (
            <Badge tone="neutral">Sin caja abierta</Badge>
          )
        }
      />

      {error && !data ? (
        <Card className="mb-3 border-negative/30 bg-negative-soft p-3 text-[12.5px] font-medium text-negative">
          {error}
        </Card>
      ) : null}

      {result ? (
        <Card className="mb-3 border-positive/25 bg-positive-soft/60 p-4">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-positive text-white">
              <CheckCircle2 className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-ink">Corte guardado correctamente</p>
              <p className="text-[11.5px] text-muted">
                Esperado {formatMoney(result.expectedCents)} · contado {formatMoney(result.countedCents)} ·{' '}
                <span className={cn('font-semibold', differenceTone(result.differenceCents).className)}>
                  {differenceTone(result.differenceCents).label}{' '}
                  {formatMoney(Math.abs(result.differenceCents))}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="text-[11.5px] font-semibold text-muted hover:text-ink"
            >
              Cerrar
            </button>
          </div>
        </Card>
      ) : null}

      {session && summary ? (
        <div className="grid gap-3 lg:grid-cols-[1.25fr_1fr]">
          <Card className="p-4 sm:p-5">
            <CardHeader
              title="Resumen del corte"
              description={`Caja abierta ${formatDateTime(session.openedAt)}`}
              action={<Receipt className="size-4 text-muted" />}
            />
            <div className="mt-3 divide-y divide-line/60">
              <div className="flex items-baseline justify-between gap-3 py-2">
                <span className="text-[12.5px] text-ink-soft">Dinero inicial</span>
                <span className="num text-[13px] font-medium text-ink">{formatMoney(summary.openingCents)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2">
                <span className="text-[12.5px] text-ink-soft">Ventas cobradas en efectivo</span>
                <span className="num text-[13px] font-medium text-positive">+{formatMoney(summary.salesCashCents)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2">
                <span className="text-[12.5px] text-ink-soft">Ingresos adicionales en efectivo</span>
                <span className="num text-[13px] font-medium text-positive">+{formatMoney(summary.incomeCents)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2">
                <span className="text-[12.5px] text-ink-soft">Gastos pagados en efectivo</span>
                <span className="num text-[13px] font-medium text-negative">−{formatMoney(summary.expenseCents)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2">
                <span className="text-[12.5px] text-ink-soft">Retiros de efectivo</span>
                <span className="num text-[13px] font-medium text-negative">−{formatMoney(summary.withdrawalCents)}</span>
              </div>
              {summary.refundCents + summary.voidCents > 0 ? (
                <div className="flex items-baseline justify-between gap-3 py-2">
                  <span className="text-[12.5px] text-ink-soft">Devoluciones y cancelaciones</span>
                  <span className="num text-[13px] font-medium text-negative">
                    −{formatMoney(summary.refundCents + summary.voidCents)}
                  </span>
                </div>
              ) : null}
              {summary.adjustmentCents !== 0 ? (
                <div className="flex items-baseline justify-between gap-3 py-2">
                  <span className="text-[12.5px] text-ink-soft">Ajustes</span>
                  <span
                    className={cn(
                      'num text-[13px] font-medium',
                      summary.adjustmentCents > 0 ? 'text-positive' : 'text-negative',
                    )}
                  >
                    {summary.adjustmentCents > 0 ? '+' : '−'}
                    {formatMoney(Math.abs(summary.adjustmentCents))}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-3 rounded-xl bg-ink px-4 py-3 text-white">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-white/60">
                Dinero esperado
              </span>
              <span className="num text-[22px] font-bold leading-none">{formatMoney(expected)}</span>
            </div>

            <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              {summary.nonCashSalesCents > 0
                ? `${formatMoney(summary.nonCashSalesCents)} se cobraron con transferencia, tarjeta u otro medio y no forman parte del efectivo.`
                : 'Sólo el efectivo forma parte de este corte.'}
            </p>
          </Card>

          <Card className="p-4 sm:p-5">
            <CardHeader title="Contar el dinero" description="Escribe el total que contaste físicamente." />
            <div className="mt-4 space-y-3">
              <Field
                label="Dinero contado"
                hint="Efectivo real en caja"
                error={invalidCounted ? 'Escribe un monto como 1450 o 1450.50.' : null}
              >
                <Input
                  value={counted}
                  onChange={(event) => {
                    setTouched(true);
                    setCounted(event.target.value);
                  }}
                  prefix="$"
                  inputMode="decimal"
                  placeholder={centsToInput(expected)}
                  invalid={invalidCounted}
                  className="h-12 text-base font-semibold"
                />
              </Field>

              <div
                className={cn(
                  'rounded-xl border px-3.5 py-3',
                  difference === 0
                    ? 'border-line bg-canvas'
                    : difference > 0
                      ? 'border-positive/25 bg-positive-soft/70'
                      : 'border-negative/25 bg-negative-soft/70',
                )}
              >
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Diferencia de caja
                </p>
                <p className={cn('num mt-1 text-2xl font-bold leading-none', tone.className)}>
                  {difference > 0 ? '+' : difference < 0 ? '−' : ''}
                  {formatMoney(Math.abs(difference))}
                </p>
                <p className="mt-1 text-[11.5px] text-muted">
                  {difference === 0
                    ? 'El efectivo coincide exactamente con lo esperado.'
                    : difference > 0
                      ? `Hay ${formatMoney(difference)} más de lo esperado. Revisa si falta registrar un gasto o retiro.`
                      : `Faltan ${formatMoney(Math.abs(difference))}. Revisa si algún cobro o movimiento quedó sin registrar.`}
                </p>
              </div>

              <Field label="Observaciones" optional>
                <TextArea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Ej. Se usaron $50 para comprar hielo"
                  rows={2}
                  maxLength={300}
                />
              </Field>

              <Button
                block
                size="lg"
                onClick={() => setConfirmOpen(true)}
                disabled={countedCents === null}
              >
                <ClipboardCheck className="size-4" />
                Cerrar caja y guardar corte
              </Button>
              <p className="text-center text-[10.5px] leading-relaxed text-muted">
                Después del cierre no se puede modificar. Para corregir algo, registra un movimiento en la nueva caja.
              </p>
            </div>
          </Card>
        </div>
      ) : (
        <Card className="p-6">
          <EmptyState
            icon={<Wallet className="size-5" />}
            title="No hay una caja abierta"
            description="Abre la caja para empezar la jornada. Cuando termines, vuelve aquí para hacer el corte y comparar el efectivo."
            action={
              <Link to="/caja">
                <Button>
                  <Plus className="size-4" />
                  Abrir caja
                </Button>
              </Link>
            }
          />
        </Card>
      )}

      <Card className="mt-3 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-ink">Historial de cierres</p>
            <p className="text-[11.5px] text-muted">Consulta los cortes anteriores con su detalle.</p>
          </div>
          <Badge tone="neutral">{closings.data?.items.length ?? 0} cortes</Badge>
        </div>

        {closings.loading && !closings.data ? (
          <LoadingBlock label="Cargando cierres…" />
        ) : (closings.data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="size-5" />}
            title="Sin cierres registrados"
            description="Tu primer corte aparecerá aquí."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-line bg-canvas/50 text-[10.5px] uppercase tracking-[0.06em] text-muted">
                  <th className="px-4 py-2.5 font-semibold">Fecha</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Inicial</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Esperado</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Contado</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Diferencia</th>
                  <th className="px-4 py-2.5 text-right font-semibold"></th>
                </tr>
              </thead>
              <tbody>
                {closings.data?.items.map((closing: Closing) => {
                  const closingTone = differenceTone(closing.differenceCents);
                  return (
                    <tr key={closing.id} className="table-row-hover border-b border-line/60 last:border-0">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-ink">
                          {formatDateMedium(closing.closedBusinessDate ?? closing.openedBusinessDate)}
                        </p>
                        <p className="text-[11px] text-muted">
                          {closing.closedAt ? formatDateTime(closing.closedAt) : ''}
                        </p>
                      </td>
                      <td className="num px-3 py-2.5 text-right text-ink-soft">{formatMoney(closing.openingCents)}</td>
                      <td className="num px-3 py-2.5 text-right text-ink-soft">{formatMoney(closing.expectedCents)}</td>
                      <td className="num px-3 py-2.5 text-right font-medium text-ink">{formatMoney(closing.countedCents)}</td>
                      <td className={cn('num px-3 py-2.5 text-right font-semibold', closingTone.className)}>
                        {closing.differenceCents > 0 ? '+' : closing.differenceCents < 0 ? '−' : ''}
                        {formatMoney(Math.abs(closing.differenceCents))}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void openDetail(closing.id)}
                          className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand hover:text-brand-dark"
                        >
                          Detalle <ArrowRight className="size-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirmar cierre de caja"
        description="Este corte quedará guardado y no podrá editarse."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={closing}>
              Revisar
            </Button>
            <Button onClick={() => void closeCash()} loading={closing}>
              Sí, cerrar caja
            </Button>
          </>
        }
      >
        <div className="space-y-1.5 rounded-xl bg-canvas p-3.5 text-[12.5px]">
          <div className="flex justify-between">
            <span className="text-muted">Dinero esperado</span>
            <span className="num font-semibold text-ink">{formatMoney(expected)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Dinero contado</span>
            <span className="num font-semibold text-ink">{countedCents === null ? '—' : formatMoney(countedCents)}</span>
          </div>
          <div className="flex justify-between border-t border-line pt-1.5">
            <span className="text-muted">Diferencia</span>
            <span className={cn('num font-bold', tone.className)}>
              {difference > 0 ? '+' : difference < 0 ? '−' : ''}
              {formatMoney(Math.abs(difference))}
            </span>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(detail) || detailLoading}
        onClose={() => {
          setDetail(null);
          setDetailLoading(false);
        }}
        title="Detalle del cierre"
        description={detail ? formatDateMedium(detail.closing.closedBusinessDate ?? detail.closing.openedBusinessDate) : 'Cargando…'}
        size="lg"
      >
        {detailLoading ? (
          <LoadingBlock label="Cargando detalle…" />
        ) : detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'Inicial', value: detail.closing.openingCents },
                { label: 'Esperado', value: detail.closing.expectedCents },
                { label: 'Contado', value: detail.closing.countedCents },
                { label: 'Diferencia', value: detail.closing.differenceCents },
              ].map((item) => (
                <div key={item.label} className="rounded-lg bg-canvas p-2.5">
                  <p className="text-[10px] text-muted">{item.label}</p>
                  <p className="num text-[13px] font-semibold text-ink">{formatMoney(item.value)}</p>
                </div>
              ))}
            </div>

            <div className="divide-y divide-line/60 rounded-xl border border-line px-3">
              <div className="flex justify-between py-1.5 text-[12.5px]">
                <span className="text-muted">Ventas en efectivo</span>
                <span className="num text-positive">+{formatMoney(detail.closing.summary.salesCashCents)}</span>
              </div>
              <div className="flex justify-between py-1.5 text-[12.5px]">
                <span className="text-muted">Ingresos adicionales</span>
                <span className="num text-positive">+{formatMoney(detail.closing.summary.incomeCents)}</span>
              </div>
              <div className="flex justify-between py-1.5 text-[12.5px]">
                <span className="text-muted">Gastos</span>
                <span className="num text-negative">−{formatMoney(detail.closing.summary.expenseCents)}</span>
              </div>
              <div className="flex justify-between py-1.5 text-[12.5px]">
                <span className="text-muted">Retiros</span>
                <span className="num text-negative">−{formatMoney(detail.closing.summary.withdrawalCents)}</span>
              </div>
            </div>

            {detail.closing.notes ? (
              <div className="rounded-lg bg-canvas p-3 text-[12px] text-ink-soft">
                <span className="font-semibold">Observaciones: </span>
                {detail.closing.notes}
              </div>
            ) : null}

            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Movimientos ({detail.movements.length})
              </p>
              <ul className="max-h-[260px] divide-y divide-line/60 overflow-y-auto rounded-xl border border-line px-3">
                {detail.movements.map((movement) => (
                  <li key={movement.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-medium text-ink">{movement.description}</p>
                      <p className="text-[10.5px] text-muted">
                        {movement.typeLabel} · {movement.methodLabel}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'num text-[12px] font-semibold',
                        movement.amountCents >= 0 ? 'text-positive' : 'text-negative',
                      )}
                    >
                      {movement.amountCents >= 0 ? '+' : '−'}
                      {formatMoney(Math.abs(movement.amountCents))}
                    </span>
                  </li>
                ))}
                {detail.movements.length === 0 ? (
                  <li className="py-4 text-center text-[12px] text-muted">Sin movimientos.</li>
                ) : null}
              </ul>
            </div>
          </div>
        ) : null}
      </Modal>

      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
        <Minus className="size-3" />
        Los cortes guardados no se editan: cualquier corrección se registra como movimiento de la caja siguiente.
      </p>
    </div>
  );
}
