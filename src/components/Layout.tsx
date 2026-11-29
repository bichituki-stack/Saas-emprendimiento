import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ChartLine,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  Settings,
  ShoppingCart,
  Wallet,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './ui';
import { useApp } from '../lib/store';
import { useAuth } from '../lib/auth';
import { formatMoney } from '../lib/money';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  primary?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Panel', shortLabel: 'Panel', icon: LayoutDashboard },
  { to: '/vender', label: 'Vender', shortLabel: 'Vender', icon: ShoppingCart, primary: true },
  { to: '/productos', label: 'Productos', shortLabel: 'Productos', icon: Package },
  { to: '/caja', label: 'Caja', shortLabel: 'Caja', icon: Wallet },
  { to: '/cierre', label: 'Cierre de caja', shortLabel: 'Cierre', icon: ClipboardCheck },
  { to: '/ventas', label: 'Ventas', shortLabel: 'Ventas', icon: ReceiptText },
  { to: '/estadisticas', label: 'Estadísticas', shortLabel: 'Stats', icon: ChartLine },
  { to: '/ajustes', label: 'Ajustes', shortLabel: 'Ajustes', icon: Settings },
];

const MOBILE_ITEMS = NAV_ITEMS.filter((item) =>
  ['/', '/vender', '/caja', '/estadisticas'].includes(item.to),
);

function BrandMark() {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-brand text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
      <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" aria-hidden>
        <path
          d="M6 3.5h12a1.5 1.5 0 0 1 1.5 1.5v14.5a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 6 3.5Z"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function AccountCard() {
  const { user, logout } = useAuth();
  const initials =
    user?.fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() ?? 'N';

  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold text-white">
        {initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11.5px] font-semibold leading-tight text-white">{user?.fullName}</p>
        <p className="truncate text-[10px] leading-tight text-white/40">{user?.email ?? user?.phone}</p>
      </div>
      <button
        type="button"
        onClick={() => void logout()}
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
        className="flex size-7 shrink-0 items-center justify-center rounded-lg text-white/45 transition hover:bg-white/10 hover:text-white"
      >
        <LogOut className="size-3.5" />
      </button>
    </div>
  );
}

function CashStatus({ compact }: { compact?: boolean }) {
  const { cashOpen, cashExpectedCents } = useApp();
  return (
    <NavLink
      to="/caja"
      className={cn(
        'group flex items-center gap-2.5 rounded-xl px-3 py-2.5 transition',
        compact ? 'bg-white/5' : 'border border-white/10 bg-white/[0.04] hover:bg-white/[0.08]',
      )}
    >
      <span className="relative flex size-2 shrink-0">
        <span
          className={cn(
            'absolute inset-0 rounded-full',
            cashOpen ? 'bg-emerald-400' : 'bg-amber-400',
          )}
        />
        {cashOpen ? (
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/60" />
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-semibold leading-tight text-white">
          {cashOpen ? 'Caja abierta' : 'Caja cerrada'}
        </span>
        <span className="num block truncate text-[11px] leading-tight text-white/45">
          {cashOpen ? `${formatMoney(cashExpectedCents)} en caja` : 'Abre la caja para empezar'}
        </span>
      </span>
    </NavLink>
  );
}

function DemoBanner() {
  const { settings } = useApp();
  if (!settings || settings.demoData.sales === 0) return null;
  return (
    <NavLink
      to="/ajustes"
      className="mb-5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] font-medium text-amber-900 transition hover:bg-amber-100"
    >
      <span className="rounded-md bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
        Demo
      </span>
      Estás viendo {settings.demoData.sales} ventas de demostración. Se pueden eliminar en Ajustes.
    </NavLink>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex-1 space-y-0.5 overflow-y-auto">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition',
              isActive
                ? 'bg-white/[0.09] text-white'
                : 'text-white/55 hover:bg-white/[0.05] hover:text-white/90',
            )
          }
        >
          {({ isActive }) => (
            <>
              <item.icon
                className={cn(
                  'size-[18px] shrink-0',
                  isActive ? 'text-brand' : 'text-white/40 group-hover:text-white/70',
                )}
                strokeWidth={1.9}
              />
              <span className="flex-1">{item.label}</span>
              {item.primary ? (
                <span className="rounded-md bg-brand/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-orange-300">
                  POS
                </span>
              ) : null}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export default function AppLayout() {
  const { businessName } = useApp();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  const current = NAV_ITEMS.find((item) =>
    item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to),
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-[246px] shrink-0 flex-col bg-sidebar px-3.5 py-5 lg:flex">
        <div className="flex items-center gap-2.5 px-1.5">
          <BrandMark />
          <div className="min-w-0">
            <p className="text-[15px] font-bold leading-tight tracking-[-0.01em] text-white">Acerca</p>
            <p className="truncate text-[11px] leading-tight text-white/40" title={businessName}>
              {businessName}
            </p>
          </div>
        </div>

        <div className="mt-7 flex-1">
          <SidebarNav />
        </div>

        <div className="space-y-2 pt-4">
          <CashStatus />
          <AccountCard />
          <p className="px-1 text-[10px] leading-relaxed text-white/25">
            Moneda MXN · Zona horaria CDMX
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-canvas/85 px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menú"
            className="flex size-9 items-center justify-center rounded-lg border border-line bg-white text-ink-soft"
          >
            <Menu className="size-[18px]" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <BrandMark />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold leading-tight text-ink">
                {current?.label ?? 'Acerca'}
              </p>
              <p className="truncate text-[11px] leading-tight text-muted">{businessName}</p>
            </div>
          </div>
          <MobileCashDot />
        </header>

        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          <DemoBanner />
          <Outlet />
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-md items-stretch justify-around px-1">
            {MOBILE_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex flex-1 flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium transition',
                    isActive ? 'text-brand' : 'text-muted',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        'flex h-8 w-12 items-center justify-center rounded-lg transition',
                        isActive && 'bg-brand-soft',
                        item.primary && !isActive && 'bg-ink/[0.04]',
                      )}
                    >
                      <item.icon className="size-[19px]" strokeWidth={isActive ? 2.1 : 1.8} />
                    </span>
                    {item.shortLabel}
                  </>
                )}
              </NavLink>
            ))}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium text-muted"
            >
              <span className="flex h-8 w-12 items-center justify-center rounded-lg">
                <Menu className="size-[19px]" strokeWidth={1.8} />
              </span>
              Más
            </button>
          </div>
        </nav>
      </div>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="animate-fade-in absolute inset-0 bg-ink/50 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden
          />
          <div className="animate-fade-up absolute inset-y-0 left-0 flex w-[270px] flex-col bg-sidebar px-3.5 py-5 shadow-2xl">
            <div className="flex items-center justify-between px-1.5">
              <div className="flex items-center gap-2.5">
                <BrandMark />
                <div className="min-w-0">
                  <p className="text-[15px] font-bold leading-tight text-white">Acerca</p>
                  <p className="truncate text-[11px] leading-tight text-white/40">{businessName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Cerrar menú"
                className="flex size-8 items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-6 flex-1">
              <SidebarNav onNavigate={() => setDrawerOpen(false)} />
            </div>
            <div className="space-y-2">
              <CashStatus compact />
              <AccountCard />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MobileCashDot() {
  const { cashOpen } = useApp();
  return (
    <NavLink
      to="/caja"
      className={cn(
        'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        cashOpen
          ? 'border-positive/20 bg-positive-soft text-positive'
          : 'border-amber-200 bg-amber-50 text-amber-700',
      )}
    >
      <span className={cn('size-1.5 rounded-full', cashOpen ? 'bg-positive' : 'bg-amber-500')} />
      {cashOpen ? 'Caja abierta' : 'Caja cerrada'}
    </NavLink>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1.5">{eyebrow}</div> : null}
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
