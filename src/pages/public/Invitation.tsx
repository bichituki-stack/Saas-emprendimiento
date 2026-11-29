import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  ShieldAlert,
  Store,
} from 'lucide-react';
import { AuthShell } from '../../components/AuthShell';
import { Badge, Button, Field, Input, Select, cn } from '../../components/ui';
import { api } from '../../lib/api';
import type { PublicInvitation } from '../../lib/types';

interface Submitted {
  businessName: string;
  identifier: string;
  expiresAt: string;
  remainingSeconds: number;
}

function useCountdown(seconds: number) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    if (seconds <= 0) return;
    const timer = window.setInterval(() => setLeft((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [seconds]);
  return left;
}

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
}

const DEFAULT_TYPES = [
  'Puesto de comida',
  'Comida rápida',
  'Cafetería',
  'Restaurante pequeño',
  'Panadería o repostería',
  'Tienda o abarrotes',
  'Otro',
];

export default function InvitationPage() {
  const { code = '' } = useParams();
  const [invitation, setInvitation] = useState<PublicInvitation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [businessType, setBusinessType] = useState(DEFAULT_TYPES[0]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<Submitted | null>(null);

  const remaining = useCountdown(submitted?.remainingSeconds ?? 0);

  useEffect(() => {
    let active = true;
    api
      .invitationPublic(code)
      .then((response) => {
        if (active) setInvitation(response);
      })
      .catch(() => {
        if (active) setInvitation({ valid: false, status: 'unknown', statusLabel: 'No encontrada', label: null, remainingUses: 0, expiresAt: null });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setFormError('La contraseña debe tener al menos 8 caracteres, con una letra y un número.');
      return;
    }
    if (password !== passwordConfirm) {
      setFormError('Las contraseñas no coinciden.');
      return;
    }
    if (!identifier.trim()) {
      setFormError('Escribe tu correo electrónico o número de teléfono.');
      return;
    }
    if (businessName.trim().length < 2 || ownerName.trim().length < 2) {
      setFormError('Escribe el nombre del negocio y del responsable.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.submitRequest({
        invitationCode: code,
        identifier: identifier.trim(),
        password,
        passwordConfirm,
        businessName: businessName.trim(),
        ownerName: ownerName.trim(),
        businessType,
      });
      setSubmitted({
        businessName: response.request.businessName,
        identifier: response.request.identifier,
        expiresAt: response.request.expiresAt,
        remainingSeconds: response.request.remainingSeconds,
      });
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'No se pudo enviar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setSubmitted(null);
    setPassword('');
    setPasswordConfirm('');
  };

  if (loading) {
    return (
      <AuthShell>
        <div className="card flex flex-col items-center gap-3 p-10 text-muted">
          <Loader2 className="size-5 animate-spin" />
          <p className="text-[13px]">Validando tu invitación…</p>
        </div>
      </AuthShell>
    );
  }

  if (!invitation?.valid) {
    return (
      <AuthShell>
        <div className="card p-7 text-center">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-negative-soft text-negative">
            <ShieldAlert className="size-5" />
          </span>
          <h2 className="text-[20px] font-semibold tracking-[-0.01em] text-ink">
            {invitation?.status === 'unknown' ? 'Invitación no encontrada' : 'Esta invitación no está disponible'}
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
            {invitation?.status === 'revoked'
              ? 'El equipo de Acerca revocó este enlace. Pide una invitación nueva para continuar.'
              : invitation?.status === 'expired'
                ? 'El enlace venció. Solicita una invitación nueva al equipo de Acerca.'
                : invitation?.status === 'used'
                  ? 'Este enlace ya fue utilizado. Si ya tienes cuenta, inicia sesión.'
                  : 'Revisa que el enlace esté completo o pide una invitación nueva.'}
          </p>
          <div className="mt-6">
            <Link to="/login">
              <Button variant="secondary">Ir a iniciar sesión</Button>
            </Link>
          </div>
        </div>
      </AuthShell>
    );
  }

  if (submitted) {
    const expired = remaining === 0;
    return (
      <AuthShell>
        <div className="card p-7">
          <div className="text-center">
            <span
              className={cn(
                'mx-auto mb-4 flex size-12 items-center justify-center rounded-full',
                expired ? 'bg-amber-100 text-amber-700' : 'bg-positive-soft text-positive',
              )}
            >
              {expired ? <Clock className="size-5" /> : <CheckCircle2 className="size-5" />}
            </span>
            <h2 className="text-[20px] font-semibold tracking-[-0.01em] text-ink">
              {expired ? 'Tu solicitud expiró' : 'Solicitud enviada'}
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
              {expired
                ? 'Pasaron los 10 minutos de espera sin autorización. Puedes enviarla de nuevo con esta misma invitación.'
                : 'Tu solicitud está pendiente de autorización. El equipo de Acerca la revisará y, al aprobarla, podrás iniciar sesión.'}
            </p>
          </div>

          <div className="mt-5 space-y-2 rounded-xl bg-canvas p-3.5 text-[12.5px]">
            <div className="flex justify-between gap-3">
              <span className="text-muted">Negocio</span>
              <span className="truncate font-medium text-ink">{submitted.businessName}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Cuenta</span>
              <span className="truncate font-medium text-ink">{submitted.identifier}</span>
            </div>
            {!expired ? (
              <div className="flex items-center justify-between gap-3 border-t border-line pt-2">
                <span className="text-muted">Tiempo restante</span>
                <span className="num text-[15px] font-bold text-ink">{formatCountdown(remaining)}</span>
              </div>
            ) : null}
          </div>

          {!expired ? (
            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
              <Clock className="mt-0.5 size-3.5 shrink-0" />
              Si el equipo no responde en 10 minutos, la solicitud se cancela automáticamente por seguridad.
            </p>
          ) : null}

          <div className="mt-5 flex flex-col gap-2">
            {expired ? (
              <Button block onClick={resetForm}>
                Enviar una nueva solicitud
              </Button>
            ) : null}
            <Link to="/login">
              <Button block variant={expired ? 'secondary' : 'primary'}>
                Ir a iniciar sesión
              </Button>
            </Link>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell wide>
      <div className="card p-6 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Badge tone="brand">Invitación válida</Badge>
            <h2 className="mt-2 text-[22px] font-semibold tracking-[-0.02em] text-ink">Solicita tu acceso</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              Acerca es una plataforma privada: tu cuenta se activa cuando el equipo autoriza la solicitud.
            </p>
          </div>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-canvas text-ink-soft">
            <Store className="size-5" />
          </span>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
          <div className="space-y-3 rounded-xl border border-line p-3.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Datos de acceso</p>
            <Field label="Correo electrónico o teléfono">
              <Input
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="tu@correo.com"
                autoComplete="username"
                autoFocus
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Contraseña" hint="8+ caracteres">
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Letras y números"
                    autoComplete="new-password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
              <Field label="Confirmar contraseña">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={passwordConfirm}
                  onChange={(event) => setPasswordConfirm(event.target.value)}
                  placeholder="Repite la contraseña"
                  autoComplete="new-password"
                />
              </Field>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-line p-3.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Datos del negocio</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nombre del negocio">
                <Input
                  value={businessName}
                  onChange={(event) => setBusinessName(event.target.value)}
                  placeholder="Hamburguesas El Güero"
                  maxLength={80}
                />
              </Field>
              <Field label="Propietario o responsable">
                <Input
                  value={ownerName}
                  onChange={(event) => setOwnerName(event.target.value)}
                  placeholder="Nombre completo"
                  maxLength={80}
                />
              </Field>
            </div>
            <Field label="Tipo de negocio">
              <Select value={businessType} onChange={(event) => setBusinessType(event.target.value)}>
                {DEFAULT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {formError ? (
            <p className="rounded-lg bg-negative-soft px-3 py-2 text-[12px] font-medium leading-snug text-negative">
              {formError}
            </p>
          ) : null}

          <Button type="submit" block size="lg" loading={submitting}>
            {submitting ? 'Enviando solicitud…' : 'Enviar solicitud de acceso'}
            {!submitting ? <ArrowRight className="size-4" /> : null}
          </Button>

          <p className="text-center text-[11px] leading-relaxed text-muted">
            La solicitud queda pendiente 10 minutos. No se crea ninguna cuenta hasta que sea aprobada.
          </p>
        </form>
      </div>
    </AuthShell>
  );
}
