import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Database,
  Info,
  KeyRound,
  LogOut,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  UserRound,
} from 'lucide-react';
import { PageHeader } from '../components/Layout';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Select,
  useToast,
} from '../components/ui';
import { api } from '../lib/api';
import { useApiData } from '../lib/useApiData';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/auth';
import { formatDate } from '../lib/dates';

const DEFAULT_TYPES = [
  'Puesto de comida',
  'Comida rápida',
  'Cafetería',
  'Restaurante pequeño',
  'Panadería o repostería',
  'Tienda o abarrotes',
  'Otro',
];

export default function Ajustes() {
  const { refresh: refreshApp } = useApp();
  const { refresh: refreshAuth, logout, user } = useAuth();
  const { push } = useToast();
  const { data, loading, error, reload, setData } = useApiData('settings', () => api.settings());

  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [businessType, setBusinessType] = useState(DEFAULT_TYPES[0]);
  const [savingBusiness, setSavingBusiness] = useState(false);

  const [accountName, setAccountName] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [demoBusy, setDemoBusy] = useState(false);
  const [demoConfirm, setDemoConfirm] = useState<'seed' | 'clear' | null>(null);

  useEffect(() => {
    if (!data) return;
    setBusinessName(data.business.name);
    setOwnerName(data.business.ownerName);
    setBusinessType(data.business.businessType || DEFAULT_TYPES[0]);
    setAccountName(data.account.fullName);
  }, [data]);

  const businessTypes = data?.businessTypes?.length ? data.businessTypes : DEFAULT_TYPES;

  const saveBusiness = async () => {
    if (businessName.trim().length < 2 || ownerName.trim().length < 2) {
      push('Escribe el nombre del negocio y del responsable.', 'error');
      return;
    }
    setSavingBusiness(true);
    try {
      const updated = await api.updateBusiness({
        name: businessName.trim(),
        ownerName: ownerName.trim(),
        businessType,
      });
      setData(updated);
      await refreshApp();
      await refreshAuth();
      push('Negocio actualizado', 'success', 'Los cambios ya se reflejan en tu panel.');
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo guardar.', 'error');
    } finally {
      setSavingBusiness(false);
    }
  };

  const saveAccount = async () => {
    if (accountName.trim().length < 2) {
      push('Escribe tu nombre completo.', 'error');
      return;
    }
    setSavingAccount(true);
    try {
      await api.updateProfile(accountName.trim());
      await refreshAuth();
      reload();
      push('Cuenta actualizada', 'success');
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo guardar.', 'error');
    } finally {
      setSavingAccount(false);
    }
  };

  const changePassword = async () => {
    setPasswordError(null);
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordError('La nueva contraseña debe tener al menos 8 caracteres, con una letra y un número.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Las contraseñas no coinciden.');
      return;
    }
    setSavingPassword(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setPasswordOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      push('Contraseña actualizada', 'success', 'Cerramos tus otras sesiones activas.');
    } catch (cause) {
      setPasswordError(cause instanceof Error ? cause.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setSavingPassword(false);
    }
  };

  const runDemo = async () => {
    setDemoBusy(true);
    try {
      if (demoConfirm === 'seed') {
        const result = await api.seedDemo(28);
        push('Datos de demostración cargados', 'success', `${result.sales} ventas de ejemplo en 28 días.`);
      } else {
        await api.clearDemo();
        push('Datos de demostración eliminados', 'success', 'Tus datos reales siguen intactos.');
      }
      setDemoConfirm(null);
      await refreshApp();
      reload();
    } catch (cause) {
      push(cause instanceof Error ? cause.message : 'No se pudo completar la operación.', 'error');
    } finally {
      setDemoBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div>
        <PageHeader title="Ajustes" subtitle="Cargando configuración…" />
        <LoadingBlock />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Ajustes"
        subtitle="Información de tu negocio, datos de tu cuenta y opciones de seguridad."
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <CardHeader
            title="Negocio"
            description="Este nombre aparece en tu panel y en tus reportes."
            action={<Store className="size-4 text-brand" />}
          />
          <div className="mt-4 space-y-3">
            <Field label="Nombre del negocio">
              <Input
                value={businessName}
                onChange={(event) => setBusinessName(event.target.value)}
                placeholder="Hamburguesas El Güero"
                maxLength={80}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Propietario o responsable">
                <Input
                  value={ownerName}
                  onChange={(event) => setOwnerName(event.target.value)}
                  maxLength={80}
                />
              </Field>
              <Field label="Tipo de negocio">
                <Select value={businessType} onChange={(event) => setBusinessType(event.target.value)}>
                  {businessTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Button
              onClick={() => void saveBusiness()}
              loading={savingBusiness}
              disabled={
                businessName === data?.business.name &&
                ownerName === data?.business.ownerName &&
                businessType === data?.business.businessType
              }
            >
              Guardar cambios
            </Button>
            <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
              <Badge tone="neutral">Moneda MXN</Badge>
              <Badge tone="neutral">Zona horaria CDMX</Badge>
              {data?.business.status === 'active' ? (
                <Badge tone="positive">Cuenta activa</Badge>
              ) : (
                <Badge tone="warning">Cuenta suspendida</Badge>
              )}
              {data ? <Badge tone="neutral">Desde {formatDate(data.business.createdAt)}</Badge> : null}
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <CardHeader
            title="Mi cuenta"
            description="Estos datos identifican a la persona que administra el negocio."
            action={<UserRound className="size-4 text-ink-soft" />}
          />
          <div className="mt-4 space-y-3">
            <Field label="Nombre completo">
              <Input value={accountName} onChange={(event) => setAccountName(event.target.value)} maxLength={80} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Correo electrónico">
                <Input value={data?.account.email ?? 'No registrado'} readOnly disabled />
              </Field>
              <Field label="Teléfono">
                <Input value={data?.account.phone ?? 'No registrado'} readOnly disabled />
              </Field>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => void saveAccount()}
                loading={savingAccount}
                disabled={accountName === data?.account.fullName}
              >
                Guardar nombre
              </Button>
              <Button variant="secondary" onClick={() => setPasswordOpen(true)}>
                <KeyRound className="size-4" />
                Cambiar contraseña
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-muted">
              Tu correo o teléfono es tu usuario para iniciar sesión. Si necesitas cambiarlo, contacta al equipo de
              Acerca.
            </p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <CardHeader
            title="Seguridad"
            description="Tu sesión y el acceso a los datos de tu negocio."
            action={
              <Badge tone="positive">
                <ShieldCheck className="size-3" /> Protegida
              </Badge>
            }
          />
          <div className="mt-4 space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl bg-canvas p-3">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ink-soft" />
              <div className="text-[11.5px] leading-relaxed text-ink-soft">
                <p>
                  Tu cuenta es privada: sólo tú y el equipo de Acerca (con registro de auditoría) pueden consultar la
                  información de <strong className="text-ink">{data?.business.name}</strong>.
                </p>
                <p className="mt-1 text-muted">
                  Otros negocios de la plataforma no pueden ver tus productos, ventas ni movimientos.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">Sesión segura de 7 días</Badge>
              <Badge tone="neutral">Rol: administrador de negocio</Badge>
            </div>
            <Button variant="secondary" onClick={() => void logout()}>
              <LogOut className="size-4" />
              Cerrar sesión en este dispositivo
            </Button>
            <p className="text-[11px] leading-relaxed text-muted">
              Si cierras sesión, vuelve a entrar con {user?.email ?? user?.phone ?? 'tu cuenta'} y tu contraseña.
            </p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <CardHeader
            title="Datos de demostración"
            description="Ventas ficticias de 28 días para probar gráficas y estadísticas."
            action={<Sparkles className="size-4 text-brand" />}
          />
          <div className="mt-4 space-y-3">
            {data && data.demoData.sales > 0 ? (
              <>
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-900">
                  Hay <strong>{data.demoData.sales} ventas</strong> y{' '}
                  <strong>{data.demoData.products} productos</strong> de demostración cargados. Están marcados con la
                  etiqueta <Badge tone="warning">Demo</Badge> en todo el sistema.
                </div>
                <Button variant="danger" onClick={() => setDemoConfirm('clear')}>
                  <Trash2 className="size-4" />
                  Eliminar datos de demostración
                </Button>
              </>
            ) : (
              <>
                <p className="text-[11.5px] leading-relaxed text-muted">
                  Útil para conocer el sistema sin capturar nada. Se guardan separados y se pueden borrar en un clic
                  sin tocar tus datos reales.
                </p>
                <Button variant="secondary" onClick={() => setDemoConfirm('seed')}>
                  <Sparkles className="size-4" />
                  Cargar 28 días de ejemplo
                </Button>
              </>
            )}
          </div>
        </Card>

        <Card className="p-4 sm:p-5 lg:col-span-2">
          <CardHeader
            title="Cómo se calculan tus números"
            description="Reglas que el sistema aplica en todas las pantallas."
            action={<Database className="size-4 text-muted" />}
          />
          <ul className="mt-3 grid gap-2.5 text-[11.5px] leading-relaxed text-ink-soft sm:grid-cols-2">
            <li className="flex gap-2">
              <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-positive" />
              Los importes se guardan en centavos enteros: sin errores de redondeo.
            </li>
            <li className="flex gap-2">
              <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-positive" />
              Cada venta guarda el precio y el costo vigentes; cambiar un producto no altera el historial.
            </li>
            <li className="flex gap-2">
              <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-positive" />
              Transferencias y tarjeta no entran al efectivo de la caja.
            </li>
            <li className="flex gap-2">
              <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-positive" />
              La ganancia mostrada es bruta: ingresos menos costo de producción.
            </li>
            <li className="flex gap-2">
              <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-positive" />
              Cancelaciones y devoluciones quedan registradas; los cierres de caja no se editan.
            </li>
            <li className="flex gap-2">
              <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-positive" />
              Los folios de venta son consecutivos por negocio, no globales.
            </li>
          </ul>
        </Card>
      </div>

      {error ? <p className="mt-3 text-[12px] font-medium text-negative">{error}</p> : null}

      <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Cada negocio administra únicamente su propia información. Las cuentas se crean por invitación y aprobación del
        superadministrador.
      </p>

      <Modal
        open={passwordOpen}
        onClose={() => {
          if (savingPassword) return;
          setPasswordOpen(false);
          setPasswordError(null);
        }}
        title="Cambiar contraseña"
        description="Por seguridad se cerrarán tus otras sesiones activas."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setPasswordOpen(false);
                setPasswordError(null);
              }}
              disabled={savingPassword}
            >
              Cancelar
            </Button>
            <Button onClick={() => void changePassword()} loading={savingPassword}>
              Guardar contraseña
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Contraseña actual">
            <Input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              autoFocus
            />
          </Field>
          <Field label="Nueva contraseña" hint="8+ caracteres, letras y números">
            <Input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <Field label="Confirmar nueva contraseña">
            <Input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
            />
          </Field>
          {passwordError ? (
            <p className="rounded-lg bg-negative-soft px-3 py-2 text-[12px] font-medium text-negative">
              {passwordError}
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={demoConfirm !== null}
        onClose={() => setDemoConfirm(null)}
        title={demoConfirm === 'seed' ? 'Cargar datos de demostración' : 'Eliminar datos de demostración'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDemoConfirm(null)} disabled={demoBusy}>
              Cancelar
            </Button>
            <Button
              variant={demoConfirm === 'clear' ? 'danger' : 'primary'}
              onClick={() => void runDemo()}
              loading={demoBusy}
            >
              {demoConfirm === 'seed' ? 'Cargar ejemplo' : 'Eliminar'}
            </Button>
          </>
        }
      >
        <p className="text-[12.5px] leading-relaxed text-ink-soft">
          {demoConfirm === 'seed'
            ? 'Se agregarán 8 productos y ventas ficticias de los últimos 28 días, marcadas como Demo. Podrás eliminar todo después sin afectar tus datos reales.'
            : 'Se eliminarán únicamente los productos, ventas y movimientos marcados como Demo. Tus datos reales no se tocan.'}
        </p>
      </Modal>
    </div>
  );
}
