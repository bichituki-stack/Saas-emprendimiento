import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Loader2, LockKeyhole, Mail } from 'lucide-react';
import { AuthShell } from '../../components/AuthShell';
import { Button, Field, Input } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';

export default function Login() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    navigate(user.role === 'superadmin' ? '/admin' : '/', { replace: true });
  }, [user, navigate]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!identifier.trim() || !password) {
      setError('Escribe tu correo o teléfono y tu contraseña.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await api.login(identifier.trim(), password);
      setUser(response.user);
      navigate(response.user.role === 'superadmin' ? '/admin' : '/', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo iniciar sesión.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="card p-6 sm:p-7">
        <div className="mb-6">
          <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <LockKeyhole className="size-5" />
          </span>
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">Inicia sesión</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">
            Entra con la cuenta que registraste al solicitar tu acceso a Acerca.
          </p>
        </div>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Correo electrónico o teléfono">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="tu@correo.com"
                autoComplete="username"
                autoFocus
                className="pl-9"
                aria-label="Correo electrónico o teléfono"
              />
            </div>
          </Field>

          <Field label="Contraseña">
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                className="pr-10"
                aria-label="Contraseña"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition hover:text-ink"
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </Field>

          {error ? (
            <p className="rounded-lg bg-negative-soft px-3 py-2 text-[12px] font-medium leading-snug text-negative">
              {error}
            </p>
          ) : null}

          <Button type="submit" block size="lg" loading={busy}>
            {busy ? 'Entrando…' : 'Entrar'}
            {!busy ? <ArrowRight className="size-4" /> : null}
          </Button>
        </form>

        <div className="mt-5 flex items-center justify-between text-[12px]">
          <Link to="/recuperar" className="font-medium text-ink-soft transition hover:text-brand">
            ¿Olvidaste tu contraseña?
          </Link>
          <span className="flex items-center gap-1 text-muted">
            <span className="size-1.5 rounded-full bg-positive" />
            Acceso por invitación
          </span>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-line bg-white/70 px-4 py-3 text-center text-[11.5px] leading-relaxed text-muted">
        Para abrir una cuenta necesitas un enlace de invitación del equipo de Acerca. Si tienes uno, ábrelo para
        enviar tu solicitud.
      </div>
    </AuthShell>
  );
}
