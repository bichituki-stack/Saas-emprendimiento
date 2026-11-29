import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { all, batch, isUniqueViolation, one, run, scalar, stmt } from '../lib/db';
import {
  ApiError,
  badRequest,
  conflict,
  notFoundError,
  nowIso,
  oneOf,
  optText,
  readJson,
  reqText,
  uid,
} from '../lib/core';
import { assertPasswordPolicy, hashPassword, parseIdentifier, requireSuperadmin } from '../lib/auth';
import { auditAs, clientIp, logAudit } from '../lib/audit';
import {
  ACCESS_REQUEST_TTL_MS,
  BUSINESS_TYPES,
  remainingSeconds,
  requireActiveInvitation,
} from '../lib/invitations';
import { expireStaleRequests, type AccessRequestRow } from '../lib/requests';
import { sendNotification } from '../lib/notify';

function serializeRequest(row: AccessRequestRow) {
  return {
    id: row.id,
    businessName: row.business_name,
    ownerName: row.owner_name,
    businessType: row.business_type,
    email: row.email,
    phone: row.phone,
    status: row.status,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    remainingSeconds: row.status === 'pending' ? remainingSeconds(row.expires_at) : 0,
    reviewedAt: row.reviewed_at,
    rejectionReason: row.rejection_reason,
    invitationCode: row.invitation_code,
    businessId: row.business_id,
  };
}

/* --------------------------------- Público --------------------------------- */

export const publicRequests = new Hono<AppEnv>();

publicRequests.post('/', async (c) => {
  const ip = clientIp(c);
  const recent = await scalar(
    c.env.DB,
    'SELECT COUNT(*) FROM access_requests WHERE ip = ? AND created_at >= ?',
    ip,
    new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  );
  if (recent >= 10) {
    throw new ApiError(429, 'Demasiadas solicitudes desde esta conexión. Intenta más tarde.');
  }

  const body = await readJson(c);
  const code = reqText(body.invitationCode, 'El código de invitación', { max: 120 });
  const invitation = await requireActiveInvitation(c.env, code);

  const identifier = parseIdentifier(body.identifier);
  const password = assertPasswordPolicy(body.password);
  if (typeof body.passwordConfirm === 'string' && body.passwordConfirm !== password) {
    throw badRequest('Las contraseñas no coinciden.');
  }
  const businessName = reqText(body.businessName, 'El nombre del negocio', { min: 2, max: 80 });
  const ownerName = reqText(body.ownerName, 'El nombre del responsable', { min: 2, max: 80 });
  const businessType = oneOf(body.businessType, 'El tipo de negocio', BUSINESS_TYPES);

  const existingUser = identifier.email
    ? await scalar(c.env.DB, 'SELECT COUNT(*) FROM users WHERE lower(email) = ?', identifier.email)
    : await scalar(c.env.DB, 'SELECT COUNT(*) FROM users WHERE phone = ?', identifier.phone);
  if (existingUser > 0) {
    throw conflict('Ese correo o teléfono ya tiene una cuenta en Acerca. Inicia sesión o recupera tu contraseña.');
  }

  const pending = identifier.email
    ? await scalar(
        c.env.DB,
        "SELECT COUNT(*) FROM access_requests WHERE status = 'pending' AND lower(email) = ?",
        identifier.email,
      )
    : await scalar(
        c.env.DB,
        "SELECT COUNT(*) FROM access_requests WHERE status = 'pending' AND phone = ?",
        identifier.phone,
      );
  if (pending > 0) {
    throw conflict('Ya tienes una solicitud pendiente de autorización. Te avisaremos en cuanto se resuelva.');
  }

  const { hash, salt } = await hashPassword(password);
  const id = uid();
  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + ACCESS_REQUEST_TTL_MS).toISOString();

  try {
    await run(c.env.DB,
      `INSERT INTO access_requests (id, invitation_id, invitation_code, business_name, owner_name,
        business_type, email, phone, password_hash, password_salt, status, created_at, expires_at, ip)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
      id,
      invitation.id,
      invitation.code,
      businessName,
      ownerName,
      businessType,
      identifier.email,
      identifier.phone,
      hash,
      salt,
      createdAt,
      expiresAt,
      ip,
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict('Ya existe una solicitud pendiente con esos datos.');
    }
    throw error;
  }

  await logAudit(c.env, {
    action: 'request.submitted',
    entity: 'access_request',
    entityId: id,
    description: `Solicitud de acceso de ${businessName} (${ownerName}).`,
    metadata: { invitation: invitation.code, email: identifier.email, phone: identifier.phone, businessType },
    ip,
  });

  return c.json(
    {
      request: {
        id,
        status: 'pending',
        businessName,
        identifier: identifier.email ?? identifier.phone,
        createdAt,
        expiresAt,
        remainingSeconds: remainingSeconds(expiresAt),
      },
    },
    201,
  );
});

/* ------------------------------ Superadmin -------------------------------- */

const adminRequests = new Hono<AppEnv>();
adminRequests.use('*', requireSuperadmin);

adminRequests.get('/', async (c) => {
  await expireStaleRequests(c.env);
  const view = c.req.query('status') ?? 'pending';

  if (view === 'pending') {
    const rows = await all<AccessRequestRow>(
      c.env.DB,
      `SELECT * FROM access_requests WHERE status = 'pending' AND expires_at > ?
       ORDER BY created_at ASC LIMIT 200`,
      nowIso(),
    );
    return c.json({ items: rows.map(serializeRequest), serverTime: nowIso() });
  }

  const status = view === 'history' ? null : view;
  if (status && !['approved', 'rejected', 'expired'].includes(status)) {
    throw badRequest('El estado solicitado no es válido.');
  }

  const rows = status
    ? await all<AccessRequestRow>(
        c.env.DB,
        'SELECT * FROM access_requests WHERE status = ? ORDER BY created_at DESC LIMIT 200',
        status,
      )
    : await all<AccessRequestRow>(
        c.env.DB,
        "SELECT * FROM access_requests WHERE status <> 'pending' ORDER BY created_at DESC LIMIT 200",
      );

  return c.json({
    items: rows.map(serializeRequest),
    serverTime: nowIso(),
    counts: {
      approved: await scalar(c.env.DB, "SELECT COUNT(*) FROM access_requests WHERE status = 'approved'"),
      rejected: await scalar(c.env.DB, "SELECT COUNT(*) FROM access_requests WHERE status = 'rejected'"),
      expired: await scalar(c.env.DB, "SELECT COUNT(*) FROM access_requests WHERE status = 'expired'"),
    },
  });
});

adminRequests.post('/:id/approve', async (c) => {
  await expireStaleRequests(c.env);
  const id = c.req.param('id');
  const request = await one<AccessRequestRow>(c.env.DB, 'SELECT * FROM access_requests WHERE id = ?', id);
  if (!request) throw notFoundError('La solicitud no existe.');

  if (request.status === 'approved') throw conflict('Esta solicitud ya fue aprobada.');
  if (request.status === 'rejected') throw conflict('Esta solicitud fue rechazada. El solicitante debe enviar una nueva.');
  if (request.status === 'expired' || request.expires_at <= nowIso()) {
    throw conflict('La solicitud expiró: ya no puede aprobarse. Pide al cliente que envíe una nueva.');
  }

  const takenUser = request.email
    ? await scalar(c.env.DB, 'SELECT COUNT(*) FROM users WHERE lower(email) = ?', request.email)
    : await scalar(c.env.DB, 'SELECT COUNT(*) FROM users WHERE phone = ?', request.phone);
  if (takenUser > 0) {
    throw conflict('El correo o teléfono ya fue registrado por otra cuenta.');
  }

  const businessId = uid();
  const userId = uid();
  const now = nowIso();
  const auth = c.get('auth')!;

  try {
    await batch(c.env.DB, [
      stmt(
        `INSERT INTO businesses (id, name, owner_name, business_type, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'active', ?, ?)`,
        businessId,
        request.business_name,
        request.owner_name,
        request.business_type,
        now,
        now,
      ),
      stmt(
        `INSERT INTO users (id, business_id, email, phone, password_hash, password_salt, role, full_name, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'business_admin', ?, 'active', ?, ?)`,
        userId,
        businessId,
        request.email,
        request.phone,
        request.password_hash,
        request.password_salt,
        request.owner_name,
        now,
        now,
      ),
      stmt(
        `UPDATE access_requests SET status = 'approved', reviewed_at = ?, reviewed_by = ?, business_id = ?, user_id = ?
         WHERE id = ? AND status = 'pending'`,
        now,
        auth.id,
        businessId,
        userId,
        request.id,
      ),
      stmt(
        'UPDATE invitations SET uses = uses + 1 WHERE id = ?',
        request.invitation_id,
      ),
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict('No se pudo crear la cuenta: el correo o teléfono ya está en uso.');
    }
    throw error;
  }

  await logAudit(c.env, {
    businessId,
    actorUserId: auth.id,
    actorRole: auth.role,
    actorLabel: auth.fullName,
    action: 'request.approved',
    entity: 'access_request',
    entityId: request.id,
    description: `Autorizó el acceso de ${request.business_name}.`,
    metadata: { businessId, userId, invitation: request.invitation_code },
    ip: clientIp(c),
  });

  await sendNotification(
    c.env,
    { email: request.email, phone: request.phone },
    'Tu negocio fue aprobado en Acerca',
    `Hola ${request.owner_name}: tu negocio "${request.business_name}" ya está activo. Inicia sesión con tu correo o teléfono.`,
  );

  return c.json({
    ok: true,
    business: { id: businessId, name: request.business_name, status: 'active' },
    admin: { id: userId, email: request.email, phone: request.phone, name: request.owner_name },
  });
});

adminRequests.post('/:id/reject', async (c) => {
  await expireStaleRequests(c.env);
  const id = c.req.param('id');
  const request = await one<AccessRequestRow>(c.env.DB, 'SELECT * FROM access_requests WHERE id = ?', id);
  if (!request) throw notFoundError('La solicitud no existe.');
  if (request.status === 'approved') throw conflict('Esta solicitud ya fue aprobada.');
  if (request.status === 'rejected') throw conflict('Esta solicitud ya fue rechazada.');
  if (request.status === 'expired' || request.expires_at <= nowIso()) {
    throw conflict('La solicitud expiró y ya no puede rechazarse desde pendientes.');
  }

  const body = await readJson(c).catch(() => ({}) as Record<string, unknown>);
  const reason = optText(body.reason, 'El motivo', { max: 300 });
  const auth = c.get('auth')!;

  await run(c.env.DB,
    `UPDATE access_requests SET status = 'rejected', reviewed_at = ?, reviewed_by = ?, rejection_reason = ?
     WHERE id = ? AND status = 'pending'`,
    nowIso(),
    auth.id,
    reason,
    id,
  );

  await logAudit(c.env, {
    actorUserId: auth.id,
    actorRole: auth.role,
    actorLabel: auth.fullName,
    action: 'request.rejected',
    entity: 'access_request',
    entityId: id,
    description: `Rechazó la solicitud de ${request.business_name}.`,
    metadata: { reason },
    ip: clientIp(c),
  });

  return c.json({ ok: true });
});

export default adminRequests;
