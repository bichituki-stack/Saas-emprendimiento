import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Ban,
  Banknote,
  ClipboardCheck,
  CreditCard,
  Lock,
  Plus,
  Receipt,
  ShoppingBag,
  SlidersHorizontal,
  Undo2,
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
  Segmented,
  Select,
  TextArea,
  cn,
  useToast,
} from '../components/ui';
import { api } from '../lib/api';
import { useApiData } from '../lib/useApiData';
import { formatMoney, parseMoneyInput } from '../lib/money';
import { formatDateTime, formatDateMedium, formatTime } from '../lib/dates';
import { useApp } from '../lib/store';
import { PAYMENT_METHODS } from '../lib/types';
import type { CashMovement, CashMovementType, Closing, PaymentMethod } from '../lib/types';

type ManualType = 'income' | 'expense' | 'withdrawal' | 'adjustment';

const MANUAL_TYPES: { id: ManualType; label: string; hint: string }[] = [
  { id: 'income', label: 'Ingreso', hint: 'Dinero extra que entra' },
  { id: 'expense', label: 'Gasto', hint: 'Compra o pago' },
  { id: 'withdrawal', label: 'Retiro', hint: 'Sacas efectivo' },
  { id: 'adjustment', label: 'Ajuste', hint: 'Corrección justificada' },
];

function movementVisual(type: CashMovementType): { icon: typeof Banknote; tone: string } {
  switch (type) {
    case 'sale':
      return { icon: Receipt, tone: 'bg-positive-soft text-positive' };
    case 'income':
      return { icon: ArrowDownLeft, tone: 'bg-positive-soft text-positive' };
    case 'expense':
      return { icon: ShoppingBag, tone: 'bg-negative-soft text-negative' };
    case 'withdrawal':
      return { icon: ArrowUpRight, tone: 'bg-negative-soft text-negative' };
    case 'refund':
      return { icon: Undo2, tone: 'bg-negative-soft text-negative' };
    case 'void':
      return { icon: Ban, tone: 'bg-negative-soft text-negative' };
    default:
      return { icon: SlidersHorizontal, tone: 'bg-brand-soft text-brand' };
  }
}

function MoneyRow({
  label,
  value,
  sign,
  muted,
  strong,
}: {
  label: string;
  value: number;
  sign?: 'plus' | 'minus';
  muted?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <span className={cn('text-[12.5px]', muted ? 'text-muted' : 'text-ink-soft')}>{label}</span>
      <span
        className={cn(
          'num text-[13px]',
          strong ? 'font-semibold text-ink' : 'font-medium text-ink-soft',
          sign === 'plus' && 'text-positive',
          sign === 'minus' && 'text-negative',
        )}
      >
        {sign === 'plus' ? '+' : sign === 'minus' ? '−' : ''}
        {formatMoney(Math.abs(value))}
      </span>
    </div>
  );
}

function MovementItem({ movement }: { movement: CashMovement }) {
  const visual = movementVisual(movement.type);
  const Icon = visual.icon;
  const positive = movement.amountCents >= 0;

  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', visual.tone)}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px] font-medium text-ink">{movement.description}</p>
        <p className="text-[11px] text-muted">
          {formatTime(movement.createdAt)} · {movement.typeLabel} · {movement.methodLabel}
        </p>
      </div>
      <span
        className={cn(
          'num shrink-0 text-[12.5px] font-semibold',
          positive ? 'text-positive' : 'text-negative',
        )}
      >
        {positive ? '+' : '−'}
        {formatMoney(Math.abs(movement.amountCents))}
      </span>
    </li>
  );
}

export default function Caja() {
  const { refreshCash } = useApp();
  const { push } = useToast();
  const { data, loading, error, reload } = useApiData('cash-state', () => api.cash());
  const closings = useApiData('cash-closings', () => api.closings());

  const [openingAmount, setOpeningAmount] = useState('300.00');
  const [openingNotes, setOpeningNotes] = useState('');
  const [openingBusy, setOpeningBusy] = useState(false);

  const [movementType, setMovementType] = useState<ManualType>('expense');
  const [movementAmount, setMovementAmount] = useState('');
  const [movementReason, setMovementReason] = useState('');
  const [movementMethod, setMovementMethod] = useState<PaymentMethod>('cash');
  const [movementDirection, setMovementDirection] = useState<'in' | 'out'>('out');
  const [movementBusy, setMovementBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const session = data?.session ?? null;
  const summary = data?.summary;

  const openCash = async () => {
    const amount = parseMoneyInput(openingAmount);
    if (amount === null) {
      push('Escribe un monto inicial válido.', 'error');
      return;
    }
    setOpeningBusy(true);
    try {
      await api.openCash(amount, openingNotes.trim());
      push('Caja abierta', 'success', `Fondo inicial ${formatMoney(amount)}`);
      setOpeningNotes('');
      reload();
      await refreshCash();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo abrir la caja.', 'error');
    } finally {
      setOpeningBusy(false);
    }
  };

  const addMovement = async () => {
    const amount = parseMoneyInput(movementAmount);
    if (amount === null || amount <= 0) {
      push('Escribe un monto mayor a cero.', 'error');
      return;
    }
    if (movementReason.trim().length < 3) {
      push('Escribe el motivo del movimiento.', 'error');
      return;
    }
    setMovementBusy(true);
    try {
      await api.addMovement({
        type: movementType,
        method: movementMethod,
        amountCents: amount,
        description: movementReason.trim(),
        direction: movementType === 'adjustment' ? movementDirection : undefined,
      });
      push('Movimiento registrado', 'success', `${MANUAL_TYPES.find((t) => t.id === movementType)?.label} · ${formatMoney(amount)}`);
      setMovementAmount('');
      setMovementReason('');
      setShowForm(false);
      reload();
      await refreshCash();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo registrar el movimiento.', 'error');
    } finally {
      setMovementBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div>
        <PageHeader title="Caja" subtitle="Cargando el estado de tu caja…" />
        <LoadingBlock />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Control de caja"
        subtitle="Aquí ves cuánto efectivo debería haber y registras lo que entra o sale, con su motivo."
        actions={
          session ? (
            <Link to="/cierre">
              <Button variant="dark">
                <ClipboardCheck className="size-4" />
                Cerrar caja
              </Button>
            </Link>
          ) : null
        }
      />

      {error && !data ? (
        <Card className="mb-3 border-negative/30 bg-negative-soft p-3 text-[12.5px] font-medium text-negative">
          {error}
        </Card>
      ) : null}

      {!session ? (
        <div className="grid gap-3 lg:grid-cols-[1.1fr_1fr]">
          <Card className="p-4 sm:p-5">
            <CardHeader
              title="Abrir caja"
              description="Indica con cuánto efectivo empiezas la jornada. Puedes cambiarlo después con un ajuste."
            />
            <div className="mt-4 space-y-3">
              <Field label="Dinero inicial en caja" hint="Fondo para cambios">
                <Input
                  value={openingAmount}
                  onChange={(event) => setOpeningAmount(event.target.value)}
                  inputMode="decimal"
                  prefix="$"
                  placeholder="300.00"
                  autoFocus
                />
              </Field>
              <Field label="Nota de apertura" optional>
                <TextArea
                  value={openingNotes}
                  onChange={(event) => setOpeningNotes(event.target.value)}
                  placeholder="Ej. Fondo de cambio del día"
                  rows={2}
                  maxLength={200}
                />
              </Field>
              <Button block size="lg" onClick={() => void openCash()} loading={openingBusy}>
                <Lock className="size-4" />
                Abrir caja
              </Button>
            </div>

            {data?.lastClosing ? (
              <div className="mt-4 rounded-xl border border-line bg-canvas/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Último cierre
                </p>
                <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[12.5px] text-ink-soft">
                    {data.lastClosing.closedAt ? formatDateTime(data.lastClosing.closedAt) : ''}
                  </p>
                  <p
                    className={cn(
                      'num text-[13px] font-semibold',
                      data.lastClosing.differenceCents === 0
                        ? 'text-ink-soft'
                        : data.lastClosing.differenceCents > 0
                          ? 'text-positive'
                          : 'text-negative',
                    )}
                  >
                    {data.lastClosing.differenceCents === 0
                      ? 'Cuadrada'
                      : data.lastClosing.differenceCents > 0
                        ? `Sobrante ${formatMoney(data.lastClosing.differenceCents)}`
                        : `Faltante ${formatMoney(Math.abs(data.lastClosing.differenceCents))}`}
                  </p>
                </div>
              </div>
            ) : null}
          </Card>

          <Card className="p-4 sm:p-5">
            <CardHeader title="Cómo funciona" description="Tres reglas simples para que las cuentas siempre cuadren." />
            <ul className="mt-4 space-y-3.5">
              {[
                {
                  icon: Banknote,
                  title: 'Solo el efectivo mueve la caja',
                  text: 'Las ventas con transferencia o tarjeta se registran, pero no suman al dinero físico.',
                },
                {
                  icon: Receipt,
                  title: 'Cada venta se guarda sola',
                  text: 'Al cobrar en efectivo, el importe entra automáticamente a la caja abierta.',
                },
                {
                  icon: ClipboardCheck,
                  title: 'Un cierre por jornada',
                  text: 'Al cerrar comparas lo que contaste con lo esperado y queda un historial que no se puede editar.',
                },
              ].map((item) => (
                <li key={item.title} className="flex gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-canvas text-ink-soft">
                    <item.icon className="size-4" />
                  </span>
                  <div>
                    <p className="text-[12.5px] font-semibold text-ink">{item.title}</p>
                    <p className="text-[11.5px] leading-relaxed text-muted">{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ) : null}

      {session && summary ? (
        <>
          <div className="grid gap-3 lg:grid-cols-[1.35fr_1fr]">
            <Card className="border-ink bg-ink p-4 text-white sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-white/50">
                    Saldo esperado en caja
                  </p>
                  <p className="num mt-1.5 text-[32px] font-bold leading-none tracking-[-0.02em] text-white">
                    {formatMoney(summary.expectedCents)}
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-white/45">
                    Abierta {formatDateTime(session.openedAt)} · fondo {formatMoney(summary.openingCents)}
                  </p>
                </div>
                <span className="flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2 py-1 text-[10.5px] font-semibold text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-400" />
                  Abierta
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { label: 'Ventas en efectivo', value: summary.salesCashCents, tone: 'positive' },
                  { label: 'Ingresos', value: summary.incomeCents, tone: 'positive' },
                  { label: 'Gastos', value: -summary.expenseCents, tone: 'negative' },
                  { label: 'Retiros', value: -summary.withdrawalCents, tone: 'negative' },
                  { label: 'Devoluciones', value: -(summary.refundCents + summary.voidCents), tone: 'negative' },
                  { label: 'Ajustes', value: summary.adjustmentCents, tone: 'neutral' },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg bg-white/[0.06] px-2.5 py-2">
                    <p className="text-[10px] text-white/45">{item.label}</p>
                    <p
                      className={cn(
                        'num text-[13px] font-semibold',
                        item.value === 0
                          ? 'text-white/70'
                          : item.value > 0
                            ? 'text-emerald-300'
                            : 'text-rose-300',
                      )}
                    >
                      {formatMoney(item.value)}
                    </p>
                  </div>
                ))}
              </div>

              {summary.nonCashSalesCents > 0 ? (
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-white/40">
                  <CreditCard className="size-3.5" />
                  {formatMoney(summary.nonCashSalesCents)} cobrados con transferencia, tarjeta u otro medio: no están en el efectivo.
                </p>
              ) : null}
            </Card>

            <Card className="p-4 sm:p-5">
              <CardHeader
                title="Registrar movimiento"
                description="Gastos, ingresos extra, retiros o ajustes con su motivo."
              />
              {!showForm ? (
                <Button block className="mt-4" onClick={() => setShowForm(true)}>
                  <Plus className="size-4" />
                  Nuevo movimiento
                </Button>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-1.5">
                    {MANUAL_TYPES.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setMovementType(option.id)}
                        className={cn(
                          'rounded-lg border px-2.5 py-2 text-left transition',
                          movementType === option.id
                            ? 'border-ink bg-ink text-white'
                            : 'border-line bg-white text-ink-soft hover:border-line-strong',
                        )}
                      >
                        <span className="block text-[12px] font-semibold">{option.label}</span>
                        <span
                          className={cn(
                            'block text-[10px] leading-tight',
                            movementType === option.id ? 'text-white/55' : 'text-muted',
                          )}
                        >
                          {option.hint}
                        </span>
                      </button>
                    ))}
                  </div>

                  <Field label="Monto">
                    <Input
                      value={movementAmount}
                      onChange={(event) => setMovementAmount(event.target.value)}
                      prefix="$"
                      inputMode="decimal"
                      placeholder="0.00"
                    />
                  </Field>

                  {movementType === 'adjustment' ? (
                    <Field label="Dirección del ajuste">
                      <Segmented
                        options={[
                          { id: 'in', label: 'Suma a la caja' },
                          { id: 'out', label: 'Resta de la caja' },
                        ]}
                        value={movementDirection}
                        onChange={(next) => setMovementDirection(next)}
                        className="w-full"
                      />
                    </Field>
                  ) : null}

                  <Field label="Método" hint={movementMethod === 'cash' ? 'Afecta el efectivo' : 'No afecta el efectivo'}>
                    <Select
                      value={movementMethod}
                      onChange={(event) => setMovementMethod(event.target.value as PaymentMethod)}
                    >
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method.id} value={method.id}>
                          {method.label}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <Field label="Motivo">
                    <Input
                      value={movementReason}
                      onChange={(event) => setMovementReason(event.target.value)}
                      placeholder="Ej. Compra de pan y verduras"
                      maxLength={160}
                    />
                  </Field>

                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => setShowForm(false)} className="flex-1">
                      Cancelar
                    </Button>
                    <Button onClick={() => void addMovement()} loading={movementBusy} className="flex-1">
                      Registrar
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          </div>

          <Card className="mt-3 overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">Movimientos de esta caja</p>
                <p className="text-[11.5px] text-muted">
                  {data.movements.length} registros · {data.sessionSales.count} ventas por {formatMoney(data.sessionSales.netCents)}
                </p>
              </div>
              <Badge tone="neutral">
                <Wallet className="size-3" /> {formatMoney(summary.expectedCents)}
              </Badge>
            </div>
            {data.movements.length === 0 ? (
              <EmptyState
                icon={<Receipt className="size-5" />}
                title="Sin movimientos todavía"
                description="Las ventas en efectivo y los movimientos que registres aparecerán aquí."
              />
            ) : (
              <ul className="divide-y divide-line/70 px-4">
                {data.movements.map((movement) => (
                  <MovementItem key={movement.id} movement={movement} />
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : null}

      {!session && data && data.unattached.items.length > 0 ? (
        <Card className="mt-3 border-amber-200 bg-amber-50/60 p-4">
          <div className="flex items-start gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-200/70 text-amber-800">
              <SlidersHorizontal className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-amber-900">
                Movimientos de hoy sin caja abierta
              </p>
              <p className="text-[11.5px] leading-relaxed text-amber-800/80">
                Registraste {data.unattached.items.length} movimiento(s) sin una caja abierta. No se incluirán en
                ningún corte hasta que los registres dentro de una caja.
              </p>
              <p className="num mt-1 text-[12px] font-semibold text-amber-900">
                Efecto en efectivo: {formatMoney(data.unattached.cashNetCents)}
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      <Card className="mt-3 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-ink">Cierres anteriores</p>
            <p className="text-[11.5px] text-muted">Historial de cortes, sólo lectura.</p>
          </div>
          <Link to="/cierre" className="flex items-center gap-1 text-[12px] font-semibold text-brand">
            Ver todos <ArrowRight className="size-3.5" />
          </Link>
        </div>
        {closings.loading && !closings.data ? (
          <LoadingBlock label="Cargando cierres…" />
        ) : (closings.data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="size-5" />}
            title="Aún no hay cierres"
            description="Cuando cierres tu primera caja aparecerá aquí con su diferencia."
          />
        ) : (
          <ul className="divide-y divide-line/70">
            {closings.data?.items.slice(0, 4).map((closing: Closing) => (
              <li key={closing.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="text-[12.5px] font-medium text-ink">
                    {formatDateMedium(closing.closedBusinessDate ?? closing.openedBusinessDate)}
                  </p>
                  <p className="text-[11px] text-muted">
                    Esperado {formatMoney(closing.expectedCents)} · contado {formatMoney(closing.countedCents)}
                  </p>
                </div>
                <Badge
                  tone={
                    closing.differenceCents === 0
                      ? 'positive'
                      : closing.differenceCents > 0
                        ? 'brand'
                        : 'negative'
                  }
                >
                  {closing.differenceCents === 0
                    ? 'Cuadrada'
                    : `${closing.differenceCents > 0 ? 'Sobrante' : 'Faltante'} ${formatMoney(
                        Math.abs(closing.differenceCents),
                      )}`}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
