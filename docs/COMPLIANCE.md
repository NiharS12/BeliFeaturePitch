# Compliance notes

These notes explain what the demo does and what a production version would still need. They are not legal advice. A production launch would need review by counsel and by Beli's privacy owner.

## Texting (US)

| Rule | What the demo does | Still needed for production |
| --- | --- | --- |
| **Consent (TCPA).** Automated texts need the person's consent. | The first inbound text gets a consent prompt, and nothing else happens until YES or START. The server records `status`, `consentVersion` and timestamps (`server/src/stores.ts`). Messages only ever go out as replies to the person's own text. | Keep consent records in a durable, append-only store. Show the same wording wherever the number is advertised. Keep each version of the wording. |
| **Opt-out keywords (CTIA, carriers).** STOP and its synonyms must work, and HELP must answer. | STOP, STOPALL, UNSUBSCRIBE, CANCEL, END, QUIT, OPTOUT and REVOKE all opt the person out, and the server stays silent afterwards. HELP and INFO always answer. START, YES and UNSTOP opt back in. "Start over" is RESTART, never CANCEL. | Turn on Twilio Advanced Opt-Out on the Messaging Service so the carrier-required confirmation text is sent. Also honor opt-out requests made in other reasonable ways, such as "please stop texting me", as current FCC rules expect. |
| **Program disclosures.** | The consent prompt and HELP reply name the program, say message and data rates may apply, say messages are reply-only, and point to HELP and STOP. | Add links to the terms and privacy policy, plus a support contact. |
| **Carrier registration (A2P 10DLC).** | `SMS_ENABLED` defaults to false. The webhook returns 503 while it's off, so no messages are sent or billed. | Register the brand and campaign. Throughput and filtering depend on the trust score. A toll-free number with toll-free verification is the alternative. |
| **Age.** | Not handled. | Decide the age requirement for the texting program with counsel. Beli's App Store rating is 12+. |

## Privacy (CCPA/CPRA, GDPR if offered abroad)

- **Data minimization.** The server stores only the phone number, the consent record, the conversation state and the entries the person creates. MMS photos are never downloaded; the server only records that one was attached.
- **Retention.** Entries and drafts are deleted after `RETENTION_DAYS` (default 30) without activity. Consent and opt-out records are kept, because they prove consent and prevent texting someone who opted out.
- **Access and deletion.** Texting DELETE erases the person's entries and draft right away. LIST shows what's stored.
- **Logs.** Logs record only event types and the last 4 digits of the phone number, never message text (`server/src/log.ts`).
- **Processors.** Twilio processes message content. Production would need Twilio's data processing addendum and a mention in the privacy policy.
- **Web demo.** The list is saved only in the visitor's own browser. Photos stay in memory and are never saved or uploaded. There are no cookies, analytics or third-party scripts.

## Map data

- Place search uses OpenStreetMap Nominatim under its usage policy: at most one request per second, cached results, and identification (an `email` parameter, plus a `User-Agent` on the server). For real traffic, use Beli's own place database or a paid geocoder.
- OpenStreetMap data is under the ODbL licence, so the demo shows "© OpenStreetMap contributors".

## Brand

The demo says plainly that it isn't affiliated with Beli. It uses no Beli logo, wordmark or app screenshots, and it never calls Beli's private APIs.
