import type { Env } from '../types';
import { one } from './db';
import { ApiError, nowIso } from './core';
import { randomToken } from './auth';

export interface InvitationRow {
  id: string;
  code: string;
  label: string | null;
  created_by: string;
  created_at: string;
  expires_at: string | null;
  max_uses: number;
  uses: number;
  revoked_at: string | null;
  revoked_by: string | null;
  note: string | null;
}

export type InvitationState = 'active' | 'used' | 'revoked' | 'expired';

/** Código aleatorio de 40 caracteres: no secuencial y no adivinable. */
export function generateInvitationCode(): string {
  return randomToken(20);
}

export function invitationState(row: InvitationRow, now: Date = new Date()): InvitationState {
  if (row.revoked_at) return 'revoked';
  if (row.expires_at && row.expires_at <= now.toISOString()) return 'expired';
  if (row.uses >= row.max_uses) return 'used';
  return 'active';
}

export async function findInvitation(env: Env, code: string): Promise<InvitationRow | null> {
  if (!code || code.length > 120) return null;
  return one<InvitationRow>(env.DB, 'SELECT * FROM invitations WHERE code = ?', code);
}

export async function requireActiveInvitation(env: Env, code: string): Promise<InvitationRow> {
  const row = await findInvitation(env, code);
  if (!row) throw new ApiError(404, 'La invitación no existe o ya no está disponible.');
  const state = invitationState(row);
  if (state === 'revoked') throw new ApiError(410, 'Esta invitación fue revocada por el equipo de Acerca.');
  if (state === 'expired') throw new ApiError(410, 'Esta invitación expiró. Solicita un enlace nuevo.');
  if (state === 'used') throw new ApiError(410, 'Esta invitación ya fue utilizada.');
  return row;
}

export const INVITATION_STATE_LABELS: Record<InvitationState, string> = {
  active: 'Activa',
  used: 'Utilizada',
  revoked: 'Revocada',
  expired: 'Expirada',
};

export const ACCESS_REQUEST_TTL_MS = 10 * 60 * 1000;

export function requestExpiryFrom(createdAt: string): string {
  return new Date(new Date(createdAt).getTime() + ACCESS_REQUEST_TTL_MS).toISOString();
}

export function remainingSeconds(expiresAt: string, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 1000));
}

export const BUSINESS_TYPES = [
  'Puesto de comida',
  'Comida rápida',
  'Cafetería',
  'Restaurante pequeño',
  'Panadería o repostería',
  'Tienda o abarrotes',
  'Otro',
] as const;

export function currentTimestamp(): string {
  return nowIso();
}
