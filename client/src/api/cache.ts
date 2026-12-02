const STORAGE_PREFIX = 'kiroku_cache:';

interface StoredRecord<T> {
  data: T;
  savedAt: number;
  ttlMs: number;
}

const memoryStore = new Map<string, StoredRecord<unknown>>();

export function getCached<T>(key: string): { data: T; isFresh: boolean } | null {
  let record = memoryStore.get(key) as StoredRecord<T> | undefined;

  if (!record && typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const raw = window.sessionStorage.getItem(STORAGE_PREFIX + key);
      if (raw) {
        record = JSON.parse(raw) as StoredRecord<T>;
        memoryStore.set(key, record);
      }
    } catch {
      // Ignore storage read errors
    }
  }

  if (!record) return null;

  const isFresh = Date.now() - record.savedAt < record.ttlMs;
  return { data: record.data, isFresh };
}

export function setCached<T>(key: string, data: T, ttlMs: number): void {
  const record: StoredRecord<T> = {
    data,
    savedAt: Date.now(),
    ttlMs,
  };
  memoryStore.set(key, record);

  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(record));
    } catch {
      // Ignore quota exceeded / private browsing errors
    }
  }
}

export function invalidateCacheByPrefix(prefixes: string[]): void {
  for (const key of Array.from(memoryStore.keys())) {
    if (prefixes.some((p) => key.startsWith(p))) {
      memoryStore.delete(key);
    }
  }

  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const storageKey = window.sessionStorage.key(i);
        if (!storageKey || !storageKey.startsWith(STORAGE_PREFIX)) continue;
        const logicalKey = storageKey.slice(STORAGE_PREFIX.length);
        if (prefixes.some((p) => logicalKey.startsWith(p))) {
          toRemove.push(storageKey);
        }
      }
      for (const k of toRemove) {
        window.sessionStorage.removeItem(k);
      }
    } catch {
      // Ignore storage errors
    }
  }
}
