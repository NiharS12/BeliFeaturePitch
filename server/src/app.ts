import express from 'express';
import twilio from 'twilio';
import type { Config } from './config';
import { logEvent, maskPhone } from './log';
import { handleInbound, type Deps } from './sms';

export function createApp(config: Config, deps: Deps) {
    const app = express();
    app.disable('x-powered-by');
    app.set('trust proxy', config.trustProxy);

    app.get('/healthz', (_req, res) => {
        res.json({ ok: true, smsEnabled: config.smsEnabled });
    });

    app.post('/sms', express.urlencoded({ extended: false, limit: '20kb' }), async (req, res) => {
        // Off by default: answer with an error so Twilio sends nothing and nothing is billed.
        if (!config.smsEnabled) {
            res.status(503).type('text/plain').send('SMS demo is switched off.');
            return;
        }

        // Only trust requests Twilio really signed. Uses the public URL, since proxies rewrite the host.
        const signature = req.get('x-twilio-signature') ?? '';
        const url = config.publicUrl + req.originalUrl;
        if (!twilio.validateRequest(config.twilioAuthToken, signature, url, req.body ?? {})) {
            logEvent('sms.rejected', { reason: 'bad-signature' });
            res.status(403).end();
            return;
        }

        const from = String(req.body.From ?? '');
        const twiml = new twilio.twiml.MessagingResponse();
        try {
            const outcome = await handleInbound(
                {
                    from,
                    body: String(req.body.Body ?? ''),
                    numMedia: Number(req.body.NumMedia ?? 0) || 0,
                    messageSid: String(req.body.MessageSid ?? ''),
                },
                deps,
            );
            // MessagingResponse XML-escapes the text, so "Bread & Butter" can't break the reply.
            if (outcome.reply) twiml.message(outcome.reply);
            logEvent('sms.handled', { from: maskPhone(from), kind: outcome.kind, replied: Boolean(outcome.reply) });
        } catch (err) {
            // Answer 200 with no message so Twilio doesn't retry into the same failure.
            logEvent('sms.error', { from: maskPhone(from), error: err instanceof Error ? err.message : 'unknown' });
        }
        res.type('text/xml').send(twiml.toString());
    });

    return app;
}
