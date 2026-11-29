import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Info, TrendingDown, TrendingUp } from 'lucide-react';
import { PageHeader } from '../components/Layout';
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  LoadingBlock,
  Button,
  cn,
} from '../components/ui';
import { DateRangeFilter, useDateRange } from '../components/DateRangeFilter';
import { RevenueProfitChart, RevenueProfitLegend } from '../components/charts';
import { api } from '../lib/api';
import { useApiData } from '../lib/useApiData';
import { deltaPct, formatMoney, formatNumber, formatPct } from '../lib/money';
import { rangeCaption } from '../lib/dates';
import type { ProductStat } from '../lib/types';

type SortKey = 'units' | 'revenueCents' | 'costCents' | 'profitCents' | 'marginPct';

const COLUMNS: { key: SortKey; label: string; align: 'left' | 'right' }[] = [
  { key: 'units', label: 'Unidades', align: 'right' },
  { key: 'revenueCents', label: 'Ingresos', align: 'right' },
  { key: 'costCents', label: 'Costos', align: 'right' },
  { key: 'profitCents', label: 'Ganancia', align: 'right' },
  { key: 'marginPct', label: 'Margen', align: 'right' },
];

export default function Estadisticas() {
  const { preset, range, setPreset, setCustom } = useDateRange('30d');
  const { data, loading, error, reload } = useApiData(`stats:${range.from}:${range.to}`, () =>
    api.analytics(range.from, range.to),
  );
  const [sortKey, setSortKey] = useState<SortKey>('revenueCents');
  const [ascending, setAscending] = useState(false);

  const products = data?.products ?? [];

  const sorted = useMemo(() => {
    const list = [...products];
    list.sort((a, b) => (ascending ? a[sortKey] - b[sortKey] : b[sortKey] - a[sortKey]));
    return list;
  }, [products, sortKey, ascending]);

  const insights = useMemo(() => {
    if (products.length === 0) return null;
    const byUnits = [...products].sort((a, b) => b.units - a.units)[0];
    const byRevenue = [...products].sort((a, b) => b.revenueCents - a.revenueCents)[0];
    const byProfit = [...products].sort((a, b) => b.profitCents - a.profitCents)[0];
    const withRevenue = products.filter((product) => product.revenueCents > 0);
    const byMargin = [...withRevenue].sort((a, b) => b.marginPct - a.marginPct)[0];
    const worstMargin = [...withRevenue].sort((a, b) => a.marginPct - b.marginPct)[0];
    return { byUnits, byRevenue, byProfit, byMargin, worstMargin };
  }, [products]);

  const totalRevenue = data?.kpis.revenueCents ?? 0;
  const maxRevenue = Math.max(...products.map((product) => product.revenueCents), 1);

  if (loading && !data) {
    return (
      <div>
        <PageHeader title="Estadísticas" subtitle="Analizando la rentabilidad del negocio…" />
        <LoadingBlock />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div>
        <PageHeader title="Estadísticas" subtitle="No se pudo cargar el análisis." />
        <Card className="p-6">
          <EmptyState
            title="No pudimos cargar las estadísticas"
            description={error}
            action={<Button onClick={reload}>Intentar de nuevo</Button>}
          />
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const { kpis, previous } = data;
  const comparison = [
    { label: 'Ingresos', current: kpis.revenueCents, prior: previous.revenueCents, money: true },
    { label: 'Ganancia bruta', current: kpis.profitCents, prior: previous.profitCents, money: true },
    { label: 'Ventas', current: kpis.tickets, prior: previous.tickets, money: false },
    { label: 'Ticket promedio', current: kpis.avgTicketCents, prior: previous.avgTicketCents, money: true },
    { label: 'Gastos', current: kpis.expensesCents, prior: previous.expensesCents, money: true },
  ];

  return (
    <div>
      <PageHeader
        title="Estadísticas y rentabilidad"
        subtitle="Descubre qué productos te dejan dinero y cuáles casi no. Todo es ganancia bruta: todavía no se descuentan gastos fijos."
        actions={<Badge tone="neutral">{rangeCaption(range)}</Badge>}
      />

      <DateRangeFilter preset={preset} range={range} onPreset={setPreset} onCustom={setCustom} className="mb-4" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3.5 sm:p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-muted">Ingresos</p>
          <p className="num mt-1 text-[22px] font-semibold leading-none text-ink">
            {formatMoney(kpis.revenueCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-muted">{formatNumber(kpis.tickets)} ventas</p>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-muted">Costos de producción</p>
          <p className="num mt-1 text-[22px] font-semibold leading-none text-ink">{formatMoney(kpis.costCents)}</p>
          <p className="mt-1.5 text-[11px] text-muted">Costo histórico de cada venta</p>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-muted">Ganancia bruta</p>
          <p className="num mt-1 text-[22px] font-semibold leading-none text-positive">
            {formatMoney(kpis.profitCents)}
          </p>
          <p className="mt-1.5 text-[11px] text-muted">Margen {formatPct(kpis.marginPct)}</p>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-muted">Ticket promedio</p>
          <p className="num mt-1 text-[22px] font-semibold leading-none text-ink">{formatMoney(kpis.avgTicketCents)}</p>
          <p className="mt-1.5 text-[11px] text-muted">{formatMoney(previous.avgTicketCents)} antes</p>
        </Card>
      </div>

      {products.length === 0 ? (
        <Card className="mt-3 p-6">
          <EmptyState
            icon={<Info className="size-5" />}
            title="Sin datos en este periodo"
            description="Cuando registres ventas podrás comparar productos por unidades, ingresos, costos y ganancia."
          />
        </Card>
      ) : (
        <>
          {insights ? (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  label: 'Más vendido',
                  product: insights.byUnits,
                  value: `${formatNumber(insights.byUnits.units)} unidades`,
                  icon: TrendingUp,
                  tone: 'text-ink',
                },
                {
                  label: 'Mayores ingresos',
                  product: insights.byRevenue,
                  value: formatMoney(insights.byRevenue.revenueCents),
                  icon: ArrowUpRight,
                  tone: 'text-ink',
                },
                {
                  label: 'Mayor ganancia total',
                  product: insights.byProfit,
                  value: formatMoney(insights.byProfit.profitCents),
                  icon: TrendingUp,
                  tone: 'text-positive',
                },
                {
                  label: 'Mejor margen',
                  product: insights.byMargin,
                  value: formatPct(insights.byMargin.marginPct),
                  icon: ArrowUpRight,
                  tone: 'text-positive',
                },
                {
                  label: 'Menor rentabilidad',
                  product: insights.worstMargin,
                  value: formatPct(insights.worstMargin.marginPct),
                  icon: TrendingDown,
                  tone: 'text-negative',
                },
              ].map((item) => (
                <Card key={item.label} className="flex items-start gap-3 p-3.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-canvas text-ink-soft">
                    <item.icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-muted">{item.label}</p>
                    <p className="truncate text-[13px] font-semibold text-ink">{item.product.name}</p>
                    <p className={cn('num text-[12px] font-medium', item.tone)}>{item.value}</p>
                  </div>
                </Card>
              ))}
            </div>
          ) : null}

          <div className="mt-3 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
            <Card className="p-4 sm:p-5">
              <CardHeader
                title="Evolución de ingresos y ganancia"
                description="Cada punto es un día del periodo."
                action={<RevenueProfitLegend />}
              />
              <div className="mt-4">
                <RevenueProfitChart series={data.series} />
              </div>
            </Card>

            <Card className="p-4 sm:p-5">
              <CardHeader
                title="Comparación de periodos"
                description={`${rangeCaption(data.range)} frente a ${rangeCaption(data.previousRange)}.`}
              />
              <div className="mt-3 space-y-2">
                {comparison.map((row) => {
                  const delta = deltaPct(row.current, row.prior);
                  return (
                    <div key={row.label} className="flex items-center justify-between gap-2 rounded-lg px-1 py-1">
                      <span className="text-[12px] text-ink-soft">{row.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="num text-[12px] font-semibold text-ink">
                          {row.money ? formatMoney(row.current) : formatNumber(row.current)}
                        </span>
                        {delta === null ? (
                          <Badge tone="neutral">nuevo</Badge>
                        ) : (
                          <span
                            className={cn(
                              'num flex w-[58px] items-center justify-end gap-0.5 text-[11px] font-semibold',
                              delta > 0 ? 'text-positive' : delta < 0 ? 'text-negative' : 'text-muted',
                            )}
                          >
                            {delta > 0 ? (
                              <ArrowUp className="size-3" />
                            ) : delta < 0 ? (
                              <ArrowDown className="size-3" />
                            ) : null}
                            {Math.abs(delta).toFixed(1)}%
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 border-t border-line pt-2 text-[10.5px] leading-relaxed text-muted">
                El periodo anterior tiene la misma duración. Los gastos no se restan de la ganancia bruta.
              </p>
            </Card>
          </div>

          <Card className="mt-3 overflow-hidden">
            <div className="border-b border-line px-4 py-3">
              <p className="text-[13px] font-semibold text-ink">Rentabilidad por producto</p>
              <p className="text-[11.5px] text-muted">
                Ingresos y costos calculados con el precio y costo del momento de cada venta.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line bg-canvas/50 text-[10.5px] uppercase tracking-[0.06em] text-muted">
                    <th className="px-4 py-2.5 font-semibold">Producto</th>
                    {COLUMNS.map((column) => (
                      <th key={column.key} className="px-3 py-2.5 text-right font-semibold">
                        <button
                          type="button"
                          onClick={() => {
                            if (sortKey === column.key) setAscending((value) => !value);
                            else {
                              setSortKey(column.key);
                              setAscending(false);
                            }
                          }}
                          className={cn(
                            'inline-flex items-center gap-1 transition hover:text-ink',
                            sortKey === column.key && 'text-ink',
                          )}
                        >
                          {column.label}
                          {sortKey === column.key ? (
                            ascending ? (
                              <ArrowUp className="size-3" />
                            ) : (
                              <ArrowDown className="size-3" />
                            )
                          ) : null}
                        </button>
                      </th>
                    ))}
                    <th className="px-4 py-2.5 text-right font-semibold">Participación</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((product: ProductStat, index) => (
                    <tr key={`${product.productId ?? product.name}-${index}`} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-ink">{product.name}</p>
                        <p className="text-[10.5px] text-muted">{product.category}</p>
                      </td>
                      <td className="num px-3 py-2.5 text-right text-ink-soft">{formatNumber(product.units)}</td>
                      <td className="num px-3 py-2.5 text-right text-ink-soft">{formatMoney(product.revenueCents)}</td>
                      <td className="num px-3 py-2.5 text-right text-muted">{formatMoney(product.costCents)}</td>
                      <td
                        className={cn(
                          'num px-3 py-2.5 text-right font-semibold',
                          product.profitCents >= 0 ? 'text-positive' : 'text-negative',
                        )}
                      >
                        {formatMoney(product.profitCents)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span
                          className={cn(
                            'num rounded-md px-1.5 py-0.5 text-[11.5px] font-medium',
                            product.marginPct >= 40
                              ? 'bg-positive-soft text-positive'
                              : product.marginPct >= 15
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-negative-soft text-negative',
                          )}
                        >
                          {formatPct(product.marginPct)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="ml-auto flex w-[110px] items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas">
                            <div
                              className="h-full rounded-full bg-ink/70"
                              style={{
                                width: `${Math.max(2, (product.revenueCents / maxRevenue) * 100)}%`,
                              }}
                            />
                          </div>
                          <span className="num w-8 text-right text-[10.5px] text-muted">
                            {totalRevenue > 0 ? Math.round((product.revenueCents / totalRevenue) * 100) : 0}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            La ganancia mostrada es bruta: ingresos menos el costo de producción de lo vendido. Los gastos del
            negocio se registran aparte en Caja y no se restan aquí.
          </p>
        </>
      )}
    </div>
  );
}
