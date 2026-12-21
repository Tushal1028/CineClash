# CineClash — Multiplayer 3D Movie Guessing Party Game

Working title: **CineClash**. 2–10 players, browser-based, server-authoritative.

## 1. Proposed architecture

```
 Browser (Next.js app router, React, TS, Tailwind)
 ├─ UI screens (Home, Join/Create, Lobby, Game, Reveal, Final)
 ├─ 3D layer (React Three Fiber): avatars, stage environment, reactions
 ├─ Drawing layer (HTML Canvas) — strokes streamed over socket
 ├─ Zustand store  ← single source of client truth, fed by socket events
 └─ socket client  ──────────────┐
                                 │ Socket.IO (WebSocket)
 Node server (Express + Socket.IO, TS)
 ├─ RoomManager      rooms by code, player sessions, reconnect tokens
 ├─ GameEngine       state machine: LOBBY → TURN[hints→draw→story] → REVEAL → … → FINAL
 ├─ TimerService     server-owned deadlines (clients render from `endsAt`)
 ├─ Scoring          time-weighted points, one award per player per movie
 ├─ GuessValidator   normalise + fuzzy match, answer never leaves server pre-reveal
 └─ MovieService     TMDB client (+ mock dataset fallback), filter → discover query
```

Key principles
- **Server authoritative.** Clients send intents (`guess`, `submit_hints`, `stroke`); the server validates, mutates state, broadcasts *sanitised* snapshots.
- **Answer secrecy.** The public room snapshot never contains the movie; only the clue giver receives it (`private:movie`), everyone gets it in `reveal`.
- **Timers.** Server emits `stage:start {stage, endsAt, serverNow}`; clients compute offset and render countdown locally. Server advances stages itself.
- **Reconnect.** Player gets a `playerToken` stored in localStorage; rejoin restores seat, score, and (if clue giver) private data. 30s grace before removal; turn is skipped if the clue giver is gone.
- **Single dev process.** A custom Node server hosts Next + Socket.IO, so `npm run dev` runs everything on one port.
- **Phased delivery.** Phase A: full frontend on mock data + simulated bots (`?mock=1`). Phase B: swap the mock transport for the real socket client behind the same store interface.

## 2. Folder structure

```
CineClash/
├─ package.json, tsconfig.json, tailwind.config.ts, next.config.mjs, .env.example
├─ server/
│  ├─ index.ts                 custom server (Next + Socket.IO)
│  ├─ socket/handlers.ts       event wiring
│  ├─ game/
│  │  ├─ RoomManager.ts
│  │  ├─ GameEngine.ts         state machine + timers
│  │  ├─ scoring.ts
│  │  ├─ guess.ts              normalisation / fuzzy match
│  │  └─ sanitize.ts           public vs private snapshots
│  └─ movies/
│     ├─ tmdb.ts               TMDB client
│     ├─ filters.ts            filter → TMDB params
│     └─ mockMovies.ts
├─ shared/                     imported by client AND server
│  ├─ types.ts                 Room, Player, Stage, Filters, events
│  ├─ events.ts                typed event names/payloads
│  └─ constants.ts             stage durations, limits
├─ src/
│  ├─ app/                     layout.tsx, page.tsx (screen router), globals.css
│  ├─ screens/                 Home, Setup, Lobby, Game, Reveal, Final
│  ├─ components/
│  │  ├─ three/                Stage, Avatar, AvatarCanvas, Confetti, Environment
│  │  ├─ game/                 Timer, StageBanner, GuessInput, HintPanels, Scoreboard
│  │  ├─ drawing/              DrawingCanvas, Toolbar
│  │  ├─ lobby/                PlayerSlot, RoomCode, FilterPanel
│  │  └─ ui/                   BigButton, Modal, Toast, Bubble
│  ├─ lib/                     socket.ts, store.ts (zustand), avatars.ts, sfx.ts
│  ├─ mock/                    mockTransport.ts, bots.ts, sampleMovies.ts
│  └─ hooks/                   useCountdown, useRoom, useSocketEvents
└─ public/                     fonts, textures
```

## 3. Dependencies

Runtime: `next`, `react`, `react-dom`, `typescript`, `socket.io`, `socket.io-client`, `three`, `@react-three/fiber`, `@react-three/drei`, `zustand`, `framer-motion`, `nanoid`, `zod`, `express`, `string-similarity` (or hand-rolled Levenshtein)
Dev: `tailwindcss`, `postcss`, `autoprefixer`, `tsx`, `@types/*`, `vitest`
Env: `TMDB_API_KEY` (server only), `PORT`.

## 4. Screen-by-screen plan

1. **Home** — R3F background stage with 5–6 procedural avatars bouncing, waving, high-fiving; big logo with glow; Play / Create Room / Join Room.
2. **Setup (Create/Join)** — username, avatar customiser (body colour, hair, outfit, accessory, face) with live rotating 3D preview; room-code entry; mini preview of the stage.
3. **Lobby** — circular "campfire" stage with avatars + nameplates + ready badges; room code with copy; host-only filter panel (industry multi-select, year presets/custom range, difficulty, genre); Start enabled when all ready and 4+ players.
4. **Game** — clue giver on a spotlight podium centre; others on arc seating; huge ring timer; stage banner with animated transitions; hint panels per stage; drawing canvas (colours, brush sizes, eraser, undo, clear; live stream to others); guess input with "close!" feedback; live scoreboard + reaction bursts.
5. **Reveal** — poster flips in, title/year/cast/genre, guess timeline (who, which stage, points), confetti, leaderboard delta animation.
6. **Final** — podium with 3D avatars, winner celebration, totals, Play Again / Return to Lobby.

Scoring: Stage 1 = 100 pts, Stage 2 = 70, Stage 3 = 40, plus a time bonus up to 30; clue giver earns 25 per correct guesser. One award per player per movie, enforced server-side.

## 5. Build order

1. Scaffold + shared types + design tokens
2. Procedural avatar system + Home screen
3. Setup + Lobby (mock room)
4. Game screen + drawing canvas + mock bots
5. Reveal + Final
6. Server: rooms, engine, scoring, guess validation
7. Socket client replaces mock transport; reconnect handling
8. TMDB integration + filters; tests for scoring/guess/engine
