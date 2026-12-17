import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { settings } from '../public/board.js';
import { roomOptions } from '../public/options.js?v=1.4.0';
import { appendChat, displayName, publicState } from '../public/room-state.js';
import { applyAction, expireDecision, GameError, joinRoom, makePlayer, makeRoom, playBotDecision, requireThat } from '../public/game.js?v=1.4.0';

const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';
const appUrl = process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL;
const origin = appUrl ? new URL(appUrl).origin : null;
const pagesOrigin = process.env.HARBOR_PAGES_ORIGIN ? new URL(process.env.HARBOR_PAGES_ORIGIN).origin : null;
const trustProxy = process.env.TRUST_PROXY === '1';
const dbPath = process.env.DB_PATH === ':memory:' ? ':memory:' : resolve(process.env.DB_PATH ?? `${root}/data/harbor.sqlite`);
const maxRooms = Number(process.env.MAX_ROOMS ?? 500);
const day = 86_400_000;
const maxStreams = 2;
const maxBody = 8192;
const limitWindow = 60_000;
if (!Number.isSafeInteger(maxRooms) || maxRooms < 1) throw new Error('MAX_ROOMS must be a positive integer.');

if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
const db = new DatabaseSync(dbPath);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = FULL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS rooms (
    code TEXT PRIMARY KEY,
    state TEXT NOT NULL
  ) STRICT;
`);
const writeRoom = db.prepare('INSERT INTO rooms (code, state) VALUES (?, ?) ON CONFLICT(code) DO UPDATE SET state = excluded.state');
const deleteRoom = db.prepare('DELETE FROM rooms WHERE code = ?');
const rooms = new Map(db.prepare('SELECT code, state FROM rooms').all().map(row => {
  const room = JSON.parse(row.state);
  if (room.schema !== 1) throw new Error(`Unsupported room schema for ${row.code}.`);
  return [row.code, room];
}));
const streams = new Map();
const rate = new Map();

const staticTypes = {
  '/': 'text/html; charset=utf-8',
  '/kortteli/shared/auction.js': 'text/javascript; charset=utf-8',
  '/kortteli/shared/auction.css': 'text/css; charset=utf-8',
  '/game.js': 'text/javascript; charset=utf-8',
  '/solo.js': 'text/javascript; charset=utf-8',
  '/cards.js': 'text/javascript; charset=utf-8',
  '/art.js': 'text/javascript; charset=utf-8',
  '/dice.js': 'text/javascript; charset=utf-8',
  '/sound.js': 'text/javascript; charset=utf-8',
  '/invite.js': 'text/javascript; charset=utf-8',
  '/shared/icons.js': 'text/javascript; charset=utf-8',
  '/shared/table.css': 'text/css; charset=utf-8',
  '/shared/harbor.svg': 'image/svg+xml',
  '/app.js': 'text/javascript; charset=utf-8',
  '/board.js': 'text/javascript; charset=utf-8',
  '/options.js': 'text/javascript; charset=utf-8',
  '/memes/upi.webp': 'image/webp',
  '/memes/lokki.webp': 'image/webp',
  '/style.css': 'text/css; charset=utf-8',
  '/naantali.webp': 'image/webp',
  '/favicon.ico': 'image/x-icon',
};

const security = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const digest = value => createHash('sha256').update(value).digest('hex');
const credentialPattern = /^[a-f0-9]{64}$/;
const event = (type, data) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;

function send(res, status, data) {
  res.writeHead(status, { ...security, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function broadcast(code, payload) {
  for (const stream of streams.get(code) ?? []) {
    if (stream.res.writableLength > 128_000) stream.res.destroy();
    else stream.res.write(payload);
  }
}

function presence(code) {
  return [...new Set([...(streams.get(code) ?? [])].map(stream => stream.playerId))];
}

function commit(room, { gameplay = true, refresh = true } = {}) {
  room.sequence++;
  if (gameplay) room.revision++;
  if (refresh) room.updatedAt = Date.now();
  writeRoom.run(room.code, JSON.stringify(room));
  rooms.set(room.code, room);
  const channel = streams.get(room.code);
  for (const stream of channel ?? []) {
    if (!room.players.some(player => player.id === stream.playerId)) {
      channel.delete(stream);
      stream.res.end(event('removed', {}));
    }
  }
  broadcast(room.code, event('state', publicState(room)));
  broadcast(room.code, event('presence', presence(room.code)));
}

function allow(key, limit) {
  const now = Date.now();
  let bucket = rate.get(key);
  if (!bucket || bucket.until < now) {
    requireThat(rate.size < 30_000 || rate.has(key), 'The service is busy. Please retry shortly.', 429);
    bucket = { count: 0, until: now + limitWindow };
    rate.set(key, bucket);
  }
  requireThat(++bucket.count <= limit, 'Too many requests. Try again in a minute.', 429);
}

function address(req) {
  const forwarded = trustProxy ? req.headers['x-forwarded-for']?.split(',').at(-1)?.trim() : null;
  return forwarded || req.socket.remoteAddress || 'unknown';
}

function authenticate(room, req) {
  const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  requireThat(token, 'A seat credential is required.', 401);
  const credential = digest(token);
  const player = room.players.find(member => member.credential === credential);
  requireThat(player, 'Your saved seat is unavailable. Rejoin if the lobby is open.', 401);
  return player;
}

async function body(req) {
  requireThat(req.headers['content-type']?.split(';')[0].trim() === 'application/json', 'Send JSON.', 415);
  requireThat(!req.headers['content-length'] || Number(req.headers['content-length']) <= maxBody, 'Request is too large.', 413);
  const chunks = [];
  let size = 0;
  let oversized = false;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBody) oversized = true;
    if (!oversized) chunks.push(chunk);
  }
  requireThat(!oversized, 'Request is too large.', 413);
  let result;
  try {
    result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new GameError('Invalid JSON.');
  }
  requireThat(result && typeof result === 'object' && !Array.isArray(result), 'Expected a JSON object.');
  return result;
}

function sessionData(room, player) {
  return { playerId: player.id, state: publicState(room) };
}

function openStream(res, room, player) {
  const channel = streams.get(room.code) ?? new Set();
  requireThat([...channel].filter(stream => stream.playerId === player.id).length < maxStreams, 'Close another tab for this room to reconnect.', 429);
  streams.set(room.code, channel);
  const stream = { res, playerId: player.id };
  channel.add(stream);
  res.writeHead(200, {
    ...security, 'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-store, no-transform', 'X-Accel-Buffering': 'no',
    Connection: 'keep-alive',
  });
  res.write(event('state', publicState(room)));
  broadcast(room.code, event('presence', presence(room.code)));
  res.on('close', () => {
    channel.delete(stream);
    if (!channel.size) streams.delete(room.code);
    else broadcast(room.code, event('presence', presence(room.code)));
  });
}

function syncExpired(room, now) {
  if (room.status !== 'playing' || room.deadline > now) return room;
  const next = structuredClone(room);
  if (expireDecision(next, now)) commit(next, { refresh: false });
  return next;
}

export async function handleHarborRequest(req, res) {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    const method = req.method;
    const ip = address(req);
    const browserOrigin = req.headers.origin;
    const external = Boolean(pagesOrigin && (browserOrigin === pagesOrigin ||
      (pagesOrigin === 'https://zcvrdm77fr-dotcom.github.io' && browserOrigin === 'https://nlimonopoly.space')));
    if (external) {
      res.setHeader('Access-Control-Allow-Origin', browserOrigin);
      res.setHeader('Access-Control-Expose-Headers', 'Date');
      res.setHeader('Vary', 'Origin');
    }
    if ((method === 'GET' || method === 'HEAD') && path === '/healthz') {
      return send(res, 200, { ok: true, game: 'harbor-and-deed' });
    }
    const artwork = /^\/(?:(?:memes|kohteet)\/[a-z0-9-]+|naantali-2010|naantali-8k|satama)\.webp$/.test(path);
    if ((method === 'GET' || method === 'HEAD') && (Object.hasOwn(staticTypes, path) || artwork)) {
      const file = path === '/' ? 'index.html' : path.slice(1);
      let data;
      try {
        data = readFileSync(file.startsWith('kortteli/shared/') ? `${root}/../${file}` : `${root}/public/${file}`);
      } catch (error) {
        if (error.code === 'ENOENT') return send(res, 404, { error: 'Tiedostoa ei löytynyt.' });
        throw error;
      }
      res.writeHead(200, {
        ...security, 'Content-Type': artwork ? 'image/webp' : staticTypes[path], 'Content-Length': data.length,
        'Cache-Control': path === '/' ? 'no-cache' : 'public, max-age=300',
      });
      return res.end(method === 'HEAD' ? undefined : data);
    }
    const route = path.match(/^\/api\/rooms\/([r0-9a-f][0-9a-f]{11})\/(join|stream|action|chat)$/i);
    const create = path === '/api/rooms';
    requireThat(create || route, 'Sivua ei löytynyt.', 404);
    allow(`ip:${ip}`, 360);
    const expectedOrigin = origin ?? `${req.socket.encrypted || process.env.RAILWAY_PUBLIC_DOMAIN ? 'https' : 'http'}://${req.headers.host}`;
    requireThat(external || (req.headers['sec-fetch-site'] !== 'cross-site' && (!browserOrigin || browserOrigin === expectedOrigin)),
      'Pyyntö ei tullut pelisivulta.', 403);
    if (method === 'OPTIONS' && external) {
      res.writeHead(204, {
        'Access-Control-Allow-Methods': create ? 'GET, POST' : route[2].toLowerCase() === 'stream' ? 'GET' : 'POST',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '600',
      });
      return res.end();
    }
    if (create && method === 'GET') {
      const openRooms = [...rooms.values()]
        .filter(room => room.status === 'lobby' && room.players.length > 0 && !roomOptions(room).privateRoom && room.players.length < roomOptions(room).maxPlayers)
        .sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 30)
        .map(room => ({
          code: room.code, players: room.players.length, maxPlayers: roomOptions(room).maxPlayers,
          map: roomOptions(room).map, host: room.players.find(player => player.id === room.host)?.name ?? '',
        }));
      return send(res, 200, { rooms: openRooms });
    }
    if (create) {
      requireThat(method === 'POST', 'Toimintoa ei tueta.', 405);
      allow(`create:${ip}`, 12);
      const input = await body(req);
      const name = displayName(input.name);
      requireThat(credentialPattern.test(input.token ?? '') && typeof input.token === 'string', 'Invalid seat credential.');
      const credential = digest(input.token);
      const existing = [...rooms.values()].find(room => room.players.some(player => player.credential === credential));
      if (existing) return send(res, 200, sessionData(existing, existing.players.find(player => player.credential === credential)));
      requireThat(rooms.size < maxRooms, 'The service has reached its room limit. Try again later.', 503);
      let code;
      do { code = 'R' + randomBytes(6).toString('hex').slice(1).toUpperCase(); } while (rooms.has(code));
      const player = makePlayer(name, credential, 0, input.color ?? 0);
      const room = makeRoom(code, player, Date.now(), input.options, randomBytes(16).toString('hex'));
      commit(room);
      return send(res, 201, sessionData(room, player));
    }

    const code = route[1].toUpperCase();
    const operation = route[2].toLowerCase();
    requireThat(method === (operation === 'stream' ? 'GET' : 'POST'), 'Method not allowed.', 405);
    requireThat(rooms.has(code), 'Huonetta ei löytynyt. Tarkista kutsulinkki.', 404);
    if (operation === 'stream') {
      const room = rooms.get(code);
      return openStream(res, room, authenticate(room, req));
    }
    const input = await body(req);
    let room = rooms.get(code);
    requireThat(room, 'This room expired.', 404);
    if (operation === 'join') {
      allow(`join:${ip}`, 40);
      const name = displayName(input.name, room.players);
      requireThat(credentialPattern.test(input.token ?? '') && typeof input.token === 'string', 'Invalid seat credential.');
      const credential = digest(input.token);
      const existing = room.players.find(player => player.credential === credential);
      if (existing) return send(res, 200, sessionData(room, existing));
      requireThat(!roomOptions(room).privateRoom || !room.inviteKey || input.invite === room.inviteKey,
        'Tähän yksityiseen huoneeseen tarvitaan koko kutsulinkki.', 403);
      room = structuredClone(room);
      const seat = Array.from({ length: settings.maxPlayers }, (_, index) => index)
        .find(index => !room.players.some(member => member.seat === index));
      const player = makePlayer(name, credential, seat, input.color ?? seat);
      joinRoom(room, player);
      room.host ??= player.id;
      commit(room);
      return send(res, 201, sessionData(room, player));
    }
    const player = authenticate(room, req);
    if (operation === 'chat') {
      allow(`chat:${player.id}`, 20);
      const next = structuredClone(room);
      appendChat(next, player, input.message, Date.now());
      commit(next, { gameplay: false });
      return send(res, 200, { state: publicState(next) });
    }

    allow(`action:${player.id}`, 90);
    room = syncExpired(room, Date.now());
    if (room.revision !== input.revision) {
      return send(res, 409, { error: 'The game changed. Review the current turn and try again.', state: publicState(room) });
    }
    requireThat(typeof input.type === 'string', 'Choose an action.');
    const next = structuredClone(room);
    if (input.type === 'configure') next.inviteKey ??= randomBytes(16).toString('hex');
    applyAction(next, player.id, input, Date.now());
    commit(next);
    return send(res, 200, { state: publicState(next) });
  } catch (error) {
    if (!(error instanceof GameError)) console.error(error);
    if (res.destroyed || res.writableEnded) return;
    if (res.headersSent) return res.end();
    send(res, error instanceof GameError ? error.status : 500,
      { error: error instanceof GameError ? error.message : 'Something went wrong on the server.' });
  }
}

function sweep() {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const age = now - room.updatedAt;
    const ttl = room.status === 'playing' ? 7 * day : room.status === 'finished' ? 3 * day : day;
    if (age > ttl && !streams.get(code)?.size) {
      deleteRoom.run(code);
      rooms.delete(code);
    } else {
      const current = syncExpired(room, now);
      if (current.status === 'playing' && current.players.some(player => player.bot && !player.bankrupt)) {
        const next = structuredClone(current);
        if (playBotDecision(next, now)) commit(next, { refresh: false });
      }
    }
  }
}
sweep();
const clock = setInterval(() => {
  try { sweep(); } catch (error) { console.error('Room maintenance failed', error); }
}, 1000);
const heartbeat = setInterval(() => {
  for (const code of streams.keys()) broadcast(code, ': heartbeat\n\n');
  for (const [key, bucket] of rate) if (bucket.until < Date.now()) rate.delete(key);
}, 15_000);

export function shutdownHarbor(server) {
  clearInterval(clock);
  clearInterval(heartbeat);
  for (const channel of streams.values()) for (const { res } of channel) res.end();
  server.close(() => db.close());
  setTimeout(() => server.closeAllConnections(), 5000).unref();
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = http.createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, handleHarborRequest);
  server.maxConnections = maxRooms * settings.maxPlayers * (maxStreams + 1) + 128;
  server.on('clientError', (_error, socket) => socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'));
  process.once('SIGINT', () => shutdownHarbor(server));
  process.once('SIGTERM', () => shutdownHarbor(server));
  server.listen(port, host, () => {
    console.log(`Harbor & Deed listening on http://${host}:${server.address().port}`);
  });
}
