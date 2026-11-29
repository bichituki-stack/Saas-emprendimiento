import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Analytics, ProductStat } from '../lib/types';
import { formatMoney, formatMoneyCompact, formatNumber } from '../lib/money';
import { formatDateShort, weekdayLabel, WEEKDAY_ORDER } from '../lib/dates';

const AXIS_COLOR = '#8a9099';
const GRID_COLOR = '#ece9e2';
const BRAND = '#d9480f';
const POSITIVE = '#157f3d';

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #e7e3db',
  boxShadow: '0 8px 24px rgba(23,26,30,0.08)',
  fontSize: 12,
  padding: '8px 10px',
};

const axisProps = {
  stroke: AXIS_COLOR,
  tick: { fill: AXIS_COLOR, fontSize: 11 },
  tickLine: false,
  axisLine: false,
};

export function RevenueProfitChart({ series }: { series: Analytics['series'] }) {
  const data = series.map((point) => ({
    ...point,
    label: formatDateShort(point.date),
  }));

  return (
    <div className="h-[268px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 6, bottom: 0, left: -14 }}>
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={BRAND} stopOpacity={0.22} />
              <stop offset="100%" stopColor={BRAND} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_COLOR} vertical={false} />
          <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={24} />
          <YAxis {...axisProps} tickFormatter={(value) => formatMoneyCompact(Number(value))} width={62} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={{ fontWeight: 600, marginBottom: 2 }}
            formatter={(value, name) => [formatMoney(Number(value)), name === 'revenueCents' ? 'Ingresos' : 'Ganancia bruta']}
          />
          <Area
            type="monotone"
            dataKey="revenueCents"
            stroke={BRAND}
            strokeWidth={2.2}
            fill="url(#revenueFill)"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
          />
          <Line
            type="monotone"
            dataKey="profitCents"
            stroke={POSITIVE}
            strokeWidth={2}
            strokeDasharray="4 3"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RevenueProfitLegend() {
  return (
    <div className="flex items-center gap-4 text-[11px] font-medium text-muted">
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-4 rounded-full" style={{ background: BRAND }} />
        Ingresos
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-4 rounded-full border-t-2 border-dashed" style={{ borderColor: POSITIVE }} />
        Ganancia bruta
      </span>
    </div>
  );
}

export function WeekdayBars({ weekdays }: { weekdays: Analytics['weekdays'] }) {
  const data = WEEKDAY_ORDER.map((weekday) => {
    const bucket = weekdays.find((item) => item.weekday === weekday);
    return {
      label: weekdayLabel(weekday),
      fullLabel: weekdayLabel(weekday, true),
      revenueCents: bucket?.revenueCents ?? 0,
      profitCents: bucket?.profitCents ?? 0,
      tickets: bucket?.tickets ?? 0,
    };
  });
  const max = Math.max(...data.map((d) => d.revenueCents), 0);

  return (
    <div className="h-[210px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -18 }}>
          <CartesianGrid stroke={GRID_COLOR} vertical={false} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} tickFormatter={(value) => formatMoneyCompact(Number(value))} width={58} />
          <Tooltip
            cursor={{ fill: 'rgba(23,26,30,0.04)' }}
            contentStyle={tooltipStyle}
            labelFormatter={(_, payload) => {
              const row = payload?.[0]?.payload as { fullLabel?: string } | undefined;
              return row?.fullLabel ? row.fullLabel.charAt(0).toUpperCase() + row.fullLabel.slice(1) : '';
            }}
            formatter={(value, name, item) => {
              if (name === 'revenueCents') {
                const row = item?.payload as { tickets?: number } | undefined;
                return [`${formatMoney(Number(value))} · ${formatNumber(row?.tickets ?? 0)} ventas`, 'Ingresos'];
              }
              return [formatMoney(Number(value)), 'Ganancia'];
            }}
          />
          <Bar dataKey="revenueCents" radius={[6, 6, 2, 2]} maxBarSize={38}>
            {data.map((entry) => (
              <Cell
                key={entry.label}
                fill={entry.revenueCents === max && max > 0 ? BRAND : '#f0c4ae'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const DONUT_COLORS = ['#d9480f', '#157f3d', '#c08a2e', '#3b5bdb', '#7c5cd6', '#0f766e', '#b3253a'];

export function ProductDonut({ products }: { products: ProductStat[] }) {
  const top = products.slice(0, 6);
  const rest = products.slice(6);
  const restRevenue = rest.reduce((sum, item) => sum + item.revenueCents, 0);
  const data = [
    ...top.map((item) => ({ name: item.name, value: item.revenueCents })),
    ...(restRevenue > 0 ? [{ name: 'Otros productos', value: restRevenue }] : []),
  ].filter((item) => item.value > 0);
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="relative h-[180px] w-full sm:w-[180px] sm:shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="92%"
              paddingAngle={2}
              stroke="none"
            >
              {data.map((entry, index) => (
                <Cell key={entry.name} fill={DONUT_COLORS[index % DONUT_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value, name) => [formatMoney(Number(value)), String(name)]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted">Total</span>
          <span className="num text-[15px] font-semibold text-ink">{formatMoneyCompact(total)}</span>
        </div>
      </div>

      <ul className="min-w-0 flex-1 space-y-2">
        {data.length === 0 ? (
          <li className="text-[12.5px] text-muted">Sin ventas en este periodo.</li>
        ) : (
          data.map((entry, index) => (
            <li key={entry.name} className="flex items-center gap-2 text-[12px]">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ background: DONUT_COLORS[index % DONUT_COLORS.length] }}
              />
              <span className="min-w-0 flex-1 truncate text-ink-soft">{entry.name}</span>
              <span className="num shrink-0 font-medium text-ink">
                {total > 0 ? Math.round((entry.value / total) * 100) : 0}%
              </span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

export function HorizontalProfitBars({
  products,
}: {
  products: { name: string; profitCents: number }[];
}) {
  const max = Math.max(...products.map((item) => Math.abs(item.profitCents)), 1);
  return (
    <ul className="space-y-3">
      {products.map((item) => (
        <li key={item.name}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="truncate text-[12.5px] font-medium text-ink-soft">{item.name}</span>
            <span className="num shrink-0 text-[12px] font-semibold text-ink">
              {formatMoney(item.profitCents)}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
            <div
              className="h-full rounded-full bg-positive/80"
              style={{ width: `${Math.max(4, (Math.abs(item.profitCents) / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
