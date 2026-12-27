import { createPongServer } from './createServer.mjs';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const port = Number(process.env.PORT ?? 3001);
const clientDirectory = fileURLToPath(new URL('../../client/dist/', import.meta.url));
if (process.env.NODE_ENV === 'production' && !existsSync(new URL('../../client/dist/index.html', import.meta.url))) {
  throw new Error('Built client missing. Run npm run build before npm start.');
}
const server = createPongServer({ clientDirectory });

server.httpServer.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

process.on('SIGINT', () => { void server.close(); });
process.on('SIGTERM', () => { void server.close(); });
