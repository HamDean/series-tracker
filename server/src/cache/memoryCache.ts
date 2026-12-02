export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Lightweight bounded in-memory TTL cache (L1) for warm serverless instances.
 */
export class MemoryCache<T = unknown> {
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(private readonly maxEntries = 200) {}

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      return null;
    }
    return entry.value;
  }

  getWithMeta(key: string): { value: T; expired: boolean } | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    return {
      value: entry.value,
      expired: Date.now() > entry.expiresAt,
    };
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}
