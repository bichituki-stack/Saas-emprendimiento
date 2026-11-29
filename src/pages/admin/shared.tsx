import type { ReactNode } from 'react';
import { Badge, cn } from '../../components/ui';
import { formatRelative } from '../../lib/dates';

export type Tone = 'neutral' | 'brand' | 'positive' | 'negative' | 'warning';

const STATUS_MAP: Record<string, { label: string; tone: Tone }> = {
  active: { label: 'Activo', tone: 'positive' },
  suspended: { label: 'Suspendido', tone: 'warning' },
  pending: { label: 'Pendiente', tone: 'brand' },
  approved: { label: 'Aprobada', tone: 'positive' },
  rejected: { label: 'Rechazada', tone: 'negative' },
  expired: { label: 'Expirada', tone: 'neutral' },
  used: { label: 'Utilizada', tone: 'neutral' },
  revoked: { label: 'Revocada', tone: 'negative' },
};

export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_MAP[status] ?? { label: status, tone: 'neutral' as Tone };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

const ACTION_MAP: Record<string, { label: string; tone: Tone }> = {
  'auth.login': { label: 'Inicio de sesión', tone: 'neutral' },
  'auth.logout': { label: 'Cierre de sesión', tone: 'neutral' },
  'auth.login_failed': { label: 'Acceso fallido', tone: 'negative' },
  'auth.login_blocked': { label: 'Acceso bloqueado', tone: 'warning' },
  'auth.password_changed': { label: 'Contraseña', tone: 'neutral' },
  'auth.password_reset_requested': { label: 'Recuperación', tone: 'neutral' },
  'auth.password_reset': { label: 'Contraseña', tone: 'neutral' },
  'sale.created': { label: 'Venta', tone: 'positive' },
  'sale.cancelled': { label: 'Cancelación', tone: 'negative' },
  'sale.returned': { label: 'Devolución', tone: 'warning' },
  'product.created': { label: 'Producto', tone: 'brand' },
  'product.updated': { label: 'Producto', tone: 'brand' },
  'product.deleted': { label: 'Producto', tone: 'warning' },
  'cash.opened': { label: 'Caja', tone: 'positive' },
  'cash.closed': { label: 'Cierre', tone: 'brand' },
  'cash.movement': { label: 'Movimiento', tone: 'neutral' },
  'business.updated': { label: 'Configuración', tone: 'neutral' },
  'business.viewed': { label: 'Supervisión', tone: 'warning' },
  'business.suspended': { label: 'Suspensión', tone: 'negative' },
  'business.reactivated': { label: 'Reactivación', tone: 'positive' },
  'invitation.created': { label: 'Invitación', tone: 'brand' },
  'invitation.revoked': { label: 'Invitación', tone: 'negative' },
  'invitation.updated': { label: 'Invitación', tone: 'neutral' },
  'request.submitted': { label: 'Solicitud', tone: 'neutral' },
  'request.approved': { label: 'Aprobación', tone: 'positive' },
  'request.rejected': { label: 'Rechazo', tone: 'negative' },
  'request.expired': { label: 'Expiración', tone: 'neutral' },
  'demo.seeded': { label: 'Demo', tone: 'neutral' },
  'demo.cleared': { label: 'Demo', tone: 'neutral' },
  'user.updated': { label: 'Cuenta', tone: 'neutral' },
  'platform.initialized': { label: 'Plataforma', tone: 'brand' },
};

export function actionMeta(action: string): { label: string; tone: Tone } {
  if (ACTION_MAP[action]) return ACTION_MAP[action];
  const root = Object.keys(ACTION_MAP).find((key) => action.startsWith(key.split('.')[0]));
  return { label: root ? ACTION_MAP[root].label : 'Evento', tone: 'neutral' };
}

const DOT_TONE: Record<Tone, string> = {
  neutral: 'bg-line-strong',
  brand: 'bg-brand',
  positive: 'bg-positive',
  negative: 'bg-negative',
  warning: 'bg-amber-500',
};

export interface ActivityItem {
  id: string;
  action: string;
  description: string;
  actorLabel: string | null;
  businessName?: string | null;
  createdAt: string;
}

export function ActivityFeed({
  items,
  emptyLabel = 'Sin actividad todavía.',
  className,
}: {
  items: ActivityItem[];
  emptyLabel?: string;
  className?: string;
}) {
  if (items.length === 0) {
    return <p className="px-1 py-6 text-center text-[12.5px] text-muted">{emptyLabel}</p>;
  }

  return (
    <ol className={cn('relative space-y-3', className)}>
      {items.map((event) => {
        const meta = actionMeta(event.action);
        return (
          <li key={event.id} className="flex gap-3">
            <span className="relative flex w-2 shrink-0 justify-center pt-1.5">
              <span className={cn('size-2 rounded-full', DOT_TONE[meta.tone])} />
            </span>
            <div className="min-w-0 flex-1 pb-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={meta.tone}>{meta.label}</Badge>
                {event.businessName ? (
                  <span className="truncate text-[11.5px] font-medium text-ink-soft">{event.businessName}</span>
                ) : null}
                <span className="ml-auto shrink-0 text-[10.5px] text-muted">{formatRelative(event.createdAt)}</span>
              </div>
              <p className="mt-1 text-[12px] leading-snug text-ink-soft">{event.description}</p>
              {event.actorLabel ? (
                <p className="mt-0.5 text-[10.5px] text-muted">{event.actorLabel}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/70 py-1.5 last:border-0">
      <span className="text-[11.5px] text-muted">{label}</span>
      <span className="min-w-0 truncate text-right text-[12px] font-medium text-ink">{value}</span>
    </div>
  );
}
