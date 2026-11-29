import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { all, batch, one, run, scalar, stmt } from '../lib/db';
import { ApiError, badRequest, jsonError, nowIso, readJson, uid } from '../lib/core';
import {
  assertPasswordPolicy,
  assertLoginAllowed,
  clearSessionCookie,
  createSession,
  ensurePlatformInitialized,
  hashPassword,
  normalizeEmail,
  parseIdentifier,
  randomToken,
  recordLoginAttempt,
  requireAuth,
  revokeSession,
  revokeUserSessions,
  sessionFromRequest,
  setSessionCookie,
  sha256Hex,
  verifyPassword,
} from '../lib/auth';
import { auditAs, clientIp, logAudit } from '../lib/audit';
import { sendNotification } from '../lib/notify';

interface UserRow {
  id: string;
  business_id: string | null;
  email: string | null;
  phone: string | null;
  password_hash: string;
  password_salt: string;
  role: 'superadmin' | 'business_admin';
  full_name: string;
  status: 'active' | 'disabled';
}

interface BusinessRow {
  id: string;
  name: string;
  owner_name: string;
  business_type: string;
  status: 'active' | 'suspended';
}

async function loadBusiness(db: Hyperdrive, businessId: string | null): Promise<BusinessRow | null> {
  if (!businessId) return null;
  return one<BusinessRow>(
    db,
    'SELECT id, name, owner_name, business_type, status FROM businesses WHERE id = ?',
    businessId,
  );
}

async function userPayload(db: Hyperdrive, user: UserRow, businessId: string | null) {
  const business = await loadBusiness(db, businessId);
  return {
    id: user.id,
    role: user.role,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    business: business
      ? {
          id: business.id,
          name: business.name,
          ownerName: business.owner_name,
          businessType: business.business_type,
          status: business.status,
        }
      : null,
  };
}

const auth = new Hono<AppEnv>();

auth.post('/login', async (c) => {
  await ensurePlatformInitialized(c.env);
  const body = await readJson(c);
  const identifier = parseIdentifier(body.identifier);
  const password = typeof body.password === 'string' ? body.password : '';
  const lookup = identifier.email ?? identifier.phone ?? '';
  const ip = clientIp(c);

  await assertLoginAllowed(c.env, lookup, ip);

  const user = await one<UserRow>(
    c.env.DB,
    identifier.email
      ? 'SELECT * FROM users WHERE lower(email) = ?'
      : 'SELECT * FROM users WHERE phone = ?',
    lookup,
  );

  let valid = false;
  if (user) {
    valid = await verifyPassword(password, user.password_hash, user.password_salt);
  } else {
    // Mismo costo de cómputo cuando la cuenta no existe (no se filtra su existencia).
    await hashPassword(password);
  }

  if (!user || !valid) {
    await recordLoginAttempt(c.env, lookup, ip, false);
    await logAudit(c.env, {
      action: 'auth.login_failed',
      description: 'Intento de inicio de sesión sin credenciales válidas.',
      metadata: { identifier: lookup },
      ip,
    });
    return jsonError(401, 'El correo o la contraseña no son correctos.', 'invalid_credentials');
  }

  if (user.status !== 'active') {
    return jsonError(403, 'Esta cuenta está desactivada. Contacta al equipo de Acerca.', 'account_disabled');
  }

  const business = await loadBusiness(c.env.DB, user.business_id);
  if (user.role === 'business_admin' && !business) {
    return jsonError(403, 'Esta cuenta no tiene un negocio asociado.', 'no_business');
  }

  if (business && business.status === 'suspended') {
    await logAudit(c.env, {
      businessId: business.id,
      actorUserId: user.id,
      actorRole: user.role,
      actorLabel: user.full_name,
      action: 'auth.login_blocked',
      entity: 'business',
      entityId: business.id,
      description: `Intento de acceso de un negocio suspendido (${business.name}).`,
      ip,
    });
    return jsonError(
      403,
      'El acceso de este negocio está suspendido. Contacta al equipo de Acerca para revisar la situación.',
      'business_suspended',
    );
  }

  await recordLoginAttempt(c.env, lookup, ip, true);
  const token = await createSession(c.env, user.id, ip, c.req.header('user-agent') ?? null);
  setSessionCookie(c, token);
  await run(c.env.DB, 'UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?', nowIso(), nowIso(), user.id);

  await logAudit(c.env, {
    businessId: user.business_id,
    actorUserId: user.id,
    actorRole: user.role,
    actorLabel: user.full_name,
    action: 'auth.login',
    entity: 'user',
    entityId: user.id,
    description: `${user.full_name} inició sesión.`,
    ip,
  });

  return c.json({ user: await userPayload(c.env.DB, user, user.business_id) });
});

auth.get('/me', async (c) => {
  await ensurePlatformInitialized(c.env);
  const session = await sessionFromRequest(c);
  if (!session) return jsonError(401, 'Tu sesión expiró. Inicia sesión de nuevo.', 'unauthenticated');
  c.set('auth', session);
  const user = await one<UserRow>(c.env.DB, 'SELECT * FROM users WHERE id = ?', session.id);
  if (!user) return jsonError(401, 'Tu sesión expiró. Inicia sesión de nuevo.', 'unauthenticated');
  return c.json({ user: await userPayload(c.env.DB, user, user.business_id) });
});

auth.post('/logout', async (c) => {
  const session = c.get('auth');
  if (session) {
    await revokeSession(c.env, session.sessionId);
    await logAudit(c.env, {
      businessId: session.businessId,
      actorUserId: session.id,
      actorRole: session.role,
      actorLabel: session.fullName,
      action: 'auth.logout',
      description: `${session.fullName} cerró sesión.`,
      ip: clientIp(c),
    });
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

auth.post('/change-password', requireAuth, async (c) => {
  const authUser = c.get('auth')!;
  const body = await readJson(c);
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = assertPasswordPolicy(body.newPassword);
  const user = await one<UserRow>(c.env.DB, 'SELECT * FROM users WHERE id = ?', authUser.id);
  if (!user) throw new ApiError(404, 'La cuenta no existe.');
  if (!(await verifyPassword(currentPassword, user.password_hash, user.password_salt))) {
    throw new ApiError(400, 'La contraseña actual no es correcta.');
  }
  if (newPassword === currentPassword) {
    throw new ApiError(400, 'La nueva contraseña debe ser diferente a la actual.');
  }
  const { hash, salt } = await hashPassword(newPassword);
  await batch(c.env.DB, [
    stmt(
      'UPDATE users SET password_hash = ?, password_salt = ?, password_changed_at = ?, updated_at = ? WHERE id = ?',
      hash,
      salt,
      nowIso(),
      nowIso(),
      user.id,
    ),
    stmt(
      'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id <> ? AND revoked_at IS NULL',
      nowIso(),
      user.id,
      authUser.sessionId,
    ),
  ]);
  await auditAs(c, 'auth.password_changed', 'Cambió su contraseña.');
  return c.json({ ok: true });
});

auth.post('/forgot-password', async (c) => {
  await ensurePlatformInitialized(c.env);
  const body = await readJson(c);
  const ip = clientIp(c);
  const generic = {
    ok: true,
    message: 'Si la cuenta existe, generamos un enlace de recuperación válido por 30 minutos.',
  };

  let identifier;
  try {
    identifier = parseIdentifier(body.identifier);
  } catch {
    return c.json(generic);
  }

  const lookup = identifier.email ?? identifier.phone ?? '';
  const recent = await scalar(
    c.env.DB,
    `SELECT COUNT(*) FROM password_resets WHERE requested_ip = ? AND created_at >= ?`,
    ip,
    new Date(Date.now() - 15 * 60 * 1000).toISOString(),
  );
  if (recent >= 5) {
    return c.json(generic);
  }

  const user = await one<UserRow>(
    c.env.DB,
    identifier.email ? 'SELECT * FROM users WHERE lower(email) = ?' : 'SELECT * FROM users WHERE phone = ?',
    lookup,
  );

  if (!user || user.status !== 'active') return c.json(generic);

  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = nowIso();
  const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  await run(c.env.DB, 'DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL', user.id);
  await run(
    c.env.DB,
    'INSERT INTO password_resets (id, user_id, token_hash, created_at, expires_at, requested_ip) VALUES (?, ?, ?, ?, ?, ?)',
    uid(),
    user.id,
    tokenHash,
    now,
    expires,
    ip,
  );

  const origin = c.req.header('origin') ?? new URL(c.req.url).origin;
  const resetUrl = `${origin}/restablecer/${token}`;
  await sendNotification(
    c.env,
    { email: user.email, phone: user.phone },
    'Recupera tu acceso a Acerca',
    `Abre este enlace para crear una nueva contraseña (válido 30 minutos): ${resetUrl}`,
  );

  await logAudit(c.env, {
    businessId: user.business_id,
    actorUserId: user.id,
    actorRole: user.role,
    actorLabel: user.full_name,
    action: 'auth.password_reset_requested',
    description: 'Solicitó recuperación de contraseña.',
    ip,
  });

  if (c.env.APP_ENV !== 'production' && c.env.APP_ENV === 'development') {
    return c.json({ ...generic, devResetUrl: resetUrl });
  }
  return c.json(generic);
});

auth.post('/reset-password', async (c) => {
  const body = await readJson(c);
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (!token) throw badRequest('El enlace de recuperación no es válido.');
  const password = assertPasswordPolicy(body.password);
  const tokenHash = await sha256Hex(token);

  const reset = await one<{ id: string; user_id: string; expires_at: string; used_at: string | null }>(
    c.env.DB,
    'SELECT * FROM password_resets WHERE token_hash = ?',
    tokenHash,
  );
  if (!reset || reset.used_at || reset.expires_at <= nowIso()) {
    throw new ApiError(400, 'El enlace de recuperación no es válido o ya expiró.');
  }

  const user = await one<UserRow>(c.env.DB, 'SELECT * FROM users WHERE id = ?', reset.user_id);
  if (!user || user.status !== 'active') throw new ApiError(400, 'La cuenta no está disponible.');

  const { hash, salt } = await hashPassword(password);
  await batch(c.env.DB, [
    stmt(
      'UPDATE users SET password_hash = ?, password_salt = ?, password_changed_at = ?, updated_at = ? WHERE id = ?',
      hash,
      salt,
      nowIso(),
      nowIso(),
      user.id,
    ),
    stmt('UPDATE password_resets SET used_at = ? WHERE id = ?', nowIso(), reset.id),
  ]);
  await revokeUserSessions(c.env, user.id);
  await logAudit(c.env, {
    businessId: user.business_id,
    actorUserId: user.id,
    actorRole: user.role,
    actorLabel: user.full_name,
    action: 'auth.password_reset',
    description: 'Restableció su contraseña con un enlace de recuperación.',
    ip: clientIp(c),
  });

  return c.json({ ok: true });
});

/** Cambio de correo/teléfono de contacto del administrador. */
auth.patch('/profile', requireAuth, async (c) => {
  const authUser = c.get('auth')!;
  const body = await readJson(c);
  const name = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  if (name.length < 2 || name.length > 80) throw badRequest('Escribe tu nombre completo.');
  await run(c.env.DB, 'UPDATE users SET full_name = ?, updated_at = ? WHERE id = ?', name, nowIso(), authUser.id);
  await auditAs(c, 'user.updated', 'Actualizó su nombre de contacto.');
  return c.json({ ok: true });
});

export default auth;
