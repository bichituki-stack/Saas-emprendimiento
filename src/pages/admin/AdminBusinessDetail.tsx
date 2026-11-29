import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock,
  KeyRound,
  RotateCcw,
  ShieldAlert,
  Store,
  Wallet,
} from 'lucide-react';
import { PageHeader } from '../../components/Layout';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  LoadingBlock,
  Modal,
  StatCard,
  TextArea,
  useToast,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatDateTime, formatRelative } from '../../lib/dates';
import { formatMoney, formatNumber } from '../../lib/money';
import type { AdminBusinessDetail as Detail } from '../../lib/types';
import { ActivityFeed, DetailRow, StatusBadge } from './shared';

export default function AdminBusinessDetail() {
  const { id = '' } = useParams();
  const [searchParams] = useSearchParams();
  const { push } = useToast();

  const [motive, setMotive] = useState(searchParams.get('motivo')?.trim() ?? '');
  const [motiveInput, setMotiveInput] = useState('');
  const [motiveError, setMotiveError] = useState<string | null>(null);

  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [reactivateOpen, setReactivateOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (id.length === 0 || motive.length < 3) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.adminBusiness(id, motive);
      setData(response);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo consultar el negocio.');
    } finally {
      setLoading(false);
    }
  }, [id, motive]);

  useEffect(() => {
    void load();
  }, [load]);

  const confirmMotive = () => {
    const clean = motiveInput.trim();
    if (clean.length < 3) {
      setMotiveError('Escribe el motivo del acceso (mínimo 3 caracteres).');
      return;
    }
    setMotive(clean);
    setMotiveError(null);
  };

  const suspend = async () => {
    if (!data) return;
    const reason = suspendReason.trim();
    if (reason.length < 3) {
      push('Escribe el motivo de la suspensión.', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.suspendBusiness(data.business.id, reason);
      push('Negocio suspendido', 'success', 'Se cerraron sus sesiones activas.');
      setSuspendOpen(false);
      setSuspendReason('');
      await load();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo suspender.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const reactivate = async () => {
    if (!data) return;
    setBusy(true);
    try {
      await api.reactivateBusiness(data.business.id);
      push('Negocio reactivado', 'success', `${data.business.name} puede volver a operar.`);
      setReactivateOpen(false);
      await load();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo reactivar.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (motive.length < 3) {
    return (
      <div>
        <PageHeader
          title="Supervisión de negocio"
          subtitle="Antes de consultar información privada debes registrar el motivo del acceso."
          actions={
            <Link to="/admin/negocios">
              <Button variant="secondary">
                <ArrowLeft className="size-4" />
                Volver
              </Button>
            </Link>
          }
        />
        <Card className="max-w-lg p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <ShieldAlert className="size-5" />
            </span>
            <div>
              <h2 className="text-[14px] font-semibold text-ink">Acceso auditado</h2>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                Cada consulta queda registrada con tu cuenta, el negocio, la fecha y el motivo. No se inicia sesión
                como el cliente.
              </p>
            </div>
          </div>
          <div className="mt-4 space-y-3">
            <Field label="Motivo del acceso" error={motiveError}>
              <TextArea
                value={motiveInput}
                onChange={(event) => {
                  setMotiveInput(event.target.value);
                  setMotiveError(null);
                }}
                placeholder="Ej. soporte por cierre de caja incorrecto"
                maxLength={200}
                autoFocus
              />
            </Field>
            <Button onClick={confirmMotive}>Registrar motivo y consultar</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div>
        <PageHeader title="Supervisión de negocio" subtitle="Consultando información…" />
        <LoadingBlock />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div>
        <PageHeader title="Supervisión de negocio" subtitle="No se pudo cargar la información." />
        <Card className="border-negative/20 bg-negative-soft/40 p-4 text-[12.5px] font-medium text-negative">
          {error ?? 'El negocio no existe.'}
        </Card>
        <Link to="/admin/negocios" className="mt-3 inline-block">
          <Button variant="secondary">Volver a negocios</Button>
        </Link>
      </div>
    );
  }

  const suspended = data.business.status === 'suspended';

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={
          <Link
            to="/admin/negocios"
            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-muted transition hover:text-ink"
          >
            <ArrowLeft className="size-3.5" />
            Negocios
          </Link>
        }
        title={data.business.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusBadge status={data.business.status} />
            <span>{data.business.businessType}</span>
            <span className="text-muted">·</span>
            <span>Responsable: {data.business.ownerName}</span>
            <span className="text-muted">·</span>
            <span>Registrado el {formatDate(data.business.createdAt)}</span>
          </span>
        }
        actions={
          suspended ? (
            <Button variant="success" onClick={() => setReactivateOpen(true)}>
              <RotateCcw className="size-4" />
              Reactivar
            </Button>
          ) : (
            <Button variant="danger" onClick={() => setSuspendOpen(true)}>
              <Ban className="size-4" />
              Suspender
            </Button>
          )
        }
      />

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-900">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" />
        <p>
          Consulta registrada: <strong>{motive}</strong>. Este acceso quedó en la auditoría con tu cuenta y la fecha.
        </p>
      </div>

      {suspended ? (
        <Card className="border-amber-200 bg-amber-50/60 p-3.5">
          <p className="text-[12px] font-semibold text-amber-900">Negocio suspendido</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-amber-800">
            {data.business.suspendedReason ?? 'Sin motivo registrado'} ·{' '}
            {formatDateTime(data.business.suspendedAt)}. Sus datos históricos se conservan completos.
          </p>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Ventas totales"
          value={formatNumber(data.metrics.sales)}
          hint={`${data.metrics.salesLast7Days} en los últimos 7 días`}
          icon={<Store className="size-4" />}
          tone="brand"
        />
        <StatCard
          label="Ingresos"
          value={formatMoney(data.metrics.revenueCents)}
          hint={`${formatMoney(data.metrics.revenueLast7DaysCents)} en 7 días`}
          icon={<Wallet className="size-4" />}
        />
        <StatCard
          label="Ganancia bruta"
          value={formatMoney(data.metrics.profitCents)}
          hint="Ingresos menos costo"
          icon={<CalendarDays className="size-4" />}
          tone="positive"
        />
        <StatCard
          label="Utilización"
          value={`${data.metrics.activeDaysLast7}/7`}
          hint="días con ventas esta semana"
          icon={<Clock className="size-4" />}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="p-4 sm:p-5">
          <CardHeader title="Cuenta administradora" description="Datos de contacto del responsable." />
          <div className="mt-3">
            <DetailRow label="Nombre" value={data.admin?.name ?? data.business.ownerName} />
            <DetailRow label="Correo" value={data.admin?.email ?? '—'} />
            <DetailRow label="Teléfono" value={data.admin?.phone ?? '—'} />
            <DetailRow label="Último acceso" value={formatRelative(data.admin?.lastLoginAt)} />
            <DetailRow label="Cuenta creada" value={formatDate(data.admin?.createdAt)} />
          </div>
          <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-canvas px-2.5 py-2 text-[10.5px] leading-relaxed text-muted">
            <KeyRound className="mt-0.5 size-3 shrink-0" />
            Por seguridad, el superadministrador no conoce ni necesita la contraseña del cliente.
          </p>
        </Card>

        <Card className="p-4 sm:p-5">
          <CardHeader title="Operación" description="Estado actual del negocio." />
          <div className="mt-3">
            <DetailRow
              label="Caja"
              value={
                data.cash.open ? (
                  <Badge tone="positive">Abierta</Badge>
                ) : (
                  <Badge tone="neutral">Cerrada</Badge>
                )
              }
            />
            {data.cash.open ? (
              <>
                <DetailRow label="Apertura" value={formatDateTime(data.cash.openedAt)} />
                <DetailRow label="Fondo inicial" value={formatMoney(data.cash.openingCents)} />
                <DetailRow label="Esperado en caja" value={formatMoney(data.cash.expectedCents)} />
              </>
            ) : null}
            <DetailRow label="Productos activos" value={`${data.metrics.activeProducts} de ${data.metrics.products}`} />
            <DetailRow label="Ventas última semana" value={formatNumber(data.metrics.salesLast7Days)} />
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <CardHeader title="Alertas de utilización" description="Para dar seguimiento al cliente." />
          <div className="mt-3 space-y-2">
            {data.metrics.sales === 0 ? (
              <p className="flex items-start gap-2 rounded-lg bg-canvas px-3 py-2 text-[11.5px] leading-relaxed text-ink-soft">
                <Clock className="mt-0.5 size-3.5 shrink-0 text-muted" />
                Todavía no registra ventas. Considera acompañarlo en la carga de productos.
              </p>
            ) : null}
            {data.metrics.salesLast7Days === 0 && data.metrics.sales > 0 ? (
              <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[11.5px] leading-relaxed text-amber-900">
                <Clock className="mt-0.5 size-3.5 shrink-0" />
                Sin ventas en los últimos 7 días. Puede estar inactivo.
              </p>
            ) : null}
            {data.metrics.salesLast7Days > 0 ? (
              <p className="flex items-start gap-2 rounded-lg bg-positive-soft px-3 py-2 text-[11.5px] leading-relaxed text-ink-soft">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-positive" />
                Uso constante esta semana.
              </p>
            ) : null}
            <p className="text-[10.5px] leading-relaxed text-muted">
              La utilización se calcula con ventas registradas y se actualiza en tiempo real.
            </p>
          </div>
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <CardHeader title="Últimas ventas" description="Folios más recientes del negocio." />
          </div>
          {data.recentSales.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12px] text-muted">Sin ventas registradas.</p>
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                  <th className="px-4 py-2">Folio</th>
                  <th className="px-4 py-2">Total</th>
                  <th className="px-4 py-2">Fecha</th>
                  <th className="px-4 py-2">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.recentSales.map((sale) => (
                  <tr key={`${sale.number}-${sale.createdAt}`} className="text-[12px]">
                    <td className="num px-4 py-2.5 font-medium text-ink">#{sale.number}</td>
                    <td className="num px-4 py-2.5 text-ink">{formatMoney(sale.totalCents)}</td>
                    <td className="px-4 py-2.5 text-muted">{formatDateTime(sale.createdAt)}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={sale.status === 'completed' ? 'neutral' : 'negative'}>
                        {sale.status === 'completed' ? 'Completada' : 'Cancelada'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <CardHeader title="Actividad reciente" description="Eventos auditados de este negocio." />
          <div className="mt-4">
            <ActivityFeed items={data.recentActivity} emptyLabel="Sin actividad registrada." />
          </div>
        </Card>
      </div>

      <Modal
        open={suspendOpen}
        onClose={() => {
          if (!busy) setSuspendOpen(false);
        }}
        title="Suspender negocio"
        description="El negocio no podrá operar, pero conservará todos sus datos históricos."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSuspendOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={() => void suspend()} loading={busy}>
              Suspender y cerrar sesiones
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Motivo" hint="Obligatorio, queda en auditoría">
            <TextArea
              value={suspendReason}
              onChange={(event) => setSuspendReason(event.target.value)}
              placeholder="Ej. falta de pago o uso indebido"
              maxLength={300}
              autoFocus
            />
          </Field>
          <p className="text-[11.5px] leading-relaxed text-muted">
            Al suspender se cierran las sesiones activas del cliente y verá un mensaje claro con instrucciones de
            contacto. Puedes reactivarlo en cualquier momento.
          </p>
        </div>
      </Modal>

      <Modal
        open={reactivateOpen}
        onClose={() => {
          if (!busy) setReactivateOpen(false);
        }}
        title="Reactivar negocio"
        description="El cliente podrá volver a iniciar sesión y registrar operaciones."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReactivateOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="success" onClick={() => void reactivate()} loading={busy}>
              Reactivar negocio
            </Button>
          </>
        }
      >
        <div className="space-y-2 text-[12.5px] leading-relaxed text-ink-soft">
          <p>
            Se habilitará de nuevo el acceso a <strong className="text-ink">{data.business.name}</strong> sin perder
            ningún dato.
          </p>
          <Field label="Motivo (opcional)">
            <Input placeholder="Ej. pago regularizado" maxLength={200} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
