import { Hono } from 'hono';
import type { AppEnv } from './types';
import { ApiError, jsonError } from './lib/core';
import { one } from './lib/db';
import { attachAuth, ensurePlatformInitialized } from './lib/auth';
import { ensureSchema } from './lib/schema';
import authRoutes from './routes/auth';
import products from './routes/products';
import saleRoutes from './routes/sales';
import cashRoutes from './routes/cash';
import analyticsRoutes from './routes/analytics';
import workspaceRoutes from './routes/workspace';
import adminRoutes from './routes/admin';
import adminInvitations, { publicInvitations } from './routes/invitations';
import adminRequests, { publicRequests } from './routes/requests';

const app = new Hono<AppEnv>();

app.use('/api/*', async (c, next) => {
  await ensureSchema(c.env);
  await next();
});

app.use('/api/*', attachAuth);

/** Defensa CSRF adicional: las mutaciones deben venir del mismo origen. */
app.use('/api/*', async (c, next) => {
  const method = c.req.method;
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const origin = c.req.header('origin');
    if (origin) {
      try {
        if (new URL(origin).host !== new URL(c.req.url).host) {
          return jsonError(403, 'Origen no permitido.', 'bad_origin');
        }
      } catch {
        return jsonError(403, 'Origen no permitido.', 'bad_origin');
      }
    }
  }
  await next();
});

app.use('/api/*', async (c, next) => {
  await next();
  c.header('x-content-type-options', 'nosniff');
  c.header('referrer-policy', 'no-referrer');
  c.header('cache-control', 'no-store');
});

app.get('/api/health', (c) => c.json({ ok: true, service: 'acerca', time: new Date().toISOString() }));

app.get('/api/platform', async (c) => {
  await ensurePlatformInitialized(c.env);
  const superadmins = await one<{ total: number }>(
    c.env.DB,
    "SELECT COUNT(*) AS total FROM users WHERE role = 'superadmin'",
  );
  return c.json({
    name: 'Acerca',
    initialized: (superadmins?.total ?? 0) > 0,
  });
});

app.route('/api/auth', authRoutes);
app.route('/api/invitations', publicInvitations);
app.route('/api/requests', publicRequests);
app.route('/api/admin/invitations', adminInvitations);
app.route('/api/admin/requests', adminRequests);
app.route('/api/admin', adminRoutes);
app.route('/api/products', products);
app.route('/api/sales', saleRoutes);
app.route('/api/cash', cashRoutes);
app.route('/api/analytics', analyticsRoutes);
app.route('/api', workspaceRoutes);

app.notFound((c) => {
  const path = new URL(c.req.url).pathname;
  if (path.startsWith('/api/')) return jsonError(404, 'Ruta no encontrada.');
  if (c.env.ASSETS) return c.env.ASSETS.fetch(c.req.raw);
  return jsonError(404, 'No encontrado.');
});

app.onError((error, c) => {
  if (error instanceof ApiError) return jsonError(error.status, error.message);
  console.error('Error inesperado en la API:', error);
  return jsonError(500, 'Ocurrió un error inesperado. Intenta de nuevo.');
});

export default app;
