import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { cn, IconButton } from './ui';
import { RANGE_PRESETS, rangeCaption, resolvePreset } from '../lib/dates';
import type { DateRange, RangePreset } from '../lib/dates';

export function useDateRange(initial: RangePreset = 'today') {
  const [preset, setPresetState] = useState<RangePreset>(initial);
  const [custom, setCustomState] = useState<DateRange>(() => resolvePreset(initial));
  const range = preset === 'custom' ? custom : resolvePreset(preset);

  return {
    preset,
    range,
    setPreset: (next: RangePreset) => {
      setPresetState(next);
      if (next !== 'custom') setCustomState(resolvePreset(next));
    },
    setCustom: (next: DateRange) => {
      setCustomState(next);
      setPresetState('custom');
    },
  };
}

export function DateRangeFilter({
  preset,
  range,
  onPreset,
  onCustom,
  className,
}: {
  preset: RangePreset;
  range: DateRange;
  onPreset: (preset: RangePreset) => void;
  onCustom: (range: DateRange) => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(preset === 'custom');
  const showingCustom = preset === 'custom' || editing;

  return (
    <div className={cn('space-y-2.5', className)}>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:flex-wrap sm:overflow-visible">
        {RANGE_PRESETS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => {
              setEditing(false);
              onPreset(option.id);
            }}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition',
              preset === option.id
                ? 'border-ink bg-ink text-white'
                : 'border-line bg-white text-ink-soft hover:border-line-strong hover:bg-canvas',
            )}
          >
            {option.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setEditing((value) => !value)}
          className={cn(
            'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition',
            preset === 'custom'
              ? 'border-ink bg-ink text-white'
              : 'border-line bg-white text-ink-soft hover:border-line-strong hover:bg-canvas',
          )}
        >
          <CalendarDays className="size-3.5" />
          {preset === 'custom' ? rangeCaption(range) : 'Personalizado'}
        </button>
      </div>

      {showingCustom ? (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-white px-3 py-2.5">
          <label className="flex-1 min-w-[130px]">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted">Desde</span>
            <input
              type="date"
              value={range.from}
              max={range.to}
              onChange={(event) => onCustom({ from: event.target.value, to: range.to })}
              className="input-base h-9 px-2 py-0 text-[13px]"
            />
          </label>
          <label className="flex-1 min-w-[130px]">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted">Hasta</span>
            <input
              type="date"
              value={range.to}
              min={range.from}
              onChange={(event) => onCustom({ from: range.from, to: event.target.value })}
              className="input-base h-9 px-2 py-0 text-[13px]"
            />
          </label>
          <IconButton label="Cerrar selector" onClick={() => setEditing(false)} className="mb-0.5">
            <span className="text-lg leading-none">×</span>
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}
