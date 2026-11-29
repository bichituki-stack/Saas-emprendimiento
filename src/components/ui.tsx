import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react';

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* ---------------------------------- Button --------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark' | 'success';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-white shadow-[0_1px_2px_rgba(217,72,15,0.3)] hover:bg-brand-dark active:bg-brand-dark',
  secondary:
    'bg-white text-ink border border-line hover:border-line-strong hover:bg-canvas/60 shadow-[0_1px_2px_rgba(23,26,30,0.04)]',
  ghost: 'text-ink-soft hover:bg-black/[0.05]',
  danger: 'bg-negative text-white hover:brightness-95',
  dark: 'bg-sidebar text-white hover:bg-sidebar-soft',
  success: 'bg-positive text-white hover:brightness-95',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-11 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-5 text-[15px] gap-2 rounded-xl',
};

interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  block?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  block,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-semibold transition select-none',
        'disabled:cursor-not-allowed disabled:opacity-55',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        block && 'w-full',
        className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ComponentProps<'button'> & { label: string }) {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-lg text-muted transition hover:bg-black/[0.05] hover:text-ink',
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ----------------------------------- Card ---------------------------------- */

export function Card({
  className,
  children,
  ...rest
}: ComponentProps<'div'>) {
  return (
    <div {...rest} className={cn('card', className)}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {description ? <p className="mt-1 text-[13px] leading-snug text-muted">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/* ---------------------------------- Fields --------------------------------- */

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
  className,
  optional,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
  optional?: boolean;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink-soft">
          {label}
          {optional ? <span className="ml-1 font-normal text-muted">(opcional)</span> : null}
        </label>
        {hint ? <span className="text-[11px] text-muted">{hint}</span> : null}
      </div>
      {children}
      {error ? (
        <p className="flex items-center gap-1 text-[12px] font-medium text-negative">
          <AlertTriangle className="size-3.5" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface InputProps extends ComponentProps<'input'> {
  prefix?: string;
  suffix?: string;
  invalid?: boolean;
}

export function Input({ prefix, suffix, invalid, className, ...rest }: InputProps) {
  return (
    <div className="relative">
      {prefix ? (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted">
          {prefix}
        </span>
      ) : null}
      <input
        {...rest}
        className={cn(
          'input-base',
          prefix && 'pl-7',
          suffix && 'pr-12',
          invalid && 'border-negative/70 focus:border-negative focus:ring-negative/10',
          className,
        )}
      />
      {suffix ? (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

export function TextArea({ className, ...rest }: ComponentProps<'textarea'>) {
  return <textarea {...rest} className={cn('input-base min-h-[76px] resize-y', className)} />;
}

export function Select({ className, children, ...rest }: ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select
        {...rest}
        className={cn(
          'input-base appearance-none pr-9',
          className,
        )}
      >
        {children}
      </select>
      <svg
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden
      >
        <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition',
        checked ? 'bg-positive' : 'bg-line-strong',
      )}
    >
      <span
        className={cn(
          'inline-block size-5 rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-[22px]' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}

/* ---------------------------------- Badge ---------------------------------- */

type BadgeTone = 'neutral' | 'brand' | 'positive' | 'negative' | 'warning';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-canvas text-ink-soft border-line',
  brand: 'bg-brand-soft text-brand-dark border-brand/15',
  positive: 'bg-positive-soft text-positive border-positive/15',
  negative: 'bg-negative-soft text-negative border-negative/15',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* -------------------------------- Segmented -------------------------------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  className,
}: {
  options: { id: T; label: ReactNode }[];
  value: T;
  onChange: (next: T) => void;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-1 rounded-xl border border-line bg-white p-1',
        className,
      )}
      role="tablist"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            'rounded-lg font-medium transition',
            size === 'sm' ? 'h-7 px-2.5 text-[12px]' : 'h-9 px-3 text-[13px]',
            value === option.id
              ? 'bg-ink text-white shadow-sm'
              : 'text-muted hover:bg-canvas hover:text-ink',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------- Modal ---------------------------------- */

const MODAL_SIZES = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof MODAL_SIZES;
  dismissible?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible) onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose, dismissible]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div
        className="animate-fade-in absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
        onClick={() => dismissible && onClose()}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'animate-fade-up relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-surface shadow-2xl sm:rounded-2xl',
          MODAL_SIZES[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-[-0.01em] text-ink">{title}</h2>
            {description ? (
              <p className="mt-1 text-[13px] leading-snug text-muted">{description}</p>
            ) : null}
          </div>
          {dismissible ? (
            <IconButton label="Cerrar" onClick={onClose} className="-mr-1 -mt-1">
              <X className="size-4" />
            </IconButton>
          ) : null}
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex flex-col-reverse gap-2 border-t border-line bg-canvas/50 px-5 py-4 sm:flex-row sm:justify-end">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------------------------- Toast ---------------------------------- */

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  message: string;
  detail?: string;
  tone: ToastTone;
}

const ToastContext = createContext<{
  push: (message: string, tone?: ToastTone, detail?: string) => void;
}>({ push: () => {} });

let toastCounter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback((message: string, tone: ToastTone = 'success', detail?: string) => {
    toastCounter += 1;
    const id = toastCounter;
    setItems((current) => [...current, { id, message, detail, tone }]);
    window.setTimeout(() => {
      setItems((current) => current.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-8">
          {items.map((item) => (
            <div
              key={item.id}
              className="animate-toast pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-line bg-white px-4 py-3 shadow-lg"
            >
              <span
                className={cn(
                  'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full',
                  item.tone === 'success' && 'bg-positive-soft text-positive',
                  item.tone === 'error' && 'bg-negative-soft text-negative',
                  item.tone === 'info' && 'bg-brand-soft text-brand',
                )}
              >
                {item.tone === 'success' ? (
                  <CheckCircle2 className="size-4" />
                ) : item.tone === 'error' ? (
                  <AlertTriangle className="size-4" />
                ) : (
                  <Info className="size-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold leading-snug text-ink">{item.message}</p>
                {item.detail ? <p className="mt-0.5 text-[12px] text-muted">{item.detail}</p> : null}
              </div>
              <button
                type="button"
                onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
                className="text-muted transition hover:text-ink"
                aria-label="Cerrar aviso"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/* -------------------------------- Stat card -------------------------------- */

export function StatCard({
  label,
  value,
  delta,
  deltaLabel,
  icon,
  hint,
  tone = 'default',
  emphasis,
}: {
  label: ReactNode;
  value: ReactNode;
  delta?: number | null;
  deltaLabel?: ReactNode;
  icon?: ReactNode;
  hint?: ReactNode;
  tone?: 'default' | 'brand' | 'positive' | 'negative';
  emphasis?: boolean;
}) {
  const deltaTone =
    delta === undefined || delta === null ? null : delta > 0 ? 'positive' : delta < 0 ? 'negative' : 'neutral';

  return (
    <div
      className={cn(
        'card flex flex-col justify-between gap-4 p-4 sm:p-5',
        emphasis && 'border-ink/10 bg-ink text-white',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p
          className={cn(
            'text-[11px] font-semibold uppercase tracking-[0.08em]',
            emphasis ? 'text-white/55' : 'text-muted',
          )}
        >
          {label}
        </p>
        {icon ? (
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg',
              emphasis
                ? 'bg-white/10 text-white'
                : tone === 'brand'
                  ? 'bg-brand-soft text-brand'
                  : tone === 'positive'
                    ? 'bg-positive-soft text-positive'
                    : tone === 'negative'
                      ? 'bg-negative-soft text-negative'
                      : 'bg-canvas text-ink-soft',
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div>
        <p
          className={cn(
            'num text-[26px] font-semibold leading-none tracking-[-0.02em] sm:text-[28px]',
            emphasis ? 'text-white' : 'text-ink',
          )}
        >
          {value}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          {delta !== undefined && delta !== null && deltaTone ? (
            <span
              className={cn(
                'num inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold',
                deltaTone === 'positive' && 'bg-positive-soft text-positive',
                deltaTone === 'negative' && 'bg-negative-soft text-negative',
                deltaTone === 'neutral' && 'bg-canvas text-muted',
                emphasis && 'bg-white/10',
                emphasis && deltaTone === 'positive' && 'text-emerald-300',
                emphasis && deltaTone === 'negative' && 'text-rose-300',
              )}
            >
              {delta > 0 ? '+' : ''}
              {delta.toFixed(1)}%
            </span>
          ) : null}
          {deltaLabel ? (
            <span className={cn('text-[11px]', emphasis ? 'text-white/45' : 'text-muted')}>
              {deltaLabel}
            </span>
          ) : null}
          {hint ? (
            <span className={cn('text-[11px]', emphasis ? 'text-white/45' : 'text-muted')}>
              {hint}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------- Empty state ------------------------------- */

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {icon ? (
        <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-canvas text-muted">
          {icon}
        </span>
      ) : null}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function LoadingBlock({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted">
      <Loader2 className="size-5 animate-spin" />
      <p className="text-[13px]">{label}</p>
    </div>
  );
}

/* ------------------------------ Confirm dialog ----------------------------- */

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmar',
  danger,
  loading,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  children?: ReactNode;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}

export function useAutoFocus<T extends HTMLElement>() {
  const id = useId();
  return { id } as { id: string; ref?: T };
}
