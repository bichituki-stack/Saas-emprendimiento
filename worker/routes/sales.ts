import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { all, batch, one, scalar, stmt } from '../lib/db';
import type { SqlStatement, SqlValue } from '../lib/db';
import {
  allocate,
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
  reqInt,
  reqText,
  todayInTz,
  uid,
} from '../lib/core';
import type { PaymentMethod } from '../lib/core';
import { requireTenant } from '../lib/auth';
import { auditAs } from '../lib/audit';

export interface ProductRow {
  id: string;
  name: string;
  category: string;
  cost_cents: number;
  price_cents: number;
  active: number;
}

export interface SaleRow {
  id: string;
  business_id: string;
  number: number;
  ticket_number: number | null;
  created_at: string;
  business_date: string;
  session_id: string | null;
  payment_method: PaymentMethod;
  subtotal_cents: number;
  discount_cents: number;
  total_cents: number;
  cost_cents: number;
  profit_cents: number;
  refunded_cents: number;
  refunded_cost_cents: number;
  status: 'completed' | 'cancelled';
  cancelled_at: string | null;
  cancel_reason: string | null;
  notes: string | null;
  is_demo: number;
}

export interface SaleItemRow {
  id: string;
  sale_id: string;
  product_id: string | null;
  product_name: string;
  category: string;
  quantity: number;
  unit_price_cents: number;
  unit_cost_cents: number;
  discount_cents: number;
  returned_qty: number;
  refunded_amount_cents: number;
}

export function serializeSaleItem(row: SaleItemRow) {
  return {
    id: row.id,
    productId: row.product_id,
    name: row.product_name,
    category: row.category,
    quantity: row.quantity,
    unitPriceCents: row.unit_price_cents,
    unitCostCents: row.unit_cost_cents,
    lineTotalCents: row.quantity * row.unit_price_cents - row.discount_cents,
    discountCents: row.discount_cents,
    returnedQty: row.returned_qty,
    refundedAmountCents: row.refunded_amount_cents,
  };
}

export function serializeSale(row: SaleRow, items: SaleItemRow[]) {
  const netRevenue = row.total_cents - row.refunded_cents;
  const netCost = row.cost_cents - row.refunded_cost_cents;
  return {
    id: row.id,
    number: row.ticket_number ?? row.number,
    createdAt: row.created_at,
    businessDate: row.business_date,
    paymentMethod: row.payment_method,
    paymentLabel: PAYMENT_LABELS[row.payment_method],
    subtotalCents: row.subtotal_cents,
    discountCents: row.discount_cents,
    totalCents: row.total_cents,
    costCents: row.cost_cents,
    profitCents: row.profit_cents,
    refundedCents: row.refunded_cents,
    netRevenueCents: netRevenue,
    netCostCents: netCost,
    netProfitCents: netRevenue - netCost,
    status: row.status,
    cancelledAt: row.cancelled_at,
    cancelReason: row.cancel_reason,
    notes: row.notes,
    isDemo: row.is_demo === 1,
    units: items.reduce((sum, item) => sum + item.quantity, 0),
    returnedUnits: items.reduce((sum, item) => sum + item.returned_qty, 0),
    items: items.map(serializeSaleItem),
  };
}

async function loadItems(
  db: Hyperdrive,
  businessId: string,
  saleIds: string[],
): Promise<Map<string, SaleItemRow[]>> {
  const map = new Map<string, SaleItemRow[]>();
  if (saleIds.length === 0) return map;
  const placeholders = saleIds.map(() => '?').join(', ');
  const rows = await all<SaleItemRow>(
    db,
    `SELECT * FROM sale_items WHERE business_id = ? AND sale_id IN (${placeholders}) ORDER BY id ASC`,
    businessId,
    ...saleIds,
  );
  for (const row of rows) {
    const list = map.get(row.sale_id) ?? [];
    list.push(row);
    map.set(row.sale_id, list);
  }
  return map;
}

const sales = new Hono<AppEnv>();
sales.use('*', requireTenant);

sales.get('/', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const today = todayInTz();
  const from = c.req.query('from') ? normalizeDate(c.req.query('from'), 'La fecha inicial') : today;
  const to = c.req.query('to') ? normalizeDate(c.req.query('to'), 'La fecha final') : today;
  const statusFilter = c.req.query('status') ?? 'all';
  const query = (c.req.query('q') ?? '').trim().toLowerCase();
  const limit = Math.min(300, Math.max(1, Number(c.req.query('limit') ?? 100) || 100));
  const offset = Math.max(0, Number(c.req.query('offset') ?? 0) || 0);

  const conditions: string[] = ['s.business_id = ?', 's.business_date BETWEEN ? AND ?'];
  const params: SqlValue[] = [businessId, from, to];

  if (statusFilter === 'completed' || statusFilter === 'cancelled') {
    conditions.push('s.status = ?');
    params.push(statusFilter);
  }
  if (query) {
    conditions.push(
      `(CAST(s.ticket_number AS CHAR) LIKE ? OR EXISTS (
         SELECT 1 FROM sale_items si
         WHERE si.sale_id = s.id AND si.business_id = s.business_id AND lower(si.product_name) LIKE ?
       ))`,
    );
    params.push(`%${query}%`, `%${query}%`);
  }
  const where = conditions.join(' AND ');

  const summary = await one<{
    tickets: number;
    grossCents: number;
    revenueCents: number;
    costCents: number;
    discountCents: number;
    refundedCents: number;
    cancelledCount: number;
  }>(
    c.env.DB,
    `SELECT
       COALESCE(SUM(CASE WHEN s.status = 'completed' THEN 1 ELSE 0 END), 0) AS tickets,
       COALESCE(SUM(CASE WHEN s.status = 'completed' THEN s.total_cents ELSE 0 END), 0) AS grossCents,
       COALESCE(SUM(CASE WHEN s.status = 'completed' THEN s.total_cents - s.refunded_cents ELSE 0 END), 0) AS revenueCents,
       COALESCE(SUM(CASE WHEN s.status = 'completed' THEN s.cost_cents - s.refunded_cost_cents ELSE 0 END), 0) AS costCents,
       COALESCE(SUM(CASE WHEN s.status = 'completed' THEN s.discount_cents ELSE 0 END), 0) AS discountCents,
       COALESCE(SUM(CASE WHEN s.status = 'completed' THEN s.refunded_cents ELSE 0 END), 0) AS refundedCents,
       COALESCE(SUM(CASE WHEN s.status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelledCount
     FROM sales s WHERE ${where}`,
    ...params,
  );

  const rows = await all<SaleRow>(
    c.env.DB,
    `SELECT s.* FROM sales s WHERE ${where}
     ORDER BY s.created_at DESC, s.ticket_number DESC LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  const items = await loadItems(c.env.DB, businessId, rows.map((row) => row.id));

  return c.json({
    range: { from, to },
    items: rows.map((row) => serializeSale(row, items.get(row.id) ?? [])),
    summary: {
      tickets: summary?.tickets ?? 0,
      grossCents: summary?.grossCents ?? 0,
      revenueCents: summary?.revenueCents ?? 0,
      costCents: summary?.costCents ?? 0,
      profitCents: (summary?.revenueCents ?? 0) - (summary?.costCents ?? 0),
      discountCents: summary?.discountCents ?? 0,
      refundedCents: summary?.refundedCents ?? 0,
      cancelledCount: summary?.cancelledCount ?? 0,
      limit,
      offset,
    },
  });
});

sales.post('/', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const body = await readJson(c);
  const rawItems = body.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw badRequest('Agrega al menos un producto a la venta.');
  }
  if (rawItems.length > 50) throw badRequest('Una venta no puede tener más de 50 productos distintos.');

  const requested = new Map<string, number>();
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') throw badRequest('Los productos de la venta no son válidos.');
    const item = raw as Record<string, unknown>;
    const productId = reqText(item.productId, 'El producto', { max: 64 });
    const quantity = reqInt(item.quantity, 'La cantidad', { min: 1, max: 999 });
    const next = (requested.get(productId) ?? 0) + quantity;
    if (next > 999) throw badRequest('La cantidad por producto no puede superar 999 unidades.');
    requested.set(productId, next);
  }

  const paymentMethod = oneOf(body.paymentMethod, 'El método de pago', PAYMENT_METHODS);
  const businessDate = body.businessDate
    ? normalizeDate(body.businessDate, 'La fecha de la venta')
    : todayInTz();
  const notes = optText(body.notes, 'Las notas', { max: 240 });

  const ids = [...requested.keys()];
  const placeholders = ids.map(() => '?').join(', ');
  const productRows = await all<ProductRow>(
    c.env.DB,
    `SELECT id, name, category, cost_cents, price_cents, active FROM products
     WHERE business_id = ? AND id IN (${placeholders})`,
    businessId,
    ...ids,
  );
  const productMap = new Map(productRows.map((product) => [product.id, product]));

  let subtotal = 0;
  const lines = ids.map((productId) => {
    const product = productMap.get(productId);
    if (!product) throw badRequest('Uno de los productos ya no existe. Actualiza la lista e intenta de nuevo.');
    if (product.active !== 1) throw badRequest(`"${product.name}" está inactivo y no se puede vender.`);
    const quantity = requested.get(productId) ?? 0;
    const lineTotal = product.price_cents * quantity;
    subtotal += lineTotal;
    return { product, quantity, lineTotal };
  });

  const discount = body.discountCents === undefined ? 0 : reqCents(body.discountCents, 'El descuento');
  if (discount > subtotal) throw badRequest('El descuento no puede ser mayor al subtotal de la venta.');

  const total = subtotal - discount;
  const cost = lines.reduce((sum, line) => sum + line.product.cost_cents * line.quantity, 0);
  const profit = total - cost;
  const discounts = allocate(discount, lines.map((line) => line.lineTotal));

  const session = await one<{ id: string }>(
    c.env.DB,
    "SELECT id FROM cash_sessions WHERE business_id = ? AND status = 'open'",
    businessId,
  );
  const internalNumber = await scalar(c.env.DB, 'SELECT COALESCE(MAX(number), 0) + 1 FROM sales');
  const ticketNumber = await scalar(
    c.env.DB,
    'SELECT COALESCE(MAX(ticket_number), 0) + 1 FROM sales WHERE business_id = ?',
    businessId,
  );
  const saleId = uid();
  const createdAt = nowIso();

  const statements: SqlStatement[] = [
    stmt(
      `INSERT INTO sales (id, business_id, number, ticket_number, created_at, business_date, session_id,
        payment_method, subtotal_cents, discount_cents, total_cents, cost_cents, profit_cents,
        refunded_cents, refunded_cost_cents, status, notes, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'completed', ?, 0)`,
      saleId,
      businessId,
      internalNumber,
      ticketNumber,
      createdAt,
      businessDate,
      session?.id ?? null,
      paymentMethod,
      subtotal,
      discount,
      total,
      cost,
      profit,
      notes,
    ),
  ];

  lines.forEach((line, index) => {
    statements.push(
      stmt(
        `INSERT INTO sale_items (id, business_id, sale_id, product_id, product_name, category, quantity,
          unit_price_cents, unit_cost_cents, discount_cents, returned_qty, refunded_amount_cents)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
        uid(),
        businessId,
        saleId,
        line.product.id,
        line.product.name,
        line.product.category,
        line.quantity,
        line.product.price_cents,
        line.product.cost_cents,
        discounts[index],
      ),
    );
  });

  if (total > 0) {
    statements.push(
      stmt(
        `INSERT INTO cash_movements (id, business_id, session_id, sale_id, return_id, type, method, amount_cents,
          description, created_at, business_date, is_demo)
         VALUES (?, ?, ?, ?, NULL, 'sale', ?, ?, ?, ?, ?, 0)`,
        uid(),
        businessId,
        session?.id ?? null,
        saleId,
        paymentMethod,
        total,
        `Venta #${ticketNumber} · ${PAYMENT_LABELS[paymentMethod]}`,
        createdAt,
        businessDate,
      ),
    );
  }

  await batch(c.env.DB, statements);
  await auditAs(c, 'sale.created', `Registró la venta #${ticketNumber} por ${formatCents(total)}.`, {
    entity: 'sale',
    entityId: saleId,
    metadata: { paymentMethod, totalCents: total, units: lines.reduce((sum, line) => sum + line.quantity, 0) },
  });

  const created = await one<SaleRow>(c.env.DB, 'SELECT * FROM sales WHERE id = ?', saleId);
  if (!created) throw new Error('La venta no se pudo guardar.');
  const items = await loadItems(c.env.DB, businessId, [saleId]);
  return c.json(
    {
      sale: serializeSale(created, items.get(saleId) ?? []),
      cashOpen: Boolean(session),
    },
    201,
  );
});

sales.post('/:id/cancel', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const id = c.req.param('id');
  const sale = await one<SaleRow>(
    c.env.DB,
    'SELECT * FROM sales WHERE id = ? AND business_id = ?',
    id,
    businessId,
  );
  if (!sale) throw notFoundError('La venta no existe.');
  if (sale.status === 'cancelled') throw conflict('Esta venta ya está cancelada.');

  const body = await readJson(c);
  const reason = reqText(body.reason, 'El motivo de la cancelación', { min: 3, max: 200 });

  const returns = await scalar(
    c.env.DB,
    'SELECT COUNT(*) FROM sale_returns WHERE sale_id = ? AND business_id = ?',
    id,
    businessId,
  );
  if (returns > 0) {
    throw conflict(
      'Esta venta ya tiene devoluciones registradas. Registra una devolución por el resto en lugar de cancelarla.',
    );
  }

  const session = await one<{ id: string }>(
    c.env.DB,
    "SELECT id FROM cash_sessions WHERE business_id = ? AND status = 'open'",
    businessId,
  );
  const now = nowIso();

  const statements: SqlStatement[] = [
    stmt(
      `UPDATE sales SET status = 'cancelled', cancelled_at = ?, cancel_reason = ?
       WHERE id = ? AND business_id = ?`,
      now,
      reason,
      id,
      businessId,
    ),
  ];

  if (sale.total_cents > 0) {
    statements.push(
      stmt(
        `INSERT INTO cash_movements (id, business_id, session_id, sale_id, return_id, type, method, amount_cents,
          description, created_at, business_date, is_demo)
         VALUES (?, ?, ?, ?, NULL, 'void', ?, ?, ?, ?, ?, ?)`,
        uid(),
        businessId,
        session?.id ?? null,
        id,
        sale.payment_method,
        -sale.total_cents,
        `Cancelación venta #${sale.ticket_number ?? sale.number} · ${reason.slice(0, 120)}`,
        now,
        sale.business_date,
        sale.is_demo,
      ),
    );
  }

  await batch(c.env.DB, statements);
  await auditAs(c, 'sale.cancelled', `Canceló la venta #${sale.ticket_number ?? sale.number}.`, {
    entity: 'sale',
    entityId: id,
    metadata: { reason, amountCents: sale.total_cents },
  });

  const updated = await one<SaleRow>(c.env.DB, 'SELECT * FROM sales WHERE id = ?', id);
  const items = await loadItems(c.env.DB, businessId, [id]);
  return c.json({ sale: updated ? serializeSale(updated, items.get(id) ?? []) : null });
});

sales.post('/:id/returns', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const id = c.req.param('id');
  const sale = await one<SaleRow>(
    c.env.DB,
    'SELECT * FROM sales WHERE id = ? AND business_id = ?',
    id,
    businessId,
  );
  if (!sale) throw notFoundError('La venta no existe.');
  if (sale.status === 'cancelled') throw conflict('No se pueden devolver productos de una venta cancelada.');

  const body = await readJson(c);
  const rawItems = body.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw badRequest('Indica al menos un producto a devolver.');
  }
  const reason = reqText(body.reason, 'El motivo de la devolución', { min: 3, max: 200 });
  const method =
    body.method === undefined ? sale.payment_method : oneOf(body.method, 'El método de reembolso', PAYMENT_METHODS);
  const businessDate = body.businessDate
    ? normalizeDate(body.businessDate, 'La fecha de la devolución')
    : todayInTz();

  const saleItems = await all<SaleItemRow>(
    c.env.DB,
    'SELECT * FROM sale_items WHERE sale_id = ? AND business_id = ?',
    id,
    businessId,
  );
  const itemMap = new Map(saleItems.map((item) => [item.id, item]));

  const requests = new Map<string, number>();
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') throw badRequest('Los productos a devolver no son válidos.');
    const entry = raw as Record<string, unknown>;
    const saleItemId = reqText(entry.saleItemId, 'El producto vendido', { max: 64 });
    const quantity = reqInt(entry.quantity, 'La cantidad a devolver', { min: 1, max: 999 });
    requests.set(saleItemId, (requests.get(saleItemId) ?? 0) + quantity);
  }

  let refundAmount = 0;
  let refundCost = 0;
  const updates: { item: SaleItemRow; quantity: number; amount: number }[] = [];

  for (const [saleItemId, quantity] of requests) {
    const item = itemMap.get(saleItemId);
    if (!item) throw badRequest('Uno de los productos no pertenece a esta venta.');
    const available = item.quantity - item.returned_qty;
    if (quantity > available) {
      throw badRequest(`Sólo quedan ${available} unidad(es) de "${item.product_name}" por devolver.`);
    }
    const lineNet = item.quantity * item.unit_price_cents - item.discount_cents;
    const remainingAmount = lineNet - item.refunded_amount_cents;
    const amount =
      quantity === available ? remainingAmount : Math.round((remainingAmount * quantity) / available);
    if (amount > remainingAmount) throw badRequest('El importe de la devolución excede lo cobrado en esta línea.');

    refundAmount += amount;
    refundCost += quantity * item.unit_cost_cents;
    updates.push({ item, quantity, amount });
  }

  const maxRefund = sale.total_cents - sale.refunded_cents;
  if (refundAmount > maxRefund) throw badRequest('La devolución excede el importe pendiente de la venta.');
  if (refundAmount <= 0) throw badRequest('El importe a devolver debe ser mayor a cero.');

  const returnId = uid();
  const now = nowIso();
  const session = await one<{ id: string }>(
    c.env.DB,
    "SELECT id FROM cash_sessions WHERE business_id = ? AND status = 'open'",
    businessId,
  );

  const statements: SqlStatement[] = [
    stmt(
      `INSERT INTO sale_returns (id, business_id, sale_id, created_at, business_date, amount_cents, cost_cents,
        method, reason, session_id, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      returnId,
      businessId,
      id,
      now,
      businessDate,
      refundAmount,
      refundCost,
      method,
      reason,
      session?.id ?? null,
      sale.is_demo,
    ),
  ];

  for (const update of updates) {
    statements.push(
      stmt(
        'INSERT INTO sale_return_items (id, return_id, sale_item_id, quantity) VALUES (?, ?, ?, ?)',
        uid(),
        returnId,
        update.item.id,
        update.quantity,
      ),
      stmt(
        `UPDATE sale_items SET returned_qty = returned_qty + ?, refunded_amount_cents = refunded_amount_cents + ?
         WHERE id = ? AND business_id = ?`,
        update.quantity,
        update.amount,
        update.item.id,
        businessId,
      ),
    );
  }

  statements.push(
    stmt(
      `UPDATE sales SET refunded_cents = refunded_cents + ?, refunded_cost_cents = refunded_cost_cents + ?
       WHERE id = ? AND business_id = ?`,
      refundAmount,
      refundCost,
      id,
      businessId,
    ),
    stmt(
      `INSERT INTO cash_movements (id, business_id, session_id, sale_id, return_id, type, method, amount_cents,
        description, created_at, business_date, is_demo)
       VALUES (?, ?, ?, ?, ?, 'refund', ?, ?, ?, ?, ?, ?)`,
      uid(),
      businessId,
      session?.id ?? null,
      id,
      returnId,
      method,
      -refundAmount,
      `Devolución venta #${sale.ticket_number ?? sale.number} · ${formatCents(refundAmount)}`,
      now,
      businessDate,
      sale.is_demo,
    ),
  );

  await batch(c.env.DB, statements);
  await auditAs(
    c,
    'sale.returned',
    `Registró una devolución de ${formatCents(refundAmount)} en la venta #${sale.ticket_number ?? sale.number}.`,
    { entity: 'sale', entityId: id, metadata: { reason, method, refundAmount } },
  );

  const updated = await one<SaleRow>(c.env.DB, 'SELECT * FROM sales WHERE id = ?', id);
  const items = await loadItems(c.env.DB, businessId, [id]);
  return c.json({ sale: updated ? serializeSale(updated, items.get(id) ?? []) : null });
});

export default sales;
