import { cn } from './ui';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-brand text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]',
        className,
      )}
    >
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

export function BrandLockup({
  subtitle,
  tone = 'light',
  className,
}: {
  subtitle?: string;
  tone?: 'light' | 'dark';
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <BrandMark />
      <div className="min-w-0">
        <p
          className={cn(
            'text-[16px] font-bold leading-tight tracking-[-0.02em]',
            tone === 'dark' ? 'text-white' : 'text-ink',
          )}
        >
          Acerca
        </p>
        {subtitle ? (
          <p className={cn('truncate text-[11px] leading-tight', tone === 'dark' ? 'text-white/40' : 'text-muted')}>
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  );
}
