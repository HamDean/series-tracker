import { useCallback, useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { createEntry, getCachedSeasons, getSeasons } from '../api/client';
import { SEASON_LABELS, STATUS_LABELS, type AnimeSeason, type SeasonalMediaItem } from '../types';

type SeasonTab = 'current' | 'next' | 'upcoming';

const TABS: Array<{ key: SeasonTab; label: string }> = [
  { key: 'current', label: 'This Season' },
  { key: 'next', label: 'Next Season' },
  { key: 'upcoming', label: 'Upcoming' },
];

interface SeasonsPageProps {
  onAddedToList: () => void;
  onNotify: (msg: string) => void;
}

export function SeasonsPage({ onAddedToList, onNotify }: SeasonsPageProps) {
  const [tab, setTab] = useState<SeasonTab>('current');
  const initialCached = getCachedSeasons({ tab: 'current' });
  const [label, setLabel] = useState(initialCached?.label ?? 'Seasonal Releases');
  const [items, setItems] = useState<SeasonalMediaItem[]>(initialCached?.items ?? []);
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(initialCached?.warning ?? null);
  const [addingIds, setAddingIds] = useState<Set<number>>(new Set());

  const loadSeasons = useCallback(async (forceRefresh = false) => {
    const cached = !forceRefresh ? getCachedSeasons({ tab }) : null;
    if (cached) {
      setLabel(cached.label);
      setItems(cached.items);
      setWarning(cached.warning ?? null);
      setLoading(false);
    } else {
      setLoading(true);
    }

    setError(null);
    try {
      const res = await getSeasons({ tab }, { forceRefresh });
      setLabel(res.label);
      setItems(res.items);
      setWarning(res.warning ?? null);
    } catch (err) {
      if (!cached) {
        setError(err instanceof Error ? err.message : 'Failed to load seasonal releases.');
        setItems([]);
      }
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadSeasons();
  }, [loadSeasons]);

  const handleQuickAdd = async (item: SeasonalMediaItem) => {
    setAddingIds((prev) => new Set(prev).add(item.id));
    try {
      const { entry } = await createEntry({
        anilist_id: item.id,
        title: item.title,
        native_title: item.nativeTitle,
        cover_url: item.coverUrl,
        genres: item.genres,
        tags: item.tags,
        total_episodes: item.episodes,
        season: item.season as AnimeSeason | null,
        year: item.seasonYear,
        community_score: item.averageScore,
        status: 'PLAN_TO_WATCH',
        episodes_watched: 0,
      });

      setItems((prev) =>
        prev.map((m) =>
          m.id === item.id
            ? { ...m, inList: true, entryId: entry.id, entryStatus: entry.status }
            : m
        )
      );
      onAddedToList();
      onNotify(`Added "${item.title}" to Plan to Watch.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add entry.');
    } finally {
      setAddingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  return (
    <main className="main-container wide">
      <section className="zen-header">
        <div className="stats-pill">
          <span className="stats-pill-dot" aria-hidden="true" />
          <span>今期 · {label.toUpperCase()}</span>
        </div>

        <h1 className="zen-title">Seasonal Releases</h1>
        <p className="zen-subtitle">
          Explore currently airing and upcoming anime seasons from AniList and save titles in one click.
        </p>

        <div className="pill-strip" role="tablist" aria-label="Season selector">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`filter-pill ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {warning && <div className="banner banner-warning">{warning}</div>}
      {error && (
        <div className="banner banner-error">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => loadSeasons(true)}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="media-grid" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="media-card" style={{ height: '190px', opacity: 0.6 }} />
          ))}
        </div>
      ) : items.length === 0 && !error ? (
        <div className="empty-state">
          <h3>No seasonal titles found</h3>
          <p>Try switching to another season tab or check back later.</p>
        </div>
      ) : (
        <div className="media-grid">
          {items.map((item) => {
            const isAdding = addingIds.has(item.id);
            return (
              <article key={item.id} className="media-card">
                <div className="media-card-top">
                  {item.coverUrl ? (
                    <img
                      src={item.coverUrl}
                      alt={item.title}
                      className="media-poster"
                      loading="lazy"
                    />
                  ) : (
                    <div className="media-poster">NO ART</div>
                  )}

                  <div className="media-card-info">
                    <h2 className="media-card-title">{item.title}</h2>
                    <div className="media-card-sub">
                      {[
                        item.season && item.seasonYear
                          ? `${SEASON_LABELS[item.season]} ${item.seasonYear}`
                          : item.seasonYear,
                        item.episodes ? `${item.episodes} ep` : 'TBA',
                        item.studios[0] ?? null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    {item.genres.length > 0 && (
                      <div className="genre-row">
                        {item.genres.slice(0, 3).map((g) => (
                          <span key={g} className="genre-tag">
                            {g}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="media-card-footer">
                  <span className="score-badge">
                    {item.averageScore != null ? `${item.averageScore}%` : 'NR'}
                  </span>

                  {item.inList ? (
                    <span className="in-list-badge">
                      <Check size={13} />
                      <span>
                        In List{item.entryStatus ? ` · ${STATUS_LABELS[item.entryStatus]}` : ''}
                      </span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isAdding}
                      onClick={() => handleQuickAdd(item)}
                    >
                      <Plus size={13} />
                      <span>{isAdding ? 'Adding...' : 'Plan to Watch'}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
