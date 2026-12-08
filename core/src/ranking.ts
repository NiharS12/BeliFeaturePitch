import type { Bucket, Entry } from './types';

export const BUCKETS: { value: Bucket; label: string }[] = [
    { value: 'loved', label: 'I liked it' },
    { value: 'okay', label: 'It was fine' },
    { value: 'not-for-me', label: "I didn't like it" },
];

/**
 * Score band per bucket. Illustrative only: Beli's real scoring is not public.
 * What matters for the demo is that a bucket's scores never overlap another bucket's,
 * so a "loved" place can never score below an "okay" one.
 */
export const BANDS: Record<Bucket, readonly [low: number, high: number]> = {
    loved: [6.8, 10],
    okay: [3.4, 6.7],
    'not-for-me': [0, 3.3],
};

export function bucketLabel(bucket: Bucket): string {
    return BUCKETS.find((b) => b.value === bucket)?.label ?? bucket;
}

function bucketOrder(bucket: Bucket): number {
    return BUCKETS.findIndex((b) => b.value === bucket);
}

export function peersOf(log: readonly Entry[], bucket: Bucket): Entry[] {
    return log.filter((e) => e.bucket === bucket);
}

/** Puts the log back in bucket order while keeping the ranked order inside each bucket. */
export function normalize(log: readonly Entry[]): Entry[] {
    return BUCKETS.flatMap((b) => peersOf(log, b.value));
}

/** Inserts an entry at a position inside its bucket (0 = best). Returns a new array. */
export function insertAt(log: readonly Entry[], entry: Entry, posInBucket: number): Entry[] {
    const ordered = normalize(log);
    const before = ordered.filter((e) => bucketOrder(e.bucket) < bucketOrder(entry.bucket)).length;
    const peers = peersOf(ordered, entry.bucket).length;
    const pos = Math.max(0, Math.min(posInBucket, peers));
    const next = [...ordered];
    next.splice(before + pos, 0, entry);
    return next;
}

/** Score for the entry at a given index of a normalized log, one decimal. */
export function scoreAt(log: readonly Entry[], index: number): number {
    const entry = log[index];
    if (!entry) return 0;
    const [low, high] = BANDS[entry.bucket];
    const peers = peersOf(log, entry.bucket);
    const i = peers.indexOf(entry);
    // Best in bucket gets the top of the band; the rest step down evenly but never reach the
    // floor, so a short list doesn't put its #2 "loved" place right next to the best "okay" one.
    const score = high - ((high - low) * i) / peers.length;
    return Math.round(score * 10) / 10;
}

export function formatScore(score: number): string {
    return score.toFixed(1);
}

/** Most comparisons binary insertion can need for a bucket of n entries. */
export function maxComparisons(n: number): number {
    return n <= 0 ? 0 : Math.ceil(Math.log2(n + 1));
}

/** Binary search window over the bucket's peers: compare against peers[mid]. */
export function firstWindow(peerCount: number): { lo: number; hi: number; mid: number } {
    return { lo: 0, hi: peerCount, mid: Math.floor(peerCount / 2) };
}

export function nextWindow(
    w: { lo: number; hi: number; mid: number },
    newIsBetter: boolean,
): { lo: number; hi: number; mid: number; done: boolean } {
    const lo = newIsBetter ? w.lo : w.mid + 1;
    const hi = newIsBetter ? w.mid : w.hi;
    return { lo, hi, mid: Math.floor((lo + hi) / 2), done: lo >= hi };
}
