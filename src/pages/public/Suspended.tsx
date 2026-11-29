import { LogOut, PauseCircle } from 'lucide-react';
import { BrandLockup } from '../../components/Brand';
import { Button } from '../../components/ui';
import { useAuth } from '../../lib/auth';

export default function Suspended() {
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-5 py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-6 flex justify-center">
          <BrandLockup subtitle="Plataforma de gestión" />
        </div>
        <div className="card p-7 text-center">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <PauseCircle className="size-6" />
          </span>
          <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-ink">Cuenta suspendida</h1>
          <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
            El acceso de <strong className="font-semibold text-ink">{user?.business?.name ?? 'tu negocio'}</strong> está
            temporalmente suspendido. Tus datos y tu historial se conservan completos.
          </p>

          <div className="mt-5 rounded-xl bg-canvas px-4 py-3 text-left text-[12px] leading-relaxed text-ink-soft">
            <p className="font-semibold text-ink">¿Qué puedes hacer?</p>
            <p className="mt-1 text-muted">
              Contacta al equipo de Acerca para revisar la situación. Cuando se reactive la cuenta podrás volver a
              registrar ventas y consultar tus reportes con normalidad.
            </p>
          </div>

          <Button variant="secondary" block className="mt-5" onClick={() => void logout()}>
            <LogOut className="size-4" />
            Cerrar sesión
          </Button>
        </div>
        <p className="mt-6 text-center text-[10.5px] text-muted">
          Soporte: soporte@acerca.mx · Tus datos no se eliminan por una suspensión.
        </p>
      </div>
    </div>
  );
}
