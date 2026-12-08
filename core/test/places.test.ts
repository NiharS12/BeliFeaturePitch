import { describe, expect, it, vi } from 'vitest';
import { ChainResolver, NominatimResolver, pickPlaces, SampleResolver } from '../src/places';

describe('SampleResolver', () => {
    const r = new SampleResolver();
    it('matches names loosely (accents, apostrophes, ampersands)', async () => {
        expect((await r.search('lindustrie'))[0]?.name).toBe("L'industrie Pizzeria");
        expect((await r.search('Russ and Daughters'))[0]?.name).toBe('Russ & Daughters');
        expect((await r.search("katz's"))[0]?.name).toBe("Katz's Delicatessen");
    });
    it('does not guess on unrelated text', async () => {
        expect(await r.search('some random bistro')).toEqual([]);
    });
});

describe('pickPlaces', () => {
    it('prefers food places over streets with the same name', () => {
        const rows = [
            { osm_type: 'way', osm_id: 1, name: 'Lucali', type: 'residential', display_name: 'Lucali Street, Somewhere' },
            { osm_type: 'node', osm_id: 2, name: 'Lucali', type: 'restaurant', display_name: 'Lucali, Henry Street, Carroll Gardens, Brooklyn', address: { neighbourhood: 'Carroll Gardens', city: 'New York' } },
        ];
        const places = pickPlaces(rows, 'Lucali');
        expect(places).toHaveLength(1);
        expect(places[0]).toMatchObject({ id: 'osm:node:2', area: 'Carroll Gardens, New York' });
    });
});

describe('NominatimResolver', () => {
    it('caches, throttles and sends identification', async () => {
        const fetchImpl = vi.fn(async () => new Response(JSON.stringify([{ osm_type: 'node', osm_id: 9, name: 'X', type: 'cafe', display_name: 'X, Y' }])));
        const r = new NominatimResolver({ fetchImpl: fetchImpl as unknown as typeof fetch, minIntervalMs: 50, email: 'me@example.com', userAgent: 'test/1' });
        const t0 = Date.now();
        await Promise.all([r.search('X'), r.search('Y place')]);
        await r.search('X'); // cached
        expect(fetchImpl).toHaveBeenCalledTimes(2);
        expect(Date.now() - t0).toBeGreaterThanOrEqual(45);
        const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toContain('email=me%40example.com');
        expect((init.headers as Record<string, string>)['User-Agent']).toBe('test/1');
    });
});

describe('ChainResolver', () => {
    it('falls through to the next resolver and surfaces errors only when all fail', async () => {
        const empty = { search: async () => [] };
        const boom = { search: async () => { throw new Error('down'); } };
        await expect(new ChainResolver([empty, boom]).search('q')).rejects.toThrow('down');
        const hit = await new ChainResolver([new SampleResolver(), boom]).search('Lucali');
        expect(hit[0].name).toBe('Lucali');
    });
});
