import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Banknote,
  HandCoins,
  Package,
  Plus,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { PageHeader } from '../components/Layout';
import { Button, Card, CardHeader, EmptyState, LoadingBlock, StatCard } from '../components/ui';
import { DateRangeFilter, useDateRange } from '../components/DateRangeFilter';
import {
  HorizontalProfitBars,
  ProductDonut,
  RevenueProfitChart,
  RevenueProfitLegend,
  WeekdayBars,
} from '../components/charts';
import { api } from '../lib/api';
import { useApiData } from '../lib/useApiData';
import { deltaPct, formatMoney, formatMoneyCompact, formatNumber, formatPct } from '../lib/money';
import { formatDateLong, greeting, rangeCaption, todayISO } from '../lib/dates';
import { useApp } from '../lib/store';
export default function Dashboard() {
  const { businessName } = useApp();
  const { preset, range, setPreset, setCustom } = useDateRange('today');
  const { data, loading, error, reload } = useApiData(`dashboard:${range.from}:${range.to}`, () =>
    api.analytics(range.from, range.to),
  );

  if (loading && !data) {
    return (
      <div>
        <PageHeader title="Resumen del negocio" subtitle="Cargando los números de tu negocio…" />
        <LoadingBlock />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div>
        <PageHeader title="Resumen del negocio" subtitle="No se pudo cargar la información." />
        <Card className="p-6">
          <EmptyState
            title="No pudimos cargar el panel"
            description={error}
            action={<Button onClick={reload}>Intentar de nuevo</Button>}
          />
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const { kpis, previous, series, weekdays, products, cash } = data;
  const isSingleDay = range.from === range.to;
  const compareLabel = isSingleDay ? 'vs. día anterior' : 'vs. periodo anterior';

  const topByUnits = [...products].sort((a, b) => b.units - a.units).slice(0, 5);
  const topByProfit = [...products].sort((a, b) => b.profitCents - a.profitCents).slice(0, 4);
  const hasSales = kpis.tickets > 0;

  return (
    <div>
      <PageHeader
        eyebrow={
          <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
            {greeting()} · {formatDateLong(todayISO())}
          </span>
        }
        title={businessName}
        subtitle={`Esto es lo que pasó ${rangeCaption(range).toLowerCase() === 'hoy' ? 'hoy' : `en ${rangeCaption(range).toLowerCase()}`}. Ingresos, ganancia bruta y efectivo, sin cuentas complicadas.`}
        actions={
          <>
            <Link to="/vender">
              <Button>
                <Plus className="size-4" />
                Nueva venta
              </Button>
            </Link>
          </>
        }
      />

      <DateRangeFilter
        preset={preset}
        range={range}
        onPreset={setPreset}
        onCustom={setCustom}
        className="mb-4"
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard
          label="Ingresos"
          value={formatMoney(kpis.revenueCents)}
          delta={deltaPct(kpis.revenueCents, previous.revenueCents)}
          deltaLabel={compareLabel}
          icon={<Banknote className="size-4" />}
          emphasis
        />
        <StatCard
          label="Ganancia bruta"
          value={formatMoney(kpis.profitCents)}
          delta={deltaPct(kpis.profitCents, previous.profitCents)}
          deltaLabel={compareLabel}
          icon={<TrendingUp className="size-4" />}
          tone="positive"
          hint={`Margen ${formatPct(kpis.marginPct)}`}
        />
        <StatCard
          label="Ventas realizadas"
          value={formatNumber(kpis.tickets)}
          delta={deltaPct(kpis.tickets, previous.tickets)}
          deltaLabel={compareLabel}
          icon={<Receipt className="size-4" />}
        />
        <StatCard
          label="Ticket promedio"
          value={formatMoney(kpis.avgTicketCents)}
          delta={deltaPct(kpis.avgTicketCents, previous.avgTicketCents)}
          deltaLabel={compareLabel}
          icon={<HandCoins className="size-4" />}
        />
        <StatCard
          label="Gastos registrados"
          value={formatMoney(kpis.expensesCents)}
          delta={deltaPct(kpis.expensesCents, previous.expensesCents)}
          deltaLabel={compareLabel}
          icon={<ShoppingBag className="size-4" />}
          tone="negative"
        />
        <StatCard
          label="Efectivo en caja"
          value={cash.open ? formatMoney(cash.expectedCents) : '—'}
          icon={<Wallet className="size-4" />}
          tone="brand"
          hint={cash.open ? 'Saldo esperado ahora' : 'No hay caja abierta'}
        />
      </div>

      {!cash.open ? (
        <Link
          to="/caja"
          className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 transition hover:bg-amber-100"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg bg-amber-200/60 text-amber-800">
              <Wallet className="size-4" />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-amber-900">Tu caja está cerrada</p>
              <p className="text-[12px] text-amber-800/80">
                Ábrela para llevar el control del efectivo de la jornada.
              </p>
            </div>
          </div>
          <span className="flex items-center gap-1 text-[12px] font-semibold text-amber-900">
            Abrir caja <ArrowRight className="size-3.5" />
          </span>
        </Link>
      ) : null}

      {!hasSales ? (
        <Card className="mt-4 p-6">
          <EmptyState
            icon={<ShoppingBag className="size-5" />}
            title="Todavía no hay ventas en este periodo"
            description="Registra tu primera venta desde la calculadora. Cada venta guarda el precio y el costo del momento, así tus estadísticas nunca cambian aunque actualices precios."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Link to="/vender">
                  <Button>
                    <Plus className="size-4" />
                    Registrar venta
                  </Button>
                </Link>
                <Link to="/productos">
                  <Button variant="secondary">
                    <Package className="size-4" />
                    Ver productos
                  </Button>
                </Link>
              </div>
            }
          />
        </Card>
      ) : (
        <>
          <div className="mt-3 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
            <Card className="p-4 sm:p-5">
              <CardHeader
                title="Evolución de ventas y ganancias"
                description="Ingresos cobrados frente a la ganancia bruta del periodo."
                action={<RevenueProfitLegend />}
              />
              <div className="mt-4">
                <RevenueProfitChart series={series} />
              </div>
            </Card>

            <Card className="p-4 sm:p-5">
              <CardHeader
                title="Distribución de ventas"
                description="Qué productos generan tus ingresos."
              />
              <div className="mt-4">
                <ProductDonut products={products} />
              </div>
            </Card>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Card className="p-4 sm:p-5">
              <CardHeader
                title="Ventas por día"
                description="Los días de la semana con más movimiento."
              />
              <div className="mt-3">
                <WeekdayBars weekdays={weekdays} />
              </div>
            </Card>

            <Card className="p-4 sm:p-5">
              <CardHeader
                title="Productos que más venden"
                description="Por unidades vendidas en el periodo."
                action={
                  <Link
                    to="/estadisticas"
                    className="flex items-center gap-1 text-[12px] font-semibold text-brand hover:text-brand-dark"
                  >
                    Ver todo <ArrowRight className="size-3.5" />
                  </Link>
                }
              />
              <div className="mt-4 space-y-3">
                {topByUnits.map((product, index) => (
                  <div key={`${product.productId ?? product.name}-${index}`} className="flex items-center gap-3">
                    <span className="num flex size-7 shrink-0 items-center justify-center rounded-lg bg-canvas text-[11px] font-semibold text-muted">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink">{product.name}</p>
                      <p className="text-[11px] text-muted">
                        {formatNumber(product.units)} unidades · {formatMoneyCompact(product.revenueCents)}
                      </p>
                    </div>
                    <span className="num shrink-0 text-[12px] font-semibold text-positive">
                      +{formatMoneyCompact(product.profitCents)}
                    </span>
                  </div>
                ))}
                {topByUnits.length === 0 ? (
                  <p className="text-[12.5px] text-muted">Sin datos para mostrar.</p>
                ) : null}
              </div>
            </Card>
          </div>

          {topByProfit.length > 0 ? (
            <Card className="mt-3 p-4 sm:p-5">
              <CardHeader
                title="Productos que más ganancia dejan"
                description="Ganancia bruta acumulada por producto."
              />
              <div className="mt-4">
                <HorizontalProfitBars products={topByProfit} />
              </div>
            </Card>
          ) : null}
        </>
      )}

    </div>
  );
}
