import type { Env } from '../types';

export interface NotificationTarget {
  email?: string | null;
  phone?: string | null;
}

/**
 * Canal de avisos configurable. Si no hay webhook configurado no se envía nada
 * (la aprobación nunca depende de esto). El webhook recibe JSON:
 * { to: { email, phone }, subject, message }.
 */
export async function sendNotification(
  env: Env,
  target: NotificationTarget,
  subject: string,
  message: string,
): Promise<boolean> {
  if (!env.EMAIL_WEBHOOK_URL) return false;
  try {
    const response = await fetch(env.EMAIL_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(env.EMAIL_WEBHOOK_TOKEN ? { authorization: `Bearer ${env.EMAIL_WEBHOOK_TOKEN}` } : {}),
      },
      body: JSON.stringify({ to: target, subject, message }),
    });
    return response.ok;
  } catch (error) {
    console.error('No se pudo enviar la notificación:', error);
    return false;
  }
}
