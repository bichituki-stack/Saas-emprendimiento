import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { AuthShell } from '../../components/AuthShell';
import { Button, Field, Input } from '../../components/ui';
import { api } from '../../lib/api';

export default function Reset() {
  const { token = '' } = useParams();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('La contraseña debe tener al menos 8 caracteres, con una letra y un número.');
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.resetPassword(token, password);
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo restablecer la contraseña.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="card p-6 sm:p-7">
        {done ? (
          <div className="text-center">
            <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-positive-soft text-positive">
              <CheckCircle2 className="size-5" />
            </span>
            <h2 className="text-[20px] font-semibold tracking-[-0.01em] text-ink">Contraseña actualizada</h2>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
              Por seguridad cerramos todas las sesiones. Ya puedes entrar con tu nueva contraseña.
            </p>
            <Link to="/login" className="mt-5 block">
              <Button block size="lg">
                Iniciar sesión
              </Button>
            </Link>
          </div>
        ) : (
          <>
            <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <ShieldCheck className="size-5" />
            </span>
            <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">Nueva contraseña</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              Crea una contraseña segura. El enlace sólo puede usarse una vez.
            </p>

            <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
              <Field label="Contraseña" hint="8+ caracteres, letras y números">
                <div className="relative">
                  <Input
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="new-password"
                    autoFocus
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((value) => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                    aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
              <Field label="Confirmar contraseña">
                <Input
                  type={show ? 'text' : 'password'}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  autoComplete="new-password"
                />
              </Field>
              {error ? (
                <p className="rounded-lg bg-negative-soft px-3 py-2 text-[12px] font-medium text-negative">{error}</p>
              ) : null}
              <Button type="submit" block size="lg" loading={busy}>
                Guardar contraseña
              </Button>
            </form>
          </>
        )}
      </div>
    </AuthShell>
  );
}
