import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  SEASON_LABELS,
  STATUS_LABELS,
  type AnimeEntry,
  type AnimeStatus,
  type UpdateEntryPayload,
} from '../types';
import { ProgressGauge } from './ProgressGauge';

const ALL_STATUSES: AnimeStatus[] = [
  'WATCHING',
  'COMPLETED',
  'PLAN_TO_WATCH',
  'ON_HOLD',
  'DROPPED',
];

const RATING_OPTIONS: number[] = Array.from({ length: 19 }, (_, i) => 1 + i * 0.5);

interface EntryDetailDrawerProps {
  entry: AnimeEntry | null;
  onClose: () => void;
  onSave: (id: number, payload: UpdateEntryPayload) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export function EntryDetailDrawer({
  entry,
  onClose,
  onSave,
  onDelete,
}: EntryDetailDrawerProps) {
  const [status, setStatus] = useState<AnimeStatus>('PLAN_TO_WATCH');
  const [episodesWatched, setEpisodesWatched] = useState<number>(0);
  const [myRating, setMyRating] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (entry) {
      setStatus(entry.status);
      setEpisodesWatched(entry.episodes_watched);
      setMyRating(entry.my_rating != null ? String(entry.my_rating) : '');
      setNotes(entry.notes);
      setConfirmDelete(false);
      setError(null);
    }
  }, [entry]);

  useEffect(() => {
    if (!entry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entry, onClose]);

  if (!entry) return null;

  const maxEp = entry.total_episodes ?? 9999;

  const handleStatusChange = (next: AnimeStatus) => {
    setStatus(next);
    if (next === 'COMPLETED' && entry.total_episodes != null) {
      setEpisodesWatched(entry.total_episodes);
    }
  };

  const handleStep = (delta: number) => {
    const next = Math.max(0, Math.min(maxEp, episodesWatched + delta));
    setEpisodesWatched(next);
    if (entry.total_episodes != null && next === entry.total_episodes && status === 'WATCHING') {
      setStatus('COMPLETED');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(entry.id, {
        status,
        episodes_watched: episodesWatched,
        my_rating: myRating === '' ? null : Number(myRating),
        notes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    setError(null);
    try {
      await onDelete(entry.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete entry.');
      setSaving(false);
    }
  };

  const formattedAdded = new Date(entry.date_added).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div
      className="overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${entry.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="panel-header">
          <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
            ENTRY #{entry.id} {entry.anilist_id ? `· ANILIST ${entry.anilist_id}` : '· MANUAL'}
          </div>
          <button
            type="button"
            className="btn-icon-pill"
            onClick={onClose}
            aria-label="Close drawer"
          >
            <X size={14} />
          </button>
        </div>

        <div className="panel-body">
          <div style={{ display: 'flex', gap: 'var(--space-4)', alignItems: 'flex-start' }}>
            {entry.cover_url ? (
              <img src={entry.cover_url} alt={entry.title} className="media-poster" />
            ) : (
              <div className="media-poster">NO ART</div>
            )}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <h2 style={{ margin: 0, fontSize: 'var(--text-lg)', fontWeight: 600, lineHeight: 1.25 }}>
                {entry.title}
              </h2>
              {entry.native_title && (
                <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  {entry.native_title}
                </div>
              )}
              <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                {[
                  entry.season && entry.year ? `${SEASON_LABELS[entry.season]} ${entry.year}` : entry.year,
                  entry.community_score != null ? `AniList ${entry.community_score}%` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              {entry.genres.length > 0 && (
                <div className="genre-row" style={{ marginTop: '4px' }}>
                  {entry.genres.map((g) => (
                    <span key={g} className="genre-tag">
                      {g}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {error && <div className="banner banner-error">{error}</div>}

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="edit-status">
                Status
              </label>
              <select
                id="edit-status"
                className="field-select"
                value={status}
                onChange={(e) => handleStatusChange(e.target.value as AnimeStatus)}
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="edit-rating">
                My Rating (1–10)
              </label>
              <select
                id="edit-rating"
                className="field-select mono"
                value={myRating}
                onChange={(e) => setMyRating(e.target.value)}
              >
                <option value="">Not rated</option>
                {RATING_OPTIONS.map((r) => (
                  <option key={r} value={String(r)}>
                    {r.toFixed(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            style={{
              padding: 'var(--space-4)',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="field-label">Episodes Watched</span>
              <span className="mono" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                {episodesWatched} / {entry.total_episodes ?? '?'}
              </span>
            </div>
            <ProgressGauge
              watched={episodesWatched}
              total={entry.total_episodes}
              status={status}
              wide
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <input
                type="number"
                min={0}
                max={entry.total_episodes ?? undefined}
                value={episodesWatched}
                onChange={(e) => setEpisodesWatched(Math.max(0, Number(e.target.value) || 0))}
                className="field-input mono"
                style={{ width: '90px', padding: '6px 10px' }}
                aria-label="Episodes watched count"
              />
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="btn-icon-pill"
                  onClick={() => handleStep(-1)}
                  disabled={episodesWatched <= 0}
                >
                  -1
                </button>
                <button
                  type="button"
                  className="btn-icon-pill"
                  onClick={() => handleStep(1)}
                  disabled={entry.total_episodes != null && episodesWatched >= entry.total_episodes}
                >
                  +1 ep
                </button>
              </div>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="edit-notes">
              Personal Notes
            </label>
            <textarea
              id="edit-notes"
              className="field-textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Thoughts, favorite arcs, or why you want to watch this..."
            />
          </div>

          <div
            className="mono"
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--ink-muted)',
              display: 'flex',
              justifyContent: 'space-between',
              paddingTop: 'var(--space-2)',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <span>DATE ADDED</span>
            <span>{formattedAdded}</span>
          </div>
        </div>

        <div className="panel-footer">
          {!confirmDelete ? (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setConfirmDelete(true)}
              disabled={saving}
            >
              <Trash2 size={14} />
              <span>Delete</span>
            </button>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleDelete}
                disabled={saving}
              >
                Confirm Delete
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmDelete(false)}
                disabled={saving}
              >
                Cancel
              </button>
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
