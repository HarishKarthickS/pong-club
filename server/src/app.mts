import { createPongServer } from './createServer.mjs';

// Export the actual HTTP server so Vercel can handle Socket.IO upgrades as well
// as Express requests. The standalone entrypoint owns its own port listener.
const server = createPongServer();
export default server.httpServer;
