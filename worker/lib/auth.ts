import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv, AuthUser, Env } from '../types';
import { all, one, run, scalar } from './db';
import { ApiError, jsonError, nowIso, uid } from './core';

export const SESSION_COOKIE = 'acerca_sesion';
const SESSION_DAYS = 7;
const PBKDF2_ITERATIONS = 60_000;
const LOGIN_WINDOW_MINUTES = 15;
const MAX_LOGIN_FAILURES = 8;

/* ------------------------------- Utilidades -------------------------------- */

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function randomToken(bytes = 32): string {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(values)
    .map((byte) => byte.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, bytes * 2);
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return toHex(new Uint8Array(digest));
}

export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await derivePassword(password, salt);
  return { hash, salt };
}

async function derivePassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromHex(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

export async function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  const candidate = await derivePassword(password, salt);
  return candidate === hash;
}

/* ------------------------- Identificadores y claves ------------------------ */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizePhone(value: string): string {
  return value.replace(/[^\d]/g, '');
}

export interface Identifier {
  email: string | null;
  phone: string | null;
}

/** Acepta correo o teléfono y devuelve el identificador normalizado. */
export function parseIdentifier(value: unknown): Identifier {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ApiError(400, 'Escribe tu correo electrónico o número de teléfono.');
  }
  const raw = value.trim();
  if (raw.includes('@')) {
    const email = normalizeEmail(raw);
    if (!EMAIL_REGEX.test(email) || email.length > 160) {
      throw new ApiError(400, 'El correo electrónico no es válido.');
    }
    return { email, phone: null };
  }
  const phone = normalizePhone(raw);
  if (phone.length < 7 || phone.length > 15) {
    throw new ApiError(400, 'El número de teléfono no es válido.');
  }
  return { email: null, phone };
}

export function assertPasswordPolicy(password: unknown): string {
  if (typeof password !== 'string') throw new ApiError(400, 'La contraseña es obligatoria.');
  if (password.length < 8) throw new ApiError(400, 'La contraseña debe tener al menos 8 caracteres.');
  if (password.length > 100) throw new ApiError(400, 'La contraseña es demasiado larga.');
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new ApiError(400, 'La contraseña debe incluir al menos una letra y un número.');
  }
  return password;
}

export const SESSION_MAX_AGE_SECONDS = SESSION_DAYS * 24 * 60 * 60;

/* --------------------------------- Sesiones -------------------------------- */

interface SessionRow {
  session_id: string;
  expires_at: string;
  last_seen_at: string;
  user_id: string;
  role: 'superadmin' | 'business_admin';
  full_name: string;
  email: string | null;
  phone: string | null;
  user_status: string;
  business_id: string | null;
  business_name: string | null;
  business_status: 'active' | 'suspended' | null;
  business_type: string | null;
}

function toAuthUser(row: SessionRow): AuthUser {
  return {
    id: row.user_id,
    role: row.role,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    businessId: row.business_id,
    businessName: row.business_name,
    businessStatus: row.business_status,
    businessType: row.business_type,
    sessionId: row.session_id,
  };
}

export async function createSession(
  env: Env,
  userId: string,
  ip: string | null,
  userAgent: string | null,
): Promise<string> {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_MAX_AGE_SECONDS * 1000);
  await run(
    env.DB,
    `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, last_seen_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    uid(),
    userId,
    tokenHash,
    now.toISOString(),
    expires.toISOString(),
    now.toISOString(),
    ip,
    userAgent,
  );
  return token;
}

export function setSessionCookie(c: Context<AppEnv>, token: string): void {
  const secure = new URL(c.req.url).protocol === 'https:';
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Strict',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure,
  });
}

export function clearSessionCookie(c: Context<AppEnv>): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

export async function revokeSession(env: Env, sessionId: string): Promise<void> {
  await run(env.DB, 'UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL', nowIso(), sessionId);
}

export async function revokeUserSessions(env: Env, userId: string): Promise<void> {
  await run(env.DB, 'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', nowIso(), userId);
}

export async function revokeBusinessSessions(env: Env, businessId: string): Promise<void> {
  await run(
    env.DB,
    `UPDATE sessions SET revoked_at = ?
     WHERE revoked_at IS NULL AND user_id IN (SELECT id FROM users WHERE business_id = ?)`,
    nowIso(),
    businessId,
  );
}

async function resolveSession(env: Env, token: string): Promise<AuthUser | null> {
  const tokenHash = await sha256Hex(token);
  const row = await one<SessionRow>(
    env.DB,
    `SELECT s.id AS session_id, s.expires_at, s.last_seen_at,
            u.id AS user_id, u.role, u.full_name, u.email, u.phone, u.status AS user_status,
            b.id AS business_id, b.name AS business_name, b.status AS business_status, b.business_type
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN businesses b ON b.id = u.business_id
     WHERE s.token_hash = ? AND s.revoked_at IS NULL`,
    tokenHash,
  );
  if (!row) return null;
  if (row.expires_at <= nowIso() || row.user_status !== 'active') {
    await revokeSession(env, row.session_id);
    return null;
  }
  // Se actualiza como máximo una vez por hora para no escribir en cada petición.
  const lastSeen = new Date(row.last_seen_at).getTime();
  if (Number.isFinite(lastSeen) && Date.now() - lastSeen > 60 * 60 * 1000) {
    await run(env.DB, 'UPDATE sessions SET last_seen_at = ? WHERE id = ?', nowIso(), row.session_id);
  }
  return toAuthUser(row);
}

export const attachAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  c.set('auth', token ? await resolveSession(c.env, token) : null);
  await next();
};

export function authOf(c: { get: (key: 'auth') => AuthUser | null }): AuthUser | null {
  return c.get('auth');
}

/** Resuelve la sesión desde la cookie sin depender del middleware (para /me). */
export async function sessionFromRequest(c: Context<AppEnv>): Promise<AuthUser | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  return resolveSession(c.env, token);
}

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get('auth')) return jsonError(401, 'Tu sesión expiró. Inicia sesión de nuevo.', 'unauthenticated');
  await next();
};

/** Rutas operativas del negocio: rol correcto y cuenta activa. */
export const requireTenant: MiddlewareHandler<AppEnv> = async (c, next) => {
  const auth = c.get('auth');
  if (!auth) return jsonError(401, 'Tu sesión expiró. Inicia sesión de nuevo.', 'unauthenticated');
  if (auth.role !== 'business_admin' || !auth.businessId) {
    return jsonError(403, 'Esta sección es exclusiva de los negocios.', 'forbidden');
  }
  if (auth.businessStatus !== 'active') {
    return jsonError(
      403,
      'Tu negocio está suspendido. Contacta al equipo de Acerca para reactivarlo.',
      'business_suspended',
    );
  }
  await next();
};

export const requireSuperadmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const auth = c.get('auth');
  if (!auth) return jsonError(401, 'Tu sesión expiró. Inicia sesión de nuevo.', 'unauthenticated');
  if (auth.role !== 'superadmin') {
    return jsonError(403, 'No tienes permisos para esta operación.', 'forbidden');
  }
  await next();
};

/* ------------------------------- Fuerza bruta ------------------------------ */

export async function assertLoginAllowed(env: Env, identifier: string, ip: string | null): Promise<void> {
  const since = new Date(Date.now() - LOGIN_WINDOW_MINUTES * 60 * 1000).toISOString();
  const failures = await scalar(
    env.DB,
    `SELECT COUNT(*) FROM login_attempts
     WHERE success = 0 AND created_at >= ? AND (identifier = ? OR (ip IS NOT NULL AND ip = ?))`,
    since,
    identifier,
    ip,
  );
  if (failures >= MAX_LOGIN_FAILURES) {
    throw new ApiError(429, 'Demasiados intentos fallidos. Espera unos minutos antes de volver a intentar.');
  }
}

export async function recordLoginAttempt(
  env: Env,
  identifier: string,
  ip: string | null,
  success: boolean,
): Promise<void> {
  await run(
    env.DB,
    'INSERT INTO login_attempts (identifier, ip, success, created_at) VALUES (?, ?, ?, ?)',
    identifier,
    ip,
    success ? 1 : 0,
    nowIso(),
  );
  if (success) {
    await run(env.DB, 'DELETE FROM login_attempts WHERE identifier = ? AND success = 0', identifier);
  }
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  await run(env.DB, 'DELETE FROM login_attempts WHERE created_at < ?', cutoff);
}

/* ------------------------------- Inicialización ---------------------------- */

async function createPlatformUser(env: Env, email: string, password: string, name: string): Promise<void> {
  const normalized = normalizeEmail(email);
  const existing = await one<{ id: string }>(env.DB, 'SELECT id FROM users WHERE role = ?', 'superadmin');
  if (existing) return;
  const { hash, salt } = await hashPassword(password);
  const now = nowIso();
  try {
    await run(
      env.DB,
      `INSERT INTO users (id, business_id, email, phone, password_hash, password_salt, role, full_name, status, created_at, updated_at)
       VALUES (?, NULL, ?, NULL, ?, ?, 'superadmin', ?, 'active', ?, ?)`,
      uid(),
      normalized,
      hash,
      salt,
      name,
      now,
      now,
    );
  } catch (error) {
    // Otra instancia pudo crearla al mismo tiempo: la restricción única lo garantiza.
    if (!/unique constraint|duplicate key|ER_DUP_ENTRY/i.test(String(error))) throw error;
  }
}

/**
 * Crea la cuenta de plataforma y el administrador del negocio heredado una sola vez,
 * a partir de variables de entorno. Nunca se expone en el frontend.
 */
export async function ensurePlatformInitialized(env: Env): Promise<void> {
  const superadminExists = await scalar(env.DB, "SELECT COUNT(*) FROM users WHERE role = 'superadmin'");
  if (superadminExists === 0 && env.SUPERADMIN_EMAIL && env.SUPERADMIN_PASSWORD) {
    await createPlatformUser(
      env,
      env.SUPERADMIN_EMAIL,
      env.SUPERADMIN_PASSWORD,
      env.SUPERADMIN_NAME ?? 'Administrador de Acerca',
    );
  }

  if (env.LEGACY_ADMIN_EMAIL && env.LEGACY_ADMIN_PASSWORD) {
    const legacy = await one<{ id: string; name: string }>(
      env.DB,
      `SELECT b.id, b.name FROM businesses b
       WHERE b.id = 'legacy-business-0001'
         AND NOT EXISTS (SELECT 1 FROM users u WHERE u.business_id = b.id)`,
    );
    if (legacy) {
      const email = normalizeEmail(env.LEGACY_ADMIN_EMAIL);
      const taken = await scalar(env.DB, 'SELECT COUNT(*) FROM users WHERE lower(email) = ?', email);
      if (taken === 0) {
        const { hash, salt } = await hashPassword(env.LEGACY_ADMIN_PASSWORD);
        const now = nowIso();
        await run(
          env.DB,
          `INSERT INTO users (id, business_id, email, phone, password_hash, password_salt, role, full_name, status, created_at, updated_at)
           VALUES (?, ?, ?, NULL, ?, ?, 'business_admin', ?, 'active', ?, ?)`,
          uid(),
          legacy.id,
          email,
          hash,
          salt,
          'Administrador',
          now,
          now,
        );
      }
    }
  }
}

export async function listActiveBusinessAdmins(db: Hyperdrive, businessId: string) {
  return all<{ id: string; email: string | null; phone: string | null; full_name: string }>(
    db,
    `SELECT id, email, phone, full_name FROM users
     WHERE business_id = ? AND role = 'business_admin' AND status = 'active'`,
    businessId,
  );
}
