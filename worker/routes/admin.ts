import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { all, one, run, scalar } from '../lib/db';
import { badRequest, normalizeDate, notFoundError, nowIso, optText, readJson, todayInTz } from '../lib/core';
import { requireSuperadmin, revokeBusinessSessions } from '../lib/auth';
import { auditAs, logAudit, clientIp } from '../lib/audit';
import { expireStaleRequests } from '../lib/requests';
import { invitationState, type InvitationRow } from '../lib/invitations';
import { previousRange } from '../lib/core';

interface BusinessRow {
  id: string;
  name: string;
  owner_name: string;
  business_type: string;
  status: 'active' | 'suspended';
  created_at: string;
  updated_at: string;
  suspended_at: string | null;
  suspended_reason: string | null;
}

const admin = new Hono<AppEnv>();
admin.use('*', requireSuperadmin);

admin.get('/overview', async (c) => {
  await expireStaleRequests(c.env);
  const db = c.env.DB;
  const now = nowIso();
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const businessCounts = await one<{ total: number; active: number; suspended: number }>(
    db,
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
            SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) AS suspended
     FROM businesses`,
  );

  const requestCounts = await one<{ pending: number; expired: number; approved: number; rejected: number }>(
    db,
    `SELECT
       SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END) AS expired,
       SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
       SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected
     FROM access_requests`,
  );

  const invitations = await all<InvitationRow>(db, 'SELECT * FROM invitations ORDER BY created_at DESC LIMIT 500');
  const invitationCounts = {
    total: invitations.length,
    active: invitations.filter((row) => invitationState(row) === 'active').length,
  };

  const users = await scalar(db, "SELECT COUNT(*) FROM users WHERE role = 'business_admin'");
  const salesTotal = await scalar(db, "SELECT COUNT(*) FROM sales WHERE status = 'completed'");
  const salesWeek = await scalar(
    db,
    "SELECT COUNT(*) FROM sales WHERE status = 'completed' AND created_at >= ?",
    weekAgo,
  );

  const recent = await all<{
    id: string;
    action: string;
    description: string;
    actor_label: string | null;
    business_id: string | null;
    business_name: string | null;
    created_at: string;
  }>(
    db,
    `SELECT a.id, a.action, a.description, a.actor_label, a.business_id, b.name AS business_name, a.created_at
     FROM audit_logs a LEFT JOIN businesses b ON b.id = a.business_id
     ORDER BY a.created_at DESC LIMIT 12`,
  );

  const pendingPreview = await all<{
    id: string;
    business_name: string;
    owner_name: string;
    status: string;
    expires_at: string;
    created_at: string;
  }>(
    db,
    `SELECT id, business_name, owner_name, status, expires_at, created_at
     FROM access_requests WHERE status = 'pending' AND expires_at > ?
     ORDER BY created_at ASC LIMIT 5`,
    now,
  );

  return c.json({
    serverTime: now,
    businesses: {
      total: businessCounts?.total ?? 0,
      active: businessCounts?.active ?? 0,
      suspended: businessCounts?.suspended ?? 0,
    },
    requests: {
      pending: requestCounts?.pending ?? 0,
      expired: requestCounts?.expired ?? 0,
      approved: requestCounts?.approved ?? 0,
      rejected: requestCounts?.rejected ?? 0,
      pendingPreview: pendingPreview.map((row) => ({
        id: row.id,
        businessName: row.business_name,
        ownerName: row.owner_name,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        remainingSeconds: Math.max(0, Math.ceil((new Date(row.expires_at).getTime() - Date.now()) / 1000)),
      })),
    },
    invitations: invitationCounts,
    users: { businessAdmins: users },
    sales: { total: salesTotal, last7Days: salesWeek },
    activity: recent.map((row) => ({
      id: row.id,
      action: row.action,
      description: row.description,
      actorLabel: row.actor_label,
      businessId: row.business_id,
      businessName: row.business_name,
      createdAt: row.created_at,
    })),
  });
});

admin.get('/businesses', async (c) => {
  const status = c.req.query('status');
  const query = (c.req.query('q') ?? '').trim().toLowerCase();
  const conditions: string[] = ['1 = 1'];
  const params: (string | number)[] = [];

  if (status === 'active' || status === 'suspended') {
    conditions.push('b.status = ?');
    params.push(status);
  }
  if (query) {
    conditions.push('(lower(b.name) LIKE ? OR lower(b.owner_name) LIKE ? OR lower(COALESCE(u.email, u.phone)) LIKE ?)');
    params.push(`%${query}%`, `%${query}%`, `%${query}%`);
  }

  const rows = await all<{
    id: string;
    name: string;
    owner_name: string;
    business_type: string;
    status: 'active' | 'suspended';
    created_at: string;
    suspended_reason: string | null;
    admin_name: string | null;
    admin_email: string | null;
    admin_phone: string | null;
    sales_count: number;
    products_count: number;
    last_sale_at: string | null;
    last_closing_at: string | null;
    last_login_at: string | null;
    last_activity_at: string | null;
    sales_week: number;
  }>(
    c.env.DB,
    `SELECT b.id, b.name, b.owner_name, b.business_type, b.status, b.created_at, b.suspended_reason,
       u.full_name AS admin_name, u.email AS admin_email, u.phone AS admin_phone,
       (SELECT COUNT(*) FROM sales s WHERE s.business_id = b.id AND s.status = 'completed') AS sales_count,
       (SELECT COUNT(*) FROM products p WHERE p.business_id = b.id AND p.active = 1) AS products_count,
       (SELECT MAX(s.created_at) FROM sales s WHERE s.business_id = b.id) AS last_sale_at,
       (SELECT MAX(cs.closed_at) FROM cash_sessions cs WHERE cs.business_id = b.id AND cs.status = 'closed') AS last_closing_at,
       u.last_login_at,
       (SELECT MAX(a.created_at) FROM audit_logs a WHERE a.business_id = b.id) AS last_activity_at,
       (SELECT COUNT(*) FROM sales s WHERE s.business_id = b.id AND s.created_at >= ?) AS sales_week
     FROM businesses b
     LEFT JOIN users u ON u.business_id = b.id AND u.role = 'business_admin'
     WHERE ${conditions.join(' AND ')}
     ORDER BY b.created_at DESC
     LIMIT 300`,
    new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    ...params,
  );

  // El LEFT JOIN con usuarios podría duplicar filas; se consolida por negocio.
  const map = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const current = map.get(row.id);
    if (!current) {
      map.set(row.id, row);
    } else if ((row.last_login_at ?? '') > (current.last_login_at ?? '')) {
      map.set(row.id, row);
    }
  }

  return c.json({
    items: Array.from(map.values()).map((row) => ({
      id: row.id,
      name: row.name,
      ownerName: row.owner_name,
      businessType: row.business_type,
      status: row.status,
      suspendedReason: row.suspended_reason,
      createdAt: row.created_at,
      admin: { name: row.admin_name, email: row.admin_email, phone: row.admin_phone },
      metrics: {
        sales: row.sales_count,
        salesLast7Days: row.sales_week,
        activeProducts: row.products_count,
        lastSaleAt: row.last_sale_at,
        lastClosingAt: row.last_closing_at,
        lastLoginAt: row.last_login_at,
        lastActivityAt: row.last_activity_at,
      },
    })),
  });
});

admin.get('/businesses/:id', async (c) => {
  const id = c.req.param('id');
  const reason = optText(c.req.query('reason'), 'El motivo', { max: 200 });
  const business = await one<BusinessRow>(c.env.DB, 'SELECT * FROM businesses WHERE id = ?', id);
  if (!business) throw notFoundError('El negocio no existe.');

  await logAudit(c.env, {
    businessId: id,
    actorUserId: c.get('auth')!.id,
    actorRole: c.get('auth')!.role,
    actorLabel: c.get('auth')!.fullName,
    action: 'business.viewed',
    entity: 'business',
    entityId: id,
    description: `Consultó la información de ${business.name} desde la consola de plataforma.`,
    metadata: { reason: reason ?? 'supervisión' },
    ip: clientIp(c),
  });

  const adminUser = await one<{
    id: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    last_login_at: string | null;
    created_at: string;
  }>(
    c.env.DB,
    `SELECT id, full_name, email, phone, last_login_at, created_at FROM users
     WHERE business_id = ? AND role = 'business_admin' ORDER BY created_at ASC LIMIT 1`,
    id,
  );

  const metrics = await one<{
    sales: number;
    revenue: number;
    cost: number;
    products: number;
    active_products: number;
    customers_last7: number;
    sales_last7: number;
    revenue_last7: number;
  }>(
    c.env.DB,
    `SELECT
       (SELECT COUNT(*) FROM sales s WHERE s.business_id = ? AND s.status = 'completed') AS sales,
       (SELECT COALESCE(SUM(s.total_cents - s.refunded_cents), 0) FROM sales s WHERE s.business_id = ? AND s.status = 'completed') AS revenue,
       (SELECT COALESCE(SUM(s.cost_cents - s.refunded_cost_cents), 0) FROM sales s WHERE s.business_id = ? AND s.status = 'completed') AS cost,
       (SELECT COUNT(*) FROM products p WHERE p.business_id = ?) AS products,
       (SELECT COUNT(*) FROM products p WHERE p.business_id = ? AND p.active = 1) AS active_products,
       (SELECT COUNT(DISTINCT s.business_date) FROM sales s WHERE s.business_id = ? AND s.created_at >= ?) AS customers_last7,
       (SELECT COUNT(*) FROM sales s WHERE s.business_id = ? AND s.created_at >= ?) AS sales_last7,
       (SELECT COALESCE(SUM(s.total_cents - s.refunded_cents), 0) FROM sales s WHERE s.business_id = ? AND s.created_at >= ?) AS revenue_last7`,
    id,
    id,
    id,
    id,
    id,
    id,
    new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    id,
    new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    id,
    new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
  );

  const openSession = await one<{ id: string; opening_cents: number; opened_at: string }>(
    c.env.DB,
    "SELECT id, opening_cents, opened_at FROM cash_sessions WHERE business_id = ? AND status = 'open'",
    id,
  );

  const recentSales = await all<{
    ticket_number: number;
    total_cents: number;
    created_at: string;
    payment_method: string;
    status: string;
  }>(
    c.env.DB,
    `SELECT ticket_number, total_cents, created_at, payment_method, status FROM sales
     WHERE business_id = ? ORDER BY created_at DESC LIMIT 8`,
    id,
  );

  const recentActivity = await all<{
    id: string;
    action: string;
    description: string;
    actor_label: string | null;
    created_at: string;
  }>(
    c.env.DB,
    `SELECT id, action, description, actor_label, created_at FROM audit_logs
     WHERE business_id = ? ORDER BY created_at DESC LIMIT 15`,
    id,
  );

  return c.json({
    business: {
      id: business.id,
      name: business.name,
      ownerName: business.owner_name,
      businessType: business.business_type,
      status: business.status,
      createdAt: business.created_at,
      suspendedAt: business.suspended_at,
      suspendedReason: business.suspended_reason,
    },
    admin: adminUser
      ? {
          id: adminUser.id,
          name: adminUser.full_name,
          email: adminUser.email,
          phone: adminUser.phone,
          lastLoginAt: adminUser.last_login_at,
          createdAt: adminUser.created_at,
        }
      : null,
    metrics: {
      sales: metrics?.sales ?? 0,
      revenueCents: metrics?.revenue ?? 0,
      costCents: metrics?.cost ?? 0,
      profitCents: (metrics?.revenue ?? 0) - (metrics?.cost ?? 0),
      products: metrics?.products ?? 0,
      activeProducts: metrics?.active_products ?? 0,
      activeDaysLast7: metrics?.customers_last7 ?? 0,
      salesLast7Days: metrics?.sales_last7 ?? 0,
      revenueLast7DaysCents: metrics?.revenue_last7 ?? 0,
    },
    cash: openSession
      ? {
          open: true,
          openedAt: openSession.opened_at,
          openingCents: openSession.opening_cents,
          expectedCents:
            openSession.opening_cents +
            (await scalar(
              c.env.DB,
              "SELECT COALESCE(SUM(amount_cents), 0) FROM cash_movements WHERE session_id = ? AND method = 'cash'",
              openSession.id,
            )),
        }
      : { open: false, openedAt: null, openingCents: 0, expectedCents: 0 },
    recentSales: recentSales.map((row) => ({
      number: row.ticket_number,
      totalCents: row.total_cents,
      createdAt: row.created_at,
      paymentMethod: row.payment_method,
      status: row.status,
    })),
    recentActivity,
  });
});

admin.post('/businesses/:id/suspend', async (c) => {
  const id = c.req.param('id');
  const business = await one<BusinessRow>(c.env.DB, 'SELECT * FROM businesses WHERE id = ?', id);
  if (!business) throw notFoundError('El negocio no existe.');
  if (business.status === 'suspended') throw badRequest('El negocio ya está suspendido.');
  const body = await readJson(c);
  const reason = optText(body.reason, 'El motivo', { max: 300 }) ?? 'Sin motivo especificado';

  await run(
    c.env.DB,
    'UPDATE businesses SET status = ?, suspended_at = ?, suspended_reason = ?, updated_at = ? WHERE id = ?',
    'suspended',
    nowIso(),
    reason,
    nowIso(),
    id,
  );
  await revokeBusinessSessions(c.env, id);
  await auditAs(c, 'business.suspended', `Suspendió el negocio ${business.name}.`, {
    businessId: id,
    entity: 'business',
    entityId: id,
    metadata: { reason },
  });

  return c.json({ ok: true });
});

admin.post('/businesses/:id/reactivate', async (c) => {
  const id = c.req.param('id');
  const business = await one<BusinessRow>(c.env.DB, 'SELECT * FROM businesses WHERE id = ?', id);
  if (!business) throw notFoundError('El negocio no existe.');
  if (business.status === 'active') throw badRequest('El negocio ya está activo.');

  await run(
    c.env.DB,
    "UPDATE businesses SET status = 'active', suspended_at = NULL, suspended_reason = NULL, updated_at = ? WHERE id = ?",
    nowIso(),
    id,
  );
  await auditAs(c, 'business.reactivated', `Reactivó el negocio ${business.name}.`, {
    businessId: id,
    entity: 'business',
    entityId: id,
  });

  return c.json({ ok: true });
});

admin.get('/activity', async (c) => {
  const businessId = c.req.query('businessId');
  const from = c.req.query('from') ? normalizeDate(c.req.query('from'), 'La fecha inicial') : null;
  const to = c.req.query('to') ? normalizeDate(c.req.query('to'), 'La fecha final') : null;
  const action = c.req.query('action');
  const limit = Math.min(300, Math.max(1, Number(c.req.query('limit') ?? 100) || 100));

  const conditions: string[] = ['1 = 1'];
  const params: (string | number)[] = [];

  if (businessId) {
    conditions.push('a.business_id = ?');
    params.push(businessId);
  }
  if (from) {
    conditions.push('a.created_at >= ?');
    params.push(`${from}T00:00:00.000Z`);
  }
  if (to) {
    conditions.push('a.created_at <= ?');
    params.push(`${to}T23:59:59.999Z`);
  }
  if (action) {
    conditions.push('a.action LIKE ?');
    params.push(`${action}%`);
  }

  const rows = await all<{
    id: string;
    action: string;
    description: string;
    actor_label: string | null;
    actor_role: string | null;
    business_id: string | null;
    business_name: string | null;
    entity: string | null;
    created_at: string;
    metadata: string | null;
  }>(
    c.env.DB,
    `SELECT a.id, a.action, a.description, a.actor_label, a.actor_role, a.business_id,
            b.name AS business_name, a.entity, a.created_at, a.metadata
     FROM audit_logs a LEFT JOIN businesses b ON b.id = a.business_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY a.created_at DESC
     LIMIT ?`,
    ...params,
    limit,
  );

  const businesses = await all<{ id: string; name: string }>(
    c.env.DB,
    'SELECT id, name FROM businesses ORDER BY name ASC',
  );

  return c.json({
    items: rows.map((row) => ({
      id: row.id,
      action: row.action,
      description: row.description,
      actorLabel: row.actor_label,
      actorRole: row.actor_role,
      businessId: row.business_id,
      businessName: row.business_name,
      entity: row.entity,
      createdAt: row.created_at,
      metadata: row.metadata ? JSON.parse(row.metadata) : null,
    })),
    businesses,
    today: todayInTz(),
  });
});

/** Comparación rápida de actividad (usada por el panel global). */
admin.get('/activity/summary', async (c) => {
  const today = todayInTz();
  const previous = previousRange({ from: today, to: today });
  const salesToday = await scalar(
    c.env.DB,
    "SELECT COUNT(*) FROM sales WHERE status = 'completed' AND business_date = ?",
    today,
  );
  const salesYesterday = await scalar(
    c.env.DB,
    "SELECT COUNT(*) FROM sales WHERE status = 'completed' AND business_date = ?",
    previous.from,
  );
  return c.json({ today, salesToday, salesYesterday });
});

export default admin;
