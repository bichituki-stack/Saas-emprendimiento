import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Ban,
  Copy,
  Download,
  Link2,
  Plus,
  QrCode,
  RefreshCw,
  Ticket,
} from 'lucide-react';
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
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/dates';
import type { Invitation } from '../../lib/types';
import { StatusBadge } from './shared';

type Filter = 'all' | 'active' | 'used' | 'revoked' | 'expired';

export default function AdminInvitations() {
  const { push } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<Invitation[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const [createOpen, setCreateOpen] = useState(searchParams.get('nueva') === '1');
  const [label, setLabel] = useState('');
  const [maxUses, setMaxUses] = useState('1');
  const [days, setDays] = useState('7');
  const [note, setNote] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [qrTarget, setQrTarget] = useState<Invitation | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<Invitation | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);

  const load = useCallback(async () => {
    const response = await api.adminInvitations();
    setItems(response.items);
    setCounts(response.counts);
    setError(null);
  }, []);

  useEffect(() => {
    let active = true;
    load()
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las invitaciones.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load]);

  useEffect(() => {
    if (searchParams.get('nueva') === '1') {
      setCreateOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const linkFor = (invitation: Invitation) => `${window.location.origin}${invitation.path}`;

  const copyLink = async (invitation: Invitation) => {
    try {
      await navigator.clipboard.writeText(linkFor(invitation));
      push('Enlace copiado', 'success', 'Compártelo con el negocio.');
    } catch {
      push('No se pudo copiar', 'error', 'Copia el enlace manualmente desde el detalle.');
    }
  };

  const downloadQr = (invitation: Invitation) => {
    const svg = document.getElementById('invitation-qr');
    if (!svg) return;
    const source = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `acerca-invitacion-${invitation.code.slice(0, 10)}.svg`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const create = async () => {
    const uses = Number(maxUses);
    const validity = Number(days);
    if (!Number.isInteger(uses) || uses < 1 || uses > 500) {
      setCreateError('Los usos deben ser un número entero entre 1 y 500.');
      return;
    }
    if (!Number.isInteger(validity) || validity < 0 || validity > 365) {
      setCreateError('La vigencia debe estar entre 0 y 365 días (0 = sin fecha de expiración).');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const response = await api.createInvitation({
        label: label.trim() || undefined,
        maxUses: uses,
        expiresInDays: validity,
        note: note.trim() || undefined,
      });
      setCreateOpen(false);
      setLabel('');
      setMaxUses('1');
      setDays('7');
      setNote('');
      await load();
      if (response.invitation) {
        setQrTarget(response.invitation);
        push('Invitación creada', 'success', 'Comparte el enlace o el código QR.');
      }
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : 'No se pudo crear la invitación.');
    } finally {
      setCreating(false);
    }
  };

  const revoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await api.revokeInvitation(revokeTarget.id, revokeReason.trim() || undefined);
      push('Invitación revocada', 'success', 'El enlace ya no permitirá solicitudes.');
      setRevokeTarget(null);
      setRevokeReason('');
      await load();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo revocar.', 'error');
    } finally {
      setRevoking(false);
    }
  };

  const visible = filter === 'all' ? items : items.filter((item) => item.status === filter);

  return (
    <div>
      <PageHeader
        eyebrow={
          <Badge tone="brand">
            <Ticket className="size-3" />
            Acceso controlado
          </Badge>
        }
        title="Invitaciones"
        subtitle="Cada invitación genera un enlace único y su código QR. La invitación sólo inicia la solicitud: no crea cuentas automáticamente."
        actions={
          <>
            <Button variant="secondary" onClick={() => void load()} disabled={loading}>
              <RefreshCw className="size-4" />
              Actualizar
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Crear invitación
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: `Todas (${items.length})` },
            { id: 'active', label: `Activas (${counts.active ?? 0})` },
            { id: 'used', label: `Utilizadas (${counts.used ?? 0})` },
            { id: 'revoked', label: `Revocadas (${counts.revoked ?? 0})` },
            { id: 'expired', label: `Expiradas (${counts.expired ?? 0})` },
          ]}
        />
      </div>

      {error ? (
        <Card className="mb-3 border-negative/20 bg-negative-soft/50 p-3 text-[12.5px] font-medium text-negative">
          {error}
        </Card>
      ) : null}

      {loading && items.length === 0 ? <LoadingBlock label="Cargando invitaciones…" /> : null}

      {!loading && items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Ticket className="size-5" />}
            title="Todavía no hay invitaciones"
            description="Crea la primera invitación para que un negocio pueda solicitar acceso a Acerca."
            action={
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                Crear invitación
              </Button>
            }
          />
        </Card>
      ) : null}

      {items.length > 0 ? (
        <Card className="overflow-hidden">
          {visible.length === 0 ? (
            <EmptyState
              icon={<Ticket className="size-5" />}
              title="Sin invitaciones en este estado"
              description="Cambia el filtro para ver las demás invitaciones."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    <th className="px-4 py-2.5">Invitación</th>
                    <th className="px-4 py-2.5">Estado</th>
                    <th className="px-4 py-2.5">Usos</th>
                    <th className="px-4 py-2.5">Solicitudes</th>
                    <th className="px-4 py-2.5">Creada</th>
                    <th className="px-4 py-2.5">Expira</th>
                    <th className="px-4 py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visible.map((item) => (
                    <tr key={item.id} className="text-[12.5px] align-middle">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{item.label ?? 'Invitación general'}</p>
                        <p className="num text-[11px] text-muted">{item.code.slice(0, 12)}…</p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="px-4 py-3">
                        <span className="num font-medium text-ink">
                          {item.uses}/{item.maxUses}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="num font-medium text-ink">{item.requestCount}</span>
                        <span className="text-[11px] text-muted"> · {item.approvedCount} aprob.</span>
                      </td>
                      <td className="px-4 py-3 text-ink-soft">{formatDateTime(item.createdAt)}</td>
                      <td className="px-4 py-3 text-ink-soft">
                        {item.expiresAt ? formatDateTime(item.expiresAt) : 'Sin límite'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => void copyLink(item)}>
                            <Copy className="size-3.5" />
                            Enlace
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setQrTarget(item)}
                            disabled={item.status === 'revoked'}
                          >
                            <QrCode className="size-3.5" />
                            QR
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setRevokeReason('');
                              setRevokeTarget(item);
                            }}
                            disabled={item.status === 'revoked' || item.status === 'used'}
                            className="text-negative hover:bg-negative-soft"
                          >
                            <Ban className="size-3.5" />
                            Revocar
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {/* Crear invitación */}
      <Modal
        open={createOpen}
        onClose={() => {
          if (!creating) setCreateOpen(false);
        }}
        title="Nueva invitación"
        description="El enlace y el QR apuntan a la misma página de solicitud."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancelar
            </Button>
            <Button onClick={() => void create()} loading={creating}>
              Generar invitación
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Etiqueta" hint="Sólo para tu control" optional>
            <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Ej. Taquería Centro" maxLength={80} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Usos permitidos" hint="1 = un solo uso">
              <Input
                type="number"
                min={1}
                max={500}
                value={maxUses}
                onChange={(event) => setMaxUses(event.target.value)}
              />
            </Field>
            <Field label="Vigencia en días" hint="0 = sin límite">
              <Input
                type="number"
                min={0}
                max={365}
                value={days}
                onChange={(event) => setDays(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Nota interna" optional>
            <TextArea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Ej. referido por el contador"
              maxLength={200}
            />
          </Field>
          <p className="rounded-lg bg-canvas px-3 py-2 text-[11.5px] leading-relaxed text-muted">
            La invitación no crea cuentas: el negocio envía una solicitud y tú la apruebas. Las solicitudes pendientes
            caducan a los 10 minutos.
          </p>
          {createError ? (
            <p className="rounded-lg bg-negative-soft px-3 py-2 text-[12px] font-medium text-negative">{createError}</p>
          ) : null}
        </div>
      </Modal>

      {/* QR + enlace */}
      <Modal
        open={qrTarget !== null}
        onClose={() => setQrTarget(null)}
        title="Código QR de la invitación"
        description="Escanéalo o comparte el enlace: ambos llevan a la página de solicitud."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => qrTarget && void copyLink(qrTarget)}>
              <Copy className="size-4" />
              Copiar enlace
            </Button>
            <Button onClick={() => qrTarget && downloadQr(qrTarget)}>
              <Download className="size-4" />
              Descargar QR
            </Button>
          </>
        }
      >
        {qrTarget ? (
          <div className="flex flex-col items-center gap-3">
            <div className="rounded-2xl border border-line bg-white p-4">
              <QRCodeSVG id="invitation-qr" value={linkFor(qrTarget)} size={196} level="M" includeMargin={false} />
            </div>
            <div className="w-full rounded-xl bg-canvas px-3 py-2">
              <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                <Link2 className="size-3" />
                Enlace único
              </p>
              <p className="num break-all text-[11px] leading-relaxed text-ink-soft">{linkFor(qrTarget)}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 text-[11px]">
              <Badge tone="neutral">{qrTarget.maxUses} {qrTarget.maxUses === 1 ? 'uso' : 'usos'}</Badge>
              <Badge tone="neutral">
                {qrTarget.expiresAt ? `Vigente hasta ${formatDateTime(qrTarget.expiresAt)}` : 'Sin caducidad'}
              </Badge>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Revocar */}
      <Modal
        open={revokeTarget !== null}
        onClose={() => {
          if (!revoking) setRevokeTarget(null);
        }}
        title="Revocar invitación"
        description="El enlace y el QR dejarán de funcionar de inmediato."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevokeTarget(null)} disabled={revoking}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={() => void revoke()} loading={revoking}>
              Revocar
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-canvas p-3 text-[12.5px]">
            <p className="font-semibold text-ink">{revokeTarget?.label ?? 'Invitación general'}</p>
            <p className="num text-[11px] text-muted">{revokeTarget?.code.slice(0, 12)}…</p>
          </div>
          <Field label="Motivo" hint="Opcional, queda en auditoría">
            <Input
              value={revokeReason}
              onChange={(event) => setRevokeReason(event.target.value)}
              placeholder="Ej. invitación enviada por error"
              maxLength={200}
            />
          </Field>
          <p className="text-[11.5px] leading-relaxed text-muted">
            Las solicitudes ya enviadas con esta invitación no se cancelan; se gestionan desde el módulo de
            solicitudes.
          </p>
        </div>
      </Modal>
    </div>
  );
}
