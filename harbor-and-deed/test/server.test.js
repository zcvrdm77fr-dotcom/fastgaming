import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const token = () => randomBytes(32).toString('hex');

async function launch(path) {
  const child = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', DB_PATH: path, PUBLIC_ORIGIN: '', RENDER_EXTERNAL_URL: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const stopped = once(child, 'exit');
  let output = '';
  child.stderr.on('data', chunk => { output += chunk; });
  let origin;
  try {
    origin = await Promise.race([
      once(child.stdout, 'data').then(([chunk]) => chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]),
      stopped.then(() => { throw new Error(`Game server exited: ${output}`); }),
    ]);
    assert.ok(origin);
  } catch (error) {
    child.kill();
    throw error;
  }
  return {
    origin,
    async stop() { child.kill('SIGTERM'); await stopped; },
  };
}

async function post(origin, path, input, auth) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) headers.Authorization = `Bearer ${auth}`;
  const response = await fetch(origin + path, { method: 'POST', headers, body: JSON.stringify(input) });
  return { status: response.status, ...(await response.json()) };
}

async function openStream(origin, path, auth) {
  const controller = new AbortController();
  const response = await fetch(origin + path, {
    headers: { Authorization: `Bearer ${auth}` }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  return {
    async until(type, predicate = () => true) {
      while (true) {
        const boundary = buffer.indexOf('\n\n');
        if (boundary < 0) {
          const chunk = await reader.read();
          assert.equal(chunk.done, false);
          buffer += chunk.value;
          continue;
        }
        const message = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const match = /^event: ([a-z]+)\ndata: (.+)$/s.exec(message);
        if (!match || match[1] !== type) continue;
        const payload = JSON.parse(match[2]);
        if (predicate(payload)) return payload;
      }
    },
    close() { controller.abort(); },
  };
}

test('private six-player lobby, live updates, authorization, duplicate actions and restart recovery', { timeout: 15_000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'harbor-test-'));
  const path = join(dir, 'game.sqlite');
  let app = await launch(path);
  const streams = [];
  try {
    const home = await fetch(app.origin + '/');
    assert.equal(home.status, 200);
    assert.match(await home.text(), /Harbor &amp; Deed/);
    const assets = [
      '/app.js', '/board.js', '/style.css', '/naantali.webp', '/favicon.ico',
      '/peer-transport.js', '/browser-room.js', '/game.js', '/cards.js', '/room-state.js',
    ];
    await Promise.all(assets.map(async asset => {
      const result = await fetch(app.origin + asset, { method: 'HEAD' });
      assert.equal(result.status, 200, asset);
      assert.ok(Number(result.headers.get('content-length')) > 0, asset);
    }));
    const hostToken = token();
    const host = await post(app.origin, '/api/rooms', { token: hostToken });
    assert.equal(host.status, 201);
    assert.ok(host.state.code);
    assert.equal(host.state.players[0].name, 'Pelaaja 1');
    assert.equal(host.state.players[0].credential, undefined);
    assert.equal(host.state.decks, undefined);
    const room = `/api/rooms/${host.state.code}`;
    const createRetry = await post(app.origin, '/api/rooms', { token: hostToken });
    assert.equal(createRetry.state.code, host.state.code);
    const guestToken = token();
    const guest = await post(app.origin, room + '/join', { name: '  ', token: guestToken });
    assert.equal(guest.status, 201);
    assert.equal(guest.state.players[1].name, 'Pelaaja 2');
    const guestRetry = await post(app.origin, room + '/join', { name: '  ', token: guestToken });
    assert.equal(guestRetry.playerId, guest.playerId);
    for (const name of ['Sofia', 'Elias', 'Olivia', 'Onni']) {
      const member = await post(app.origin, room + '/join', { name, token: token() });
      assert.equal(member.status, 201);
    }
    const seventh = await post(app.origin, room + '/join', { name: 'Emilia', token: token() });
    assert.equal(seventh.status, 409);
    const rejected = await fetch(app.origin + room + '/stream', { headers: { Authorization: `Bearer ${token()}` } });
    assert.equal(rejected.status, 401);

    const hostStream = await openStream(app.origin, room + '/stream', hostToken);
    const guestStream = await openStream(app.origin, room + '/stream', guestToken);
    streams.push(hostStream, guestStream);
    const full = await hostStream.until('state');
    assert.equal(full.players.length, 6);
    await hostStream.until('presence', players => players.length === 2);
    const forbidden = await post(app.origin, room + '/action', { type: 'start', revision: full.revision }, guestToken);
    assert.equal(forbidden.status, 403);
    const started = await post(app.origin, room + '/action', { type: 'start', revision: full.revision }, hostToken);
    assert.equal(started.status, 200);
    await guestStream.until('state', state => state.status === 'playing');
    const emptyChat = await post(app.origin, room + '/chat', { message: '  ' }, guestToken);
    assert.equal(emptyChat.status, 400);
    const chat = await post(app.origin, room + '/chat', { message: 'Tervetuloa Naantaliin!' }, guestToken);
    assert.equal(chat.status, 200);
    assert.equal(chat.state.revision, started.state.revision);
    await hostStream.until('state', state => state.chatId === 1);
    const action = { type: 'roll', revision: started.state.revision };
    const repeated = await Promise.all([
      post(app.origin, room + '/action', action, hostToken),
      post(app.origin, room + '/action', action, hostToken),
    ]);
    assert.deepEqual(repeated.map(result => result.status).sort(), [200, 409]);
    const rolled = repeated.find(result => result.status === 200).state;
    assert.equal(rolled.dice.length, 2);
    const observed = await guestStream.until('state', state => state.revision === rolled.revision);
    assert.deepEqual(observed.dice, rolled.dice);

    for (const stream of streams) stream.close();
    await app.stop();
    app = await launch(path);
    const recovered = await openStream(app.origin, room + '/stream', guestToken);
    streams.push(recovered);
    const persisted = await recovered.until('state');
    assert.equal(persisted.revision, rolled.revision);
    assert.equal(persisted.chat[0].message, 'Tervetuloa Naantaliin!');
    assert.deepEqual(persisted.players, rolled.players);
  } finally {
    for (const stream of streams) stream.close();
    await app.stop();
    await rm(dir, { recursive: true, force: true });
  }
});
