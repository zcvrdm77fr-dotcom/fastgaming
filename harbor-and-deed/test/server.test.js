import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const token = () => randomBytes(32).toString('hex');

async function launch(path, shared = false) {
  const child = spawn(process.execPath, [shared ? '../railway.mjs' : 'server/index.js'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', DB_PATH: path, HARBOR_DB_PATH: path, DATA_DIR: path + '-kortteli', PUBLIC_ORIGIN: '', RENDER_EXTERNAL_URL: '' },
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
    const assets = ['/app.js', '/kortteli/shared/auction.js', '/kortteli/shared/auction.css', '/kortteli/shared/icons.js', '/kortteli/shared/harbor.svg', '/kortteli/shared/table.css', '/board.js', '/options.js', '/style.css', '/favicon.ico', '/memes/upi.webp', '/memes/lokki.webp'];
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
    const blocked = await post(app.origin, room + '/join', { token: guestToken });
    assert.equal(blocked.status, 403);
    const invite = host.state.inviteKey;
    const guest = await post(app.origin, room + '/join', { name: '  ', token: guestToken, invite });
    assert.equal(guest.status, 201);
    assert.equal(guest.state.players[1].name, 'Pelaaja 2');
    const guestRetry = await post(app.origin, room + '/join', { name: '  ', token: guestToken, invite });
    assert.equal(guestRetry.playerId, guest.playerId);
    for (const name of ['Sofia', 'Elias', 'Olivia', 'Onni']) {
      const member = await post(app.origin, room + '/join', { name, token: token(), invite });
      assert.equal(member.status, 201);
    }
    const seventh = await post(app.origin, room + '/join', { name: 'Emilia', token: token(), invite });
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

    const proposed = await post(app.origin, room + '/action', {
      revision: persisted.revision, type: 'proposeTrade', target: host.playerId,
      giveCash: 20, giveDeeds: [], takeCash: 0, takeDeeds: [],
    }, guestToken);
    assert.equal(proposed.status, 200);
    assert.equal(proposed.state.offer.from, guest.playerId);
    const accepted = await post(app.origin, room + '/action', {
      revision: proposed.state.revision, type: 'acceptTrade', offerId: proposed.state.offer.id,
    }, hostToken);
    assert.equal(accepted.status, 200);
    const out = await post(app.origin, room + '/action', {
      revision: accepted.state.revision, type: 'bankrupt', target: host.playerId,
    }, guestToken);
    assert.equal(out.status, 200);
    assert.equal(out.state.turn, host.playerId);
    assert.equal(out.state.players[0].bankrupt, false);
    assert.equal(out.state.players[1].bankrupt, true);
  } finally {
    for (const stream of streams) stream.close();
    await app.stop();
    await rm(dir, { recursive: true, force: true });
  }
});


test('the shared Railway entry point serves Kortteli and allows only the configured Pages origin', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fastgaming-test-'));
  const app = await launch(join(dir, 'game.sqlite'), true);
  const pages = 'https://zcvrdm77fr-dotcom.github.io';
  const base = app.origin + '/harbor-and-deed';
  try {
    assert.equal((await (await fetch(app.origin + '/api/status')).json()).game, 'kortteli');
    // Static Pages URLs and the gateway mount the same boards at different depths.
    for (const [page, directory] of [[app.origin + '/', 'shared/'], [base + '/', '../../kortteli/shared/']]) {
      const html = await (await fetch(page)).text();
      for (const [file, type] of [['table.css', 'text/css'], ['icons.js', 'javascript'], ['harbor.svg', 'image/svg+xml']]) {
        if (file !== 'harbor.svg') assert.ok(html.includes(directory + file));
        const response = await fetch(new URL(directory + file, page));
        assert.equal(response.status, 200);
        assert.ok(response.headers.get('content-type').includes(type));
      }
    }
    for (const prefix of ['/shared/', '/kortteli/shared/']) {
      for (const file of ['auction.js', 'auction.css']) {
        assert.equal((await fetch(app.origin + prefix + file)).status, 200);
      }
    }
    const health = await fetch(base + '/healthz', { headers: { Origin: pages } });
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('access-control-allow-origin'), pages);
    assert.equal((await health.json()).game, 'harbor-and-deed');
    const preflight = await fetch(base + '/api/rooms', { method: 'OPTIONS', headers: { Origin: pages } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), pages);
    const publicRoom = await fetch(base + '/api/rooms', {
      method: 'POST', headers: { Origin: pages, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token(), options: { maxPlayers: 8, privateRoom: false, map: 'islands' } }),
    });
    assert.equal(publicRoom.status, 201);
    assert.equal(publicRoom.headers.get('access-control-allow-origin'), pages);
    const created = await publicRoom.json();
    const lobby = await (await fetch(base + '/api/rooms', { headers: { Origin: pages } })).json();
    assert.equal(lobby.rooms[0].code, created.state.code);
    assert.equal(lobby.rooms[0].maxPlayers, 8);
    assert.equal(lobby.rooms[0].inviteKey, undefined);
    const denied = await fetch(base + '/api/rooms', { headers: { Origin: 'https://example.com' } });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
  } finally {
    await app.stop();
    await rm(dir, { recursive: true, force: true });
  }
});
