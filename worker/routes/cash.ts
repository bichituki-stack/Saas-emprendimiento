import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { all, batch, one, scalar, stmt } from '../lib/db';
import {
  badRequest,
  conflict,
  formatCents,
  normalizeDate,
  notFoundError,
  nowIso,
  oneOf,
  optText,
  PAYMENT_LABELS,
  PAYMENT_METHODS,
  readJson,
  reqCents,
  reqText,
  todayInTz,
  uid,
} from '../lib/core';
import type { PaymentMethod } from '../lib/core';
import { requireTenant } from '../lib/auth';
import { auditAs } from '../lib/audit';

export interface CashSessionRow {
  id: string;
  business_id: string;
  opened_at: string;
  opened_business_date: string;
  opening_cents: number;
  opening_notes: string | null;
  closed_at: string | null;
  closed_business_date: string | null;
  expected_cents: number | null;
  counted_cents: number | null;
  difference_cents: number | null;
  closing_notes: string | null;
  status: 'open' | 'closed';
  is_demo: number;
}

export interface CashMovementRow {
  id: string;
  business_id: string;
  session_id: string | null;
  sale_id: string | null;
  return_id: string | null;
  type: 'sale' | 'income' | 'expense' | 'withdrawal' | 'adjustment' | 'refund' | 'void';
  method: PaymentMethod;
  amount_cents: number;
  description: string;
  created_at: string;
  business_date: string;
  is_demo: number;
}

const MOVEMENT_LABELS: Record<CashMovementRow['type'], string> = {
  sale: 'Venta',
  income: 'Ingreso',
  expense: 'Gasto',
  withdrawal: 'Retiro',
  adjustment: 'Ajuste',
  refund: 'Devolución',
  void: 'Cancelación',
};

export function serializeMovement(row: CashMovementRow) {
  return {
    id: row.id,
    type: row.type,
    typeLabel: MOVEMENT_LABELS[row.type],
    method: row.method,
    methodLabel: PAYMENT_LABELS[row.method],
    amountCents: row.amount_cents,
    description: row.description,
    createdAt: row.created_at,
    businessDate: row.business_date,
    saleId: row.sale_id,
    isDemo: row.is_demo === 1,
  };
}

export function summarizeMovementSet(openingCents: number, movements: CashMovementRow[]) {
  const cash = movements.filter((movement) => movement.method === 'cash');
  const sumBy = (type: CashMovementRow['type'], list: CashMovementRow[]) =>
    list.filter((movement) => movement.type === type).reduce((sum, movement) => sum + movement.amount_cents, 0);

  const salesCashCents = sumBy('sale', cash);
  const incomeCents = sumBy('income', cash);
  const expenseCents = -sumBy('expense', cash);
  const withdrawalCents = -sumBy('withdrawal', cash);
  const adjustmentCents = sumBy('adjustment', cash);
  const refundCents = -sumBy('refund', cash);
  const voidCents = -sumBy('void', cash);
  const cashNet = cash.reduce((sum, movement) => sum + movement.amount_cents, 0);

  return {
    openingCents,
    salesCashCents,
    incomeCents,
    expenseCents,
    withdrawalCents,
    adjustmentCents,
    refundCents,
    voidCents,
    cashNetCents: cashNet,
    expectedCents: openingCents + cashNet,
    nonCashSalesCents: movements
      .filter((movement) => movement.type === 'sale' && movement.method !== 'cash')
      .reduce((sum, movement) => sum + movement.amount_cents, 0),
  };
}

async function loadSessionMovements(
  db: Hyperdrive,
  businessId: string,
  sessionId: string,
): Promise<CashMovementRow[]> {
  return all<CashMovementRow>(
    db,
    `SELECT * FROM cash_movements WHERE business_id = ? AND session_id = ?
     ORDER BY created_at DESC, id DESC`,
    businessId,
    sessionId,
  );
}

const cash = new Hono<AppEnv>();
cash.use('*', requireTenant);

cash.get('/', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const session = await one<CashSessionRow>(
    c.env.DB,
    "SELECT * FROM cash_sessions WHERE business_id = ? AND status = 'open'",
    businessId,
  );
  const movements = session ? await loadSessionMovements(c.env.DB, businessId, session.id) : [];
  const unattached = await all<CashMovementRow>(
    c.env.DB,
    `SELECT * FROM cash_movements
     WHERE business_id = ? AND session_id IS NULL AND is_demo = 0 AND business_date = ?
     ORDER BY created_at DESC, id DESC LIMIT 100`,
    businessId,
    todayInTz(),
  );
  const unattachedCash = unattached.filter((movement) => movement.method === 'cash');

  const summary = session
    ? summarizeMovementSet(session.opening_cents, movements)
    : {
        openingCents: 0,
        salesCashCents: 0,
        incomeCents: 0,
        expenseCents: 0,
        withdrawalCents: 0,
        adjustmentCents: 0,
        refundCents: 0,
        voidCents: 0,
        cashNetCents: 0,
        expectedCents: 0,
        nonCashSalesCents: 0,
      };

  const lastClosing = await one<CashSessionRow>(
    c.env.DB,
    `SELECT * FROM cash_sessions WHERE business_id = ? AND status = 'closed'
     ORDER BY closed_at DESC LIMIT 1`,
    businessId,
  );

  const salesCount = session
    ? await scalar(
        c.env.DB,
        "SELECT COUNT(*) FROM sales WHERE business_id = ? AND session_id = ? AND status = 'completed'",
        businessId,
        session.id,
      )
    : 0;
  const salesTotal = session
    ? await scalar(
        c.env.DB,
        `SELECT COALESCE(SUM(total_cents - refunded_cents), 0) FROM sales
         WHERE business_id = ? AND session_id = ? AND status = 'completed'`,
        businessId,
        session.id,
      )
    : 0;

  return c.json({
    session: session
      ? {
          id: session.id,
          openedAt: session.opened_at,
          openedBusinessDate: session.opened_business_date,
          openingCents: session.opening_cents,
          openingNotes: session.opening_notes,
        }
      : null,
    summary,
    movements: movements.map(serializeMovement),
    unattached: {
      items: unattached.map(serializeMovement),
      cashNetCents: unattachedCash.reduce((sum, movement) => sum + movement.amount_cents, 0),
    },
    sessionSales: { count: salesCount, netCents: salesTotal },
    lastClosing: lastClosing
      ? {
          id: lastClosing.id,
          closedAt: lastClosing.closed_at,
          expectedCents: lastClosing.expected_cents ?? 0,
          countedCents: lastClosing.counted_cents ?? 0,
          differenceCents: lastClosing.difference_cents ?? 0,
        }
      : null,
  });
});

cash.post('/open', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const body = await readJson(c);
  const openingCents = reqCents(body.openingCents, 'El dinero inicial');
  const notes = optText(body.notes, 'Las notas', { max: 200 });
  const businessDate = body.businessDate
    ? normalizeDate(body.businessDate, 'La fecha de apertura')
    : todayInTz();

  const existing = await one<{ id: string }>(
    c.env.DB,
    "SELECT id FROM cash_sessions WHERE business_id = ? AND status = 'open'",
    businessId,
  );
  if (existing) throw conflict('Ya hay una caja abierta. Realiza el cierre antes de abrir otra.');

  const id = uid();
  await batch(c.env.DB, [
    stmt(
      `INSERT INTO cash_sessions (id, business_id, opened_at, opened_business_date, opening_cents, opening_notes, status, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, 'open', 0)`,
      id,
      businessId,
      nowIso(),
      businessDate,
      openingCents,
      notes,
    ),
  ]);

  await auditAs(c, 'cash.opened', `Abrió la caja con ${formatCents(openingCents)}.`, {
    entity: 'cash_session',
    entityId: id,
  });

  return c.json({ ok: true, sessionId: id }, 201);
});

cash.post('/movements', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const body = await readJson(c);
  const type = oneOf(body.type, 'El tipo de movimiento', ['income', 'expense', 'withdrawal', 'adjustment'] as const);
  const method = body.method === undefined ? 'cash' : oneOf(body.method, 'El método', PAYMENT_METHODS);
  const amount = reqCents(body.amountCents, 'El monto', { min: 1 });
  const description = reqText(body.description, 'El motivo', { min: 3, max: 160 });
  const businessDate = body.businessDate
    ? normalizeDate(body.businessDate, 'La fecha del movimiento')
    : todayInTz();

  let signed = 0;
  if (type === 'income') signed = amount;
  else if (type === 'expense' || type === 'withdrawal') signed = -amount;
  else {
    const direction = oneOf(body.direction, 'La dirección del ajuste', ['in', 'out'] as const);
    signed = direction === 'in' ? amount : -amount;
  }

  const session = await one<{ id: string }>(
    c.env.DB,
    "SELECT id FROM cash_sessions WHERE business_id = ? AND status = 'open'",
    businessId,
  );

  const id = uid();
  const now = nowIso();
  await batch(c.env.DB, [
    stmt(
      `INSERT INTO cash_movements (id, business_id, session_id, sale_id, return_id, type, method, amount_cents,
        description, created_at, business_date, is_demo)
       VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, 0)`,
      id,
      businessId,
      session?.id ?? null,
      type,
      method,
      signed,
      description,
      now,
      businessDate,
    ),
  ]);

  await auditAs(c, 'cash.movement', `${MOVEMENT_LABELS[type]} de ${formatCents(amount)}: ${description}.`, {
    entity: 'cash_movement',
    entityId: id,
    metadata: { type, method, amountCents: signed },
  });

  const created = await one<CashMovementRow>(c.env.DB, 'SELECT * FROM cash_movements WHERE id = ?', id);
  return c.json(
    {
      movement: created ? serializeMovement(created) : null,
      cashOpen: Boolean(session),
    },
    201,
  );
});

cash.post('/close', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const session = await one<CashSessionRow>(
    c.env.DB,
    "SELECT * FROM cash_sessions WHERE business_id = ? AND status = 'open'",
    businessId,
  );
  if (!session) throw conflict('No hay una caja abierta para cerrar.');

  const body = await readJson(c);
  const countedCents = reqCents(body.countedCents, 'El dinero contado');
  const notes = optText(body.notes, 'Las observaciones', { max: 300 });
  const businessDate = body.businessDate
    ? normalizeDate(body.businessDate, 'La fecha de cierre')
    : todayInTz();

  const movements = await loadSessionMovements(c.env.DB, businessId, session.id);
  const summary = summarizeMovementSet(session.opening_cents, movements);
  const expected = summary.expectedCents;
  const difference = countedCents - expected;
  const now = nowIso();

  await batch(c.env.DB, [
    stmt(
      `UPDATE cash_sessions
       SET status = 'closed', closed_at = ?, closed_business_date = ?, expected_cents = ?,
           counted_cents = ?, difference_cents = ?, closing_notes = ?
       WHERE id = ? AND business_id = ? AND status = 'open'`,
      now,
      businessDate,
      expected,
      countedCents,
      difference,
      notes,
      session.id,
      businessId,
    ),
  ]);

  await auditAs(
    c,
    'cash.closed',
    `Cerró la caja: esperado ${formatCents(expected)}, contado ${formatCents(countedCents)}, diferencia ${formatCents(difference)}.`,
    { entity: 'cash_session', entityId: session.id, metadata: { expected, countedCents, difference } },
  );

  return c.json({
    closing: {
      id: session.id,
      openedAt: session.opened_at,
      closedAt: now,
      openingCents: session.opening_cents,
      expectedCents: expected,
      countedCents,
      differenceCents: difference,
      summary,
      notes,
    },
  });
});

cash.get('/closings', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const rows = await all<CashSessionRow>(
    c.env.DB,
    `SELECT * FROM cash_sessions WHERE business_id = ? AND status = 'closed'
     ORDER BY closed_at DESC LIMIT 60`,
    businessId,
  );
  return c.json({
    items: rows.map((row) => ({
      id: row.id,
      openedAt: row.opened_at,
      closedAt: row.closed_at,
      openedBusinessDate: row.opened_business_date,
      closedBusinessDate: row.closed_business_date,
      openingCents: row.opening_cents,
      expectedCents: row.expected_cents ?? 0,
      countedCents: row.counted_cents ?? 0,
      differenceCents: row.difference_cents ?? 0,
      notes: row.closing_notes,
    })),
  });
});

cash.get('/closings/:id', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const id = c.req.param('id');
  const session = await one<CashSessionRow>(
    c.env.DB,
    'SELECT * FROM cash_sessions WHERE id = ? AND business_id = ?',
    id,
    businessId,
  );
  if (!session) throw notFoundError('El cierre no existe.');
  if (session.status !== 'closed') throw badRequest('Ese corte todavía está abierto.');

  const movements = await loadSessionMovements(c.env.DB, businessId, session.id);
  const summary = summarizeMovementSet(session.opening_cents, movements);
  return c.json({
    closing: {
      id: session.id,
      openedAt: session.opened_at,
      closedAt: session.closed_at,
      openedBusinessDate: session.opened_business_date,
      closedBusinessDate: session.closed_business_date,
      openingCents: session.opening_cents,
      openingNotes: session.opening_notes,
      expectedCents: session.expected_cents ?? 0,
      countedCents: session.counted_cents ?? 0,
      differenceCents: session.difference_cents ?? 0,
      notes: session.closing_notes,
      summary,
    },
    movements: movements.map(serializeMovement),
  });
});

export default cash;
