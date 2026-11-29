import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Inbox,
  Plus,
  Ticket,
  TrendingUp,
  UserRound,
  Wallet,
} from 'lucide-react';
import { PageHeader } from '../../components/Layout';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  LoadingBlock,
  StatCard,
  useToast,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatNumber } from '../../lib/money';
import { formatDateTime } from '../../lib/dates';
import { formatRemaining, remainingFrom, useNow } from '../../lib/useNow';
import type { AdminOverview } from '../../lib/types';
import { ActivityFeed } from './shared';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { push } = useToast();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const offsetRef = useRef(0);
  const now = useNow(1000);

  const load = useCallback(async () => {
    const overview = await api.adminOverview();
    offsetRef.current = new Date(overview.serverTime).getTime() - Date.now();
    setData(overview);
    setError(null);
  }, []);

  useEffect(() => {
    load().catch((cause) => setError(cause instanceof Error ? cause.message : 'No se pudo cargar el panel.'));
    const timer = window.setInterval(() => {
      load().catch(() => {});
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [load, push]);

  if (!data) {
    return (
      <div>
        <PageHeader title="Panel de la plataforma" subtitle="Cargando el estado general de Acerca…" />
        {error ? <p className="text-[12.5px] font-medium text-negative">{error}</p> : <LoadingBlock />}
      </div>
    );
  }

  const pending = data.requests.pendingPreview;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={
          <Badge tone="brand">
            <span className="size-1.5 rounded-full bg-brand" />
            Plataforma Acerca
          </Badge>
        }
        title="Panel de la plataforma"
        subtitle="Estado general de los negocios, solicitudes de acceso y utilización del sistema."
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/admin/solicitudes')}>
              <Inbox className="size-4" />
              Solicitudes
            </Button>
            <Button onClick={() => navigate('/admin/invitaciones?nueva=1')}>
              <Plus className="size-4" />
              Nueva invitación
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Negocios"
          value={formatNumber(data.businesses.total)}
          hint={`${data.businesses.active} activos · ${data.businesses.suspended} suspendidos`}
          icon={<Building2 className="size-4" />}
          tone="brand"
          emphasis
        />
        <StatCard
          label="Solicitudes pendientes"
          value={formatNumber(data.requests.pending)}
          hint={`${data.requests.expired} expiradas · ${data.requests.approved} aprobadas`}
          icon={<Inbox className="size-4" />}
          tone="brand"
        />
        <StatCard
          label="Invitaciones activas"
          value={formatNumber(data.invitations.active)}
          hint={`${data.invitations.total} generadas en total`}
          icon={<Ticket className="size-4" />}
        />
        <StatCard
          label="Administradores"
          value={formatNumber(data.users.businessAdmins)}
          hint="Cuentas de negocio"
          icon={<UserRound className="size-4" />}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="p-4 sm:p-5 lg:col-span-2">
          <CardHeader
            title="Solicitudes por responder"
            description="Cada solicitud caduca 10 minutos después de enviarse."
            action={
              <Button variant="ghost" onClick={() => navigate('/admin/solicitudes')}>
                Ver todas
                <ArrowRight className="size-3.5" />
              </Button>
            }
          />
          <div className="mt-4">
            {pending.length === 0 ? (
              <div className="rounded-xl bg-canvas px-4 py-8 text-center">
                <p className="text-[13px] font-medium text-ink">Sin solicitudes pendientes</p>
                <p className="mt-1 text-[12px] text-muted">
                  Comparte una invitación para que un negocio pueda solicitar acceso.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {pending.map((item) => {
                  const remaining = remainingFrom(item.expiresAt, now, offsetRef.current);
                  return (
                    <li key={item.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                        <Building2 className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-ink">{item.businessName}</p>
                        <p className="truncate text-[11px] text-muted">{item.ownerName}</p>
                      </div>
                      <span
                        className={`num rounded-md px-2 py-1 text-[11.5px] font-bold ${
                          remaining <= 60 ? 'bg-negative-soft text-negative' : 'bg-canvas text-ink-soft'
                        }`}
                      >
                        {formatRemaining(remaining)}
                      </span>
                      <Button size="sm" variant="secondary" onClick={() => navigate('/admin/solicitudes')}>
                        Revisar
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        <div className="space-y-3">
          <StatCard
            label="Ventas registradas"
            value={formatNumber(data.sales.total)}
            hint={`${formatNumber(data.sales.last7Days)} en los últimos 7 días`}
            icon={<Wallet className="size-4" />}
            tone="positive"
          />
          <StatCard
            label="Autorizaciones"
            value={formatNumber(data.requests.approved)}
            hint={`${data.requests.rejected} rechazadas · ${data.requests.expired} expiradas`}
            icon={<TrendingUp className="size-4" />}
          />
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Última actualización</p>
            <p className="mt-1 text-[12.5px] font-medium text-ink">{formatDateTime(data.serverTime)}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              El panel se actualiza automáticamente cada 20 segundos con la hora del servidor.
            </p>
          </Card>
        </div>
      </div>

      <Card className="p-4 sm:p-5">
        <CardHeader
          title="Actividad reciente"
          description="Eventos registrados en toda la plataforma."
          action={
            <Button variant="ghost" onClick={() => navigate('/admin/actividad')}>
              Ver auditoría
              <ArrowRight className="size-3.5" />
            </Button>
          }
        />
        <div className="mt-4">
          <ActivityFeed items={data.activity} emptyLabel="Todavía no hay actividad registrada." />
        </div>
      </Card>
    </div>
  );
}
