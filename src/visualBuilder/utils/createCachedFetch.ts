/**
 * Creates a cached async fetch function with support for any number of arguments
 * @param fetchFn - The async function to cache
 * @param uidResolver - Function that generates a unique ID from the arguments passed to fetchFn
 * @returns A cached version of the fetch function with the same signature
 */
export interface CachedFetchOptions<TResult> {
    ttlMs?: number;
    shouldCache?: (result: TResult) => boolean;
}

export function createCachedFetch<TArgs extends any[], TResult>(
    fetchFn: (...args: TArgs) => Promise<TResult>,
    uidResolver: (...args: TArgs) => string = (...args) => JSON.stringify(args),
    options?: CachedFetchOptions<TResult>
): {
    (...args: TArgs): Promise<TResult>;
    clearCache: () => void;
} {
    const cache = new Map<string, { value: TResult; expiresAt: number | null }>();
    const pendingPromises = new Map<string, Promise<TResult>>();
    const ttlMs = options?.ttlMs;
    const shouldCache = options?.shouldCache;

    async function cachedFetch(...args: TArgs): Promise<TResult> {
        const uid = uidResolver(...args);

        const cached = cache.get(uid);
        if (cached) {
            if (cached.expiresAt === null || Date.now() < cached.expiresAt) {
                return cached.value;
            }
            cache.delete(uid);
        }

        if (pendingPromises.has(uid)) {
            return pendingPromises.get(uid)!;
        }

        const promise = fetchFn(...args)
            .then((data) => {
                if (pendingPromises.get(uid) !== promise) return data;
                if (!shouldCache || shouldCache(data)) {
                    cache.set(uid, {
                        value: data,
                        expiresAt: ttlMs !== undefined ? Date.now() + ttlMs : null,
                    });
                }
                pendingPromises.delete(uid);
                return data;
            })
            .catch((error) => {
                if (pendingPromises.get(uid) === promise) {
                    pendingPromises.delete(uid);
                }
                throw error;
            });

        pendingPromises.set(uid, promise);
        return promise;
    }

    cachedFetch.clearCache = () => {
        cache.clear();
        pendingPromises.clear();
    };

    return cachedFetch;
}
