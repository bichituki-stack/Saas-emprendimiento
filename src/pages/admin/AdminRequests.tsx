import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Inbox,
  Mail,
  Phone,
  RefreshCw,
  Store,
  XCircle,
} from 'lucide-react';
import { PageHeader } from '../../components/Layout';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  LoadingBlock,
  Modal,
  Segmented,
  TextArea,
  useToast,
  cn,
} from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { formatDateTime } from '../../lib/dates';
import { formatRemaining, remainingFrom, useNow } from '../../lib/useNow';
import type { AccessRequest } from '../../lib/types';
import { StatusBadge } from './shared';

type View = 'pending' | 'history';
type HistoryFilter = 'all' | 'approved' | 'rejected' | 'expired';

export default function AdminRequests() {
  const { push } = useToast();
  const now = useNow(1000);
  const offsetRef = useRef(0);
  const reloadGuard = useRef(false);

  const [view, setView] = useState<View>('pending');
  const [statusFilter, setStatusFilter] = useState<HistoryFilter>('all');
  const [items, setItems] = useState<AccessRequest[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [approveTarget, setApproveTarget] = useState<AccessRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AccessRequest | null>(null);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const endpoint = view === 'pending' ? 'pending' : 'history';
    const response = await api.adminRequests(endpoint);
    offsetRef.current = new Date(response.serverTime).getTime() - Date.now();
    setItems(response.items);
    if (response.counts) setCounts(response.counts);
    setError(null);
  }, [view]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    load()
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las solicitudes.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load]);

  useEffect(() => {
    if (view !== 'pending') return;
    const timer = window.setInterval(() => {
      load().catch(() => {});
    }, 8000);
    return () => window.clearInterval(timer);
  }, [view, load]);

  // Cuando un contador llega a cero pedimos al servidor que confirme la expiración.
  useEffect(() => {
    if (view !== 'pending') return;
    const anyExpired = items.some((item) => remainingFrom(item.expiresAt, now, offsetRef.current) === 0);
    if (!anyExpired || reloadGuard.current) return;
    reloadGuard.current = true;
    const timer = window.setTimeout(() => {
      reloadGuard.current = false;
      load().catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [items, now, view, load]);

  const approve = async () => {
    if (!approveTarget) return;
    setBusyId(approveTarget.id);
    setActionError(null);
    try {
      const response = await api.approveRequest(approveTarget.id);
      push('Solicitud aprobada', 'success', `${response.business.name} ya puede iniciar sesión.`);
      setApproveTarget(null);
      await load();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No se pudo aprobar la solicitud.';
      setActionError(message);
      await load().catch(() => {});
    } finally {
      setBusyId(null);
    }
  };

  const reject = async () => {
    if (!rejectTarget) return;
    if (reason.trim().length > 0 && reason.trim().length < 3) {
      setActionError('Si escribes un motivo, que sea claro (3 caracteres o más).');
      return;
    }
    setBusyId(rejectTarget.id);
    setActionError(null);
    try {
      await api.rejectRequest(rejectTarget.id, reason.trim());
      push('Solicitud rechazada', 'success', 'No se creó ninguna cuenta.');
      setRejectTarget(null);
      setReason('');
      await load();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No se pudo rechazar la solicitud.';
      setActionError(message);
      await load().catch(() => {});
    } finally {
      setBusyId(null);
    }
  };

  const history = statusFilter === 'all' ? items : items.filter((item) => item.status === statusFilter);

  return (
    <div>
      <PageHeader
        eyebrow={
          <Badge tone="brand">
            <Inbox className="size-3" />
            Autorizaciones
          </Badge>
        }
        title="Solicitudes de acceso"
        subtitle="Aprueba o rechaza a los negocios que se registraron con una invitación. Las pendientes caducan a los 10 minutos."
        actions={
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
            Actualizar
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented<View>
          value={view}
          onChange={(next) => {
            setView(next);
            setError(null);
          }}
          options={[
            { id: 'pending', label: 'Pendientes' },
            { id: 'history', label: 'Historial' },
          ]}
        />
        {view === 'history' ? (
          <Segmented<HistoryFilter>
            size="sm"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { id: 'all', label: 'Todas' },
              { id: 'approved', label: `Aprobadas${counts.approved ? ` (${counts.approved})` : ''}` },
              { id: 'rejected', label: `Rechazadas${counts.rejected ? ` (${counts.rejected})` : ''}` },
              { id: 'expired', label: `Expiradas${counts.expired ? ` (${counts.expired})` : ''}` },
            ]}
          />
        ) : (
          <span className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <span className="size-1.5 animate-pulse rounded-full bg-positive" />
            Actualización automática cada 8 s
          </span>
        )}
      </div>

      {error ? (
        <Card className="mb-3 border-negative/20 bg-negative-soft/50 p-3 text-[12.5px] font-medium text-negative">
          {error}
        </Card>
      ) : null}

      {loading && items.length === 0 ? <LoadingBlock label="Consultando solicitudes…" /> : null}

      {!loading && view === 'pending' && items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Inbox className="size-5" />}
            title="No hay solicitudes pendientes"
            description="Cuando un negocio envíe su solicitud con una invitación aparecerá aquí. Si no llega ninguna, revisa que la invitación siga activa."
          />
        </Card>
      ) : null}

      {view === 'pending' && items.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {items.map((item) => {
            const remaining = remainingFrom(item.expiresAt, now, offsetRef.current);
            const progress = Math.min(100, Math.max(0, (remaining / 600) * 100));
            const urgent = remaining <= 120;
            return (
              <Card key={item.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                      <Store className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-ink">{item.businessName}</p>
                      <p className="truncate text-[11.5px] text-muted">{item.ownerName}</p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'num flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-bold',
                      urgent ? 'bg-negative-soft text-negative' : 'bg-canvas text-ink-soft',
                    )}
                  >
                    <Clock className="size-3.5" />
                    {formatRemaining(remaining)}
                  </span>
                </div>

                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-canvas">
                  <div
                    className={cn('h-full rounded-full transition-all', urgent ? 'bg-negative' : 'bg-brand')}
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px]">
                  <div className="col-span-2 flex items-center gap-1.5 text-ink-soft">
                    {item.email ? <Mail className="size-3.5 shrink-0 text-muted" /> : <Phone className="size-3.5 shrink-0 text-muted" />}
                    <span className="truncate">{item.email ?? item.phone}</span>
                  </div>
                  <div>
                    <dt className="text-muted">Tipo</dt>
                    <dd className="truncate font-medium text-ink">{item.businessType}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Invitación</dt>
                    <dd className="num truncate font-medium text-ink">{item.invitationCode.slice(0, 8)}…</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Solicitada</dt>
                    <dd className="font-medium text-ink">{formatDateTime(item.createdAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Expira</dt>
                    <dd className="font-medium text-ink">{formatDateTime(item.expiresAt)}</dd>
                  </div>
                </dl>

                <div className="mt-3.5 flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setActionError(null);
                      setApproveTarget(item);
                    }}
                  >
                    <CheckCircle2 className="size-3.5" />
                    Aprobar
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => {
                      setActionError(null);
                      setReason('');
                      setRejectTarget(item);
                    }}
                  >
                    <XCircle className="size-3.5" />
                    Rechazar
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}

      {view === 'history' ? (
        <Card className="overflow-hidden">
          {history.length === 0 ? (
            <EmptyState
              icon={<Inbox className="size-5" />}
              title="Sin solicitudes en el historial"
              description="Las solicitudes aprobadas, rechazadas y expiradas se conservan aquí para auditoría."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    <th className="px-4 py-2.5">Negocio</th>
                    <th className="px-4 py-2.5">Solicitante</th>
                    <th className="px-4 py-2.5">Tipo</th>
                    <th className="px-4 py-2.5">Solicitada</th>
                    <th className="px-4 py-2.5">Resuelta</th>
                    <th className="px-4 py-2.5">Estado</th>
                    <th className="px-4 py-2.5">Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {history.map((item) => (
                    <tr key={item.id} className="text-[12.5px]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{item.businessName}</p>
                        <p className="text-[11px] text-muted">{item.ownerName}</p>
                      </td>
                      <td className="px-4 py-3 text-ink-soft">{item.email ?? item.phone}</td>
                      <td className="px-4 py-3 text-ink-soft">{item.businessType}</td>
                      <td className="px-4 py-3 text-ink-soft">{formatDateTime(item.createdAt)}</td>
                      <td className="px-4 py-3 text-ink-soft">{formatDateTime(item.reviewedAt)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-[11.5px] text-muted">
                        {item.rejectionReason ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      <Modal
        open={approveTarget !== null}
        onClose={() => {
          if (busyId) return;
          setApproveTarget(null);
          setActionError(null);
        }}
        title="Aprobar solicitud"
        description="Se creará el negocio y su cuenta de administrador."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setApproveTarget(null);
                setActionError(null);
              }}
              disabled={Boolean(busyId)}
            >
              Cancelar
            </Button>
            <Button onClick={() => void approve()} loading={busyId === approveTarget?.id}>
              Aprobar y crear cuenta
            </Button>
          </>
        }
      >
        {approveTarget ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-canvas p-3 text-[12.5px]">
              <p className="font-semibold text-ink">{approveTarget.businessName}</p>
              <p className="text-muted">
                {approveTarget.ownerName} · {approveTarget.businessType}
              </p>
              <p className="mt-1 text-ink-soft">{approveTarget.email ?? approveTarget.phone}</p>
            </div>
            <p className="text-[11.5px] leading-relaxed text-muted">
              El negocio y la cuenta se crean en una sola operación. Si algo falla no quedará nada a medias. El
              cliente podrá iniciar sesión inmediatamente con la contraseña que registró.
            </p>
            {actionError ? (
              <p className="rounded-lg bg-negative-soft px-3 py-2 text-[12px] font-medium text-negative">
                {actionError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={rejectTarget !== null}
        onClose={() => {
          if (busyId) return;
          setRejectTarget(null);
          setActionError(null);
        }}
        title="Rechazar solicitud"
        description="No se creará ninguna cuenta. El solicitante puede volver a intentarlo con una invitación válida."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setRejectTarget(null);
                setActionError(null);
              }}
              disabled={Boolean(busyId)}
            >
              Cancelar
            </Button>
            <Button variant="danger" onClick={() => void reject()} loading={busyId === rejectTarget?.id}>
              Rechazar solicitud
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-canvas p-3 text-[12.5px]">
            <p className="font-semibold text-ink">{rejectTarget?.businessName}</p>
            <p className="text-muted">{rejectTarget?.ownerName}</p>
          </div>
          <Field label="Motivo" hint="Opcional, queda en auditoría">
            <TextArea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Ej. datos incompletos o negocio duplicado"
              maxLength={300}
            />
          </Field>
          {actionError ? (
            <p className="rounded-lg bg-negative-soft px-3 py-2 text-[12px] font-medium text-danger text-negative">
              {actionError}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
