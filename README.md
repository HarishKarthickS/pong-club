# Pong Club

Two-player Pong built with React, Vite, TypeScript, Express, and Socket.IO.
Create a private room, invite a friend, ready up, and play on an HTML5 canvas.
The Node.js server owns all physics, paddle positions, ball state, and scores.

**[Play the deployed demo →](https://pong-club-play.onrender.com)**

The live demo uses one free Render game process. Rooms are in memory and reset on sleep, restart or redeploy. The former Vercel URL redirects here.

## Requirements

- Node.js 22.12+ (Node.js 24 LTS recommended)
- npm

## Development

From the project root:

```sh
npm install
npm run dev
```

Open http://localhost:5173 in two browser tabs or windows to play locally.
The backend runs on http://localhost:3001, with a health endpoint at `/api/health`.
Vite proxies `/api` and `/socket.io` to the backend, including WebSocket upgrades.

Run either process separately with `npm run dev:client` or `npm run dev:server`.
Both processes reload when their source files change.

## Playing together

1. Enter a name, choose first to 5, 7, or 11 points, and create a room. The server
   assigns the first available paddle. The default is 7 points.
2. Use **Copy code** to share only the six-character room code, or **Copy invite**
   to share a complete join link. If clipboard access is unavailable, select the
   provided text to copy it manually.
3. The second player joins with their own name. Rooms hold exactly two players.
4. Both players select **I’m ready**. This starts a fresh game with a one-second serve delay.
5. Hold **W / S** or **↑ / ↓** to move your assigned paddle. On touchscreens,
   hold the up/down buttons below the court. Send the ball past your rival to score.

The server stops the match at the target score and shows both players the final
result. Either player can select **Rematch** or cancel their request. When both
accept, the score resets in the same room and the first serve switches sides.
Leaving or disconnecting releases your seat and returns your opponent to a reset
lobby. A reconnect prefills the previous room code on the welcome screen, where
you can rejoin if the room still exists. Empty rooms are removed. Server restarts
clear all rooms.

The sun/moon switch in the header changes between light and dark themes. Your
choice is remembered locally and synchronized across open tabs. Before you choose,
the app follows your system preference; the theme is applied before the page paints.

Use **Focus court** above the match to enter fullscreen on supported browsers;
select **Exit fullscreen** or press **Escape** to return. The responsive court
keeps its drawn boundaries aligned with the server's playing area. The welcome
screen's decorative rally is synchronized so each bounce meets a paddle face,
and respects your reduced-motion preference.

To play on two devices on your local network, run the server in one terminal and
expose Vite in another:

```sh
npm run dev:server
npm run dev --workspace client -- --host 0.0.0.0
```

Open `http://<your-computer-LAN-IP>:5173` on both devices, allowing the development
port through your firewall if needed. Invites use the address you opened; a
`localhost` invite only works on the same computer. On HTTP LAN addresses where
clipboard access is unavailable, the copy button shows the code to share manually.

## Structure

```text
client/               React UI and Vite configuration
  src/App.tsx         Welcome screen, room lobby, and match interface
  src/useRoom.ts      Socket connection, room actions, and acknowledgement handling
  src/usePaddleControls.ts  Keyboard/touch input and held-input heartbeat
  src/GameCanvas.tsx  Rendering and interpolation of server snapshots
  src/socket.ts       Typed Socket.IO client instance
server/
  src/index.mts        Server startup and shutdown
  src/createServer.mts Express and Socket.IO server factory
  src/app.mts          Vercel HTTP server export
  src/rooms.mts        Room membership, input validation, and state broadcasts
  src/game/           State, physics, configuration, and fixed-step loop
  test/               Physics, timing, and real multi-client integration tests
shared/
  protocol.d.ts       Type-only state and event contract, with no runtime code
```

The root uses npm workspaces with one lockfile. There is no database, account
system, public matchmaking, or spectator mode. Rooms live in one server process.

## Networking and authority

Socket identity determines paddle ownership. A client can send **only** its movement
direction (`-1`, `0`, or `1`); it cannot select another player's paddle or submit
positions, ball velocity, or scores. The server validates primitive input values,
names, room codes, room capacity, membership, and readiness at runtime.

| Event | Direction | Purpose |
| --- | --- | --- |
| `room:create` | Client → server | Name and optional point target → room state and assigned side |
| `room:join` | Client → server | Name and code → acknowledged room state and assigned side |
| `room:ready` | Client → server | Set this socket's readiness for the first match or a rematch |
| `room:leave` | Client → server | Release this socket's seat |
| `player:input` | Client → server | Numeric movement direction, applied to this socket's paddle |
| `room:state` | Server → clients | Authoritative snapshot, sent only to members of that room |

Room actions use acknowledgements with success/error results. The client disables
actions while pending and handles four-second timeouts by reconnecting, releasing
any uncertain membership. There is no client-to-server state-write event. Extra
state fields sent in an input object are rejected; unknown state events have no handler.

Held inputs refresh every 200 ms. Key release, window blur, hiding the page, opening
instructions, or leaving play sends neutral input. The server expires inputs after
one second without a refresh. Input frequency cannot increase paddle speed because
physics consumes only the latest direction once per simulation tick.

Each active room receives a state snapshot after every fixed update (30 per second).
The canvas uses `requestAnimationFrame` and interpolates one snapshot behind for
smooth display. It does not predict physics or alter local authoritative state.
Score changes and new rallies snap to the new state rather than interpolating resets.

## Game engine

One fixed-step scheduler advances independent games only while their rooms are
playing. Waiting rooms pause their simulation. Shutdown stops the scheduler and
closes Socket.IO and its underlying HTTP server.

- `game/config.mts` defines the 800 × 480 court, paddle and ball sizes, speeds,
  one-second serve delay, and 30 updates per second.
- `game/state.mts` creates independent state: paddles, ball, scores, serve, and tick.
- `game/physics.mts` exports `step(state, inputs, dt)`, which mutates the supplied
  state deterministically. Inputs are `-1` (up), `0` (neutral), or `1` (down).
  Positions use pixels; velocity uses pixels per second; `dt` uses seconds.
- `game/loop.mts` uses a monotonic clock and accumulator. Every update receives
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
simulation time, with no separate timers or randomness. After scoring, the serve
delay begins with the next update. The room manager freezes the final snapshot
when a player reaches the match's point target.

Physics has no dependency on networking or clocks. `rooms.mts` passes validated
directional inputs to the engine and publishes the resulting state.

## Validation and builds

```sh
npm test
npm run typecheck
npm run build
```

Tests cover paddle bounds, ball velocity, wall and paddle collisions, fast balls,
scoring, serve resets, repeatability, timer jitter, catch-up limits, and loop lifecycle.
Socket.IO integration tests use an ephemeral localhost port and real clients to
verify assignments, full-room rejection, ownership, forged-state rejection,
expired-input recovery, room isolation, disconnects, seat reuse, and room cleanup.
They also verify point-target validation, the final score on both clients, the
frozen result, rematch cancellation, and a reset with the opposite opening serve.

Browser checks cover the two-player create/join/ready flow, canvas paddle ownership
under keyboard input, leaving, exact clipboard contents, manual copy fallback,
theme persistence and tab synchronization, and desktop/mobile layouts. Temporary browser
artifacts are ignored under `output/playwright/` and `.playwright-cli/`.

The lockfile uses an `engine.io-client` release that supports the patched
`ws` version used by the server. The browser uses its native WebSocket interface.
Run `npm ci` to install the locked versions and `npm audit --omit=dev` to check
runtime dependencies before release.

The build outputs are `client/dist` and `server/dist`. After building,
`npm start` runs the compiled backend and serves `client/dist` on the same origin.
Production startup refuses to run if the built client is missing. `npm run preview --workspace client`
previews the static frontend build; the development proxy is not part of that build.

For standalone deployment, run `npm run build` then `npm start`. The single Node process
serves the client, `/api/health`, and `/socket.io`, including WebSocket upgrades. Invite
query parameters and extensionless client routes receive the app; unknown API routes and
missing asset files return 404. A separate static host/reverse proxy can also forward
`/api` and `/socket.io` to this backend on the same origin.
The backend reads `PORT` from its environment and defaults to `3001`.
If changing that port during development, update both proxy targets in `client/vite.config.ts`.

## Single-process Render demo

The checked-in `render.yaml` describes one **free** Node web service, with no database,
disk, Redis, or paid resources. Import this repository as a Blueprint with its root at
the repository root, or use the same settings for an existing dedicated Pong web service:

- Build: `npm ci --include=dev && npm run build`
- Start: `npm start`
- Health check: `/api/health`
- Environment: `NODE_ENV=production`, `NODE_VERSION=24`; Render supplies `PORT`.

No secrets or frontend API URL are required. The browser connects to its page origin.
Keep a single instance: both players must reach the same authoritative room process.
Free services can sleep while idle; wait for the service to wake before creating a room.
Rooms and matches disappear on sleep, restart, or redeploy. This is suitable for a
casual demo, without a guarantee of uninterrupted availability or persistent rooms.

After deploying, open the service URL, check `/api/health`, and use two independent
browser sessions to create/join a room, ready up, move both paddles, finish a match,
request/cancel/accept a rematch, and leave. Check a copied invite opens that same
service origin on another device. The existing Vercel deployment configuration and
entrypoint remain available; the persistent host is an alternative deployment path.

## Vercel services

The root `vercel.json` configures one project with two services: `client` (Vite,
`client/`) and `server` (Express, `server/`). Import the repository with the project
root at the repository root so Vercel sees the service configuration, npm workspace
lockfile, and shared type declarations. Build settings live inside each service.

Public routing preserves the original request path:

- `/api/*` → `server`, including the existing `/api/health` route.
- `/socket.io` and `/socket.io/*` → `server`, including WebSocket upgrades.
- All remaining paths → `client`, including static assets and `?room=` invites.

The server's Vercel source entrypoint is `server/src/app.mts`, which exports the actual
HTTP server with Express and Socket.IO attached, without starting a standalone
port listener. Explicit `.mts` / `.mjs` extensions keep server modules unambiguous
when Vercel relocates their package metadata. `.vercelignore` excludes local build
outputs so every deployment builds fresh sources instead of uploading stale files.
`server/src/index.mts` remains the standalone development/production
entrypoint. The browser connects to its own origin with the explicit `/socket.io`
path and WebSocket-only transport, as required by Vercel's Socket.IO support.

No internal bindings are declared: the browser calls the public server route;
neither service runs a function that calls the other service internally. A static
Vite build cannot consume runtime binding variables. Do not set or expose a
`VITE_SERVER_URL` containing an internal binding URL. If a future server-side
caller is added, declare its binding on that calling service and read the injected
variable at function runtime, never in Vite build config or middleware.

Test the Vercel routing from the repository root with a current, authenticated CLI:

```sh
npx vercel dev
```

Vercel supplies per-service ports; the Vite config honors `PORT` and disables its
standalone localhost proxies under Vercel. Open the address printed by Vercel and
test creating/joining a room in two tabs, readiness, movement, and `/api/health`.
`npm run dev` remains available for the original local workflow.

**Deployment limitation:** rooms, inputs, and the authoritative game loop currently
live inside one Node.js process. Vercel can route connections to different function
instances, terminate connections at the maximum duration, and replace instances on
deployments. This configuration does not provide durable/shared matchmaking or
guarantee that both players reach the same room owner. Reliable scaled gameplay
requires external room coordination and an authoritative owner per room, or a
dedicated persistent game-server host. No Redis, owner coordination, or architecture
migration is included in this configuration change.

References: [Services](https://vercel.com/docs/services),
[runtime-only bindings](https://vercel.com/docs/services/bindings), and
[Socket.IO and distributed state](https://vercel.com/docs/functions/websockets).
