import {
    bucketLabel,
    expireStale,
    formatScore,
    initialState,
    interpret,
    prompt,
    reprompt,
    scoreAt,
    step,
    type FlowEvent,
    type FlowState,
    type PlaceResolver,
} from '@textin/core';
import type { Config } from './config';
import { allow, CONSENT_VERSION, type ConsentRecord, type KeyValueStore, type RateWindow } from './stores';

export interface Inbound {
    from: string;
    body: string;
    numMedia: number;
    messageSid: string;
}

export interface Deps {
    config: Config;
    consent: KeyValueStore<ConsentRecord>;
    sessions: KeyValueStore<FlowState>;
    seen: KeyValueStore<true>;
    rate: KeyValueStore<RateWindow>;
    resolver: PlaceResolver;
    now: () => number;
    newId: () => string;
}

/** Outcome of one inbound text. `reply` null means send nothing back. */
export interface Outcome {
    reply: string | null;
    /** For logs and tests only. Never contains message text. */
    kind:
        | 'duplicate'
        | 'opted-out'
        | 'opt-out'
        | 'opt-in'
        | 'help'
        | 'consent-prompt'
        | 'consent-pending'
        | 'rate-limited'
        | 'deleted'
        | 'list'
        | 'flow';
}

// Carrier and Twilio opt-out / opt-in / help keywords (CTIA guidance, plus the newer FCC revocation words).
const STOP_WORDS = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'OPTOUT', 'REVOKE']);
const START_WORDS = new Set(['START', 'YES', 'UNSTOP']);
const HELP_WORDS = new Set(['HELP', 'INFO']);

const PROGRAM = 'Beli text-in demo';
const RATES = 'Msg & data rates may apply. Msgs only in reply to yours.';
export const CONSENT_PROMPT =
    PROGRAM + ': reply YES to let us text you back about restaurant visits you log here. ' + RATES + ' Reply HELP for help, STOP to opt out.';
export const WELCOME =
    "You're in. Text a restaurant and your take, like \"Lucali - worth the wait\". Reply LIST for your list, DELETE to erase your data, STOP to opt out.";
export const HELP_TEXT =
    PROGRAM + ': text a restaurant and your take to log a visit. LIST shows your list, RESTART resets a draft, DELETE erases your data, STOP opts out. ' + RATES;

const DAY = 24 * 60 * 60 * 1000;
const MAX_SMS_CHARS = 1600; // Twilio's limit for one outbound message body
const RESOLVE_TIMEOUT_MS = 8000; // Twilio waits up to 15s for the webhook

export async function handleInbound(msg: Inbound, deps: Deps): Promise<Outcome> {
    const { config, consent, sessions, seen, rate } = deps;
    const now = deps.now();

    // Twilio can retry a webhook. Process each MessageSid once.
    if (msg.messageSid) {
        if (await seen.get(msg.messageSid)) return { reply: null, kind: 'duplicate' };
        await seen.set(msg.messageSid, true, DAY);
    }

    const body = msg.body.trim();
    const keyword = body.toUpperCase().replace(/[^A-Z]/g, '');
    const record = await consent.get(msg.from);

    if (STOP_WORDS.has(keyword)) {
        // Twilio's opt-out handling sends the carrier-required confirmation; we just record it and go quiet.
        await consent.set(msg.from, { ...record, status: 'opted-out', optedOutAt: now });
        return { reply: null, kind: 'opt-out' };
    }

    if (HELP_WORDS.has(keyword)) return { reply: HELP_TEXT, kind: 'help' };

    if (START_WORDS.has(keyword) && record?.status !== 'opted-in') {
        await consent.set(msg.from, { status: 'opted-in', consentVersion: CONSENT_VERSION, optedInAt: now });
        return { reply: WELCOME, kind: 'opt-in' };
    }

    if (record?.status === 'opted-out') return { reply: null, kind: 'opted-out' };

    if (record?.status !== 'opted-in') {
        // First contact: ask for consent instead of starting the flow. Ask at most once a day.
        if (record?.status === 'prompted' && record.promptedAt && now - record.promptedAt < DAY) {
            return { reply: null, kind: 'consent-pending' };
        }
        await consent.set(msg.from, { status: 'prompted', promptedAt: now });
        return { reply: CONSENT_PROMPT, kind: 'consent-prompt' };
    }

    if (!(await allow(rate, msg.from, config.rateLimitMax, config.rateLimitWindowMs, now))) {
        return { reply: null, kind: 'rate-limited' };
    }

    const retentionMs = config.retentionDays * DAY;

    if (keyword === 'DELETE') {
        await sessions.delete(msg.from);
        return {
            reply: 'Done. Your demo entries and any draft are deleted. You can still text visits; reply STOP to stop texts entirely.',
            kind: 'deleted',
        };
    }

    let state = expireStale((await sessions.get(msg.from)) ?? initialState(now), now, config.sessionTtlMs);

    if (keyword === 'LIST') {
        const top = state.log.slice(0, 5).map((e, i) => i + 1 + ') ' + e.place.name + ' ' + formatScore(scoreAt(state.log, i)) + ' (' + bucketLabel(e.bucket) + ')');
        return { reply: top.length ? 'Your top ' + top.length + ': ' + top.join(' ') : 'Your list is empty. Text a restaurant and your take.', kind: 'list' };
    }

    // MMS media is never downloaded or stored by the demo; we only note that a photo came with the text.
    const event: FlowEvent = keyword === 'RESTART' ? { type: 'cancel' } : interpret(state.stage, body, msg.numMedia > 0 ? 'mms' : null);
    if (event.type === 'unknown') return { reply: reprompt(state, 'sms'), kind: 'flow' };

    const replies: string[] = [];
    let result = step(state, event, { now, newId: deps.newId });
    replies.push(...result.replies);

    if (result.effect?.type === 'resolvePlaces') {
        let found: FlowEvent;
        try {
            const places = await withTimeout(deps.resolver.search(result.effect.query), RESOLVE_TIMEOUT_MS);
            found = { type: 'placesFound', places };
        } catch {
            found = { type: 'placesFailed' };
        }
        result = step(result.state, found, { now: deps.now(), newId: deps.newId });
        replies.push(...result.replies);
    }

    state = result.state;
    await sessions.set(msg.from, state, retentionMs);

    const next = prompt(state, 'sms');
    if (next) replies.push(next);
    const reply = replies.join(' ').slice(0, MAX_SMS_CHARS);
    return { reply: reply || null, kind: 'flow' };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
    return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('timeout')), ms);
        p.then(
            (v) => {
                clearTimeout(t);
                resolve(v);
            },
            (e) => {
                clearTimeout(t);
                reject(e);
            },
        );
    });
}
