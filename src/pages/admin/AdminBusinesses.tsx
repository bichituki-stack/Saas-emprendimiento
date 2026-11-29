import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Eye, RefreshCw, Search, Store } from 'lucide-react';
import { PageHeader } from '../../components/Layout';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Segmented,
  TextArea,
  useToast,
  cn,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatRelative } from '../../lib/dates';
import { formatNumber } from '../../lib/money';
import { useApiData } from '../../lib/useApiData';
import type { AdminBusiness } from '../../lib/types';
import { StatusBadge } from './shared';

type StatusFilter = 'all' | 'active' | 'suspended';

function utilizationOf(business: AdminBusiness): { label: string; tone: 'positive' | 'warning' | 'negative' | 'neutral' } {
  if (business.metrics.sales === 0) return { label: 'Sin uso', tone: 'neutral' };
  if (business.metrics.salesLast7Days > 0) return { label: 'Activo', tone: 'positive' };
  if (!business.metrics.lastSaleAt) return { label: 'Sin uso', tone: 'neutral' };
  const days = (Date.now() - new Date(business.metrics.lastSaleAt).getTime()) / 86_400_000;
  if (days <= 7) return { label: 'Activo', tone: 'positive' };
  if (days <= 21) return { label: 'Bajo', tone: 'warning' };
  return { label: 'Inactivo', tone: 'negative' };
}

export default function AdminBusinesses() {
  const navigate = useNavigate();
  const { push } = useToast();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');

  const [target, setTarget] = useState<AdminBusiness | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const { data, loading, error, reload } = useApiData(`admin-businesses:${status}:${query}`, () =>
    api.adminBusinesses({ status: status === 'all' ? undefined : status, q: query || undefined }),
  );

  const items = data?.items ?? [];
  const totals = {
    all: items.length,
    active: items.filter((item) => item.status === 'active').length,
    suspended: items.filter((item) => item.status === 'suspended').length,
  };

  const supervise = () => {
    if (!target) return;
    const clean = reason.trim();
    if (clean.length < 3) {
      setReasonError('Escribe el motivo del acceso (mínimo 3 caracteres).');
      return;
    }
    const id = target.id;
    setTarget(null);
    setReason('');
    setReasonError(null);
    navigate(`/admin/negocios/${id}?motivo=${encodeURIComponent(clean)}`);
  };

  return (
    <div>
      <PageHeader
        eyebrow={
          <Badge tone="brand">
            <Building2 className="size-3" />
            Clientes
          </Badge>
        }
        title="Negocios"
        subtitle="Todos los negocios registrados en Acerca. Consultar el detalle queda registrado en la auditoría."
        actions={
          <Button variant="secondary" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
            Actualizar
          </Button>
        }
      />

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Segmented<StatusFilter>
          value={status}
          onChange={setStatus}
          options={[
            { id: 'all', label: 'Todos' },
            { id: 'active', label: 'Activos' },
            { id: 'suspended', label: 'Suspendidos' },
          ]}
        />
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar negocio, dueño o correo"
            className="pl-9"
            aria-label="Buscar negocio"
          />
        </div>
      </div>

      {error ? (
        <Card className="mb-3 border-negative/20 bg-negative-soft/50 p-3 text-[12.5px] font-medium text-negative">
          {error}
        </Card>
      ) : null}

      {loading && items.length === 0 ? <LoadingBlock label="Cargando negocios…" /> : null}

      {!loading && items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Store className="size-5" />}
            title="Sin negocios que mostrar"
            description="Ajusta los filtros o comparte una invitación para registrar al primer cliente."
          />
        </Card>
      ) : null}

      {items.length > 0 ? (
        <>
          <p className="mb-2 text-[11px] text-muted">
            {formatNumber(items.length)} negocios · {totals.active} activos · {totals.suspended} suspendidos
          </p>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    <th className="px-4 py-2.5">Negocio</th>
                    <th className="px-4 py-2.5">Administrador</th>
                    <th className="px-4 py-2.5">Registro</th>
                    <th className="px-4 py-2.5">Estado</th>
                    <th className="px-4 py-2.5">Última actividad</th>
                    <th className="px-4 py-2.5">Ventas</th>
                    <th className="px-4 py-2.5">Utilización</th>
                    <th className="px-4 py-2.5 text-right">Supervisión</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((business) => {
                    const use = utilizationOf(business);
                    return (
                      <tr key={business.id} className="text-[12.5px]">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-ink">{business.name}</p>
                          <p className="text-[11px] text-muted">{business.businessType}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-ink">{business.admin.name ?? business.ownerName}</p>
                          <p className="text-[11px] text-muted">{business.admin.email ?? business.admin.phone ?? '—'}</p>
                        </td>
                        <td className="px-4 py-3 text-ink-soft">{formatDate(business.createdAt)}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={business.status} />
                        </td>
                        <td className="px-4 py-3 text-ink-soft">{formatRelative(business.metrics.lastActivityAt)}</td>
                        <td className="px-4 py-3">
                          <span className="num font-medium text-ink">{formatNumber(business.metrics.sales)}</span>
                          <span className="text-[11px] text-muted"> · {business.metrics.salesLast7Days} en 7d</span>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={use.tone}>{use.label}</Badge>
                          <p className="mt-0.5 text-[10.5px] text-muted">
                            {business.metrics.activeProducts} productos activos
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setReason('');
                              setReasonError(null);
                              setTarget(business);
                            }}
                          >
                            <Eye className="size-3.5" />
                            Consultar
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}

      <Modal
        open={target !== null}
        onClose={() => setTarget(null)}
        title="Consultar un negocio"
        description="Este acceso a información privada quedará registrado con tu nombre, la fecha y el motivo."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              Cancelar
            </Button>
            <Button onClick={supervise}>Continuar</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-canvas p-3 text-[12.5px]">
            <p className="font-semibold text-ink">{target?.name}</p>
            <p className="text-muted">
              {target?.ownerName} · {target?.businessType}
            </p>
          </div>
          <Field label="Motivo del acceso" hint="Queda en auditoría" error={reasonError}>
            <TextArea
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setReasonError(null);
              }}
              placeholder="Ej. soporte por reporte de ventas duplicadas"
              maxLength={200}
              autoFocus
            />
          </Field>
          <p className="text-[11px] leading-relaxed text-muted">
            No se inicia sesión como el cliente ni se usa su contraseña: sólo se consulta información de lectura.
          </p>
        </div>
      </Modal>
    </div>
  );
}
