import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCachedFetch } from "../createCachedFetch";

describe("createCachedFetch", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("refetches once the ttl has passed", async () => {
        const fetchFn = vi.fn(async (id: string) => id);
        const cached = createCachedFetch(fetchFn, (id) => id, { ttlMs: 5000 });

        await cached("a");
        await cached("a");
        expect(fetchFn).toHaveBeenCalledTimes(1);

        vi.advanceTimersByTime(5001);
        await cached("a");
        expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it("does not cache results rejected by shouldCache", async () => {
        const fetchFn = vi.fn(async () => ({ error: true }));
        const cached = createCachedFetch(fetchFn, () => "key", {
            shouldCache: (result) => !result.error,
        });

        await cached();
        await cached();

        expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it("ignores a response that was in flight when the cache was cleared", async () => {
        const resolvers: ((value: string) => void)[] = [];
        const fetchFn = vi.fn(
            () => new Promise<string>((resolve) => resolvers.push(resolve))
        );
        const cached = createCachedFetch(fetchFn, () => "key");

        const stale = cached();
        cached.clearCache();
        const fresh = cached();
        resolvers[1]("fresh");
        await fresh;
        resolvers[0]("stale");
        await stale;

        await expect(cached()).resolves.toBe("fresh");
        expect(fetchFn).toHaveBeenCalledTimes(2);
    });
});
