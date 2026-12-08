/**
 * Storage behind small interfaces. The demo uses memory; a real deployment swaps in
 * Redis (sessions, dedupe, rate limits) and Postgres (consent records, entries) by
 * implementing the same methods. Nothing else in the server changes.
 */
export interface KeyValueStore<T> {
    get(key: string): Promise<T | undefined>;
    set(key: string, value: T, ttlMs?: number): Promise<void>;
    delete(key: string): Promise<void>;
}

export class MemoryStore<T> implements KeyValueStore<T> {
    private readonly map = new Map<string, { value: T; expiresAt: number }>();

    constructor(
        private readonly maxEntries = 10_000,
        private readonly now: () => number = Date.now,
    ) {}

    async get(key: string): Promise<T | undefined> {
        const hit = this.map.get(key);
        if (!hit) return undefined;
        if (hit.expiresAt <= this.now()) {
            this.map.delete(key);
            return undefined;
        }
        return hit.value;
    }

    async set(key: string, value: T, ttlMs = Number.POSITIVE_INFINITY): Promise<void> {
        this.map.delete(key);
        this.map.set(key, { value, expiresAt: this.now() + ttlMs });
        while (this.map.size > this.maxEntries) this.map.delete(this.map.keys().next().value as string);
    }

    async delete(key: string): Promise<void> {
        this.map.delete(key);
    }
}

/** Version of the consent wording. Bump it whenever the opt-in text changes. */
export const CONSENT_VERSION = '2026-12-08';

export interface ConsentRecord {
    status: 'prompted' | 'opted-in' | 'opted-out';
    /** Exact wording version the person saw when they opted in. */
    consentVersion?: string;
    optedInAt?: number;
    optedOutAt?: number;
    promptedAt?: number;
}

export interface RateWindow {
    count: number;
    resetAt: number;
}

/** Fixed-window limiter on top of any key-value store. */
export async function allow(store: KeyValueStore<RateWindow>, key: string, max: number, windowMs: number, now: number): Promise<boolean> {
    const w = await store.get(key);
    if (!w || w.resetAt <= now) {
        await store.set(key, { count: 1, resetAt: now + windowMs }, windowMs);
        return true;
    }
    if (w.count >= max) return false;
    await store.set(key, { count: w.count + 1, resetAt: w.resetAt }, w.resetAt - now);
    return true;
}
