import { useCallback, useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { createEntry, getCachedRecommendations, getRecommendations } from '../api/client';
import { SEASON_LABELS, type AnimeSeason, type RecommendationItem } from '../types';

const SCORE_PRESETS = [70, 75, 80, 85];

interface RecommendationsPageProps {
  onAddedToList: () => void;
  onNotify: (msg: string) => void;
}

export function RecommendationsPage({ onAddedToList, onNotify }: RecommendationsPageProps) {
  const [minScore, setMinScore] = useState(75);
  const initialCached = getCachedRecommendations(75);
  const [items, setItems] = useState<RecommendationItem[]>(initialCached?.items ?? []);
  const [topGenres, setTopGenres] = useState<string[]>(initialCached?.topGenres ?? []);
  const [basedOn, setBasedOn] = useState<string[]>(initialCached?.basedOn ?? []);
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(initialCached?.warning ?? null);
  const [addedIds, setAddedIds] = useState<Set<number>>(new Set());
  const [addingIds, setAddingIds] = useState<Set<number>>(new Set());

  const loadRecs = useCallback(async (forceRefresh = false) => {
    const cached = !forceRefresh ? getCachedRecommendations(minScore) : null;
    if (cached) {
      setItems(cached.items);
      setTopGenres(cached.topGenres);
      setBasedOn(cached.basedOn);
      setWarning(cached.warning ?? null);
      setLoading(false);
    } else {
      setLoading(true);
    }

    setError(null);
    try {
      const res = await getRecommendations(minScore, { forceRefresh });
      setItems(res.items);
      setTopGenres(res.topGenres);
      setBasedOn(res.basedOn);
      setWarning(res.warning ?? null);
    } catch (err) {
      if (!cached) {
        setError(err instanceof Error ? err.message : 'Failed to load recommendations.');
        setItems([]);
      }
    } finally {
      setLoading(false);
    }
  }, [minScore]);

  useEffect(() => {
    loadRecs();
  }, [loadRecs]);

  const handleQuickAdd = async (item: RecommendationItem) => {
    setAddingIds((prev) => new Set(prev).add(item.id));
    try {
      await createEntry({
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

      setAddedIds((prev) => new Set(prev).add(item.id));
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
          <span>おすすめ · WEIGHTED BY YOUR 8+ RATINGS</span>
        </div>

        <h1 className="zen-title">Recommended For You</h1>
        <p className="zen-subtitle">
          Curated from AniList community pairings and your genre affinity — excluding anything already in your list.
        </p>

        <div className="pill-strip" aria-label="Minimum community score filter">
          <span
            className="mono"
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--ink-muted)',
              alignSelf: 'center',
              marginRight: '4px',
            }}
          >
            MIN ANILIST SCORE:
          </span>
          {SCORE_PRESETS.map((score) => (
            <button
              key={score}
              type="button"
              className={`filter-pill ${minScore === score ? 'active-accent' : ''}`}
              onClick={() => setMinScore(score)}
            >
              {score}%+
            </button>
          ))}
        </div>

        {topGenres.length > 0 && (
          <div className="genre-row" style={{ justifyContent: 'center' }}>
            {topGenres.map((g) => (
              <span key={g} className="genre-tag">
                {g}
              </span>
            ))}
          </div>
        )}
      </section>

      {warning && <div className="banner banner-warning">{warning}</div>}
      {error && (
        <div className="banner banner-error">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => loadRecs(true)}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="media-grid" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="media-card" style={{ height: '210px', opacity: 0.6 }} />
          ))}
        </div>
      ) : items.length === 0 && !error ? (
        <div className="empty-state">
          <h3>No recommendations yet</h3>
          <p>
            {basedOn.length === 0
              ? 'Add and rate a few anime (8+) in My List to unlock personalized suggestions.'
              : `No unseen matches scored ${minScore}%+ right now. Try lowering the minimum score threshold.`}
          </p>
        </div>
      ) : (
        <div className="media-grid">
          {items.map((item) => {
            const isAdded = addedIds.has(item.id);
            const isAdding = addingIds.has(item.id);
            return (
              <article key={item.id} className="media-card">
                <div className="reason-banner">{item.reason}</div>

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
                        item.episodes ? `${item.episodes} ep` : null,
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
                    {item.averageScore != null ? `${item.averageScore}% AniList` : 'NR'}
                  </span>

                  {isAdded ? (
                    <span className="in-list-badge">
                      <Check size={13} />
                      <span>Added</span>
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
