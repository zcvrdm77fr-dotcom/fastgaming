import postgres from 'npm:postgres@3.4.7';
import { applyAction, expireDecision, GameError, joinRoom, makePlayer, makeRoom, playBotDecision, requireThat } from '../../../public/game.js?v=1.4.0';
import { appendChat, displayName, publicState } from '../../../public/room-state.js';
import { settings } from '../../../public/board.js?v=1.4.0';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL'), {
  prepare: false, max: 1, idle_timeout: 15, connect_timeout: 6,
});
const origins = new Set(['https://zcvrdm77fr-dotcom.github.io', 'https://nlimonopoly.space']);
const headers = {
  'Access-Control-Allow-Headers': 'Content-Type, X-Harbor-Seat',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Expose-Headers': 'Date',
  'Cache-Control': 'no-store', 'Vary': 'Origin',
};
const send = (payload, status = 200) => Response.json(payload, { status, headers });
const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
const randomHex = count => hex(crypto.getRandomValues(new Uint8Array(count)));
const hash = async text => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
const day = 86_400_000;
const expiry = room => new Date(room.updatedAt + day * ({ lobby: 1, finished: 3, playing: 7 }[room.status]));
const session = (room, player) => ({ playerId: player.id, state: publicState(room) });

async function readBody(req) {
  requireThat(req.headers.get('content-type')?.split(';')[0] === 'application/json', 'Tarvitaan JSON-pyyntö.', 415);
  let size = 0;
  const bytes = [];
  for await (const chunk of req.body ?? []) {
    size += chunk.length;
    requireThat(size <= 8192, 'Liian suuri pyyntö.', 413);
    bytes.push(chunk);
  }
  let value;
  try { value = JSON.parse(await new Blob(bytes).text()); } catch { throw new GameError('Virheellinen pyyntö.'); }
  requireThat(value && typeof value === 'object' && !Array.isArray(value), 'Virheellinen pyyntö.');
  return value;
}

async function createRoom(db, input, credential, ip) {
  await db`select pg_advisory_xact_lock(182531, 338)`;
  await db`delete from harbor_deed.rooms where expires_at <= now()`;
  const [existing] = await db`select state from harbor_deed.rooms where creator = ${credential}`;
  if (existing) {
    const player = existing.state.players.find(member => member.credential === credential);
    requireThat(player, 'Luo uusi pelipaikka.', 409);
    return send(session(existing.state, player));
  }
  const [limits] = await db`select count(*)::int as total,
    count(*) filter (where source = ${ip} and created_at > now() - interval '1 minute')::int as recent
    from harbor_deed.rooms`;
  requireThat(limits.total < 500 && limits.recent < 12, 'Huoneita luotiin liikaa. Yritä myöhemmin.', 429);
  const player = makePlayer(displayName(input.name), credential, 0);
  const room = makeRoom(randomHex(6).toUpperCase(), player, Date.now(), input.options, randomHex(16));
  room.revision = room.sequence = 1;
  await db`insert into harbor_deed.rooms (code, creator, source, state, expires_at)
    values (${room.code}, ${credential}, ${ip}, ${db.json(room)}, ${expiry(room)})`;
  return send(session(room, player), 201);
}

async function inRoom(db, code, op, input, credential, since) {
  const [row] = await db`select state, presence from harbor_deed.rooms
    where code = ${code} and expires_at > now() for update`;
  requireThat(row, 'Huonetta ei löytynyt. Tarkista kutsulinkki.', 404);
  const room = row.state;
  let player = room.players.find(member => member.credential === credential);
  const now = Date.now();
  let changed = false;
  let status = 200;
  let stale = false;
  if (op === 'join' && !player) {
    requireThat(!room.options.privateRoom || input.invite === room.inviteKey,
      'Yksityiseen huoneeseen tarvitaan koko kutsulinkki.', 403);
    const seat = Array.from({ length: settings.maxPlayers }, (_, i) => i)
      .find(i => !room.players.some(member => member.seat === i));
    player = makePlayer(displayName(input.name, room.players), credential, seat);
    joinRoom(room, player);
    room.host ??= player.id;
    changed = true;
    status = 201;
  }
  requireThat(player, 'Pelipaikka ei ole enää käytettävissä.', 401);
  if (op === 'state' || op === 'action') {
    if (expireDecision(room, now) || (op === 'state' && now - (room.botAt ?? 0) >= 650 && playBotDecision(room, now))) {
      room.botAt = now;
      room.revision++;
      room.sequence++;
      changed = true;
    }
  }
  if (op === 'action') {
    stale = room.revision !== input.revision;
    if (!stale) {
      applyAction(room, player.id, input, now);
      changed = true;
    }
  } else if (op === 'chat') {
    const recent = room.chat.filter(m => m.playerId === player.id && m.at > now - 60_000);
    requireThat(recent.length < 20, 'Lähetit paljon viestejä. Odota hetki.', 429);
    appendChat(room, player, input.message, now);
    changed = true;
  }
  if (changed) {
    if (op !== 'state' && !stale) {
      room.sequence++;
      if (op !== 'chat') room.revision++;
      room.updatedAt = now;
    }
    await db`update harbor_deed.rooms set state = ${db.json(room)}, expires_at = ${expiry(room)}
      where code = ${code}`;
  }
  const presence = row.presence;
  if (now - (presence[player.id] ?? 0) > 10_000) {
    for (const id of Object.keys(presence)) if (now - presence[id] > 45_000) delete presence[id];
    presence[player.id] = now;
    await db`update harbor_deed.rooms set presence = ${db.json(presence)} where code = ${code}`;
  }
  if (stale) return send({ error: 'Vuoro muuttui. Tarkista pelitilanne.', state: publicState(room) }, 409);
  if (op === 'join') return send(session(room, player), status);
  const online = Object.keys(presence).filter(id => now - presence[id] < 45_000);
  return send({ state: op === 'state' && since === String(room.sequence) ? null : publicState(room), online });
}

async function handle(req) {
  try {
    requireThat(!req.headers.has('origin') || origins.has(req.headers.get('origin')), 'Tuntematon pelisivu.', 403);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const url = new URL(req.url);
    const path = url.pathname.replace(/^.*\/harbor-rooms(?=\/|$)/, '');
    if (path === '/healthz' && req.method === 'GET') {
      await sql`select 1 from harbor_deed.rooms limit 1`;
      return send({ ok: true, game: 'harbor-and-deed' });
    }
    if (path === '/api/rooms' && req.method === 'GET') {
      const rows = await sql`select code, state->'options'->>'map' as map,
        (state->'options'->>'maxPlayers')::int as "maxPlayers", jsonb_array_length(state->'players') as players,
        (select p->>'name' from jsonb_array_elements(state->'players') as p where p->>'id'=state->>'host' limit 1) as host
        from harbor_deed.rooms where expires_at > now() and state->>'status'='lobby'
        and state->'options'->>'privateRoom'='false'
        and jsonb_array_length(state->'players') between 1 and (state->'options'->>'maxPlayers')::int-1
        order by created_at desc limit 30`;
      return send({ rooms: rows });
    }
    const route = path.match(/^\/api\/rooms\/([A-F0-9]{12})\/(state|join|action|chat)$/);
    const create = path === '/api/rooms';
    requireThat(create || route, 'Osoitetta ei löytynyt.', 404);
    requireThat(req.method === (route?.[2] === 'state' ? 'GET' : 'POST'), 'Virheellinen pyyntö.', 405);
    const token = req.headers.get('x-harbor-seat') ?? '';
    requireThat(/^[a-f0-9]{64}$/.test(token), 'Pelipaikan tunniste puuttuu.', 401);
    const credential = await hash(token);
    const input = req.method === 'POST' ? await readBody(req) : null;
    if (create) {
      const ip = await hash(req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ?? 'gateway');
      return await sql.begin(db => createRoom(db, input, credential, ip));
    }
    return await sql.begin(db => inRoom(db, route[1], route[2], input, credential, url.searchParams.get('since')));
  } catch (error) {
    if (error instanceof GameError) return send({ error: error.message }, error.status);
    console.error('Harbor database request failed', error.name, error.code);
    return send({ error: 'Huonepalvelu ei vastannut. Yritä uudelleen.' }, 503);
  }
}

Deno.serve(async req => {
  const response = await handle(req);
  const origin = req.headers.get('origin');
  if (origins.has(origin)) response.headers.set('Access-Control-Allow-Origin', origin);
  return response;
});
