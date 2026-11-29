import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound } from 'lucide-react';
import { AuthShell } from '../../components/AuthShell';
import { Button, Field, Input } from '../../components/ui';
import { api } from '../../lib/api';

export default function Forgot() {
  const [identifier, setIdentifier] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState('');
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!identifier.trim()) {
      setError('Escribe tu correo o teléfono.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await api.forgotPassword(identifier.trim());
      setSent(true);
      setMessage(response.message);
      setDevResetUrl(response.devResetUrl ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo procesar la solicitud.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="card p-6 sm:p-7">
        <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <KeyRound className="size-5" />
        </span>
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">Recuperar acceso</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">
          Te enviaremos un enlace válido por 30 minutos para crear una contraseña nueva.
        </p>

        {sent ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl bg-positive-soft px-3.5 py-3">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" />
              <p className="text-[12.5px] leading-relaxed text-ink-soft">{message}</p>
            </div>

            {devResetUrl ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-amber-800">
                  Modo desarrollo
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-amber-900">
                  No hay servicio de correo configurado. Usa este enlace:
                </p>
                <Link
                  to={devResetUrl.replace(/^https?:\/\/[^/]+/, '')}
                  className="mt-1.5 block truncate text-[12px] font-semibold text-brand underline"
                >
                  {devResetUrl.replace(/^https?:\/\/[^/]+/, '')}
                </Link>
              </div>
            ) : null}

            <Link to="/login">
              <Button block variant="secondary">
                Volver a iniciar sesión
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            <Field label="Correo electrónico o teléfono">
              <Input
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="tu@correo.com"
                autoComplete="username"
                autoFocus
              />
            </Field>
            {error ? (
              <p className="rounded-lg bg-negative-soft px-3 py-2 text-[12px] font-medium text-negative">{error}</p>
            ) : null}
            <Button type="submit" block size="lg" loading={busy}>
              Enviar enlace
            </Button>
            <Link
              to="/login"
              className="flex items-center justify-center gap-1.5 text-[12px] font-medium text-ink-soft hover:text-brand"
            >
              <ArrowLeft className="size-3.5" />
              Volver
            </Link>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
