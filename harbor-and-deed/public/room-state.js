import { requireThat } from './game.js?v=1.4.0';

export function publicState(room) {
  const { decks, ...visible } = room;
  return { ...visible, serverNow: room.auction ? Date.now() : undefined, players: room.players.map(({ credential, ...player }) => player) };
}

function cleanText(value, maxLength, label) {
  requireThat(typeof value === 'string', `Kirjoita ${label}.`);
  const result = value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  requireThat(result.length > 0 && [...result].length <= maxLength, `Kirjoita ${label}, enintään ${maxLength} merkkiä.`);
  return result;
}

export function displayName(value, players = []) {
  if (value !== undefined && (typeof value !== 'string' || value.trim())) {
    return cleanText(value, 24, 'pelaajanimi');
  }
  const names = new Set(players.map(player => player.name.toLocaleLowerCase()));
  let number = players.length + 1;
  while (names.has(`pelaaja ${number}`)) number++;
  return `Pelaaja ${number}`;
}

export function appendChat(room, player, value, now) {
  const message = cleanText(value, 280, 'viesti');
  room.chat.push({ id: ++room.chatId, playerId: player.id, seat: player.seat, name: player.name, message, at: now });
  if (room.chat.length > 80) room.chat.shift();
}
