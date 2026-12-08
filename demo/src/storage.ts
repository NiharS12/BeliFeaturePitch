import type { Entry } from '@textin/core';

const KEY = 'beli-textin-demo.v2';

/**
 * Only the ranked log is saved, on this device, in this browser. Photos are never saved.
 * Storage can be missing or full (private mode, embedded frames), so every call is guarded
 * and the demo keeps working in memory.
 */
export function loadLog(): Entry[] {
    try {
        const raw = window.localStorage.getItem(KEY);
        if (!raw) return [];
        const data = JSON.parse(raw) as { version?: number; log?: unknown };
        if (data.version !== 2 || !Array.isArray(data.log)) return [];
        return data.log.filter(isEntry);
    } catch {
        return [];
    }
}

export function saveLog(log: Entry[]): boolean {
    try {
        window.localStorage.setItem(KEY, JSON.stringify({ version: 2, log }));
        return true;
    } catch {
        return false;
    }
}

function isEntry(x: unknown): x is Entry {
    const e = x as Entry;
    return Boolean(e && typeof e.id === 'string' && e.place && typeof e.place.name === 'string' && typeof e.bucket === 'string');
}
