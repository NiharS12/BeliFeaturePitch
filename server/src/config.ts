export interface Config {
    /** Master switch. Off unless SMS_ENABLED=true, so a stray deploy never sends texts. */
    smsEnabled: boolean;
    twilioAuthToken: string;
    /** Public base URL Twilio calls, e.g. https://textin.example.com. Needed to check signatures. */
    publicUrl: string;
    port: number;
    /** Contact for OpenStreetMap's usage policy (User-Agent and `email` parameter). */
    contactEmail: string;
    /** A half-finished conversation resets after this much silence. */
    sessionTtlMs: number;
    /** Demo entries are deleted after this many days without activity (data minimization). */
    retentionDays: number;
    /** Per phone number, to cap cost and abuse. */
    rateLimitMax: number;
    rateLimitWindowMs: number;
    /** Set when running behind a load balancer or proxy so the original URL is used. */
    trustProxy: boolean;
}

function num(v: string | undefined, fallback: number): number {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
    const config: Config = {
        smsEnabled: env.SMS_ENABLED === 'true',
        twilioAuthToken: env.TWILIO_AUTH_TOKEN ?? '',
        publicUrl: (env.PUBLIC_URL ?? '').replace(/\/+$/, ''),
        port: num(env.PORT, 3000),
        contactEmail: env.CONTACT_EMAIL ?? '',
        sessionTtlMs: num(env.SESSION_TTL_MINUTES, 30) * 60_000,
        retentionDays: num(env.RETENTION_DAYS, 30),
        rateLimitMax: num(env.RATE_LIMIT_MAX, 30),
        rateLimitWindowMs: num(env.RATE_LIMIT_WINDOW_MINUTES, 10) * 60_000,
        trustProxy: env.TRUST_PROXY === 'true',
    };
    if (config.smsEnabled) {
        const missing = [
            !config.twilioAuthToken && 'TWILIO_AUTH_TOKEN',
            !config.publicUrl && 'PUBLIC_URL',
            !config.contactEmail && 'CONTACT_EMAIL',
        ].filter(Boolean);
        if (missing.length) throw new Error('SMS_ENABLED=true needs ' + missing.join(', '));
    }
    return config;
}
