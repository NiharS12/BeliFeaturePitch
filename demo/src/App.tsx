import { useEffect, useMemo, useRef, useState } from 'react';
import {
    BUCKETS,
    ChainResolver,
    NominatimResolver,
    SampleResolver,
    bucketLabel,
    formatScore,
    initialState,
    interpret,
    maxComparisons,
    peersOf,
    prompt,
    reprompt,
    scoreAt,
    step,
    type FlowEvent,
    type FlowState,
    type PlaceResolver,
} from '@textin/core';
import { loadLog, saveLog } from './storage';

type Msg = { id: number; from: 'you' | 'bot'; text: string; photo?: string };

const EXAMPLES = ['Lucali, Brooklyn - worth the wait', "Joe's Pizza - the classic slice", "Katz's - pastrami was enormous"];
const LIVE_SEARCH = import.meta.env.VITE_LIVE_SEARCH !== 'false';
const REPO = 'https://github.com/NiharS12/BeliFeaturePitch';

function newId(): string {
    return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
}

let msgSeq = 0;
const msg = (from: Msg['from'], text: string, photo?: string): Msg => ({ id: ++msgSeq, from, text, photo });

export function App() {
    const resolver: PlaceResolver = useMemo(() => {
        const sample = new SampleResolver();
        if (!LIVE_SEARCH) return sample;
        return new ChainResolver([sample, new NominatimResolver({ email: import.meta.env.VITE_NOMINATIM_EMAIL || undefined })]);
    }, []);

    const [flow, setFlow] = useState<FlowState>(() => ({ ...initialState(), log: loadLog() }));
    const flowRef = useRef(flow);
    const [msgs, setMsgs] = useState<Msg[]>(() => [
        msg('bot', "Text me a restaurant and your take, like you'd text a friend. Add a photo if you want. I'll find the place, draft the entry, and help you rank it."),
    ]);
    const [input, setInput] = useState('');
    const [photo, setPhoto] = useState<string | null>(null);
    const [storageOk, setStorageOk] = useState(true);
    const fileRef = useRef<HTMLInputElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    }, [msgs, flow.stage]);

    function say(...m: Msg[]) {
        setMsgs((prev) => [...prev, ...m]);
    }

    function dispatch(event: FlowEvent) {
        const prevLog = flowRef.current.log;
        const r = step(flowRef.current, event, { now: Date.now(), newId });
        flowRef.current = r.state;
        setFlow(r.state);
        if (r.state.log !== prevLog) setStorageOk(saveLog(r.state.log));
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
        say(msg('you', t || '(photo)', photo ?? undefined));
        setInput('');
        const event = interpret(flowRef.current.stage, t, photo);
        setPhoto(null);
        if (event.type === 'unknown') say(msg('bot', reprompt(flowRef.current, 'web')));
        else dispatch(event);
    }

    function tap(label: string, event: FlowEvent) {
        say(msg('you', label));
        dispatch(event);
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

    function resetLog() {
        if (!window.confirm('Clear your demo list?')) return;
        const next = { ...flowRef.current, log: [], stage: { kind: 'idle' as const } };
        flowRef.current = next;
        setFlow(next);
        setStorageOk(saveLog([]));
        say(msg('bot', 'List cleared. Fresh start.'));
    }

    const { stage, log } = flow;
    const question = prompt(flow, 'web');
    const comparePeer = stage.kind === 'comparing' ? peersOf(log, stage.entry.bucket)[stage.mid] : null;

    return (
        <div className="page">
            <header className="hero">
                <div className="hero-text">
                    <p className="eyebrow">Concept demo</p>
                    <h1>Log a restaurant visit by text. Rank it in a few taps.</h1>
                    <p className="lede">
                        Most visits never get logged because the moment passes. Here you text the place and your take, the way you'd text a
                        friend. It finds the restaurant, drafts the entry, then asks a couple of this-or-that questions to place it on your list.
                    </p>
                    <p className="fine">Independent concept by Nihar Shankar. Not affiliated with or endorsed by Beli. Nothing here touches a real account.</p>
                </div>
                <img className="hero-img" src="./hero.jpg" alt="A text conversation turning into a ranked restaurant list" width={600} height={400} />
            </header>

            <main className="grid">
                <section className="phone" aria-label="Demo conversation">
                    <div className="phone-top">Text-in</div>
                    <div className="chat" ref={scrollRef} aria-live="polite">
                        {msgs.map((m) => (
                            <div key={m.id} className={'bubble ' + m.from}>
                                {m.photo && <img className="thumb" src={m.photo} alt="Attached visit photo" />}
                                {m.text}
                            </div>
                        ))}

                        {question && (
                            <div className="panel">
                                <div className="panel-q">{question}</div>

                                {stage.kind === 'resolving' && <div className="dots" aria-label="Searching" />}

                                {stage.kind === 'choosing' && (
                                    <div className="actions col">
                                        {stage.places.map((p, i) => (
                                            <button key={p.id} className="btn secondary" onClick={() => tap(p.name, { type: 'choosePlace', index: i })}>
                                                <strong>{p.name}</strong>
                                                {p.area && <span className="muted"> {p.area}</span>}
                                            </button>
                                        ))}
                                        <button className="btn ghost" onClick={() => tap('None of these', { type: 'noneOfThese' })}>None of these</button>
                                    </div>
                                )}

                                {stage.kind === 'confirming' && (
                                    <>
                                        <div className="draft">
                                            {stage.draft.photo && <img className="thumb" src={stage.draft.photo} alt="Attached visit photo" />}
                                            <div>
                                                <strong>{stage.place.name}</strong>
                                                <div className="muted">{stage.place.area}</div>
                                                {stage.draft.note && <div className="note">"{stage.draft.note}"</div>}
                                                <div className="muted small">{new Date().toLocaleString()}</div>
                                            </div>
                                        </div>
                                        <div className="actions">
                                            <button className="btn primary" onClick={() => tap('Keep it', { type: 'confirm' })}>Keep it</button>
                                            <button className="btn ghost" onClick={() => tap('Discard', { type: 'discard' })}>Discard</button>
                                        </div>
                                    </>
                                )}

                                {stage.kind === 'bucketing' && (
                                    <div className="actions">
                                        {BUCKETS.map((b) => (
                                            <button key={b.value} className={'btn secondary bucket-' + b.value} onClick={() => tap(b.label, { type: 'bucket', bucket: b.value })}>
                                                {b.label}
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {stage.kind === 'comparing' && comparePeer && (
                                    <div className="actions">
                                        <button className="btn secondary" onClick={() => tap(stage.entry.place.name, { type: 'compare', newIsBetter: true })}>
                                            {stage.entry.place.name}
                                        </button>
                                        <button className="btn secondary" onClick={() => tap(comparePeer.place.name, { type: 'compare', newIsBetter: false })}>
                                            {comparePeer.place.name}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {stage.kind === 'idle' && (
                            <div className="examples">
                                <span className="muted small">Try one:</span>
                                {EXAMPLES.map((ex) => (
                                    <button key={ex} className="chip" onClick={() => send(ex)}>
                                        {ex}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <form
                        className="composer"
                        onSubmit={(e) => {
                            e.preventDefault();
                            send(input);
                        }}
                    >
                        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPhoto} />
                        <button type="button" className={'icon-btn' + (photo ? ' on' : '')} onClick={() => fileRef.current?.click()} aria-label={photo ? 'Photo attached' : 'Attach a photo'}>
                            {photo ? '✓' : '+'}
                        </button>
                        <input
                            className="text"
                            value={input}
                            maxLength={320}
                            placeholder={stage.kind === 'idle' ? 'Lucali, Brooklyn - worth the wait' : 'Or type your answer'}
                            onChange={(e) => setInput(e.target.value)}
                            aria-label="Message"
                        />
                        <button type="submit" className="btn primary" disabled={!input.trim() && !photo}>
                            Send
                        </button>
                    </form>
                </section>

                <section className="list" aria-label="Your demo list">
                    <div className="list-head">
                        <h2>Your list</h2>
                        <span className="muted small">{log.length === 1 ? '1 place' : log.length + ' places'}</span>
                    </div>
                    {log.length === 0 ? (
                        <p className="muted">Nothing yet. Send a visit and it lands here, ranked.</p>
                    ) : (
                        <ol className="rows">
                            {log.map((e, i) => (
                                <li key={e.id} className="row">
                                    <span className="rank">{i + 1}</span>
                                    <span className="main">
                                        <strong>{e.place.name}</strong>
                                        <span className="muted small">
                                            {[e.note, bucketLabel(e.bucket), e.hasPhoto ? 'photo' : ''].filter(Boolean).join(' · ')}
                                        </span>
                                    </span>
                                    <span className={'score b-' + e.bucket}>{formatScore(scoreAt(log, i))}</span>
                                </li>
                            ))}
                        </ol>
                    )}
                    {log.length > 0 && (
                        <button className="btn ghost small" onClick={resetLog}>
                            Clear the demo list
                        </button>
                    )}
                    <p className="muted small">
                        {storageOk ? 'Saved in this browser only. Photos are never saved.' : "This browser won't save the list, so it lasts until you close the page."}
                    </p>
                    <p className="muted small">
                        Placing a visit takes at most {maxComparisons(Math.max(log.length, 1))} {maxComparisons(Math.max(log.length, 1)) === 1 ? 'question' : 'questions'} at this list size, and only
                        about {maxComparisons(1000)} with 1,000 places.
                    </p>
                </section>
            </main>

            <section className="notes">
                <div className="card">
                    <h3>What's real here</h3>
                    <ul>
                        <li>Place lookup: a small built-in list of well-known spots first, then live OpenStreetMap search (rate-limited and cached). In production this would be Beli's own place database.</li>
                        <li>Ranking: pick a bucket, then answer this-or-that questions. A binary search places the visit in a handful of questions, even on a long list.</li>
                        <li>Scores stay inside each bucket's band, so a "loved" place always beats an "okay" one. The bands are illustrative, not Beli's formula.</li>
                        <li>The same conversation code runs the SMS version, so the two can't drift apart.</li>
                    </ul>
                </div>
                <div className="card">
                    <h3>Why it brings people back to the app</h3>
                    <p>
                        The text is the start of the log, not the whole of it. A quick text saves the visit before it's forgotten. The comparison
                        step, photos, friends and the list itself still live in the app, so every text is a reason to open it, not a reason to skip it.
                        It also keeps streaks alive, the habit Beli already sells Weekly Streak Restore for.
                    </p>
                </div>
                <div className="card">
                    <h3>Real texting, switched off</h3>
                    <p>
                        A Twilio webhook runs this same flow over SMS. It stays off until a number passes US carrier registration (A2P 10DLC). It
                        asks for consent first, honors STOP, HELP and DELETE, checks that every request really comes from Twilio, and stores only
                        the phone number and the entries a user creates.{' '}
                        <a href={REPO + '/tree/main/server'}>See the server code</a>.
                    </p>
                </div>
            </section>

            <footer className="foot muted small">
                {LIVE_SEARCH && (
                    <>
                        Place data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.{' '}
                    </>
                )}
                <a href={REPO}>Source on GitHub</a>.
            </footer>
        </div>
    );
}
