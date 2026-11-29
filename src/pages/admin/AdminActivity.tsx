import { useState } from 'react';
import { History, RefreshCw, Search } from 'lucide-react';
import { PageHeader } from '../../components/Layout';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Select,
  cn,
} from '../../components/ui';
import { api } from '../../lib/api';
import { useApiData } from '../../lib/useApiData';
import { ActivityFeed } from './shared';

const CATEGORIES = [
  { value: '', label: 'Todas las acciones' },
  { value: 'auth.', label: 'Accesos y sesiones' },
  { value: 'sale.', label: 'Ventas' },
  { value: 'product.', label: 'Productos' },
  { value: 'cash.', label: 'Caja y movimientos' },
  { value: 'request.', label: 'Solicitudes de acceso' },
  { value: 'invitation.', label: 'Invitaciones' },
  { value: 'business.', label: 'Supervisión y suspensión' },
  { value: 'demo.', label: 'Datos de demostración' },
];

export default function AdminActivity() {
  const [businessId, setBusinessId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [category, setCategory] = useState('');

  const { data, loading, error, reload } = useApiData(
    `admin-activity:${businessId}:${from}:${to}:${category}`,
    () =>
      api.adminActivity({
        businessId: businessId || undefined,
        from: from || undefined,
        to: to || undefined,
        action: category || undefined,
        limit: 250,
      }),
  );

  const items = data?.items ?? [];
  const filtersActive = Boolean(businessId || from || to || category);

  return (
    <div>
      <PageHeader
        eyebrow={
          <Badge tone="brand">
            <History className="size-3" />
            Auditoría
          </Badge>
        }
        title="Actividad de la plataforma"
        subtitle="Registro de accesos, ventas, cambios de configuración y supervisiones. Cada consulta del superadministrador queda aquí."
        actions={
          <Button variant="secondary" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
            Actualizar
          </Button>
        }
      />

      <Card className="mb-3 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Negocio">
            <Select value={businessId} onChange={(event) => setBusinessId(event.target.value)}>
              <option value="">Todos los negocios</option>
              {(data?.businesses ?? []).map((business) => (
                <option key={business.id} value={business.id}>
                  {business.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Desde">
            <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="Hasta">
            <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </Field>
          <Field label="Acción">
            <Select value={category} onChange={(event) => setCategory(event.target.value)}>
              {CATEGORIES.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {entry.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-muted">
            {loading ? 'Consultando…' : `${items.length} eventos encontrados`}
            {filtersActive ? ' con los filtros aplicados' : ' en total'}
          </p>
          {filtersActive ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setBusinessId('');
                setFrom('');
                setTo('');
                setCategory('');
              }}
            >
              Limpiar filtros
            </Button>
          ) : null}
        </div>
      </Card>

      {error ? (
        <Card className="mb-3 border-negative/20 bg-negative-soft/50 p-3 text-[12.5px] font-medium text-negative">
          {error}
        </Card>
      ) : null}

      <Card className="p-4 sm:p-5">
        <CardHeader
          title="Registro de eventos"
          description="Ordenado del más reciente al más antiguo. Se conservan los motivos de supervisión."
        />
        <div className="mt-4">
          {loading && items.length === 0 ? (
            <LoadingBlock label="Cargando actividad…" />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Search className="size-5" />}
              title="Sin eventos"
              description="No hay actividad registrada para estos filtros. Prueba con otro periodo o negocio."
            />
          ) : (
            <ActivityFeed items={items} />
          )}
        </div>
      </Card>
    </div>
  );
}
