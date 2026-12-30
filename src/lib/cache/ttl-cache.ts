export interface TtlCacheOptions {
  /** Fresh duration in ms where cached entries are returned immediately. */
  freshMs: number;
  /** Total duration in ms where stale entries may be served while refreshing in background. */
  staleMs: number;
  /** Hard upper bound on stored keys to keep Worker isolate memory bounded. */
  maxEntries: number;
}

interface CacheEntry<T> {
  value: T;
  freshUntil: number;
  staleUntil: number;
}

export interface TtlCache<T> {
  getOrLoad(key: string, loader: () => Promise<T>): Promise<T>;
  clear(): void;
  size(): number;
}

/**
 * Bounded, zero-dependency in-isolate TTL cache with single-flight deduplication.
 * Errors are never cached. Safe for public non-user-specific read data only.
 */
export function createTtlCache<T>(options: TtlCacheOptions): TtlCache<T> {
  const entries = new Map<string, CacheEntry<T>>();
  const inflight = new Map<string, Promise<T>>();

  function pruneIfNeeded() {
    while (entries.size > options.maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) break;
      entries.delete(oldestKey);
    }
  }

  function startLoad(key: string, loader: () => Promise<T>): Promise<T> {
    const existing = inflight.get(key);
    if (existing) return existing;

    const promise = loader()
      .then((value) => {
        const now = Date.now();
        entries.delete(key);
        entries.set(key, {
          value,
          freshUntil: now + options.freshMs,
          staleUntil: now + Math.max(options.freshMs, options.staleMs),
        });
        pruneIfNeeded();
        return value;
      })
      .finally(() => {
        inflight.delete(key);
      });

    inflight.set(key, promise);
    return promise;
  }

  return {
    async getOrLoad(key: string, loader: () => Promise<T>): Promise<T> {
      const now = Date.now();
      const cached = entries.get(key);
      if (cached) {
        if (now < cached.freshUntil) {
          return cached.value;
        }
        if (now < cached.staleUntil) {
          // Serve stale immediately; refresh in background without unhandled rejection.
          startLoad(key, loader).catch(() => undefined);
          return cached.value;
        }
        entries.delete(key);
      }
      return startLoad(key, loader);
    },
    clear() {
      entries.clear();
      inflight.clear();
    },
    size() {
      return entries.size;
    },
  };
}
