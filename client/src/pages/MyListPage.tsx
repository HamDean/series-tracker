import { useCallback, useEffect, useMemo, useState } from 'react';
import { deleteEntry, getCachedEntries, listEntries, updateEntry } from '../api/client';
import { EntryDetailDrawer } from '../components/EntryDetailDrawer';
import { ProgressGauge } from '../components/ProgressGauge';
import { StatusPill } from '../components/StatusPill';
import {
  SEASON_LABELS,
  STATUS_LABELS,
  type AnimeEntry,
  type AnimeStatus,
  type UpdateEntryPayload,
} from '../types';

const STATUS_TABS: Array<{ key: AnimeStatus | 'ALL'; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'WATCHING', label: 'Watching' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'PLAN_TO_WATCH', label: 'Plan to Watch' },
  { key: 'ON_HOLD', label: 'On Hold' },
  { key: 'DROPPED', label: 'Dropped' },
];

interface MyListPageProps {
  refreshSignal: number;
  onOpenAdd: () => void;
  onNotify: (msg: string) => void;
}

export function MyListPage({ refreshSignal, onOpenAdd, onNotify }: MyListPageProps) {
  const initialEntries = getCachedEntries({ sort: 'date_added', order: 'desc' });
  const [entries, setEntries] = useState<AnimeEntry[]>(initialEntries?.entries ?? []);
  const [allEntriesCount, setAllEntriesCount] = useState<Record<string, number>>({});
  const [stats, setStats] = useState({ total: 0, watching: 0, avgScore: '—' });
  const [availableGenres, setAvailableGenres] = useState<string[]>(initialEntries?.filters.genres ?? []);
  const [availableYears, setAvailableYears] = useState<number[]>(initialEntries?.filters.years ?? []);

  const [statusFilter, setStatusFilter] = useState<AnimeStatus | 'ALL'>('ALL');
  const [genreFilter, setGenreFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [sortBy, setSortBy] = useState<'date_added' | 'my_rating' | 'title'>('date_added');

  const [loading, setLoading] = useState(!initialEntries);
  const [error, setError] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<AnimeEntry | null>(null);

  const loadSummary = useCallback(async (forceRefresh = false) => {
    try {
      const res = await listEntries({}, { forceRefresh });
      const counts: Record<string, number> = { ALL: res.entries.length };
      let ratedSum = 0;
      let ratedCount = 0;
      for (const e of res.entries) {
        counts[e.status] = (counts[e.status] ?? 0) + 1;
        if (e.my_rating != null) {
          ratedSum += e.my_rating;
          ratedCount++;
        }
      }
      setAllEntriesCount(counts);
      setStats({
        total: res.entries.length,
        watching: counts.WATCHING ?? 0,
        avgScore: ratedCount > 0 ? (ratedSum / ratedCount).toFixed(1) : '—',
      });
      setAvailableGenres(res.filters.genres);
      setAvailableYears(res.filters.years);
    } catch {
      // Main fetch handles error display
    }
  }, []);

  const loadFiltered = useCallback(async (forceRefresh = false) => {
    const queryParams = {
      status: statusFilter,
      genre: genreFilter || undefined,
      year: yearFilter || undefined,
      search: searchFilter.trim() || undefined,
      sort: sortBy,
      order: (sortBy === 'title' ? 'asc' : 'desc') as 'asc' | 'desc',
    };

    const cached = !forceRefresh ? getCachedEntries(queryParams) : null;
    if (cached) {
      setEntries(cached.entries);
      setLoading(false);
    } else {
      setLoading(true);
    }

    setError(null);
    try {
      const res = await listEntries(queryParams, { forceRefresh });
      setEntries(res.entries);
    } catch (err) {
      if (!cached) {
        setError(err instanceof Error ? err.message : 'Failed to load your list.');
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, genreFilter, yearFilter, searchFilter, sortBy]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary, refreshSignal]);

  useEffect(() => {
    loadFiltered();
  }, [loadFiltered, refreshSignal]);

  const handleQuickIncrement = async (e: React.MouseEvent, entry: AnimeEntry) => {
    e.stopPropagation();
    const nextWatched = entry.episodes_watched + 1;
    if (entry.total_episodes != null && nextWatched > entry.total_episodes) return;

    const nextStatus: AnimeStatus =
      entry.total_episodes != null && nextWatched >= entry.total_episodes
        ? 'COMPLETED'
        : entry.status === 'PLAN_TO_WATCH'
          ? 'WATCHING'
          : entry.status;

    try {
      const { entry: updated } = await updateEntry(entry.id, {
        episodes_watched: nextWatched,
        status: nextStatus,
      });
      setEntries((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      loadSummary();
      onNotify(
        nextStatus === 'COMPLETED' && entry.status !== 'COMPLETED'
          ? `Completed "${entry.title}"!`
          : `${entry.title} · Episode ${nextWatched}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update progress.');
    }
  };

  const handleSaveEntry = async (id: number, payload: UpdateEntryPayload) => {
    await updateEntry(id, payload);
    await Promise.all([loadFiltered(), loadSummary()]);
    onNotify('Entry updated.');
  };

  const handleDeleteEntry = async (id: number) => {
    await deleteEntry(id);
    await Promise.all([loadFiltered(), loadSummary()]);
    onNotify('Entry removed from your list.');
  };

  const hasActiveFilters = useMemo(
    () => statusFilter !== 'ALL' || Boolean(genreFilter || yearFilter || searchFilter.trim()),
    [statusFilter, genreFilter, yearFilter, searchFilter]
  );

  return (
    <main className="main-container">
      {/* Sculptural Zen Header (Polar.sh x Warm Japanese) */}
      <section className="zen-header">
        <div className="stats-pill">
          <span className="stats-pill-dot" aria-hidden="true" />
          <span>
            {stats.total} TITLES · {stats.watching} WATCHING · {stats.avgScore} AVG SCORE
          </span>
        </div>

        <h1 className="zen-title">Anime &amp; Series Index</h1>
        <p className="zen-subtitle">
          A quiet personal log of what you’re watching, what resonated, and what’s next.
        </p>

        <div className="pill-strip" role="tablist" aria-label="Filter by status">
          {STATUS_TABS.map((tab) => {
            const count = allEntriesCount[tab.key] ?? 0;
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                className={`filter-pill ${active ? 'active' : ''}`}
                onClick={() => setStatusFilter(tab.key)}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Utility Bar */}
      <div className="utility-bar">
        <div className="utility-group">
          <input
            type="search"
            className="input-minimal input-search"
            placeholder="Filter titles..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            aria-label="Filter titles in your list"
          />

          <select
            className="select-minimal"
            value={genreFilter}
            onChange={(e) => setGenreFilter(e.target.value)}
            aria-label="Filter by genre"
          >
            <option value="">All Genres</option>
            {availableGenres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            className="select-minimal"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filter by year"
          >
            <option value="">All Years</option>
            {availableYears.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div className="utility-group">
          <select
            className="select-minimal"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date_added' | 'my_rating' | 'title')}
            aria-label="Sort entries"
          >
            <option value="date_added">Sort: Date Added</option>
            <option value="my_rating">Sort: My Rating</option>
            <option value="title">Sort: Title (A–Z)</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="banner banner-error">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => loadFiltered(true)}>
            Retry
          </button>
        </div>
      )}

      {/* Ruled Zen Index List */}
      {loading ? (
        <div className="zen-list" aria-busy="true">
          <div className="skeleton-row" />
          <div className="skeleton-row" />
          <div className="skeleton-row" />
          <div className="skeleton-row" />
        </div>
      ) : entries.length === 0 ? (
        <div className="empty-state">
          <h3>{hasActiveFilters ? 'No matching titles' : 'Your archive is empty'}</h3>
          <p>
            {hasActiveFilters
              ? 'Try clearing one of your filters or search terms.'
              : 'Start logging anime from AniList or add any series manually.'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setStatusFilter('ALL');
                setGenreFilter('');
                setYearFilter('');
                setSearchFilter('');
              }}
            >
              Reset Filters
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onOpenAdd}>
              Add Your First Title
            </button>
          )}
        </div>
      ) : (
        <div className="zen-list">
          {entries.map((entry) => {
            const addedStr = new Date(entry.date_added).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
            });
            const canIncrement =
              entry.total_episodes == null || entry.episodes_watched < entry.total_episodes;

            return (
              <div
                key={entry.id}
                className="zen-row"
                onClick={() => setSelectedEntry(entry)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedEntry(entry);
                  }
                }}
              >
                <div className="zen-row-left">
                  {entry.cover_url ? (
                    <img src={entry.cover_url} alt={entry.title} className="cover-thumb" loading="lazy" />
                  ) : (
                    <div className="cover-thumb">NO ART</div>
                  )}
                  <div className="zen-row-title-block">
                    <div className="zen-row-title">{entry.title}</div>
                    <div className="zen-row-meta">
                      {entry.season && entry.year && (
                        <span>
                          {SEASON_LABELS[entry.season]} {entry.year}
                        </span>
                      )}
                      {!entry.season && entry.year && <span>{entry.year}</span>}
                      {entry.genres.length > 0 && (
                        <span>· {entry.genres.slice(0, 3).join(', ')}</span>
                      )}
                      <span className="mono">· Added {addedStr}</span>
                    </div>
                  </div>
                </div>

                <div className="zen-row-right">
                  <div className="progress-cell">
                    <ProgressGauge
                      watched={entry.episodes_watched}
                      total={entry.total_episodes}
                      status={entry.status}
                    />
                    <span className="progress-label">
                      {entry.episodes_watched}/{entry.total_episodes ?? '?'}
                    </span>
                    {canIncrement && entry.status !== 'DROPPED' && (
                      <button
                        type="button"
                        className="btn-icon-pill"
                        onClick={(e) => handleQuickIncrement(e, entry)}
                        title="Increment episodes watched"
                        aria-label={`Mark next episode watched for ${entry.title}`}
                      >
                        +1
                      </button>
                    )}
                  </div>

                  <StatusPill status={entry.status} />

                  <div
                    className={`rating-cell ${
                      entry.my_rating == null
                        ? 'empty'
                        : entry.my_rating >= 8.5
                          ? 'high'
                          : ''
                    }`}
                    title={
                      entry.my_rating != null
                        ? `Your rating: ${entry.my_rating.toFixed(1)} / 10`
                        : STATUS_LABELS[entry.status]
                    }
                  >
                    {entry.my_rating != null ? entry.my_rating.toFixed(1) : '—'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <EntryDetailDrawer
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
        onSave={handleSaveEntry}
        onDelete={handleDeleteEntry}
      />
    </main>
  );
}
