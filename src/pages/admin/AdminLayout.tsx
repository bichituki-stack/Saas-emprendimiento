import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  History,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Store,
  Ticket,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../components/ui';
import { BrandLockup } from '../../components/Brand';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/dates';

interface AdminNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV_ITEMS: AdminNavItem[] = [
  { to: '/admin', label: 'Panel', icon: LayoutDashboard, end: true },
  { to: '/admin/solicitudes', label: 'Solicitudes', icon: Inbox },
  { to: '/admin/invitaciones', label: 'Invitaciones', icon: Ticket },
  { to: '/admin/negocios', label: 'Negocios', icon: Store },
  { to: '/admin/actividad', label: 'Actividad', icon: History },
];

function AccountBlock() {
  const { user, logout } = useAuth();
  const initials =
    user?.fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() ?? 'SA';

  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10.5px] font-bold text-white">
        {initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] font-semibold leading-tight text-white">{user?.fullName}</p>
        <p className="truncate text-[10px] leading-tight text-white/40">Superadministrador</p>
      </div>
      <button
        type="button"
        onClick={() => void logout()}
        title="Cerrar sesión"
        aria-label="Cerrar sesión"
        className="flex size-7 shrink-0 items-center justify-center rounded-lg text-white/45 transition hover:bg-white/10 hover:text-white"
      >
        <LogOut className="size-3.5" />
      </button>
    </div>
  );
}

function AdminNav({ pending, onNavigate }: { pending: number; onNavigate?: () => void }) {
  return (
    <nav className="space-y-0.5">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition',
              isActive ? 'bg-white/[0.09] text-white' : 'text-white/55 hover:bg-white/[0.05] hover:text-white/90',
            )
          }
        >
          {({ isActive }) => (
            <>
              <item.icon
                className={cn('size-[17px] shrink-0', isActive ? 'text-brand' : 'text-white/40')}
                strokeWidth={1.9}
              />
              <span className="flex-1">{item.label}</span>
              {item.to === '/admin/solicitudes' && pending > 0 ? (
                <span className="num rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {pending}
                </span>
              ) : null}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export default function AdminLayout() {
  const { logout } = useAuth();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    const load = () => {
      api
        .adminOverview()
        .then((overview) => {
          if (active) setPending(overview.requests.pending);
        })
        .catch(() => {
          /* el indicador es informativo */
        });
    };
    load();
    const timer = window.setInterval(load, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [location.pathname]);

  const current = NAV_ITEMS.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-[252px] shrink-0 flex-col bg-sidebar px-3.5 py-5 lg:flex">
        <div className="px-1.5">
          <BrandLockup tone="dark" subtitle="Consola de plataforma" />
        </div>

        <div className="mt-6 flex items-center gap-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/25">
          <ShieldCheck className="size-3" />
          Administración
        </div>

        <div className="mt-2 flex-1 overflow-y-auto">
          <AdminNav pending={pending} />
        </div>

        <div className="space-y-2.5 pt-4">
          <AccountBlock />
          <p className="px-1 text-[10px] leading-relaxed text-white/25">
            Cada consulta a un negocio queda registrada en la auditoría.
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-canvas/85 px-4 py-3 backdrop-blur-md lg:px-8">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menú"
            className="flex size-9 items-center justify-center rounded-lg border border-line bg-white text-ink-soft lg:hidden"
          >
            <Menu className="size-[18px]" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold leading-tight text-ink">
              {current?.label ?? 'Consola'}
            </p>
            <p className="truncate text-[11px] leading-tight text-muted">Acerca · Plataforma</p>
          </div>
          <span className="hidden rounded-lg border border-line bg-white px-2.5 py-1.5 text-[11px] font-medium text-muted sm:block">
            {formatDate(new Date().toISOString())}
          </span>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex size-9 items-center justify-center rounded-lg border border-line bg-white text-muted transition hover:text-ink lg:hidden"
            aria-label="Cerrar sesión"
          >
            <LogOut className="size-4" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-10 pt-5 sm:px-6 lg:px-8 lg:pt-7">
          <Outlet />
        </main>
      </div>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="animate-fade-in absolute inset-0 bg-ink/50 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden
          />
          <div className="animate-fade-up absolute inset-y-0 left-0 flex w-[276px] flex-col bg-sidebar px-3.5 py-5 shadow-2xl">
            <div className="flex items-center justify-between px-1.5">
              <BrandLockup tone="dark" subtitle="Consola de plataforma" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Cerrar menú"
                className="flex size-8 items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-6 flex-1 overflow-y-auto">
              <AdminNav pending={pending} onNavigate={() => setDrawerOpen(false)} />
            </div>
            <AccountBlock />
          </div>
        </div>
      ) : null}
    </div>
  );
}
