import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { all, one } from '../lib/db';
import { eachDay, percentage, previousRange, readRange, todayInTz, weekdayOf } from '../lib/core';
import type { PaymentMethod } from '../lib/core';
import { requireTenant } from '../lib/auth';

export interface Kpis {
  revenueCents: number;
  costCents: number;
  profitCents: number;
  marginPct: number;
  tickets: number;
  avgTicketCents: number;
  discountCents: number;
  refundedCents: number;
  expensesCents: number;
  cashSalesCents: number;
}

async function computeKpis(db: Hyperdrive, businessId: string, from: string, to: string): Promise<Kpis> {
  const sales = await one<{
    tickets: number;
    grossCents: number;
    refundedCents: number;
    discountCents: number;
    costGrossCents: number;
    costRefundedCents: number;
    cashCents: number;
  }>(
    db,
    `SELECT
       COUNT(*) AS tickets,
       COALESCE(SUM(total_cents), 0) AS grossCents,
       COALESCE(SUM(refunded_cents), 0) AS refundedCents,
       COALESCE(SUM(discount_cents), 0) AS discountCents,
       COALESCE(SUM(cost_cents), 0) AS costGrossCents,
       COALESCE(SUM(refunded_cost_cents), 0) AS costRefundedCents,
       COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_cents - refunded_cents ELSE 0 END), 0) AS cashCents
     FROM sales
     WHERE business_id = ? AND status = 'completed' AND business_date BETWEEN ? AND ?`,
    businessId,
    from,
    to,
  );

  const expenses = await one<{ total: number }>(
    db,
    `SELECT COALESCE(SUM(-amount_cents), 0) AS total
     FROM cash_movements
     WHERE business_id = ? AND type = 'expense' AND business_date BETWEEN ? AND ?`,
    businessId,
    from,
    to,
  );

  const revenue = (sales?.grossCents ?? 0) - (sales?.refundedCents ?? 0);
  const cost = (sales?.costGrossCents ?? 0) - (sales?.costRefundedCents ?? 0);
  const profit = revenue - cost;
  const tickets = sales?.tickets ?? 0;

  return {
    revenueCents: revenue,
    costCents: cost,
    profitCents: profit,
    marginPct: percentage(profit, revenue),
    tickets,
    avgTicketCents: tickets > 0 ? Math.round(revenue / tickets) : 0,
    discountCents: sales?.discountCents ?? 0,
    refundedCents: sales?.refundedCents ?? 0,
    expensesCents: expenses?.total ?? 0,
    cashSalesCents: sales?.cashCents ?? 0,
  };
}

interface SeriesRow {
  business_date: string;
  revenue: number;
  cost: number;
  tickets: number;
}

interface ExpenseRow {
  business_date: string;
  total: number;
}

const analytics = new Hono<AppEnv>();
analytics.use('*', requireTenant);

analytics.get('/', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const range = readRange(c);
  const prevRange = previousRange(range);
  const db = c.env.DB;

  const [kpis, previousKpis, days, seriesRows, expenseRows, productRows, methodRows, session] =
    await Promise.all([
      computeKpis(db, businessId, range.from, range.to),
      computeKpis(db, businessId, prevRange.from, prevRange.to),
      Promise.resolve(eachDay(range.from, range.to)),
      all<SeriesRow>(
        db,
        `SELECT business_date,
           COALESCE(SUM(total_cents - refunded_cents), 0) AS revenue,
           COALESCE(SUM(cost_cents - refunded_cost_cents), 0) AS cost,
           COUNT(*) AS tickets
         FROM sales
         WHERE business_id = ? AND status = 'completed' AND business_date BETWEEN ? AND ?
         GROUP BY business_date`,
        businessId,
        range.from,
        range.to,
      ),
      all<ExpenseRow>(
        db,
        `SELECT business_date, COALESCE(SUM(-amount_cents), 0) AS total
         FROM cash_movements
         WHERE business_id = ? AND type = 'expense' AND business_date BETWEEN ? AND ?
         GROUP BY business_date`,
        businessId,
        range.from,
        range.to,
      ),
      all<{
        productId: string | null;
        name: string;
        category: string;
        units: number;
        revenue: number;
        cost: number;
      }>(
        db,
        `SELECT si.product_id AS productId,
                si.product_name AS name,
                si.category AS category,
                SUM(si.quantity - si.returned_qty) AS units,
                SUM(si.quantity * si.unit_price_cents - si.discount_cents - si.refunded_amount_cents) AS revenue,
                SUM((si.quantity - si.returned_qty) * si.unit_cost_cents) AS cost
         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id AND s.business_id = si.business_id
         WHERE s.business_id = ? AND s.status = 'completed' AND s.business_date BETWEEN ? AND ?
         GROUP BY si.product_id, si.product_name, si.category`,
        businessId,
        range.from,
        range.to,
      ),
      all<{ method: PaymentMethod; tickets: number; amount: number }>(
        db,
        `SELECT payment_method AS method, COUNT(*) AS tickets,
                COALESCE(SUM(total_cents - refunded_cents), 0) AS amount
         FROM sales
         WHERE business_id = ? AND status = 'completed' AND business_date BETWEEN ? AND ?
         GROUP BY payment_method`,
        businessId,
        range.from,
        range.to,
      ),
      one<{
        id: string;
        opened_at: string;
        opened_business_date: string;
        opening_cents: number;
      }>(
        db,
        "SELECT id, opened_at, opened_business_date, opening_cents FROM cash_sessions WHERE business_id = ? AND status = 'open'",
        businessId,
      ),
    ]);

  const seriesMap = new Map(seriesRows.map((row) => [row.business_date, row]));
  const expenseMap = new Map(expenseRows.map((row) => [row.business_date, row.total]));

  const series = days.map((date) => {
    const row = seriesMap.get(date);
    const revenue = row?.revenue ?? 0;
    const cost = row?.cost ?? 0;
    return {
      date,
      revenueCents: revenue,
      costCents: cost,
      profitCents: revenue - cost,
      expensesCents: expenseMap.get(date) ?? 0,
      tickets: row?.tickets ?? 0,
    };
  });

  const weekdays = Array.from({ length: 7 }, (_, index) => ({
    weekday: index,
    revenueCents: 0,
    profitCents: 0,
    tickets: 0,
  }));
  for (const day of series) {
    const bucket = weekdays[weekdayOf(day.date)];
    bucket.revenueCents += day.revenueCents;
    bucket.profitCents += day.profitCents;
    bucket.tickets += day.tickets;
  }

  const products = productRows
    .map((row) => {
      const revenue = row.revenue ?? 0;
      const cost = row.cost ?? 0;
      const profit = revenue - cost;
      return {
        productId: row.productId,
        name: row.name,
        category: row.category,
        units: row.units ?? 0,
        revenueCents: revenue,
        costCents: cost,
        profitCents: profit,
        marginPct: percentage(profit, revenue),
      };
    })
    .filter((row) => row.units > 0 || row.revenueCents > 0)
    .sort((a, b) => b.revenueCents - a.revenueCents);

  let cash = {
    open: false,
    sessionId: null as string | null,
    openedAt: null as string | null,
    openedBusinessDate: null as string | null,
    openingCents: 0,
    expectedCents: 0,
  };
  if (session) {
    const net = await one<{ total: number }>(
      db,
      `SELECT COALESCE(SUM(amount_cents), 0) AS total
       FROM cash_movements WHERE business_id = ? AND session_id = ? AND method = 'cash'`,
      businessId,
      session.id,
    );
    cash = {
      open: true,
      sessionId: session.id,
      openedAt: session.opened_at,
      openedBusinessDate: session.opened_business_date,
      openingCents: session.opening_cents,
      expectedCents: session.opening_cents + (net?.total ?? 0),
    };
  }

  return c.json({
    today: todayInTz(),
    range,
    previousRange: prevRange,
    kpis,
    previous: previousKpis,
    series,
    weekdays,
    products,
    paymentMethods: methodRows.map((row) => ({
      method: row.method,
      tickets: row.tickets,
      amountCents: row.amount,
    })),
    cash,
  });
});

export default analytics;
