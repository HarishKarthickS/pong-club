# Multiplayer Pong

Minimal React, Vite, TypeScript, Node.js, Express, and Socket.IO starter. Gameplay is intentionally not implemented.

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
```

The root uses npm workspaces with one lockfile. No rooms, matchmaking, game loop,
physics, controls, scoring, or other gameplay logic is included.

## Validation and builds

```sh
npm run typecheck
npm run build
```

The build outputs are `client/dist` and `server/dist`. After building,
`npm start` runs the compiled backend. `npm run preview --workspace client`
previews the static frontend build; the development proxy is not part of that build.

For deployment, serve `client/dist` using a static host/reverse proxy that forwards
`/api` and `/socket.io` (including WebSocket upgrades) to the backend on the same origin.
The backend reads `PORT` from its environment and defaults to `3001`.
If changing that port during development, update both proxy targets in `client/vite.config.ts`.
