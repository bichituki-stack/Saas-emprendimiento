import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { all, batch, one, run, scalar, stmt } from '../lib/db';
import type { SqlStatement } from '../lib/db';
import { addDays, conflict, readJson, reqInt, reqText, todayInTz, uid } from '../lib/core';
import { requireTenant } from '../lib/auth';
import { auditAs } from '../lib/audit';
import { BUSINESS_TYPES } from '../lib/invitations';

const workspace = new Hono<AppEnv>();
workspace.use('*', requireTenant);

async function businessPayload(db: Hyperdrive, businessId: string) {
  const business = await one<{
    id: string;
    name: string;
    owner_name: string;
    business_type: string;
    status: string;
    created_at: string;
  }>(db, 'SELECT id, name, owner_name, business_type, status, created_at FROM businesses WHERE id = ?', businessId);
  const demoProducts = await scalar(db, 'SELECT COUNT(*) FROM products WHERE business_id = ? AND is_demo = 1', businessId);
  const demoSales = await scalar(db, 'SELECT COUNT(*) FROM sales WHERE business_id = ? AND is_demo = 1', businessId);

  return {
    business: business
      ? {
          id: business.id,
          name: business.name,
          ownerName: business.owner_name,
          businessType: business.business_type,
          status: business.status,
          createdAt: business.created_at,
        }
      : null,
    demoData: { products: demoProducts, sales: demoSales },
    businessTypes: BUSINESS_TYPES,
    today: todayInTz(),
  };
}

workspace.get('/settings', async (c) => {
  const auth = c.get('auth')!;
  return c.json({
    ...(await businessPayload(c.env.DB, auth.businessId!)),
    account: {
      fullName: auth.fullName,
      email: auth.email,
      phone: auth.phone,
      role: auth.role,
    },
  });
});

workspace.patch('/business', async (c) => {
  const auth = c.get('auth')!;
  const businessId = auth.businessId!;
  const body = await readJson(c);
  const current = await one<{ name: string; owner_name: string; business_type: string }>(
    c.env.DB,
    'SELECT name, owner_name, business_type FROM businesses WHERE id = ?',
    businessId,
  );
  if (!current) throw conflict('El negocio no existe.');

  const name = body.name === undefined ? current.name : reqText(body.name, 'El nombre del negocio', { min: 2, max: 80 });
  const ownerName =
    body.ownerName === undefined
      ? current.owner_name
      : reqText(body.ownerName, 'El nombre del responsable', { min: 2, max: 80 });
  const businessType =
    body.businessType === undefined
      ? current.business_type
      : reqText(body.businessType, 'El tipo de negocio', { max: 60 });

  await run(
    c.env.DB,
    'UPDATE businesses SET name = ?, owner_name = ?, business_type = ?, updated_at = ? WHERE id = ?',
    name,
    ownerName,
    businessType,
    new Date().toISOString(),
    businessId,
  );

  await auditAs(c, 'business.updated', 'Actualizó la información de su negocio.', {
    entity: 'business',
    entityId: businessId,
    metadata: { name, businessType },
  });

  return c.json(await businessPayload(c.env.DB, businessId));
});

/* --------------------------- Datos de demostración ------------------------- */

interface DemoProduct {
  name: string;
  category: string;
  cost: number;
  price: number;
  weight: number;
}

const DEMO_CATALOG: DemoProduct[] = [
  { name: 'Hamburguesa clásica', category: 'Hamburguesas', cost: 2800, price: 6500, weight: 30 },
  { name: 'Hamburguesa doble', category: 'Hamburguesas', cost: 4200, price: 8500, weight: 16 },
  { name: 'Hot dog', category: 'Hot dogs', cost: 1500, price: 3500, weight: 14 },
  { name: 'Papas fritas', category: 'Complementos', cost: 900, price: 3500, weight: 20 },
  { name: 'Dedos de queso', category: 'Complementos', cost: 1800, price: 4500, weight: 7 },
  { name: 'Refresco', category: 'Bebidas', cost: 800, price: 2000, weight: 28 },
  { name: 'Agua natural', category: 'Bebidas', cost: 500, price: 1500, weight: 12 },
  { name: 'Café americano', category: 'Bebidas', cost: 600, price: 2500, weight: 9 },
];

function pickWeighted<T extends { weight: number }>(items: T[]): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let ticket = Math.random() * total;
  for (const item of items) {
    ticket -= item.weight;
    if (ticket <= 0) return item;
  }
  return items[items.length - 1];
}

workspace.post('/demo/seed', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const existing = await scalar(
    c.env.DB,
    'SELECT COUNT(*) FROM products WHERE business_id = ? AND is_demo = 1',
    businessId,
  );
  if (existing > 0) throw conflict('Ya existen datos de demostración en este negocio.');

  const body = await readJson(c).catch(() => ({}) as Record<string, unknown>);
  const requestedDays = body.days === undefined ? 28 : reqInt(body.days, 'Los días', { min: 7, max: 90 });
  const today = todayInTz();
  const now = new Date();
  const statements: SqlStatement[] = [];
  const products = DEMO_CATALOG.map((item) => ({ ...item, id: uid() }));

  for (const product of products) {
    statements.push(
      stmt(
        `INSERT INTO products (id, business_id, name, description, category, cost_cents, price_cents, active, is_demo, created_at, updated_at)
         VALUES (?, ?, ?, NULL, ?, ?, ?, 1, 1, ?, ?)`,
        product.id,
        businessId,
        product.name,
        product.category,
        product.cost,
        product.price,
        now.toISOString(),
        now.toISOString(),
      ),
    );
  }

  let internalNumber = (await scalar(c.env.DB, 'SELECT COALESCE(MAX(number), 0) FROM sales')) + 1;
  let ticketNumber = (await scalar(
    c.env.DB,
    'SELECT COALESCE(MAX(ticket_number), 0) FROM sales WHERE business_id = ?',
    businessId,
  )) + 1;
  let salesCreated = 0;

  for (let offset = requestedDays - 1; offset >= 0; offset -= 1) {
    const date = addDays(today, -offset);
    const weekday = new Date(`${date}T12:00:00.000Z`).getUTCDay();
    const base = weekday === 0 ? 8 : weekday === 6 ? 20 : 14;
    const ticketCount = Math.max(2, Math.round(base * (0.75 + Math.random() * 0.55)));

    for (let i = 0; i < ticketCount; i += 1) {
      const lineCount = 1 + Math.floor(Math.random() * 3);
      const chosen = new Map<string, { product: (typeof products)[number]; quantity: number }>();
      for (let line = 0; line < lineCount; line += 1) {
        const product = pickWeighted(products);
        const quantity = Math.random() < 0.18 ? 2 + Math.floor(Math.random() * 2) : 1;
        const current = chosen.get(product.id);
        chosen.set(product.id, { product, quantity: Math.min(9, (current?.quantity ?? 0) + quantity) });
      }

      let subtotal = 0;
      let cost = 0;
      for (const entry of chosen.values()) {
        subtotal += entry.product.price * entry.quantity;
        cost += entry.product.cost * entry.quantity;
      }

      const hour = 12 + Math.floor(Math.random() * 10);
      const minute = Math.floor(Math.random() * 60);
      const [year, month, day] = date.split('-').map(Number);
      const createdAt = new Date(Date.UTC(year, month - 1, day, hour + 6, minute)).toISOString();

      const roll = Math.random();
      const method = roll < 0.62 ? 'cash' : roll < 0.82 ? 'transfer' : roll < 0.96 ? 'card' : 'other';
      const saleId = uid();
      const ticket = ticketNumber;

      statements.push(
        stmt(
          `INSERT INTO sales (id, business_id, number, ticket_number, created_at, business_date, session_id,
            payment_method, subtotal_cents, discount_cents, total_cents, cost_cents, profit_cents,
            refunded_cents, refunded_cost_cents, status, notes, is_demo)
           VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, 0, ?, ?, ?, 0, 0, 'completed', NULL, 1)`,
          saleId,
          businessId,
          internalNumber,
          ticket,
          createdAt,
          date,
          method,
          subtotal,
          subtotal,
          cost,
          subtotal - cost,
        ),
      );

      for (const entry of chosen.values()) {
        statements.push(
          stmt(
            `INSERT INTO sale_items (id, business_id, sale_id, product_id, product_name, category, quantity,
              unit_price_cents, unit_cost_cents, discount_cents, returned_qty, refunded_amount_cents)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0)`,
            uid(),
            businessId,
            saleId,
            entry.product.id,
            entry.product.name,
            entry.product.category,
            entry.quantity,
            entry.product.price,
            entry.product.cost,
          ),
        );
      }

      statements.push(
        stmt(
          `INSERT INTO cash_movements (id, business_id, session_id, sale_id, return_id, type, method, amount_cents,
            description, created_at, business_date, is_demo)
           VALUES (?, ?, NULL, ?, NULL, 'sale', ?, ?, ?, ?, ?, 1)`,
          uid(),
          businessId,
          saleId,
          method,
          subtotal,
          `Venta #${ticket} · demostración`,
          createdAt,
          date,
        ),
      );

      internalNumber += 1;
      ticketNumber += 1;
      salesCreated += 1;
    }
  }

  for (let i = 0; i < statements.length; i += 60) {
    await batch(c.env.DB, statements.slice(i, i + 60));
  }

  await auditAs(
    c,
    'demo.seeded',
    `Cargó ${salesCreated} ventas de demostración para probar el sistema.`,
    { metadata: { products: products.length, sales: salesCreated, days: requestedDays } },
  );

  return c.json({ ok: true, products: products.length, sales: salesCreated, days: requestedDays }, 201);
});

workspace.delete('/demo', async (c) => {
  const businessId = c.get('auth')!.businessId!;
  const removed = await scalar(c.env.DB, 'SELECT COUNT(*) FROM sales WHERE business_id = ? AND is_demo = 1', businessId);

  await batch(c.env.DB, [
    stmt(
      `DELETE FROM sale_return_items WHERE return_id IN
         (SELECT id FROM sale_returns WHERE business_id = ? AND is_demo = 1)`,
      businessId,
    ),
    stmt('DELETE FROM sale_returns WHERE business_id = ? AND is_demo = 1', businessId),
    stmt('DELETE FROM cash_movements WHERE business_id = ? AND is_demo = 1', businessId),
    stmt(
      'DELETE FROM sale_items WHERE business_id = ? AND sale_id IN (SELECT id FROM sales WHERE business_id = ? AND is_demo = 1)',
      businessId,
      businessId,
    ),
    stmt('DELETE FROM sales WHERE business_id = ? AND is_demo = 1', businessId),
    stmt('DELETE FROM cash_sessions WHERE business_id = ? AND is_demo = 1', businessId),
    stmt('DELETE FROM products WHERE business_id = ? AND is_demo = 1', businessId),
  ]);

  await auditAs(c, 'demo.cleared', 'Eliminó los datos de demostración de su negocio.', {
    metadata: { removedSales: removed },
  });

  return c.json({ ok: true, removedSales: removed });
});

export default workspace;
