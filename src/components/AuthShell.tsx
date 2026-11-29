import type { ReactNode } from 'react';
import { BadgeCheck, ShieldCheck, Wallet } from 'lucide-react';
import { BrandLockup } from './Brand';
import { cn } from './ui';

const POINTS = [
  { icon: Wallet, title: 'Ventas en segundos', text: 'Una calculadora pensada para cobrar mientras atiendes.' },
  { icon: BadgeCheck, title: 'Cuentas que cuadran', text: 'Efectivo, gastos y cierres sin libretas ni calculadoras.' },
  { icon: ShieldCheck, title: 'Un espacio privado', text: 'Cada negocio ve únicamente su propia información.' },
];

export function AuthShell({
  children,
  wide,
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[1.02fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-sidebar px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-28 -top-28 size-80 rounded-full bg-brand/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 size-72 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative">
          <BrandLockup tone="dark" subtitle="Plataforma de gestión" />
        </div>

        <div className="relative max-w-[380px]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">Hecho para negocios reales</p>
          <h1 className="mt-3 text-[34px] font-semibold leading-[1.12] tracking-[-0.03em] text-white">
            Las cuentas claras de tu negocio, todos los días.
          </h1>
          <p className="mt-3 text-[13.5px] leading-relaxed text-white/50">
            Acerca reúne ventas, efectivo y ganancias en un solo lugar. Sin hojas de cálculo, sin adivinar cuánto
            ganaste.
          </p>

          <ul className="mt-8 space-y-4">
            {POINTS.map((point) => (
              <li key={point.title} className="flex gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-white/80">
                  <point.icon className="size-4" />
                </span>
                <span>
                  <span className="block text-[12.5px] font-semibold text-white/90">{point.title}</span>
                  <span className="block text-[11.5px] leading-relaxed text-white/40">{point.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[10.5px] leading-relaxed text-white/25">
          Acceso por invitación · Moneda MXN · Zona horaria Ciudad de México
        </p>
      </aside>

      <main className="flex min-h-screen flex-col items-center px-5 py-8 sm:px-8 lg:justify-center lg:py-12">
        <div className="mb-6 lg:hidden">
          <BrandLockup subtitle="Plataforma de gestión" />
        </div>
        <div className={cn('w-full', wide ? 'max-w-[560px]' : 'max-w-[400px]')}>{children}</div>
        <p className="mt-8 text-center text-[10.5px] leading-relaxed text-muted">
          © {new Date().getFullYear()} Acerca · Control de ventas y finanzas para pequeños negocios
        </p>
      </main>
    </div>
  );
}
