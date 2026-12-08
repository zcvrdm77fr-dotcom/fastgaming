import test from 'node:test';
import assert from 'node:assert/strict';
import { browserRoom, credentialFor, isBrowserRoomState, newBrowserRoom } from '../public/browser-room.js';

test('a browser host creates an invite room, admits a guest and keeps both seats in sync', async () => {
  const hostKey = await credentialFor('a'.repeat(64));
  const guestKey = await credentialFor('b'.repeat(64));
  const code = '123ABC456DEF';
  let saved;
  const time = () => 10_000;
  const initial = newBrowserRoom(code, hostKey, '', time());
  const room = browserRoom(initial, state => { saved = structuredClone(state); }, time);
  const host = room.findSeat(hostKey);
  const guest = room.join(guestKey, '');
  assert.equal(guest.state.players[0].name, 'Pelaaja 1');
  assert.equal(guest.state.players[1].name, 'Pelaaja 2');
  assert.equal(room.join(guestKey, '').playerId, guest.playerId);
  assert.equal(guest.state.decks, undefined);
  assert.ok(guest.state.players.every(player => !Object.hasOwn(player, 'credential')));

  assert.throws(() => room.command(null, 'action', { type: 'start', revision: 1 }), /Paikka/);
  const started = room.command(host, 'action', { type: 'start', revision: guest.state.revision }).state;
  assert.equal(started.turn, host);
  assert.throws(() => room.command(guest.playerId, 'action', { type: 'roll', revision: started.revision }), /not your turn/);
  const rolled = room.command(host, 'action', { type: 'roll', revision: started.revision }).state;
  assert.equal(rolled.dice.length, 2);
  assert.ok(rolled.dice.every(die => die >= 1 && die <= 6));

  const chat = room.command(guest.playerId, 'chat', { message: 'Moi!' }).state;
  assert.equal(chat.chat.at(-1).message, 'Moi!');
  assert.equal(chat.revision, rolled.revision);
  assert.ok(isBrowserRoomState(saved, code));
  const restored = browserRoom(saved, () => {}, time);
  assert.equal(restored.findSeat(guestKey), guest.playerId);
  assert.deepEqual(restored.state(), chat);
  assert.throws(() => restored.command(host, 'action', { type: 'roll', revision: started.revision }), error => error.status === 409);
});
