import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { all, isUniqueViolation, one, run, scalar } from '../lib/db';
import {
  badRequest,
  boolFlag,
  conflict,
  notFoundError,
  nowIso,
  optText,
  percentage,
  readJson,
  reqCents,
  reqText,
  uid,
} from '../lib/core';
import { requireTenant } from '../lib/auth';
import { auditAs } from '../lib/audit';

interface ProductRow {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  category: string;
  cost_cents: number;
  price_cents: number;
  active: number;
  is_demo: number;
  created_at: string;
  updated_at: string;
}

export function serializeProduct(row: ProductRow) {
  const profit = row.price_cents - row.cost_cents;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    costCents: row.cost_cents,
    priceCents: row.price_cents,
    profitCents: profit,
    marginPct: percentage(profit, row.price_cents),
    active: row.active === 1,
    isDemo: row.is_demo === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const products = new Hono<AppEnv>();
products.use('*', requireTenant);

products.get('/', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const includeInactive = c.req.query('all') === '1';
  const rows = await all<ProductRow>(
    c.env.DB,
    `SELECT * FROM products WHERE business_id = ? ${includeInactive ? '' : 'AND active = 1'}
     ORDER BY active DESC, category COLLATE NOCASE ASC, name COLLATE NOCASE ASC`,
    businessId,
  );
  return c.json({ items: rows.map(serializeProduct) });
});

products.post('/', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const body = await readJson(c);
  const name = reqText(body.name, 'El nombre', { max: 80 });
  const description = optText(body.description, 'La descripción', { max: 240 });
  const category = body.category === undefined ? 'General' : reqText(body.category, 'La categoría', { max: 40 });
  const costCents = reqCents(body.costCents, 'El costo de producción');
  const priceCents = reqCents(body.priceCents, 'El precio de venta', { min: 1 });
  const active = body.active === undefined ? true : boolFlag(body.active, 'El estado');

  if (priceCents < costCents) {
    const loss = costCents - priceCents;
    if (loss > priceCents * 5) throw badRequest('El costo es demasiado alto respecto al precio de venta. Revisa las cantidades.');
  }

  const id = uid();
  const now = nowIso();
  try {
    await run(
      c.env.DB,
      `INSERT INTO products (id, business_id, name, description, category, cost_cents, price_cents, active, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      id,
      businessId,
      name,
      description,
      category,
      costCents,
      priceCents,
      active ? 1 : 0,
      now,
      now,
    );
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict(`Ya existe un producto llamado "${name}".`);
    throw error;
  }

  await auditAs(c, 'product.created', `Creó el producto ${name}.`, {
    entity: 'product',
    entityId: id,
    metadata: { priceCents, costCents },
  });

  const created = await one<ProductRow>(c.env.DB, 'SELECT * FROM products WHERE id = ? AND business_id = ?', id, businessId);
  return c.json({ product: created ? serializeProduct(created) : null }, 201);
});

products.patch('/:id', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const id = c.req.param('id');
  const existing = await one<ProductRow>(
    c.env.DB,
    'SELECT * FROM products WHERE id = ? AND business_id = ?',
    id,
    businessId,
  );
  if (!existing) throw notFoundError('El producto no existe.');

  const body = await readJson(c);
  const name = body.name === undefined ? existing.name : reqText(body.name, 'El nombre', { max: 80 });
  const description =
    body.description === undefined
      ? existing.description
      : optText(body.description, 'La descripción', { max: 240 });
  const category =
    body.category === undefined ? existing.category : reqText(body.category, 'La categoría', { max: 40 });
  const costCents =
    body.costCents === undefined ? existing.cost_cents : reqCents(body.costCents, 'El costo de producción');
  const priceCents =
    body.priceCents === undefined ? existing.price_cents : reqCents(body.priceCents, 'El precio de venta', { min: 1 });
  const active = body.active === undefined ? existing.active === 1 : boolFlag(body.active, 'El estado');

  try {
    await run(
      c.env.DB,
      `UPDATE products SET name = ?, description = ?, category = ?, cost_cents = ?, price_cents = ?, active = ?, updated_at = ?
       WHERE id = ? AND business_id = ?`,
      name,
      description,
      category,
      costCents,
      priceCents,
      active ? 1 : 0,
      nowIso(),
      id,
      businessId,
    );
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict(`Ya existe otro producto llamado "${name}".`);
    throw error;
  }

  await auditAs(
    c,
    'product.updated',
    active !== (existing.active === 1)
      ? `${active ? 'Activó' : 'Desactivó'} el producto ${name}.`
      : `Actualizó el producto ${name}.`,
    {
      entity: 'product',
      entityId: id,
      metadata: {
        before: { priceCents: existing.price_cents, costCents: existing.cost_cents },
        after: { priceCents, costCents },
      },
    },
  );

  const updated = await one<ProductRow>(c.env.DB, 'SELECT * FROM products WHERE id = ? AND business_id = ?', id, businessId);
  return c.json({ product: updated ? serializeProduct(updated) : null });
});

products.delete('/:id', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const id = c.req.param('id');
  const existing = await one<ProductRow>(
    c.env.DB,
    'SELECT * FROM products WHERE id = ? AND business_id = ?',
    id,
    businessId,
  );
  if (!existing) throw notFoundError('El producto no existe.');

  // Si el producto ya aparece en ventas, se desactiva: el historial debe seguir siendo válido.
  const used = await scalar(
    c.env.DB,
    'SELECT COUNT(*) FROM sale_items WHERE product_id = ? AND business_id = ?',
    id,
    businessId,
  );

  if (used > 0) {
    await run(
      c.env.DB,
      'UPDATE products SET active = 0, updated_at = ? WHERE id = ? AND business_id = ?',
      nowIso(),
      id,
      businessId,
    );
    await auditAs(c, 'product.deleted', `Desactivó el producto ${existing.name} (tiene ventas registradas).`, {
      entity: 'product',
      entityId: id,
    });
    return c.json({ deleted: false, deactivated: true, salesUsingProduct: used });
  }

  await run(c.env.DB, 'DELETE FROM products WHERE id = ? AND business_id = ?', id, businessId);
  await auditAs(c, 'product.deleted', `Eliminó el producto ${existing.name}.`, {
    entity: 'product',
    entityId: id,
  });
  return c.json({ deleted: true, deactivated: false });
});

export default products;
