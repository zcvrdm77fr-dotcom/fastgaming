import { browserRoom, credentialFor, isBrowserRoomState, newBrowserRoom, randomHex } from './browser-room.js?v=1.3.0';
import { GameError, requireThat } from './game.js?v=1.3.0';

const peerId = code => `harbor-deed-room-v1-${code.toLowerCase()}`;
const storageKey = code => `harbor-browser-host-${code}`;
const openTimeout = 20_000;
const maxLinks = 12;
const peerOptions = {
  secure: true,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      {
        urls: [
          'turn:eu-0.turn.peerjs.com:3478',
          'turn:us-0.turn.peerjs.com:3478',
          'turn:eu-0.turn.peerjs.com:3478?transport=tcp',
          'turn:us-0.turn.peerjs.com:3478?transport=tcp',
        ],
        username: 'peerjs',
        credential: 'peerjsp',
      },
    ],
    sdpSemantics: 'unified-plan',
  },
};

let library;
function loadPeer() {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/peerjs-1.5.5.min.js', import.meta.url).href;
    script.onload = () => window.Peer ? resolve(window.Peer) : reject(new Error('Selainyhteys ei latautunut.'));
    script.onerror = () => { script.remove(); reject(new Error('Selainyhteys ei latautunut.')); };
    document.head.append(script);
  }).catch(error => {
    library = undefined;
    throw error;
  });
  return library;
}

function waitOpen(connection, broker = connection) {
  if (connection.open) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => fail(), openTimeout);
    const cleanup = () => {
      clearTimeout(timer);
      connection.off('open', ready);
      connection.off('close', fail);
      connection.off('error', fail);
      if (broker !== connection) broker.off('error', fail);
    };
    const ready = () => { cleanup(); resolve(); };
    function fail(error) {
      cleanup();
      const message = error?.type === 'peer-unavailable'
        ? 'Huoneen luoja ei ole paikalla. Tarkista kutsulinkki ja pidä luojan pelivälilehti auki.'
        : broker !== connection
          ? 'Pelaajien välinen yhteys aikakatkaistiin. Tarkista, että luojan pelivälilehti on auki.'
          : 'Pelihuoneiden välityspalveluun ei saatu yhteyttä. Kokeile uudelleen.';
      reject(new Error(message));
    }
    connection.on('open', ready);
    connection.on('close', fail);
    connection.on('error', fail);
    if (broker !== connection) broker.on('error', fail);
  });
}

function safeSend(link, packet) {
  if (!link.open) return;
  if (link.bufferSize > 12) {
    link.close();
    return;
  }
  link.send(packet);
}

function saveHost(room) {
  try { sessionStorage.setItem(storageKey(room.code), JSON.stringify(room)); }
  catch { /* The active tab can still host if storage is unavailable. */ }
}

function loadHost(code) {
  try {
    const room = JSON.parse(sessionStorage.getItem(storageKey(code)));
    return isBrowserRoomState(room, code) ? room : null;
  } catch {
    return null;
  }
}

function errorPacket(error) {
  if (error instanceof GameError) {
    const packet = { error: error.message, status: error.status };
    if (error.state) packet.state = error.state;
    return packet;
  }
  return { error: 'Pyyntöä ei voitu käsitellä.', status: 500 };
}

export function createPeerTransport({ onState, onPresence, onConnection, onRemoved }) {
  let context;
  let session;
  let timer;
  let retryDelay = 800;
  let generation = 0;

  function clearContext() {
    const previous = context;
    context = null;
    if (!previous) return;
    clearInterval(previous.clock);
    previous.peer.destroy();
  }

  function reconnect() {
    if (!session) return;
    onConnection(false);
    clearTimeout(timer);
    timer = setTimeout(() => { void resume(session); }, retryDelay);
    retryDelay = Math.min(8000, retryDelay * 2);
  }

  function sendState(ctx, state) {
    const presence = [ctx.playerId, ...Array.from(ctx.links.values(), link => link.playerId).filter(Boolean)];
    const members = [...new Set(presence)].filter(id => state.players.some(player => player.id === id));
    if (session) {
      onState(state, Date.now());
      onPresence(members);
    }
    for (const [channel, link] of ctx.links) {
      if (!link.playerId) continue;
      if (members.includes(link.playerId)) safeSend(channel, { type: 'state', state, presence: members, time: Date.now() });
      else {
        safeSend(channel, { type: 'removed' });
        clearTimeout(link.deadline);
        ctx.links.delete(channel);
      }
    }
  }

  function acceptLink(ctx, channel) {
    if (ctx.links.size >= maxLinks) {
      channel.close();
      return;
    }
    const link = { playerId: null, deadline: setTimeout(() => channel.close(), openTimeout), start: Date.now(), count: 0 };
    ctx.links.set(channel, link);
    channel.on('close', () => {
      clearTimeout(link.deadline);
      ctx.links.delete(channel);
      if (context === ctx && link.playerId) sendState(ctx, ctx.room.state());
    });
    channel.on('error', () => channel.close());
    channel.on('data', packet => {
      if (context !== ctx || packet?.type !== 'request' || !Number.isSafeInteger(packet.id)) return;
      const time = Date.now();
      if (time - link.start >= 60_000) {
        link.start = time;
        link.count = 0;
      }
      if (++link.count > 90) {
        channel.close();
        return;
      }
      try {
        requireThat(JSON.stringify(packet).length <= 8192, 'Pyyntö on liian pitkä.', 413);
        let result;
        if (packet.operation === 'join' || packet.operation === 'resume') {
          requireThat(!link.playerId, 'Paikka on jo liitetty tähän yhteyteen.', 409);
          if (packet.operation === 'join') result = ctx.room.join(packet.data?.credential, packet.data?.name);
          else {
            const playerId = ctx.room.findSeat(packet.data?.credential);
            requireThat(playerId, 'Paikkasi ei ole enää käytössä.', 401);
            result = { playerId, state: ctx.room.state() };
          }
          link.playerId = result.playerId;
          clearTimeout(link.deadline);
        } else {
          result = ctx.room.command(link.playerId, packet.operation, packet.data);
        }
        safeSend(channel, { type: 'reply', id: packet.id, result });
        sendState(ctx, result.state);
      } catch (error) {
        safeSend(channel, { type: 'reply', id: packet.id, ...errorPacket(error) });
      }
    });
  }

  async function startHost(initial, credential, epoch) {
    const Peer = await loadPeer();
    if (generation !== epoch) throw new Error('Yhteys peruttiin.');
    const peer = new Peer(peerId(initial.code), peerOptions);
    const ctx = { peer, links: new Map(), playerId: null, clock: undefined };
    ctx.room = browserRoom(initial, room => {
      saveHost(room);
    });
    ctx.playerId = ctx.room.findSeat(credential);
    requireThat(ctx.playerId === initial.host, 'Avaa huone siinä välilehdessä, jossa loit sen.', 401);
    context = ctx;
    saveHost(initial);
    peer.on('connection', channel => acceptLink(ctx, channel));
    peer.on('disconnected', () => {
      if (context === ctx && session && !peer.destroyed) {
        onConnection(false);
        try { peer.reconnect(); } catch { reconnect(); }
      }
    });
    peer.on('close', () => {
      if (context === ctx && session) reconnect();
    });
    peer.on('open', () => {
      if (context === ctx && session) onConnection(true);
    });
    peer.on('error', () => {});
    await waitOpen(peer);
    if (generation !== epoch || context !== ctx) throw new Error('Yhteys peruttiin.');
    ctx.clock = setInterval(() => {
      if (ctx.room.expire()) sendState(ctx, ctx.room.state());
    }, 1000);
    return { playerId: ctx.playerId, state: ctx.room.state(), browserHost: true };
  }

  async function startGuest(code, credential, operation, name, epoch) {
    const Peer = await loadPeer();
    if (generation !== epoch) throw new Error('Yhteys peruttiin.');
    const peer = new Peer(`harbor-deed-player-${randomHex(12)}`, peerOptions);
    const ctx = { peer, channel: null, pending: new Map(), requestId: 0, latest: null };
    context = ctx;
    peer.on('error', () => {});
    await waitOpen(peer);
    if (generation !== epoch || context !== ctx) throw new Error('Yhteys peruttiin.');
    const channel = peer.connect(peerId(code), { reliable: true });
    requireThat(channel, 'Huoneeseen ei saatu yhteyttä.');
    ctx.channel = channel;
    channel.on('close', () => {
      for (const pending of ctx.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error('Yhteys huoneen luojaan katkesi.'));
      }
      ctx.pending.clear();
      if (context === ctx && session) reconnect();
    });
    channel.on('error', () => channel.close());
    channel.on('data', packet => {
      if (context !== ctx || !packet) return;
      if (packet.type === 'reply') {
        const pending = ctx.pending.get(packet.id);
        if (!pending) return;
        clearTimeout(pending.timer);
        ctx.pending.delete(packet.id);
        if (packet.error) {
          if (packet.state) onState(packet.state);
          pending.reject(new GameError(packet.error, packet.status));
        } else pending.resolve(packet.result);
      } else if (packet.type === 'state') {
        ctx.latest = packet;
        if (session) publishGuest(ctx);
      } else if (packet.type === 'removed') {
        if (session) onRemoved('Poistuit huoneesta.');
      }
    });
    await waitOpen(channel, peer);
    if (generation !== epoch || context !== ctx) throw new Error('Yhteys peruttiin.');
    return ask(ctx, operation, { credential, name });
  }

  function ask(ctx, operation, data) {
    requireThat(ctx?.channel?.open, 'Odotetaan yhteyttä huoneen luojaan.', 503);
    return new Promise((resolve, reject) => {
      const id = ++ctx.requestId;
      const timer = setTimeout(() => {
        ctx.pending.delete(id);
        reject(new Error('Huoneen luoja ei vastannut. Kokeile uudelleen.'));
        ctx.channel.close();
      }, openTimeout);
      ctx.pending.set(id, { resolve, reject, timer });
      safeSend(ctx.channel, { type: 'request', id, operation, data });
    });
  }

  function publishGuest(ctx) {
    if (!ctx.latest) return;
    onState(ctx.latest.state, ctx.latest.time);
    onPresence(ctx.latest.presence);
  }

  async function resume(next) {
    if (!next) return;
    session = next;
    clearTimeout(timer);
    const hostOnline = context?.room && context.peer.open && !context.peer.destroyed;
    if (hostOnline || context?.channel?.open) {
      if (context.room) sendState(context, context.room.state());
      else publishGuest(context);
      onConnection(true);
      retryDelay = 800;
      return;
    }
    const epoch = ++generation;
    clearContext();
    onConnection(false);
    try {
      const credential = await credentialFor(next.token);
      if (generation !== epoch) return;
      if (next.browserHost) {
        const saved = loadHost(next.code);
        requireThat(saved, 'Huone ei enää ole käytössä tässä välilehdessä.', 401);
        const result = await startHost(saved, credential, epoch);
        sendState(context, result.state);
      } else {
        const result = await startGuest(next.code, credential, 'resume', undefined, epoch);
        onState(result.state);
        publishGuest(context);
      }
      onConnection(true);
      retryDelay = 800;
    } catch (error) {
      if (epoch !== generation) return;
      clearContext();
      if (error.status === 401) onRemoved(error.message);
      else reconnect();
    }
  }

  return {
    resume,
    close({ endRoom = false } = {}) {
      session = null;
      generation++;
      clearTimeout(timer);
      if (endRoom && context?.room) {
        try { sessionStorage.removeItem(storageKey(context.room.code)); } catch {}
        for (const channel of context.links.keys()) safeSend(channel, { type: 'removed' });
      }
      clearContext();
    },
    async request(path, { data, token }) {
      if (path === '/api/rooms' || path.endsWith('/join')) {
        const epoch = ++generation;
        clearContext();
        try {
          const credential = await credentialFor(token);
          if (path === '/api/rooms') {
            const room = newBrowserRoom(randomHex(6).toUpperCase(), credential, data.name);
            return await startHost(room, credential, epoch);
          }
          const code = path.split('/')[3];
          return await startGuest(code, credential, 'join', data.name, epoch);
        } catch (error) {
          if (epoch === generation) clearContext();
          throw error;
        }
      }
      const operation = path.split('/').at(-1);
      const ctx = context;
      if (!ctx?.room) return ask(ctx, operation, data);
      try {
        const result = ctx.room.command(ctx.playerId, operation, data);
        sendState(ctx, result.state);
        return result;
      } catch (error) {
        if (error.state) onState(error.state);
        throw error;
      }
    },
  };
}
