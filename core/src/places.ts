import type { Place } from './types';

/**
 * Anything that can turn "what the user typed" into candidate places.
 * In production Beli would plug in its own place database here.
 */
export interface PlaceResolver {
    search(query: string): Promise<Place[]>;
}

export function normalizeName(s: string): string {
    return s
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/['’`]/g, '')
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

const STOPWORDS = new Set(['the', 'a', 'an', 'and', 'of', 'at', 'in', 'nyc', 'ny', 'restaurant']);

function tokens(s: string): string[] {
    return normalizeName(s)
        .split(' ')
        .filter((t) => t && !STOPWORDS.has(t));
}

/** A handful of well-known places so the demo works even when live search is down. */
export const SAMPLE_PLACES: Place[] = [
    { id: 'sample:katzs', name: "Katz's Delicatessen", area: 'Lower East Side, Manhattan', source: 'sample' },
    { id: 'sample:russ-daughters', name: 'Russ & Daughters', area: 'Lower East Side, Manhattan', source: 'sample' },
    { id: 'sample:joes-pizza', name: "Joe's Pizza", area: 'Greenwich Village, Manhattan', source: 'sample' },
    { id: 'sample:lindustrie', name: "L'industrie Pizzeria", area: 'Williamsburg, Brooklyn', source: 'sample' },
    { id: 'sample:lucali', name: 'Lucali', area: 'Carroll Gardens, Brooklyn', source: 'sample' },
    { id: 'sample:via-carota', name: 'Via Carota', area: 'West Village, Manhattan', source: 'sample' },
    { id: 'sample:le-bernardin', name: 'Le Bernardin', area: 'Midtown, Manhattan', source: 'sample' },
    { id: 'sample:peter-luger', name: 'Peter Luger Steak House', area: 'Williamsburg, Brooklyn', source: 'sample' },
    { id: 'sample:thai-diner', name: 'Thai Diner', area: 'Nolita, Manhattan', source: 'sample' },
    { id: 'sample:los-tacos', name: 'Los Tacos No. 1', area: 'Chelsea Market, Manhattan', source: 'sample' },
    { id: 'sample:superiority', name: 'Superiority Burger', area: 'East Village, Manhattan', source: 'sample' },
    { id: 'sample:rintaro', name: 'Rintaro', area: 'Mission District, San Francisco', source: 'sample' },
    { id: 'sample:tartine', name: 'Tartine Bakery', area: 'Mission District, San Francisco', source: 'sample' },
];

/** Offline matcher over a fixed list. Exact-ish name matches only, so it never guesses wildly. */
export class SampleResolver implements PlaceResolver {
    constructor(private readonly places: Place[] = SAMPLE_PLACES) {}

    async search(query: string): Promise<Place[]> {
        const q = normalizeName(query);
        const qTokens = tokens(query);
        if (!q) return [];
        const scored = this.places
            .map((p) => {
                const name = normalizeName(p.name);
                const nameTokens = tokens(p.name);
                let score = 0;
                if (q === name) score = 3;
                else if (q.includes(name) || name.includes(q)) score = 2;
                else if (qTokens.length > 0 && qTokens.every((t) => nameTokens.includes(t))) score = 1;
                return { p, score };
            })
            .filter((x) => x.score > 0)
            .sort((a, b) => b.score - a.score);
        return scored.slice(0, 3).map((x) => x.p);
    }
}

const FOOD_TYPES = new Set(['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'food_court', 'ice_cream', 'bakery', 'deli']);

export interface NominatimOptions {
    fetchImpl?: typeof fetch;
    endpoint?: string;
    /** Contact email, sent as Nominatim's `email` parameter so heavy use can be traced to you. */
    email?: string;
    /** Server only: browsers do not let pages set User-Agent (they send Referer instead). */
    userAgent?: string;
    /** Nominatim's public usage policy allows at most one request per second. */
    minIntervalMs?: number;
    timeoutMs?: number;
    cacheSize?: number;
}

/**
 * OpenStreetMap search, made polite: one request at a time, at most one per second,
 * cached, at most two query variants per message, and food places ranked first.
 */
export class NominatimResolver implements PlaceResolver {
    private readonly fetchImpl: typeof fetch;
    private readonly endpoint: string;
    private readonly minIntervalMs: number;
    private readonly timeoutMs: number;
    private readonly cacheSize: number;
    private readonly cache = new Map<string, Place[]>();
    private queue: Promise<unknown> = Promise.resolve();
    private lastRequestAt = 0;

    constructor(private readonly opts: NominatimOptions = {}) {
        this.fetchImpl = opts.fetchImpl ?? ((...args) => fetch(...args));
        this.endpoint = opts.endpoint ?? 'https://nominatim.openstreetmap.org/search';
        this.minIntervalMs = opts.minIntervalMs ?? 1100;
        this.timeoutMs = opts.timeoutMs ?? 8000;
        this.cacheSize = opts.cacheSize ?? 200;
    }

    async search(query: string): Promise<Place[]> {
        const variants = [...new Set([query.trim(), query.split(',')[0].trim()])].filter(Boolean).slice(0, 2);
        for (const v of variants) {
            const places = await this.lookup(v);
            if (places.length > 0) return places;
        }
        return [];
    }

    private async lookup(q: string): Promise<Place[]> {
        const key = normalizeName(q);
        const hit = this.cache.get(key);
        if (hit) return hit;
        const run = this.queue.then(() => this.request(q));
        this.queue = run.catch(() => undefined);
        const places = await run;
        this.cache.set(key, places);
        if (this.cache.size > this.cacheSize) this.cache.delete(this.cache.keys().next().value as string);
        return places;
    }

    private async request(q: string): Promise<Place[]> {
        const wait = this.lastRequestAt + this.minIntervalMs - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        this.lastRequestAt = Date.now();

        const params = new URLSearchParams({ format: 'jsonv2', limit: '8', addressdetails: '1', q });
        if (this.opts.email) params.set('email', this.opts.email);
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (this.opts.userAgent) headers['User-Agent'] = this.opts.userAgent;

        const res = await this.fetchImpl(this.endpoint + '?' + params.toString(), {
            headers,
            signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (!res.ok) throw new Error('Place search failed with status ' + res.status);
        const rows = (await res.json()) as NominatimRow[];
        return pickPlaces(rows, q);
    }
}

interface NominatimRow {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    display_name?: string;
    category?: string;
    type?: string;
    address?: Record<string, string>;
}

export function pickPlaces(rows: NominatimRow[], q: string): Place[] {
    const toPlace = (r: NominatimRow): Place => {
        const parts = String(r.display_name ?? '').split(',').map((p) => p.trim()).filter(Boolean);
        const a = r.address ?? {};
        const area = [a.neighbourhood ?? a.suburb ?? a.quarter, a.city ?? a.town ?? a.village ?? a.borough]
            .filter(Boolean)
            .join(', ');
        return {
            id: 'osm:' + (r.osm_type ?? 'x') + ':' + (r.osm_id ?? normalizeName(r.name ?? q)),
            name: r.name || parts[0] || q,
            area: area || parts.slice(1, 3).join(', '),
            source: 'osm',
        };
    };
    const food = rows.filter((r) => FOOD_TYPES.has(String(r.type)));
    const chosen = (food.length > 0 ? food : rows).map(toPlace);
    const seen = new Set<string>();
    return chosen.filter((p) => !seen.has(p.id) && seen.add(p.id)).slice(0, 3);
}

/** Tries resolvers in order and returns the first non-empty answer. */
export class ChainResolver implements PlaceResolver {
    constructor(private readonly resolvers: PlaceResolver[]) {}

    async search(query: string): Promise<Place[]> {
        let lastError: unknown = null;
        for (const r of this.resolvers) {
            try {
                const places = await r.search(query);
                if (places.length > 0) return places;
            } catch (err) {
                lastError = err;
            }
        }
        if (lastError) throw lastError;
        return [];
    }
}
