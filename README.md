# Multiplayer Pong

React, Vite, TypeScript, Node.js, Express, and Socket.IO project with a standalone,
server-authoritative Pong engine. The client currently shows connection status;
game rendering, controls, and multiplayer sessions are not implemented yet.

## Requirements

- Node.js 22.12+ (Node.js 24 LTS recommended)
- npm

## Development

From the project root:

```sh
npm install
npm run dev
```

Open http://localhost:5173. The page reports the Socket.IO connection status.
The backend runs on http://localhost:3001, with a health endpoint at `/api/health`.
Vite proxies `/api` and `/socket.io` to the backend, including WebSocket upgrades.

Run either process separately with `npm run dev:client` or `npm run dev:server`.
Both processes reload when their source files change.

## Structure

```text
client/               React UI and Vite configuration
  src/App.tsx         Starter page and connection status
  src/socket.ts       Socket.IO client instance
server/
  src/index.ts        Express HTTP server and Socket.IO connection lifecycle
  src/game/           State, physics, configuration, and fixed-step loop
  test/               Deterministic physics and loop tests
```

The root uses npm workspaces with one lockfile. Rooms and matchmaking are not included.

## Game engine

The server starts one simulation with neutral paddle inputs and stops its loop on
shutdown. Socket.IO currently handles connection lifecycle only; input events and
state broadcasts will be added with multiplayer session management.

- `game/config.ts` defines the 800 × 480 court, paddle and ball sizes, speeds,
  one-second serve delay, and 30 updates per second.
- `game/state.ts` creates independent state: paddles, ball, scores, serve, and tick.
- `game/physics.ts` exports `step(state, inputs, dt)`, which mutates the supplied
  state deterministically. Inputs are `-1` (up), `0` (neutral), or `1` (down).
  Positions use pixels; velocity uses pixels per second; `dt` uses seconds.
- `game/loop.ts` uses a monotonic clock and accumulator. Every update receives
  exactly `1 / 30` seconds even when the timer wakes early or late. Long stalls
  run at most five catch-up updates and discard excess elapsed time.

Each tick moves and clamps paddles before advancing the ball. Ball movement sweeps
to the earliest wall, paddle face, or goal, then consumes the remaining tick after
a bounce. This prevents fast balls from skipping through paddle faces. Paddle
collision checks use the paddle's final position for the tick and expand the
rectangle by the ball radius, a simple approximation around paddle corners.
Center hits return horizontally; edge hits reach up to 60 degrees, with constant
ball speed. Only the approaching paddle can return a ball.

A point is awarded when the entire ball crosses a horizontal boundary. The ball
and paddles reset, scores persist, and the next serve goes toward the player who
conceded. The serve uses a fixed 15-degree opening angle. Serve delays advance in
simulation time, with no separate timers or randomness. Scores have no winning
limit yet. After scoring, the serve delay begins with the next update.

Physics has no dependency on networking or clocks. Future Socket.IO handlers should
validate directional inputs and assign players; clients must never set positions,
ball velocity, or scores. The server will broadcast snapshots after simulation ticks.

## Validation and builds

```sh
npm test
npm run typecheck
npm run build
```

Tests cover paddle bounds, ball velocity, wall and paddle collisions, fast balls,
scoring, serve resets, repeatability, timer jitter, catch-up limits, and loop lifecycle.

The build outputs are `client/dist` and `server/dist`. After building,
`npm start` runs the compiled backend. `npm run preview --workspace client`
previews the static frontend build; the development proxy is not part of that build.

For deployment, serve `client/dist` using a static host/reverse proxy that forwards
`/api` and `/socket.io` (including WebSocket upgrades) to the backend on the same origin.
The backend reads `PORT` from its environment and defaults to `3001`.
If changing that port during development, update both proxy targets in `client/vite.config.ts`.
