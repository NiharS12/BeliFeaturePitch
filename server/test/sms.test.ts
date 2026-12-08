import { describe, expect, it } from 'vitest';
import request from 'supertest';
import twilio from 'twilio';
import { SampleResolver, type FlowState, type Place } from '@textin/core';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { CONSENT_PROMPT, handleInbound, HELP_TEXT, WELCOME, type Deps } from '../src/sms';
import { MemoryStore, type ConsentRecord, type RateWindow } from '../src/stores';

const TOKEN = 'test-token';
const URL_BASE = 'https://textin.example.com';

function makeDeps(overrides: Partial<Deps> = {}, env: Record<string, string> = {}): Deps {
    let clock = 1_000_000;
    let id = 0;
    return {
        config: loadConfig({ SMS_ENABLED: 'true', TWILIO_AUTH_TOKEN: TOKEN, PUBLIC_URL: URL_BASE, CONTACT_EMAIL: 'me@example.com', ...env }),
        consent: new MemoryStore<ConsentRecord>(),
        sessions: new MemoryStore<FlowState>(),
        seen: new MemoryStore<true>(),
        rate: new MemoryStore<RateWindow>(),
        resolver: new SampleResolver(),
        now: () => (clock += 1000),
        newId: () => String(++id),
        ...overrides,
    };
}

let sid = 0;
const text = (body: string, from = '+15551230000', numMedia = 0) => ({ from, body, numMedia, messageSid: 'SM' + ++sid });

async function optIn(deps: Deps, from = '+15551230000') {
    await handleInbound(text('hi', from), deps);
    return handleInbound(text('YES', from), deps);
}

describe('consent', () => {
    it('asks for consent first and does not start the flow', async () => {
        const deps = makeDeps();
        const first = await handleInbound(text('Lucali - great'), deps);
        expect(first).toEqual({ reply: CONSENT_PROMPT, kind: 'consent-prompt' });
        expect(await deps.sessions.get('+15551230000')).toBeUndefined();
        // asked only once a day
        expect((await handleInbound(text('hello?'), deps)).reply).toBeNull();
    });

    it('records the wording version and does not log the YES as a visit', async () => {
        const deps = makeDeps();
        const r = await optIn(deps);
        expect(r.reply).toBe(WELCOME);
        expect((await deps.consent.get('+15551230000'))?.consentVersion).toBeTruthy();
        expect(await deps.sessions.get('+15551230000')).toBeUndefined();
    });

    it('goes silent after STOP (and CANCEL), but still answers HELP', async () => {
        for (const word of ['STOP', 'cancel', 'Stop.']) {
            const deps = makeDeps();
            await optIn(deps);
            expect((await handleInbound(text(word), deps)).kind).toBe('opt-out');
            expect((await handleInbound(text('Lucali - great'), deps)).reply).toBeNull();
            expect((await handleInbound(text('HELP'), deps)).reply).toBe(HELP_TEXT);
            expect((await handleInbound(text('START'), deps)).reply).toBe(WELCOME);
        }
    });
});

describe('the visit flow over SMS', () => {
    it('logs and ranks visits with numbered replies', async () => {
        const deps = makeDeps();
        await optIn(deps);
        const a = await handleInbound(text('Lucali - worth the wait'), deps);
        expect(a.reply).toMatch(/Found Lucali\. Draft: Lucali: "worth the wait"\. Reply YES/);
        expect((await handleInbound(text('yes'), deps)).reply).toMatch(/Reply 1 if you liked it/);
        expect((await handleInbound(text('1'), deps)).reply).toMatch(/Lucali lands at 10\.0/);

        await handleInbound(text("Joe's Pizza - classic", undefined, 1), deps);
        await handleInbound(text('YES'), deps); // YES inside the flow is a confirm, not an opt-in
        const cmp = await handleInbound(text('1'), deps);
        expect(cmp.reply).toMatch(/Which did you like more\? 1\) Joe's Pizza 2\) Lucali/);
        expect((await handleInbound(text('2'), deps)).reply).toMatch(/#2 of 2/);

        const state = await deps.sessions.get('+15551230000');
        expect(state?.log.map((e) => e.place.name)).toEqual(['Lucali', "Joe's Pizza"]);
        expect(state?.log[1].hasPhoto).toBe(true);
        expect((await handleInbound(text('LIST'), deps)).reply).toMatch(/1\) Lucali 10\.0/);
    });

    it('reprompts on nonsense and offers RESTART, not CANCEL', async () => {
        const deps = makeDeps();
        await optIn(deps);
        await handleInbound(text('Lucali'), deps);
        const r = await handleInbound(text('banana'), deps);
        expect(r.reply).toContain('RESTART');
        expect(r.reply).not.toContain('CANCEL');
        expect((await handleInbound(text('restart'), deps)).reply).toContain('Cancelled');
    });

    it('keeps users apart', async () => {
        const deps = makeDeps();
        await optIn(deps, '+1A');
        await optIn(deps, '+1B');
        await handleInbound(text('Lucali', '+1A'), deps);
        expect((await deps.sessions.get('+1B'))).toBeUndefined();
    });

    it('survives a place search that hangs or fails', async () => {
        const failing = { search: async (): Promise<Place[]> => { throw new Error('down'); } };
        const deps = makeDeps({ resolver: failing });
        await optIn(deps);
        const r = await handleInbound(text('Somewhere new'), deps);
        expect(r.reply).toMatch(/slow right now/);
        expect((await deps.sessions.get('+15551230000'))?.stage.kind).toBe('idle');
    });

    it('DELETE erases entries and drafts', async () => {
        const deps = makeDeps();
        await optIn(deps);
        await handleInbound(text('Lucali'), deps);
        expect((await handleInbound(text('DELETE'), deps)).kind).toBe('deleted');
        expect(await deps.sessions.get('+15551230000')).toBeUndefined();
    });
});

describe('protection', () => {
    it('ignores Twilio retries of the same message', async () => {
        const deps = makeDeps();
        const msg = text('hi');
        expect((await handleInbound(msg, deps)).kind).toBe('consent-prompt');
        expect((await handleInbound(msg, deps)).kind).toBe('duplicate');
    });

    it('rate limits per number', async () => {
        const deps = makeDeps({}, { RATE_LIMIT_MAX: '3' });
        await optIn(deps);
        const kinds = [];
        for (let i = 0; i < 5; i++) kinds.push((await handleInbound(text('LIST'), deps)).kind);
        expect(kinds).toEqual(['list', 'list', 'list', 'rate-limited', 'rate-limited']);
    });

    it('refuses to start enabled without credentials', () => {
        expect(() => loadConfig({ SMS_ENABLED: 'true' })).toThrow(/TWILIO_AUTH_TOKEN/);
        expect(loadConfig({}).smsEnabled).toBe(false);
    });
});

describe('HTTP webhook', () => {
    function signed(params: Record<string, string>) {
        return twilio.getExpectedTwilioSignature(TOKEN, URL_BASE + '/sms', params);
    }

    it('is off by default and bills nothing', async () => {
        const deps = makeDeps();
        const app = createApp(loadConfig({}), deps);
        await request(app).post('/sms').type('form').send({ Body: 'hi' }).expect(503);
    });

    it('rejects unsigned or forged requests', async () => {
        const deps = makeDeps();
        const app = createApp(deps.config, deps);
        await request(app).post('/sms').type('form').send({ From: '+1', Body: 'hi' }).expect(403);
        await request(app).post('/sms').set('X-Twilio-Signature', 'forged').type('form').send({ From: '+1', Body: 'hi' }).expect(403);
    });

    it('answers signed requests with escaped TwiML', async () => {
        const tricky: Place = { id: 'osm:node:1', name: 'Bread & Butter <Cafe>', area: '', source: 'osm' };
        const deps = makeDeps({ resolver: { search: async () => [tricky] } });
        const app = createApp(deps.config, deps);
        await optIn(deps, '+15550001111');
        const params = { From: '+15550001111', Body: 'Bread & Butter <Cafe> - "great"', NumMedia: '0', MessageSid: 'SMhttp1' };
        const res = await request(app).post('/sms').set('X-Twilio-Signature', signed(params)).type('form').send(params).expect(200);
        expect(res.text).toMatch(/^<\?xml/);
        expect(res.text).toContain('Bread &amp; Butter &lt;Cafe&gt;');
        expect(res.text).not.toMatch(/<Cafe>|& Butter/);
    });

    it('health check works without credentials', async () => {
        const app = createApp(loadConfig({}), makeDeps());
        const res = await request(app).get('/healthz').expect(200);
        expect(res.body).toEqual({ ok: true, smsEnabled: false });
    });
});
