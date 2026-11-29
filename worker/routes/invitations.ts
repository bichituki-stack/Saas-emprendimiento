import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { all, isUniqueViolation, one, run } from '../lib/db';
import { conflict, notFoundError, nowIso, optText, readJson, reqInt, uid } from '../lib/core';
import { requireSuperadmin } from '../lib/auth';
import { auditAs } from '../lib/audit';
import {
  generateInvitationCode,
  invitationState,
  INVITATION_STATE_LABELS,
  type InvitationRow,
} from '../lib/invitations';

type InvitationListRow = InvitationRow & { request_count: number; approved_count: number };

function serialize(row: InvitationListRow) {
  const state = invitationState(row);
  return {
    id: row.id,
    code: row.code,
    path: `/invitacion/${row.code}`,
    label: row.label,
    note: row.note,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    maxUses: row.max_uses,
    uses: row.uses,
    status: state,
    statusLabel: INVITATION_STATE_LABELS[state],
    requestCount: row.request_count,
    approvedCount: row.approved_count,
    revokedAt: row.revoked_at,
  };
}

/* --------------------------------- Público --------------------------------- */

export const publicInvitations = new Hono<AppEnv>();

publicInvitations.get('/:code', async (c) => {
  const row = await one<InvitationListRow>(
    c.env.DB,
    `SELECT i.*, 0 AS request_count, 0 AS approved_count FROM invitations i WHERE i.code = ?`,
    c.req.param('code'),
  );
  if (!row) {
    return c.json({ valid: false, status: 'unknown', statusLabel: 'No encontrada', label: null, remainingUses: 0, expiresAt: null });
  }
  const state = invitationState(row);
  return c.json({
    valid: state === 'active',
    status: state,
    statusLabel: INVITATION_STATE_LABELS[state],
    label: row.label,
    remainingUses: Math.max(0, row.max_uses - row.uses),
    maxUses: row.max_uses,
    expiresAt: row.expires_at,
  });
});

/* ------------------------------ Superadmin -------------------------------- */

const adminInvitations = new Hono<AppEnv>();
adminInvitations.use('*', requireSuperadmin);

adminInvitations.get('/', async (c) => {
  const rows = await all<InvitationListRow>(
    c.env.DB,
    `SELECT i.*,
       (SELECT COUNT(*) FROM access_requests r WHERE r.invitation_id = i.id) AS request_count,
       (SELECT COUNT(*) FROM access_requests r WHERE r.invitation_id = i.id AND r.status = 'approved') AS approved_count
     FROM invitations i
     ORDER BY i.created_at DESC
     LIMIT 300`,
  );
  const items = rows.map(serialize);
  return c.json({
    items,
    counts: {
      total: items.length,
      active: items.filter((item) => item.status === 'active').length,
      used: items.filter((item) => item.status === 'used').length,
      revoked: items.filter((item) => item.status === 'revoked').length,
      expired: items.filter((item) => item.status === 'expired').length,
    },
  });
});

adminInvitations.post('/', async (c) => {
  const body = await readJson(c);
  const label = optText(body.label, 'La etiqueta', { max: 80 });
  const note = optText(body.note, 'La nota', { max: 200 });
  const maxUses = body.maxUses === undefined ? 1 : reqInt(body.maxUses, 'Los usos permitidos', { min: 1, max: 500 });
  const days = body.expiresInDays === undefined ? 7 : reqInt(body.expiresInDays, 'La vigencia', { min: 0, max: 365 });
  const now = nowIso();
  const expiresAt = days === 0 ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  const code = generateInvitationCode();
  const id = uid();
  const auth = c.get('auth')!;

  try {
    await run(
      c.env.DB,
      `INSERT INTO invitations (id, code, label, created_by, created_at, expires_at, max_uses, uses, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      id,
      code,
      label,
      auth.id,
      now,
      expiresAt,
      maxUses,
      note,
    );
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict('No se pudo generar un código único. Intenta de nuevo.');
    throw error;
  }

  await auditAs(c, 'invitation.created', `Generó una invitación${label ? ` para ${label}` : ''}.`, {
    entity: 'invitation',
    entityId: id,
    businessId: null,
    metadata: { maxUses, expiresAt },
  });

  const created = await one<InvitationListRow>(
    c.env.DB,
    `SELECT i.*, 0 AS request_count, 0 AS approved_count FROM invitations i WHERE i.id = ?`,
    id,
  );
  return c.json({ invitation: created ? serialize(created) : null }, 201);
});

adminInvitations.post('/:id/revoke', async (c) => {
  const id = c.req.param('id');
  const invitation = await one<InvitationRow>(c.env.DB, 'SELECT * FROM invitations WHERE id = ?', id);
  if (!invitation) throw notFoundError('La invitación no existe.');
  if (invitation.revoked_at) throw conflict('Esta invitación ya está revocada.');

  const body = await readJson(c).catch(() => ({}) as Record<string, unknown>);
  const reason = optText(body.reason, 'El motivo', { max: 200 });
  const auth = c.get('auth')!;

  await run(
    c.env.DB,
    'UPDATE invitations SET revoked_at = ?, revoked_by = ?, note = COALESCE(?, note) WHERE id = ?',
    nowIso(),
    auth.id,
    reason,
    id,
  );

  await auditAs(c, 'invitation.revoked', `Revocó la invitación ${invitation.code.slice(0, 8)}…`, {
    entity: 'invitation',
    entityId: id,
    businessId: null,
    metadata: { reason },
  });

  return c.json({ ok: true });
});

adminInvitations.patch('/:id', async (c) => {
  const id = c.req.param('id');
  const invitation = await one<InvitationRow>(c.env.DB, 'SELECT * FROM invitations WHERE id = ?', id);
  if (!invitation) throw notFoundError('La invitación no existe.');
  const body = await readJson(c);
  const days = reqInt(body.expiresInDays, 'La vigencia', { min: 0, max: 365 });
  const expiresAt = days === 0 ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  await run(c.env.DB, 'UPDATE invitations SET expires_at = ? WHERE id = ? AND revoked_at IS NULL', expiresAt, id);
  await auditAs(c, 'invitation.updated', 'Actualizó la vigencia de una invitación.', {
    entity: 'invitation',
    entityId: id,
    businessId: null,
  });
  return c.json({ ok: true, expiresAt });
});

export default adminInvitations;
