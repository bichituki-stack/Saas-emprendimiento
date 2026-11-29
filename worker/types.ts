/// <reference types="@cloudflare/workers-types" />

export interface Env {
  DB: Hyperdrive;
  ASSETS: Fetcher;

  /** Cuenta de plataforma creada una sola vez desde el entorno (nunca desde el frontend). */
  SUPERADMIN_EMAIL?: string;
  SUPERADMIN_PASSWORD?: string;
  SUPERADMIN_NAME?: string;
  /** Cuenta administradora para el negocio heredado de la versión anterior. */
  LEGACY_ADMIN_EMAIL?: string;
  LEGACY_ADMIN_PASSWORD?: string;
  /** 'production' desactiva las ayudas de desarrollo (enlaces de recuperación visibles). */
  APP_ENV?: string;
  /** Webhook opcional para enviar correos de aviso (aprobación / recuperación). */
  EMAIL_WEBHOOK_URL?: string;
  EMAIL_WEBHOOK_TOKEN?: string;
}

export type Role = 'superadmin' | 'business_admin';

export interface AuthUser {
  id: string;
  role: Role;
  fullName: string;
  email: string | null;
  phone: string | null;
  businessId: string | null;
  businessName: string | null;
  businessStatus: 'active' | 'suspended' | null;
  businessType: string | null;
  sessionId: string;
}

export interface AppEnv {
  Bindings: Env;
  Variables: {
    auth: AuthUser | null;
  };
}
