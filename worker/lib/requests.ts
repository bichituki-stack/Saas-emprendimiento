import type { Env } from '../types';
import { all, batch, stmt } from './db';
import { nowIso } from './core';
import { logAudit } from './audit';

export interface AccessRequestRow {
  id: string;
  invitation_id: string | null;
  invitation_code: string;
  business_name: string;
  owner_name: string;
  business_type: string;
  email: string | null;
  phone: string | null;
  password_hash: string;
  password_salt: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  created_at: string;
  expires_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  rejection_reason: string | null;
  business_id: string | null;
  user_id: string | null;
  ip: string | null;
}

/**
 * Marca como expiradas todas las solicitudes pendientes cuyo plazo de 10 minutos
 * ya venció. Se ejecuta en el servidor antes de listar o resolver solicitudes, así
 * que un frontend con la pantalla abierta no puede aprobar algo ya vencido.
 */
export async function expireStaleRequests(env: Env): Promise<number> {
  const now = nowIso();
  const stale = await all<Pick<AccessRequestRow, 'id' | 'business_name' | 'email' | 'phone' | 'invitation_code'>>(
    env.DB,
    `SELECT id, business_name, email, phone, invitation_code FROM access_requests
     WHERE status = 'pending' AND expires_at <= ?`,
    now,
  );
  if (stale.length === 0) return 0;

  await batch(
    env.DB,
    stale.map((row) =>
      stmt(
        `UPDATE access_requests SET status = 'expired', reviewed_at = ?
         WHERE id = ? AND status = 'pending'`,
        now,
        row.id,
      ),
    ),
  );

  for (const row of stale) {
    await logAudit(env, {
      action: 'request.expired',
      entity: 'access_request',
      entityId: row.id,
      description: `La solicitud de ${row.business_name} expiró tras 10 minutos sin respuesta.`,
      metadata: { email: row.email, phone: row.phone, invitation: row.invitation_code },
    });
  }
  return stale.length;
}
