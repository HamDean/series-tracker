import { STATUS_LABELS, type AnimeStatus } from '../types';

export function StatusPill({ status }: { status: AnimeStatus }) {
  return <span className={`status-pill status-${status}`}>{STATUS_LABELS[status]}</span>;
}
