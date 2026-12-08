import { describe, expect, it } from 'vitest';
import { BANDS, firstWindow, insertAt, maxComparisons, nextWindow, normalize, scoreAt } from '../src/ranking';
import type { Bucket, Entry } from '../src/types';

let n = 0;
function entry(name: string, bucket: Bucket): Entry {
    n += 1;
    return { id: String(n), place: { id: name, name, area: '', source: 'sample' }, note: '', bucket, createdAt: n, hasPhoto: false };
}

describe('scores stay inside their bucket band', () => {
    it('never lets an okay place outscore a loved one', () => {
        let log: Entry[] = [];
        for (let i = 0; i < 6; i++) log = insertAt(log, entry('L' + i, 'loved'), i);
        for (let i = 0; i < 4; i++) log = insertAt(log, entry('O' + i, 'okay'), i);
        log = insertAt(log, entry('N0', 'not-for-me'), 0);

        const scores = log.map((_, i) => scoreAt(log, i));
        for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThanOrEqual(scores[i - 1]);
        log.forEach((e, i) => {
            const [low, high] = BANDS[e.bucket];
            expect(scores[i]).toBeGreaterThanOrEqual(low);
            expect(scores[i]).toBeLessThanOrEqual(high);
        });
        // The old demo spread 10..0 across the whole list, so the last loved place scored ~5.
        expect(scoreAt(log, 5)).toBeGreaterThanOrEqual(BANDS.loved[0]);
    });

    it('gives a lone entry the top of its band', () => {
        const log = [entry('A', 'okay')];
        expect(scoreAt(log, 0)).toBe(BANDS.okay[1]);
    });
});

describe('insertAt keeps buckets grouped', () => {
    it('inserts into the right bucket regardless of input order', () => {
        const log = [entry('N', 'not-for-me'), entry('L', 'loved')];
        const next = insertAt(log, entry('O', 'okay'), 0);
        expect(next.map((e) => e.bucket)).toEqual(['loved', 'okay', 'not-for-me']);
        expect(normalize(next)).toEqual(next);
    });

    it('clamps out-of-range positions', () => {
        const log = [entry('A', 'loved')];
        const next = insertAt(log, entry('B', 'loved'), 99);
        expect(next.map((e) => e.place.name)).toEqual(['A', 'B']);
    });
});

describe('binary insertion', () => {
    it('finds every position within the comparison budget', () => {
        for (let size = 1; size <= 20; size++) {
            for (let target = 0; target <= size; target++) {
                let w = { ...firstWindow(size), done: false };
                let asked = 0;
                while (!w.done) {
                    asked += 1;
                    // the new place is better than every peer at index >= target
                    w = nextWindow(w, w.mid >= target);
                }
                expect(w.lo).toBe(target);
                expect(asked).toBeLessThanOrEqual(maxComparisons(size));
            }
        }
    });
});
