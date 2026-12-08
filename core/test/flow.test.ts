import { describe, expect, it } from 'vitest';
import { expireStale, initialState, interpret, parseVisit, prompt, step } from '../src/flow';
import type { FlowEvent, FlowState, Place } from '../src/types';

let id = 0;
const ctx = () => ({ now: 1000, newId: () => String(++id) });
const place = (name: string): Place => ({ id: name, name, area: 'Brooklyn', source: 'sample' });

function run(state: FlowState, ...events: FlowEvent[]) {
    let s = state;
    const replies: string[] = [];
    for (const e of events) {
        const r = step(s, e, ctx());
        s = r.state;
        replies.push(...r.replies);
    }
    return { state: s, replies };
}

function logVisit(state: FlowState, name: string, bucket: 'loved' | 'okay' | 'not-for-me', compares: boolean[] = []) {
    return run(
        state,
        { type: 'message', text: name + ' - note' },
        { type: 'placesFound', places: [place(name)] },
        { type: 'confirm' },
        { type: 'bucket', bucket },
        ...compares.map((c) => ({ type: 'compare', newIsBetter: c }) as FlowEvent),
    );
}

describe('parseVisit', () => {
    it('separates the place from the take', () => {
        expect(parseVisit('Lucali, Brooklyn - worth the wait')).toEqual({ query: 'Lucali, Brooklyn', note: 'worth the wait' });
        expect(parseVisit("Joe's Pizza: classic slice")).toEqual({ query: "Joe's Pizza", note: 'classic slice' });
        expect(parseVisit('Lucali')).toEqual({ query: 'Lucali', note: '' });
    });
});

describe('step', () => {
    it('asks the caller to resolve places and keeps the note separate', () => {
        const r = step(initialState(0), { type: 'message', text: 'Lucali - worth the wait' }, ctx());
        expect(r.effect).toEqual({ type: 'resolvePlaces', query: 'Lucali' });
        expect(r.state.stage.kind).toBe('resolving');
    });

    it('logs a first visit without comparisons', () => {
        const { state, replies } = logVisit(initialState(0), 'Lucali', 'loved');
        expect(state.log).toHaveLength(1);
        expect(state.log[0].note).toBe('note');
        expect(state.stage.kind).toBe('idle');
        expect(replies.at(-1)).toMatch(/Saved\. Lucali lands at 10\.0 \(I liked it\), #1 of 1/);
    });

    it('ranks a second loved visit with one comparison', () => {
        let s = logVisit(initialState(0), 'A', 'loved').state;
        const mid = logVisit(s, 'B', 'loved');
        expect(mid.state.stage.kind).toBe('comparing');
        s = run(mid.state, { type: 'compare', newIsBetter: true }).state;
        expect(s.log.map((e) => e.place.name)).toEqual(['B', 'A']);
    });

    it('offers choices when several places match', () => {
        const r = run(initialState(0), { type: 'message', text: 'Joe' }, { type: 'placesFound', places: [place('A'), place('B')] });
        expect(r.state.stage.kind).toBe('choosing');
        expect(prompt(r.state, 'sms')).toContain('1) A');
        const picked = run(r.state, { type: 'choosePlace', index: 1 });
        expect(picked.state.stage).toMatchObject({ kind: 'confirming', place: { name: 'B' } });
    });

    it('cancels from any stage', () => {
        const r = run(initialState(0), { type: 'message', text: 'X' }, { type: 'placesFound', places: [place('X')] }, { type: 'cancel' });
        expect(r.state.stage.kind).toBe('idle');
        expect(r.state.log).toHaveLength(0);
    });
});

describe('interpret', () => {
    it('maps SMS replies per stage', () => {
        const s = run(initialState(0), { type: 'message', text: 'X' }, { type: 'placesFound', places: [place('X')] }).state;
        expect(interpret(s.stage, 'YES')).toEqual({ type: 'confirm' });
        expect(interpret(s.stage, 'no')).toEqual({ type: 'discard' });
        expect(interpret(s.stage, 'banana').type).toBe('unknown');
        expect(interpret(s.stage, 'cancel')).toEqual({ type: 'cancel' });
    });
});

describe('expireStale', () => {
    it('drops a half-finished draft but keeps the log', () => {
        const logged = logVisit(initialState(0), 'A', 'loved').state;
        const mid = run(logged, { type: 'message', text: 'B' }).state;
        const expired = expireStale({ ...mid, updatedAt: 0 }, 60_000, 30_000);
        expect(expired.stage.kind).toBe('idle');
        expect(expired.log).toHaveLength(1);
    });
});
