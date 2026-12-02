import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { searchAniList } from '../api/client';
import {
  SEASON_LABELS,
  STATUS_LABELS,
  type AniListMedia,
  type AnimeSeason,
  type AnimeStatus,
  type CreateEntryPayload,
} from '../types';

const ALL_STATUSES: AnimeStatus[] = [
  'WATCHING',
  'COMPLETED',
  'PLAN_TO_WATCH',
  'ON_HOLD',
  'DROPPED',
];

const ALL_SEASONS: AnimeSeason[] = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
const RATING_OPTIONS: number[] = Array.from({ length: 19 }, (_, i) => 1 + i * 0.5);

interface AddAnimeModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: CreateEntryPayload) => Promise<void>;
}

export function AddAnimeModal({ open, onClose, onCreate }: AddAnimeModalProps) {
  const [mode, setMode] = useState<'anilist' | 'manual'>('anilist');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchWarning, setSearchWarning] = useState<string | null>(null);
  const [results, setResults] = useState<AniListMedia[]>([]);
  const [selected, setSelected] = useState<AniListMedia | null>(null);

  // Form fields (date_added is never user-editable)
  const [title, setTitle] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [genresText, setGenresText] = useState('');
  const [totalEpisodes, setTotalEpisodes] = useState('');
  const [season, setSeason] = useState<AnimeSeason | ''>('');
  const [year, setYear] = useState('');
  const [status, setStatus] = useState<AnimeStatus>('WATCHING');
  const [episodesWatched, setEpisodesWatched] = useState('0');
  const [myRating, setMyRating] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode('anilist');
    setQuery('');
    setResults([]);
    setSelected(null);
    setSearchError(null);
    setSearchWarning(null);
    setTitle('');
    setCoverUrl('');
    setGenresText('');
    setTotalEpisodes('');
    setSeason('');
    setYear('');
    setStatus('WATCHING');
    setEpisodesWatched('0');
    setMyRating('');
    setNotes('');
    setSubmitError(null);
  }, [open]);

  // Debounced AniList search
  useEffect(() => {
    if (!open || mode !== 'anilist' || selected) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      setSearchWarning(null);
      try {
        const res = await searchAniList(trimmed);
        setResults(res.results);
        if (res.warning) setSearchWarning(res.warning);
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : 'AniList search failed.');
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [query, open, mode, selected]);

  if (!open) return null;

  const handleSelectMedia = (media: AniListMedia) => {
    setSelected(media);
    setTitle(media.title);
    setCoverUrl(media.coverUrl ?? '');
    setGenresText(media.genres.join(', '));
    setTotalEpisodes(media.episodes != null ? String(media.episodes) : '');
    setSeason(media.season ?? '');
    setYear(media.seasonYear != null ? String(media.seasonYear) : '');
    setEpisodesWatched('0');
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);

    try {
      const parsedTotal = totalEpisodes.trim() ? Number(totalEpisodes) : null;
      const parsedYear = year.trim() ? Number(year) : null;
      const parsedWatched = Number(episodesWatched) || 0;
      const genres = genresText
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean);

      const payload: CreateEntryPayload = {
        anilist_id: selected ? selected.id : null,
        title: title.trim(),
        native_title: selected?.nativeTitle ?? null,
        cover_url: coverUrl.trim() || null,
        genres,
        tags: selected?.tags ?? [],
        total_episodes: parsedTotal,
        season: season || null,
        year: parsedYear,
        community_score: selected?.averageScore ?? null,
        status,
        episodes_watched: parsedWatched,
        my_rating: myRating === '' ? null : Number(myRating),
        notes: notes.trim(),
      };

      await onCreate(payload);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not add entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const showForm = mode === 'manual' || selected !== null;

  return (
    <div
      className="overlay-backdrop centered"
      role="dialog"
      aria-modal="true"
      aria-label="Add anime or series"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="panel-header">
          <div>
            <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
              追加 · ADD TO COLLECTION
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: 'var(--text-lg)', fontWeight: 600 }}>
              Add Anime or Series
            </h2>
          </div>
          <button type="button" className="btn-icon-pill" onClick={onClose} aria-label="Close modal">
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="panel-body">
            {/* Mode Switch */}
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button
                type="button"
                className={`filter-pill ${mode === 'anilist' ? 'active' : ''}`}
                onClick={() => {
                  setMode('anilist');
                  setSelected(null);
                  setSubmitError(null);
                }}
              >
                Search AniList
              </button>
              <button
                type="button"
                className={`filter-pill ${mode === 'manual' ? 'active' : ''}`}
                onClick={() => {
                  setMode('manual');
                  setSelected(null);
                  setSubmitError(null);
                }}
              >
                Manual Entry
              </button>
            </div>

            {mode === 'anilist' && !selected && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <div className="field">
                  <label className="field-label" htmlFor="anilist-search-input">
                    Search AniList Catalog
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Search
                      size={15}
                      style={{
                        position: 'absolute',
                        left: '12px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--ink-muted)',
                      }}
                    />
                    <input
                      id="anilist-search-input"
                      type="text"
                      className="field-input"
                      style={{ paddingLeft: '36px' }}
                      placeholder="Type an anime title (e.g. Frieren, Cowboy Bebop)..."
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      autoFocus
                    />
                  </div>
                </div>

                {searchWarning && <div className="banner banner-warning">{searchWarning}</div>}
                {searchError && (
                  <div className="banner banner-error">
                    <span>{searchError}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setMode('manual')}
                    >
                      Add Manually
                    </button>
                  </div>
                )}

                {searching && (
                  <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                    Searching AniList...
                  </div>
                )}

                {!searching && results.length > 0 && (
                  <div className="search-results-list">
                    {results.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="search-result-item"
                        onClick={() => handleSelectMedia(item)}
                      >
                        {item.coverUrl ? (
                          <img src={item.coverUrl} alt={item.title} className="cover-thumb" />
                        ) : (
                          <div className="cover-thumb">IMG</div>
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 500, fontSize: 'var(--text-sm)' }}>
                            {item.title}
                          </div>
                          <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                            {[
                              item.season && item.seasonYear
                                ? `${SEASON_LABELS[item.season]} ${item.seasonYear}`
                                : item.seasonYear,
                              item.episodes ? `${item.episodes} ep` : 'Ongoing/TBA',
                              item.averageScore ? `${item.averageScore}%` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </div>
                        <span className="btn-icon-pill">Select</span>
                      </button>
                    ))}
                  </div>
                )}

                {!searching && query.trim().length >= 2 && results.length === 0 && !searchError && (
                  <div className="empty-state" style={{ padding: 'var(--space-6)' }}>
                    <p>No AniList matches for "{query.trim()}".</p>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setTitle(query.trim());
                        setMode('manual');
                      }}
                    >
                      Add "{query.trim()}" manually
                    </button>
                  </div>
                )}
              </div>
            )}

            {showForm && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {selected && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-3)',
                      padding: 'var(--space-3)',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {selected.coverUrl && (
                      <img src={selected.coverUrl} alt={selected.title} className="cover-thumb" />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{selected.title}</div>
                      <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                        {selected.genres.slice(0, 3).join(', ')}
                        {selected.episodes ? ` · ${selected.episodes} ep` : ''}
                        {selected.averageScore ? ` · ${selected.averageScore}% AniList` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-icon-pill"
                      onClick={() => setSelected(null)}
                    >
                      Change
                    </button>
                  </div>
                )}

                {submitError && <div className="banner banner-error">{submitError}</div>}

                {mode === 'manual' && (
                  <>
                    <div className="field">
                      <label className="field-label" htmlFor="add-title">
                        Title *
                      </label>
                      <input
                        id="add-title"
                        type="text"
                        required
                        className="field-input"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Severance, Cowboy Bebop"
                      />
                    </div>

                    <div className="form-grid-2">
                      <div className="field">
                        <label className="field-label" htmlFor="add-cover">
                          Cover Image URL
                        </label>
                        <input
                          id="add-cover"
                          type="url"
                          className="field-input"
                          value={coverUrl}
                          onChange={(e) => setCoverUrl(e.target.value)}
                          placeholder="https://..."
                        />
                      </div>
                      <div className="field">
                        <label className="field-label" htmlFor="add-genres">
                          Genres (comma-separated)
                        </label>
                        <input
                          id="add-genres"
                          type="text"
                          className="field-input"
                          value={genresText}
                          onChange={(e) => setGenresText(e.target.value)}
                          placeholder="Drama, Sci-Fi, Mystery"
                        />
                      </div>
                    </div>

                    <div className="form-grid-2">
                      <div className="field">
                        <label className="field-label" htmlFor="add-total-ep">
                          Total Episodes
                        </label>
                        <input
                          id="add-total-ep"
                          type="number"
                          min={1}
                          className="field-input mono"
                          value={totalEpisodes}
                          onChange={(e) => setTotalEpisodes(e.target.value)}
                          placeholder="Optional"
                        />
                      </div>
                      <div className="form-grid-2">
                        <div className="field">
                          <label className="field-label" htmlFor="add-season">
                            Season
                          </label>
                          <select
                            id="add-season"
                            className="field-select"
                            value={season}
                            onChange={(e) => setSeason(e.target.value as AnimeSeason | '')}
                          >
                            <option value="">None</option>
                            {ALL_SEASONS.map((s) => (
                              <option key={s} value={s}>
                                {SEASON_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="field">
                          <label className="field-label" htmlFor="add-year">
                            Year
                          </label>
                          <input
                            id="add-year"
                            type="number"
                            min={1917}
                            max={2100}
                            className="field-input mono"
                            value={year}
                            onChange={(e) => setYear(e.target.value)}
                            placeholder="2026"
                          />
                        </div>
                      </div>
                    </div>
                  </>
                )}

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="add-status">
                      Status
                    </label>
                    <select
                      id="add-status"
                      className="field-select"
                      value={status}
                      onChange={(e) => {
                        const next = e.target.value as AnimeStatus;
                        setStatus(next);
                        if (next === 'COMPLETED' && totalEpisodes) {
                          setEpisodesWatched(totalEpisodes);
                        }
                      }}
                    >
                      {ALL_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="add-rating">
                      My Rating (optional, 0.5 steps)
                    </label>
                    <select
                      id="add-rating"
                      className="field-select mono"
                      value={myRating}
                      onChange={(e) => setMyRating(e.target.value)}
                    >
                      <option value="">Not rated yet</option>
                      {RATING_OPTIONS.map((r) => (
                        <option key={r} value={String(r)}>
                          {r.toFixed(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="add-watched">
                    Episodes Watched {totalEpisodes ? `(of ${totalEpisodes})` : ''}
                  </label>
                  <input
                    id="add-watched"
                    type="number"
                    min={0}
                    max={totalEpisodes ? Number(totalEpisodes) : undefined}
                    className="field-input mono"
                    value={episodesWatched}
                    onChange={(e) => setEpisodesWatched(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="add-notes">
                    Notes
                  </label>
                  <textarea
                    id="add-notes"
                    className="field-textarea"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Personal notes..."
                  />
                </div>
              </div>
            )}
          </div>

          <div className="panel-footer">
            <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
              Date added is recorded automatically.
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              {showForm && (
                <button
                  type="submit"
                  className="btn btn-accent"
                  disabled={submitting || !title.trim()}
                >
                  {submitting ? 'Adding...' : 'Add to My List'}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
