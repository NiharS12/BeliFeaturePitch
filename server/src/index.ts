import { randomUUID } from 'node:crypto';
import { ChainResolver, NominatimResolver, SampleResolver, type FlowState } from '@textin/core';
import { createApp } from './app';
import { loadConfig } from './config';
import { logEvent } from './log';
import { MemoryStore, type ConsentRecord, type RateWindow } from './stores';

const config = loadConfig();

// In-memory stores keep the demo to one process with no database. See docs/SCALING.md
// for the Redis/Postgres versions that let this run on many instances.
const deps = {
    config,
    consent: new MemoryStore<ConsentRecord>(),
    sessions: new MemoryStore<FlowState>(),
    seen: new MemoryStore<true>(50_000),
    rate: new MemoryStore<RateWindow>(),
    resolver: new ChainResolver([
        new SampleResolver(),
        new NominatimResolver({
            email: config.contactEmail || undefined,
            userAgent: 'BeliTextInDemo/0.2' + (config.contactEmail ? ' (' + config.contactEmail + ')' : ''),
        }),
    ]),
    now: Date.now,
    newId: randomUUID,
};

const server = createApp(config, deps).listen(config.port, () => {
    logEvent('server.started', { port: config.port, smsEnabled: config.smsEnabled });
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
        logEvent('server.stopping', { signal });
        server.close(() => process.exit(0));
    });
}
