import type { AppEnv, AuthUser, Env } from '../types';
import { run } from './db';
import { nowIso, uid } from './core';

export interface AuditEntry {
  businessId?: string | null;
  actorUserId?: string | null;
  actorRole?: string | null;
  actorLabel?: string | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  description: string;
  metadata?: unknown;
  ip?: string | null;
}

export function clientIp(c: { req: { header: (name: string) => string | undefined } }): string | null {
  return c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
}

/** Nunca interrumpe la operación de negocio: la auditoría es best-effort. */
export async function logAudit(env: Env, entry: AuditEntry): Promise<void> {
  try {
    await run(
      env.DB,
      `INSERT INTO audit_logs (id, business_id, actor_user_id, actor_role, actor_label, action,
        entity, entity_id, description, metadata, ip, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      uid(),
      entry.businessId ?? null,
      entry.actorUserId ?? null,
      entry.actorRole ?? null,
      entry.actorLabel ?? null,
      entry.action,
      entry.entity ?? null,
      entry.entityId ?? null,
      entry.description,
      entry.metadata === undefined ? null : JSON.stringify(entry.metadata),
      entry.ip ?? null,
      nowIso(),
    );
  } catch (error) {
    console.error('No se pudo registrar la auditoría:', error);
  }
}

/** Atajo para acciones realizadas por el usuario autenticado. */
export async function auditAs(
  c: { env: Env; get: (key: 'auth') => AuthUser | null; req: { header: (name: string) => string | undefined } },
  action: string,
  description: string,
  options: {
    businessId?: string | null;
    entity?: string;
    entityId?: string | null;
    metadata?: unknown;
  } = {},
): Promise<void> {
  const auth = c.get('auth');
  await logAudit(c.env, {
    businessId: options.businessId ?? auth?.businessId ?? null,
    actorUserId: auth?.id ?? null,
    actorRole: auth?.role ?? null,
    actorLabel: auth?.fullName ?? null,
    action,
    entity: options.entity ?? null,
    entityId: options.entityId ?? null,
    description,
    metadata: options.metadata,
    ip: clientIp(c),
  });
}
