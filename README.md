# CineClash 🎬

Multiplayer movie-guessing party game (2–10 players). Hint it → draw it → tell it.

## Run

```bash
npm install
cp .env.example .env.local   # optional: add TMDB_API_KEY for real movies/posters
npm run dev                  # Next.js + Socket.IO on http://localhost:3000
```

Open the URL in several tabs/devices (each tab gets its own seat) and create/join a room.
`http://localhost:3000/?mock=1` plays offline against simulated bots (no server needed).

Production: `npm run build && npm start`. Tests: `npm test`.

## Architecture

- `shared/` – types, constants, scoring, guess matching, sample movies (used by client AND server)
- `server/` – custom Node server (Next + Socket.IO). `game/GameRoom.ts` is the authoritative state machine
  (timers, answer, scoring, validation); `game/Registry.ts` owns rooms + per-player broadcasts;
  `socket/handlers.ts` wires sockets; `movies/tmdb.ts` talks to TMDB (falls back to the sample set).
- `src/` – React UI. `lib/transport.ts` is the interface the screens use; `socketTransport.ts` (real) and
  `mock/mockTransport.ts` (offline) implement it.

## Server guarantees

- The movie title only ever reaches the clue giver (as `turn.secret`) and everyone at reveal; each player gets a
  personalised snapshot, never a shared broadcast.
- Guesses are validated server-side; a player scores at most once per movie; the typed text of a correct guess is never shown.
- Stage timers run on the server; clients render countdowns from server timestamps corrected for clock skew.
- Reconnect: the seat token lives in `sessionStorage`; a refresh restores score, seat and (for the clue giver) the secret.
  Lobby seats are freed after 30 s offline; a clue giver offline for 30 s has their turn skipped.

## Deploy for free (Render)

One free Render web service runs the whole thing (Next.js pages + Socket.IO game server) on one URL.

1. Push this folder to a GitHub repository (`.env.local` is git-ignored, so your TMDB key is not uploaded).
2. On https://render.com → **New → Blueprint** → pick the repo. It reads `render.yaml`.
3. When asked, paste your `TMDB_API_KEY` (leave it empty to use the built-in 25-movie sample set).
4. Wait for the build, then open `https://<your-service>.onrender.com` and share it.

Notes: the free plan sleeps after ~15 min without traffic (first visit then takes ~30–60 s to wake up and
any open rooms are lost, because rooms live in memory). Run a single instance only.
