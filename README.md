# Ludo King (2–6 Player Multiplayer)

Real-time multiplayer Ludo web game supporting **2, 3, 4, 5, and 6 players** with both **Classic 4-Arm** and **Hexagonal 6-Arm** boards, built with React, TypeScript, SVG, Express, and Socket.IO.

## Features
- **2–6 Players:**
  - **2–4 Players:** Classic 15×15 4-arm board (or optional Hexagonal 6-arm board).
  - **5–6 Players:** Symmetric Hexagonal 6-arm SVG board (78 outer track cells + 6 home-stretch lanes).
- **Real-Time Multiplayer (Socket.IO):**
  - Create or join rooms with a 6-character code or via the live waiting-room list.
  - Switch seat colors in the lobby and reconnect automatically if you refresh.
  - Optional heuristic AI bots to fill empty seats for solo or mixed human + bot matches.
- **Classic Rules:**
  - Roll `6` to deploy from base, bonus rolls on `6`, capture, or reaching home, three-consecutive-`6`s turn forfeit, Start & Star safe squares, exact roll into center home, and multi-rank finish standings.

## Getting Started

```bash
npm install
npm run dev
```

Or build and run the production server (binds to `0.0.0.0` for LAN play):

```bash
npm run build
PORT=3099 npm start
```

## Scripts
- `npm run dev` — Run Express + Socket.IO server (`3001`) and Vite dev client (`5173`) concurrently.
- `npm run build` — Build client (`dist/client`) and server (`dist/server`).
- `npm start` — Run compiled production server.
- `npm test` — Run Vitest engine and room manager tests.
- `npm run typecheck` — Type-check shared, server, and client TypeScript projects.
