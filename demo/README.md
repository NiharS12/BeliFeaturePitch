# Web demo

Text a restaurant and what you thought. The demo finds the place, drafts the entry, and ranks the visit with a few this-or-that questions after you say whether you liked it.

The conversation logic lives in `../core` and is shared with the SMS server in `../server`. This folder is just the interface.

## Run it

From the repo root (needs Node 20+):

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # static site in demo/dist, works on any static host
```

## Files

- `src/App.tsx`: the text thread, draft card, reply buttons and ranked list
- `src/storage.ts`: saves the list in this browser only (guarded, because storage can be unavailable); never saves photos
- `src/styles.css`: styles
- `.env.example`: optional settings. `VITE_LIVE_SEARCH=false` turns off all network calls.

Beli's scoring formula isn't public, so the score ranges here are a guess. The comparison step follows how Beli's app works.
