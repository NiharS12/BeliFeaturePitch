# Text-in logging demo

The web demo from the pitch. Text a restaurant and your take, and it finds the place, drafts the entry, and ranks the visit against your others with a few this-or-that questions inside a loved / okay / not-for-me bucket.

The conversation logic lives in `../core` and is shared with the SMS server in `../server`. This folder is only the web interface.

## Run it

From the repo root (needs Node 20+):

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # static site in demo/dist, works on any static host
```

## Files

- `src/App.tsx`: the chat, draft card, bucket and comparison buttons, and the ranked list
- `src/storage.ts`: saves the list in this browser only (guarded, because storage can be unavailable); never saves photos
- `src/styles.css`: layout and theme
- `public/hero.jpg`: header illustration (52 KB)
- `.env.example`: optional settings. `VITE_LIVE_SEARCH=false` turns off all network calls.

Beli's real scoring isn't public. The score bands here are illustrative; the ranking is modeled on Beli's compare step, not its formula.
