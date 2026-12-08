import { board, settings } from './board.js?v=1.3.0';
import { applyAction, expireDecision, GameError, joinRoom, makePlayer, makeRoom, requireThat } from './game.js?v=1.3.0';
import { appendChat, displayName, publicState } from './room-state.js?v=1.3.0';

const tokenPattern = /^[a-f0-9]{64}$/;

export const roomCodePattern = /^[A-F0-9]{12}$/;
export const randomHex = length => Array.from(
  crypto.getRandomValues(new Uint8Array(length)), byte => byte.toString(16).padStart(2, '0'),
).join('');

export async function credentialFor(token) {
  requireThat(typeof token === 'string' && tokenPattern.test(token), 'Pelaajatunniste ei kelpaa.', 401);
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function newBrowserRoom(code, credential, name, now = Date.now()) {
  return makeRoom(code, makePlayer(displayName(name), credential, 0), now);
}

export function browserRoom(initial, persist, now = Date.now) {
  let room = initial;

  function commit(next, gameplay = true) {
    next.sequence++;
    if (gameplay) next.revision++;
    next.updatedAt = now();
    room = next;
    persist(next);
    return publicState(room);
  }

  return {
    code: room.code,
    state: () => publicState(room),
    findSeat(credential) {
      requireThat(typeof credential === 'string' && tokenPattern.test(credential), 'Pelaajatunniste ei kelpaa.', 401);
      return room.players.find(player => player.credential === credential)?.id ?? null;
    },
    join(credential, name) {
      const known = this.findSeat(credential);
      if (known) return { playerId: known, state: publicState(room) };
      const next = structuredClone(room);
      const seat = Array.from({ length: settings.maxPlayers }, (_, index) => index)
        .find(index => !next.players.some(player => player.seat === index));
      const player = makePlayer(displayName(name, next.players), credential, seat);
      joinRoom(next, player);
      return { playerId: player.id, state: commit(next) };
    },
    expire() {
      if (room.status !== 'playing' || room.deadline > now()) return false;
      const next = structuredClone(room);
      if (!expireDecision(next, now())) return false;
      commit(next);
      return true;
    },
    command(playerId, operation, input) {
      const player = room.players.find(member => member.id === playerId);
      requireThat(player, 'Paikka ei ole enää käytössä.', 401);
      requireThat(input && typeof input === 'object' && !Array.isArray(input), 'Virheellinen pyyntö.');
      if (operation === 'chat') {
        const next = structuredClone(room);
        appendChat(next, player, input.message, now());
        return { state: commit(next, false) };
      }
      requireThat(operation === 'action', 'Tuntematon toiminto.');
      this.expire();
      if (room.revision !== input.revision) {
        const error = new GameError('Pelitilanne muuttui. Kokeile uudelleen.', 409);
        error.state = publicState(room);
        throw error;
      }
      requireThat(input.type !== 'host' && (input.type !== 'leave' || playerId !== room.host), 'Huoneen luoja sulkee huoneen omasta näkymästään.');
      const next = structuredClone(room);
      applyAction(next, playerId, input, now());
      return { state: commit(next) };
    },
  };
}

export function isBrowserRoomState(value, code) {
  return value?.schema === 1 && value.code === code
    && Array.isArray(value.players) && value.players.length > 0 && value.players.length <= settings.maxPlayers
    && value.players.some(player => player.id === value.host)
    && value.players.every(player => player.position >= 0 && player.position < board.length);
}
