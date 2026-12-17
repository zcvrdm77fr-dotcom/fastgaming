import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { applyAction, expireDecision, joinRoom, makePlayer, makeRoom, playBotDecision } from '../public/game.js';
import { decksFor, kauppis, kauppisResults } from '../public/cards.js';
import { cardPhoto } from '../public/art.js';
import { cardSound } from '../public/sound.js';
import { jailIndex, stepFrom } from '../public/board.js';

function setup() {
  const who = makePlayer('A', 'a', 0);
  const other = makePlayer('B', 'b', 1);
  const room = makeRoom('TEST', who, 1);
  joinRoom(room, other);
  const choose = (type, ...draws) => applyAction(room, who.id, { type, pot: 99999, payout: 99999, random: 999 }, 2, undefined, limit => {
    const n = draws.shift();
    assert.ok(Number.isInteger(n) && n >= 0 && n < limit);
    return n;
  });
  const land = (tile, dice = [2,3]) => {
    who.position = stepFrom(tile, -dice[0] - dice[1]);
    applyAction(room, who.id, { type: 'roll' }, 1, () => dice);
  };
  choose('start');
  return { room, who, other, choose, land };
}
function visit(dice) {
  const table = setup();
  table.room.decks.event = [decksFor('classic').event.indexOf(kauppis.ask)];
  table.land(28, dice);
  assert.equal(table.room.phase, 'kauppis');
  return table;
}
test('Both maps draw the new card and Krouvi in the first six surprises. Old games gain one card once', () => {
  for (const map of ['classic', 'islands']) {
    const cards = decksFor(map).event;
    const room = makeRoom('TEST', makePlayer('A','a',0), 0, { map });
    const first = room.decks.event.slice(0,6).map(i => cards[i].choice);
    assert.ok(first.includes('krouvi') && first.includes('kauppis'));
    assert.equal(cards.at(-1), kauppis.ask);
  }
  const {room,land} = setup();
  room.deckEdition = 3;
  const old = room.decks.event = Array.from({length:29},(_,i) => i);
  const saved = old.slice();
  land(35);
  assert.equal(room.deckEdition,4);
  assert.deepEqual(room.decks.event.filter(i => i !== 29),saved);
  assert.equal(room.decks.event.length,30);
});
test('Every ticket maps to exactly one of twelve pictures and correct game cash', () => {
  const counts = Array(12).fill(0);
  for (let ticket = 0; ticket < 1000; ticket++) {
    const {room,who,choose} = visit();
    const before = who.cash;
    choose('give5',1,ticket);
    const i = kauppisResults.findIndex(row => row.image === room.card.image);
    assert.ok(i >= 0);
    counts[i]++;
    const payout = [0,0,0,0,0,1,5,15,25,50,1500,3000][i];
    assert.equal(room.card.payout,payout);
    assert.equal(who.cash,before-5+payout);
    assert.equal(room.card.cash,who.cash-before);
    assert.equal(room.vacationPot,0);
    assert.equal(room.phase,'end');
  }
  assert.deepEqual(counts,kauppisResults.map(r=>r.weight));
});
test('Extra loan is opt-in, capped and survives JSON save. Each jackpot pays exactly half', () => {
  for (const [ticket, pot] of [[990,3000],[999,6000]]) {
    const {room,who,choose} = visit([2,2]);
    choose('give5',0);
    assert.equal(room.phase,'kauppisMore');
    assert.equal(who.cash,1495);
    assert.throws(()=>choose('give5'));
    assert.throws(()=>choose('roll'));
    const res = JSON.parse(JSON.stringify(room));
    applyAction(res,who.id,{type:'giveMore5'},3,undefined,limit => {
      assert.equal(limit,1000);
      return ticket;
    });
    assert.equal(res.card.spent,10);
    assert.equal(res.card.pot,pot);
    assert.equal(res.card.payout,pot/2);
    assert.equal(res.players[0].cash,1490+pot/2);
    assert.equal(res.phase,'roll');
    assert.throws(()=>applyAction(res,who.id,{type:'giveMore5'},4));
    assert.equal(res.players[0].cash,1490+pot/2);
  }
});
test('Declines, timeouts, forged replies and insufficient funds never debit extra', () => {
  for (const second of [false,true]) for (const timeout of [false,true]) {
    const {room,who,other,choose} = visit();
    who.cash = second ? 5 : 4;
    if (second) choose('give5',0);
    const give = second ? 'giveMore5' : 'give5';
    assert.throws(()=>applyAction(room,other.id,{type:give},3));
    assert.throws(()=>choose(give),/vitosen/);
    assert.throws(()=>choose(second?'refuse5':'stop5'));
    if (timeout) assert.ok(expireDecision(room,room.deadline));
    else choose(second?'stop5':'refuse5');
    assert.equal(room.phase,'end');
    assert.equal(who.cash,second ? 0 : 4);
    assert.equal(room.card.cash,second ? -5 : 0);
    assert.throws(()=>choose(give));
  }
});
test('Bots finish both decision phases even with an empty wallet', () => {
  for (const cash of [0, 5, 105, 1500]) {
    const {room, who, choose} = visit();
    choose('give5',0);
    who.bot=true;
    who.cash=cash;
    assert.ok(playBotDecision(room,3));
    assert.equal(room.phase,'end');
    assert.ok(who.cash >= 0);
  }
});
test('All 16 images and cues are available and the atlas frames are distinct', () => {
  const images = new Set();
  for (const card of [...Object.values(kauppis),...kauppisResults]) {
    const photo=cardPhoto(card.title,card.image);
    assert.equal(photo.src,'./memes/kauppis.webp');
    assert.ok(photo.alt.length>10);
    images.add(photo.position);
    assert.ok(cardSound(card));
    if (card.pot) assert.equal(cardSound(card),'coinari');
  }
  assert.equal(images.size,16);
  for (const file of ['kauppis','vankila']) assert.ok(statSync(new URL('../public/memes/'+file+'.webp',import.meta.url)).size>50000);
});
test('Go-to-jail tile, surprise card and third double all show the arrest, a visit does not', () => {
  for (const source of ['tile','card','doubles','visit']) {
    const {room,who,land} = setup();
    if (source==='tile') land(27);
    if (source==='card') {
      room.decks.event=[decksFor('classic').event.findIndex(c=>c.jail)];
      land(28);
    }
    if (source==='doubles') {room.doubles=2;land(28,[3,3]);}
    if (source==='visit') {land(9);assert.equal(room.card,null);assert.equal(who.jail,null);continue;}
    assert.equal(room.lastPath.at(-1),jailIndex);
    assert.equal(room.card.title,'Mene vankilaan');
    assert.equal(cardSound(room.card),'jail');
    assert.equal(who.jail,0);
    assert.equal(who.cash,1500);
    assert.equal(room.phase,'end');
  }
});
