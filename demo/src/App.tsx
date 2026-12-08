import { useEffect, useMemo, useRef, useState } from 'react';
import {
    BUCKETS,
    ChainResolver,
    NominatimResolver,
    SampleResolver,
    formatScore,
    initialState,
    interpret,
    peersOf,
    prompt,
    reprompt,
    scoreAt,
    step,
    type Entry,
    type FlowEvent,
    type FlowState,
    type PlaceResolver,
} from '@textin/core';
import { loadLog, saveLog } from './storage';

type Msg = { id: number; from: 'you' | 'bot'; text: string; photo?: string };
type Chip = { label: string; event: FlowEvent };

const EXAMPLES = ['Lucali, Brooklyn - worth the wait', "Joe's Pizza - classic slice", "Katz's - the pastrami"];
const LIVE_SEARCH = import.meta.env.VITE_LIVE_SEARCH !== 'false';
const REPO = 'https://github.com/NiharS12/BeliFeaturePitch';

function newId(): string {
    return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
}

let msgSeq = 0;
const msg = (from: Msg['from'], text: string, photo?: string): Msg => ({ id: ++msgSeq, from, text, photo });

function scoreTone(score: number): string {
    if (score >= 6.8) return 'good';
    if (score >= 3.4) return 'mid';
    return 'low';
}

function CameraIcon() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
            <circle cx="12" cy="13" r="3.5" />
        </svg>
    );
}

function BubbleIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 3.5c-5 0-9 3.3-9 7.4 0 2.3 1.3 4.4 3.3 5.8-.2 1.3-.9 2.6-1.8 3.5 2 .1 3.8-.6 5-1.7.8.2 1.6.3 2.5.3 5 0 9-3.3 9-7.4S17 3.5 12 3.5z" />
        </svg>
    );
}

function SendIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
        </svg>
    );
}

export function App() {
    const resolver: PlaceResolver = useMemo(() => {
        const sample = new SampleResolver();
        if (!LIVE_SEARCH) return sample;
        return new ChainResolver([sample, new NominatimResolver({ email: import.meta.env.VITE_NOMINATIM_EMAIL || undefined })]);
    }, []);

    const [flow, setFlow] = useState<FlowState>(() => ({ ...initialState(), log: loadLog() }));
    const flowRef = useRef(flow);
    const [msgs, setMsgs] = useState<Msg[]>(() => [msg('bot', 'Send me where you ate and what you thought. Add a photo if you like.')]);
    const [input, setInput] = useState('');
    const [photo, setPhoto] = useState<string | null>(null);
    const [storageOk, setStorageOk] = useState(true);
    const [highlight, setHighlight] = useState<string | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const threadRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight });
    }, [msgs, flow.stage]);

    function say(...m: Msg[]) {
        setMsgs((prev) => [...prev, ...m]);
    }

    function dispatch(event: FlowEvent) {
        const prevLog = flowRef.current.log;
        const r = step(flowRef.current, event, { now: Date.now(), newId });
        flowRef.current = r.state;
        setFlow(r.state);
        if (r.state.log !== prevLog) {
            setStorageOk(saveLog(r.state.log));
            const added = r.state.log.find((e) => !prevLog.includes(e));
            if (added) setHighlight(added.id);
        }
        if (r.replies.length) say(...r.replies.map((t) => msg('bot', t)));
        if (r.effect?.type === 'resolvePlaces') {
            resolver
                .search(r.effect.query)
                .then((places) => dispatch({ type: 'placesFound', places }))
                .catch(() => dispatch({ type: 'placesFailed' }));
        }
    }

    function send(text: string) {
        const t = text.trim();
        if (!t && !photo) return;
        say(msg('you', t, photo ?? undefined));
        setInput('');
        const event = interpret(flowRef.current.stage, t, photo);
        setPhoto(null);
        if (event.type === 'unknown') say(msg('bot', reprompt(flowRef.current, 'web')));
        else dispatch(event);
    }

    function tap(chip: Chip) {
        say(msg('you', chip.label));
        dispatch(chip.event);
    }

    function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || !file.type.startsWith('image/')) return;
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const scale = Math.min(1, 480 / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            setPhoto(canvas.toDataURL('image/jpeg', 0.7));
        };
        img.src = url;
    }

    function clearList() {
        const next = { ...flowRef.current, log: [], stage: { kind: 'idle' as const } };
        flowRef.current = next;
        setFlow(next);
        setStorageOk(saveLog([]));
        setHighlight(null);
    }

    const { stage, log } = flow;
    const question = stage.kind === 'idle' || stage.kind === 'resolving' || stage.kind === 'confirming' ? null : prompt(flow, 'web');

    let chips: Chip[] = [];
    if (stage.kind === 'idle') chips = EXAMPLES.map((ex) => ({ label: ex, event: { type: 'message', text: ex } as FlowEvent }));
    if (stage.kind === 'choosing')
        chips = [
            ...stage.places.map((p, i) => ({ label: p.name + (p.area ? ', ' + p.area.split(',')[0] : ''), event: { type: 'choosePlace', index: i } as FlowEvent })),
            { label: 'None of these', event: { type: 'noneOfThese' } },
        ];
    if (stage.kind === 'confirming')
        chips = [
            { label: 'Save it', event: { type: 'confirm' } },
            { label: 'Delete', event: { type: 'discard' } },
        ];
    if (stage.kind === 'bucketing') chips = BUCKETS.map((b) => ({ label: b.label, event: { type: 'bucket', bucket: b.value } as FlowEvent }));
    if (stage.kind === 'comparing') {
        const other = peersOf(log, stage.entry.bucket)[stage.mid];
        chips = [
            { label: stage.entry.place.name, event: { type: 'compare', newIsBetter: true } },
            { label: other.place.name, event: { type: 'compare', newIsBetter: false } },
        ];
    }

    return (
        <div className="page">
            <nav className="topbar">
                <span className="brand">
                    <span className="mark" aria-hidden="true">
                        <BubbleIcon />
                    </span>
                    <span className="brand-name">Text-in</span>
                    <span className="brand-sub">a concept for Beli</span>
                </span>
                <span className="nav-links">
                    <a href={REPO + '/blob/main/pitch/one-pager.md'}>One-pager</a>
                    <a href={REPO + '/blob/main/pitch/spec.md'}>Spec</a>
                    <a href={REPO}>Code</a>
                </span>
            </nav>

            <header className="intro">
                <h1>Log a Beli visit by text</h1>
                <p>
                    Text a restaurant and a few words about it. It finds the place, saves a draft, then asks one or two this-or-that questions to put
                    it on your list. Tap an example or type your own. It doesn't connect to a real Beli account.
                </p>
            </header>

            <main className="screens">
                <section className="screen sms" aria-label="Text conversation">
                    <div className="sms-bar">
                        <div className="contact-dot" aria-hidden="true" />
                        <div>
                            <div className="contact">Text-in</div>
                            <div className="sub">Text Message · SMS</div>
                        </div>
                    </div>

                    <div className="thread" ref={threadRef} aria-live="polite">
                        {msgs.map((m) => (
                            <div key={m.id} className={'bubble ' + m.from}>
                                {m.photo && <img className="photo" src={m.photo} alt="Photo sent with the visit" />}
                                {m.text}
                            </div>
                        ))}

                        {stage.kind === 'resolving' && (
                            <div className="bubble bot typing" aria-label="Looking up the place">
                                <span />
                                <span />
                                <span />
                            </div>
                        )}

                        {stage.kind === 'confirming' && (
                            <div className="draft">
                                {stage.draft.photo && <img className="draft-photo" src={stage.draft.photo} alt="" />}
                                <div className="draft-body">
                                    <div className="draft-label">Draft</div>
                                    <div className="draft-name">{stage.place.name}</div>
                                    {stage.place.area && <div className="muted">{stage.place.area}</div>}
                                    {stage.draft.note && <div className="draft-note">{stage.draft.note}</div>}
                                </div>
                            </div>
                        )}

                        {question && <div className="bubble bot">{question}</div>}
                    </div>

                    {chips.length > 0 && (
                        <div className={'chips' + (stage.kind === 'idle' ? ' suggestions' : '')}>
                            {stage.kind === 'idle' && <span className="chips-label">Examples</span>}
                            {chips.map((c) => (
                                <button key={c.label} className="chip" onClick={() => (stage.kind === 'idle' ? send(c.label) : tap(c))}>
                                    {c.label}
                                </button>
                            ))}
                        </div>
                    )}

                    <form
                        className="composer"
                        onSubmit={(e) => {
                            e.preventDefault();
                            send(input);
                        }}
                    >
                        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPhoto} />
                        <button type="button" className={'icon' + (photo ? ' on' : '')} onClick={() => fileRef.current?.click()} aria-label={photo ? 'Photo attached' : 'Add a photo'}>
                            <CameraIcon />
                        </button>
                        <div className="field">
                            {photo && <img className="pending" src={photo} alt="Photo to send" />}
                            <input
                                value={input}
                                maxLength={320}
                                placeholder="Text Message"
                                onChange={(e) => setInput(e.target.value)}
                                aria-label="Message"
                            />
                        </div>
                        <button type="submit" className="send" disabled={!input.trim() && !photo} aria-label="Send">
                            <SendIcon />
                        </button>
                    </form>
                </section>

                <section className="screen list" aria-label="Your ranked list">
                    <div className="list-bar">
                        <h2>Been</h2>
                        <span className="muted">{log.length === 1 ? '1 place' : log.length + ' places'}</span>
                    </div>

                    {log.length === 0 ? (
                        <p className="empty">Places you text in show up here, ranked.</p>
                    ) : (
                        <ol className="rows">
                            {log.map((e: Entry, i) => {
                                const score = scoreAt(log, i);
                                return (
                                    <li key={e.id} className={'row' + (e.id === highlight ? ' new' : '')}>
                                        <span className="rank">{i + 1}</span>
                                        <span className="info">
                                            <span className="name">{e.place.name}</span>
                                            {e.place.area && <span className="muted">{e.place.area}</span>}
                                            {e.note && <span className="note">{e.note}</span>}
                                        </span>
                                        <span className={'score ' + scoreTone(score)}>{formatScore(score)}</span>
                                    </li>
                                );
                            })}
                        </ol>
                    )}

                    <div className="list-foot">
                        <span className="muted">{storageOk ? 'Saved in this browser only.' : 'Not saved; clears when you close the page.'}</span>
                        {log.length > 0 && (
                            <button className="link" onClick={clearList}>
                                Clear list
                            </button>
                        )}
                    </div>
                </section>
            </main>

            <section className="screen notes" aria-label="Notes on the demo">
                <div className="list-bar">
                    <h2>Notes</h2>
                </div>
                <ol className="rows">
                    <li className="row">
                        <span className="rank">1</span>
                        <span className="info">
                            <span className="name">Finding the place</span>
                            <span className="note">
                                It checks a dozen well-known spots, then OpenStreetMap. A real version would use Beli's own place data.
                            </span>
                        </span>
                    </li>
                    <li className="row">
                        <span className="rank">2</span>
                        <span className="info">
                            <span className="name">Ranking</span>
                            <span className="note">
                                The same comparison step as the app. Placing a visit on a list of 1,000 takes about ten questions. The scores are my
                                guess at Beli's scale, since the formula isn't public.
                            </span>
                        </span>
                    </li>
                    <li className="row">
                        <span className="rank">3</span>
                        <span className="info">
                            <span className="name">Real texting</span>
                            <span className="note">
                                An SMS version runs the same code. It stays off until a number is registered with US carriers.
                            </span>
                        </span>
                    </li>
                </ol>
            </section>

            <footer className="foot">
                <span>Nihar Shankar, December 2026. Not affiliated with Beli.</span>
                {LIVE_SEARCH && (
                    <span>
                        Place data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>
                    </span>
                )}
            </footer>
        </div>
    );
}
