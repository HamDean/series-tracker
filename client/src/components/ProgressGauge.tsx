import type { AnimeStatus } from '../types';

interface ProgressGaugeProps {
  watched: number;
  total: number | null;
  status: AnimeStatus;
  wide?: boolean;
}

export function ProgressGauge({ watched, total, status, wide = false }: ProgressGaugeProps) {
  let pct = 0;
  if (total && total > 0) {
    pct = Math.min(100, Math.round((watched / total) * 100));
  } else if (status === 'COMPLETED') {
    pct = 100;
  } else if (watched > 0) {
    pct = 45;
  }

  return (
    <div
      className={`gauge-track ${wide ? 'wide' : ''}`}
      role="progressbar"
      aria-valuenow={watched}
      aria-valuemin={0}
      aria-valuemax={total ?? undefined}
      title={`${watched} / ${total ?? '?'} episodes`}
    >
      <div
        className={`gauge-fill ${status === 'WATCHING' ? 'watching' : ''}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
