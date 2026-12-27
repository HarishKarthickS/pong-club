import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { io } from 'socket.io-client';
import { createPongServer } from '../src/createServer.mjs';

test('persistent host serves client, preserves API errors and accepts same-origin WebSockets', { timeout: 10000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'pong-host-'));
  await mkdir(join(directory, 'assets'));
  await writeFile(join(directory, 'index.html'), '<!doctype html><title>Pong fixture</title>');
  await writeFile(join(directory, 'assets', 'app.js'), 'window.pong = true;');
  const server = createPongServer({ clientDirectory: directory });
  const clients: ReturnType<typeof io>[] = [];
  t.after(async () => {
    clients.forEach(client => client.disconnect());
    await server.close();
    await rm(directory, { recursive: true, force: true });
  });
  server.httpServer.listen(0, '127.0.0.1');
  await once(server.httpServer, 'listening');
  const origin = `http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}`;
  for (const path of ['/', '/?room=ABCDEF', '/play']) {
    const response = await fetch(`${origin}${path}`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Pong fixture/);
  }
  assert.match(await (await fetch(`${origin}/assets/app.js`)).text(), /window.pong/);
  assert.deepEqual(await (await fetch(`${origin}/api/health`)).json(), { status: 'ok' });
  for (const path of ['/api/missing', '/assets/missing.js', '/assets/%2e%2e%2f%2e%2e%2fpackage.json']) {
    assert.equal((await fetch(`${origin}${path}`)).status, 404);
  }
  for (let index = 0; index < 2; index++) {
    const client = io(origin, { transports: ['websocket'], reconnection: false, autoConnect: false });
    clients.push(client);
      const connected = new Promise<void>((resolve, reject) => {
        client.once('connect', resolve);
        client.once('connect_error', reject);
      });
    client.connect();
    await connected;
  }
  const created = await clients[0].timeout(2000).emitWithAck('room:create', { name: 'Host', winningScore: 5 });
  assert.equal(created.ok, true);
  const joined = await clients[1].timeout(2000).emitWithAck('room:join', { name: 'Guest', code: created.room.code });
  assert.equal(joined.ok, true);
  assert.equal(joined.room.code, created.room.code);
});
