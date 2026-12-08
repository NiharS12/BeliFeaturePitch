import { bucketLabel, BUCKETS, firstWindow, formatScore, insertAt, maxComparisons, nextWindow, peersOf, scoreAt } from './ranking';
import type { Bucket, Channel, Draft, Entry, FlowEvent, FlowState, Stage, StepResult } from './types';

/**
 * The text-in conversation as a pure state machine. The web demo and the SMS webhook
 * both run this exact code, so they cannot drift apart. Side effects (looking up places)
 * are returned as an `effect` for the caller to perform; the result comes back as an event.
 */

export interface StepContext {
    now: number;
    newId: () => string;
}

export function initialState(now = Date.now()): FlowState {
    return { stage: { kind: 'idle' }, log: [], updatedAt: now };
}

const SEPARATORS = [' - ', ' — ', ' – ', ': ', ' | '];

/** Splits "Lucali, Brooklyn - the pie is worth the wait" into a place query and the user's take. */
export function parseVisit(text: string): { query: string; note: string } {
    const t = text.trim();
    for (const sep of SEPARATORS) {
        const i = t.indexOf(sep);
        if (i > 0) return { query: t.slice(0, i).trim(), note: t.slice(i + sep.length).trim() };
    }
    return { query: t, note: '' };
}

const YES = /^(y|yes|yep|yeah|ok|okay|confirm|keep|log it)[.!]*$/i;
const NO = /^(n|no|nope|discard|drop)[.!]*$/i;
const CANCEL = /^(cancel|start over|restart|nevermind|never mind)[.!]*$/i;

/** Maps free text to an event for the current stage. Used by SMS, and by the web demo when someone types instead of tapping. */
export function interpret(stage: Stage, text: string, photo: string | null = null): FlowEvent {
    const t = text.trim();
    if (CANCEL.test(t)) return { type: 'cancel' };
    switch (stage.kind) {
        case 'idle':
        case 'resolving':
            return { type: 'message', text: t, photo };
        case 'choosing': {
            if (/^(0|none)$/i.test(t)) return { type: 'noneOfThese' };
            const n = Number.parseInt(t, 10);
            if (/^\d+$/.test(t) && n >= 1 && n <= stage.places.length) return { type: 'choosePlace', index: n - 1 };
            return { type: 'unknown', text: t };
        }
        case 'confirming':
            if (YES.test(t)) return { type: 'confirm' };
            if (NO.test(t)) return { type: 'discard' };
            return { type: 'unknown', text: t };
        case 'bucketing': {
            const bucket = parseBucket(t);
            return bucket ? { type: 'bucket', bucket } : { type: 'unknown', text: t };
        }
        case 'comparing':
            if (t === '1') return { type: 'compare', newIsBetter: true };
            if (t === '2') return { type: 'compare', newIsBetter: false };
            return { type: 'unknown', text: t };
    }
}

function parseBucket(t: string): Bucket | null {
    const s = t.toLowerCase();
    if (s === '1' || /^(loved?( it)?|great|amazing)$/.test(s)) return 'loved';
    if (s === '2' || /^(okay|ok|fine|it was okay|decent)$/.test(s)) return 'okay';
    if (s === '3' || /^(not for me|bad|meh|nope|didn'?t like it)$/.test(s)) return 'not-for-me';
    return null;
}

function at(state: FlowState, stage: Stage, now: number): FlowState {
    return { ...state, stage, updatedAt: now };
}

function loggedReply(log: Entry[], entry: Entry): string {
    const idx = log.indexOf(entry);
    return (
        'Logged. ' + entry.place.name + ' lands at ' + formatScore(scoreAt(log, idx)) + ' (' + bucketLabel(entry.bucket) + '), #' +
        (idx + 1) + ' of ' + log.length + ' on your list.'
    );
}

export function step(state: FlowState, event: FlowEvent, ctx: StepContext): StepResult {
    const { stage } = state;
    const { now } = ctx;

    if (event.type === 'cancel') {
        return { state: at(state, { kind: 'idle' }, now), replies: stage.kind === 'idle' ? [] : ['Cancelled. Text the next visit whenever.'] };
    }

    switch (stage.kind) {
        case 'idle': {
            if (event.type !== 'message') return { state, replies: [] };
            const text = event.text.trim();
            if (!text) {
                return {
                    state,
                    replies: [event.photo ? 'Nice photo. Where was it? Send the restaurant name with it, plus your take.' : 'Text a restaurant and your take.'],
                };
            }
            const { query, note } = parseVisit(text);
            const draft: Draft = { query, note, photo: event.photo ?? null };
            return { state: at(state, { kind: 'resolving', draft }, now), replies: [], effect: { type: 'resolvePlaces', query } };
        }

        case 'resolving': {
            if (event.type === 'placesFound') {
                const places = event.places;
                if (places.length === 0) {
                    return {
                        state: at(state, { kind: 'idle' }, now),
                        replies: ["I couldn't find that place. Try the name and neighborhood, like \"Lucali, Brooklyn - worth the wait\"."],
                    };
                }
                if (places.length === 1) {
                    return { state: at(state, { kind: 'confirming', draft: stage.draft, place: places[0] }, now), replies: ['Found ' + places[0].name + '.'] };
                }
                return { state: at(state, { kind: 'choosing', draft: stage.draft, places }, now), replies: ['I found a few places that could be it.'] };
            }
            if (event.type === 'placesFailed') {
                return { state: at(state, { kind: 'idle' }, now), replies: ['Place search is busy right now. Send it again in a few seconds.'] };
            }
            return { state, replies: ['Still looking up your last one. One second.'] };
        }

        case 'choosing': {
            if (event.type === 'choosePlace' && stage.places[event.index]) {
                const place = stage.places[event.index];
                return { state: at(state, { kind: 'confirming', draft: stage.draft, place }, now), replies: [place.name + ' it is.'] };
            }
            if (event.type === 'noneOfThese') {
                return { state: at(state, { kind: 'idle' }, now), replies: ['No problem. Send it again with more of the name or the neighborhood.'] };
            }
            return { state, replies: [] };
        }

        case 'confirming': {
            if (event.type === 'confirm') {
                return { state: at(state, { kind: 'bucketing', draft: stage.draft, place: stage.place }, now), replies: [] };
            }
            if (event.type === 'discard') {
                return { state: at(state, { kind: 'idle' }, now), replies: ['Draft discarded. Send another visit whenever.'] };
            }
            return { state, replies: [] };
        }

        case 'bucketing': {
            if (event.type !== 'bucket') return { state, replies: [] };
            const entry: Entry = {
                id: ctx.newId(),
                place: stage.place,
                note: stage.draft.note,
                bucket: event.bucket,
                createdAt: now,
                hasPhoto: Boolean(stage.draft.photo),
            };
            const peers = peersOf(state.log, event.bucket);
            if (peers.length === 0) {
                const log = insertAt(state.log, entry, 0);
                return { state: { stage: { kind: 'idle' }, log, updatedAt: now }, replies: [loggedReply(log, entry)] };
            }
            return { state: at(state, { kind: 'comparing', entry, ...firstWindow(peers.length), asked: 0 }, now), replies: [] };
        }

        case 'comparing': {
            if (event.type !== 'compare') return { state, replies: [] };
            const w = nextWindow(stage, event.newIsBetter);
            if (w.done) {
                const log = insertAt(state.log, stage.entry, w.lo);
                return { state: { stage: { kind: 'idle' }, log, updatedAt: now }, replies: [loggedReply(log, stage.entry)] };
            }
            return { state: at(state, { ...stage, lo: w.lo, hi: w.hi, mid: w.mid, asked: stage.asked + 1 }, now), replies: [] };
        }
    }
}

/** The question for the current stage, worded for the channel. Null when nothing is pending. */
export function prompt(state: FlowState, channel: Channel): string | null {
    const { stage } = state;
    const sms = channel === 'sms';
    switch (stage.kind) {
        case 'idle':
            return null;
        case 'resolving':
            return sms ? null : 'Looking up the place...';
        case 'choosing':
            return sms
                ? 'Which one? ' + stage.places.map((p, i) => i + 1 + ') ' + p.name + (p.area ? ', ' + p.area : '')).join(' ') + ' Reply the number, or 0 for none.'
                : 'Which one is it?';
        case 'confirming': {
            const note = stage.draft.note ? ': "' + stage.draft.note + '"' : '';
            return sms
                ? 'Draft: ' + stage.place.name + note + (stage.draft.photo ? ' [photo]' : '') + '. Reply YES to keep it or NO to discard.'
                : 'Draft is ready. Keep it?';
        }
        case 'bucketing':
            return 'How was ' + stage.place.name + '?' + (sms ? ' Reply 1 loved it, 2 it was okay, 3 not for me.' : '');
        case 'comparing': {
            const peers = peersOf(state.log, stage.entry.bucket);
            const other = peers[stage.mid];
            const most = maxComparisons(peers.length);
            const progress = most > 1 ? ' (question ' + (stage.asked + 1) + ' of up to ' + most + ')' : '';
            return sms
                ? 'Which did you like more? 1) ' + stage.entry.place.name + ' 2) ' + other.place.name
                : 'Which did you like more?' + progress;
        }
    }
}

/** The help line for a stage when the reply didn't match anything. */
export function reprompt(state: FlowState, channel: Channel): string {
    const p = prompt(state, channel);
    // Over SMS, CANCEL is a carrier opt-out keyword (it means STOP), so offer RESTART instead.
    return p ? "Sorry, I didn't get that. " + p + (channel === 'sms' ? ' Or reply RESTART to start over.' : '') : 'Text a restaurant and your take.';
}

/** Drops a half-finished conversation after `ttlMs` of silence. The log is kept. */
export function expireStale(state: FlowState, now: number, ttlMs: number): FlowState {
    if (state.stage.kind !== 'idle' && now - state.updatedAt > ttlMs) return { ...state, stage: { kind: 'idle' }, updatedAt: now };
    return state;
}

export { BUCKETS };
