import test from 'node:test';
import assert from 'node:assert/strict';
import { board, boardFor, groupTiles, jailIndex, tilePosition } from '../public/board.js';
import { applyAction, expireDecision, joinRoom, makePlayer, makeRoom, playBotDecision, rentFor } from '../public/game.js';

import { decks } from '../public/cards.js';

function setup(...names) {
  const players = names.map((name, seat) => makePlayer(name, `hash-${seat}`, seat));
  const game = makeRoom('A1B2C3D4E5F6', players[0], 1000);
  for (const player of players.slice(1)) joinRoom(game, player);
  const click = (player, type, details, dice) =>
    applyAction(game, player.id, { type, ...details }, 2000, dice ? () => dice : undefined);
  click(players[0], 'start');
  return { game, players, click };
}

const deed = owner => ({ owner: owner.id, level: 0, mortgaged: false });

test('board is square and all named properties follow the requested valuation order', () => {
  const propertyNames = board.filter(tile => tile.type === 'property').map(tile => tile.name);
  assert.deepEqual(propertyNames, [
    'Ruona', 'Karvetti', 'Naantalin lukio', 'Jusan talo', 'Nuhjala',
    'Hollit', 'Konditit', 'Ukko Pekka', 'Soininen', 'Pasin talo', 'Luonnonmaa',
    'Ravintola Trap', 'Pizzeria 450', 'Nakepi', 'Kultaranta',
    'Kultarannan puutarha', 'Porhonkallio', 'Presidentin kesäasunto', 'Rompan talo',
  ]);
  assert.equal(board.length, 36);
  assert.deepEqual([0, 9, 18, 27].map(index => board[index].type), ['start', 'jail', 'rest', 'goToJail']);
  assert.deepEqual(board.filter(tile => tile.type === 'transport').map(tile => tile.name),
    ['Föli-bussi 6 & 7', 'Höyrylaiva s/s Ukkopekka', 'Moomin train', 'Luonnonmaan silta']);
  assert.deepEqual(board.filter(tile => tile.type === 'utility').map(tile => tile.name),
    ['Naantalin Satama', 'Naantalin Energia']);
});

test('the board starts at the top left and every tile follows the perimeter clockwise', () => {
  const positions = board.map(tile => tilePosition(tile.id));
  assert.deepEqual([0, 9, 18, 27].map(index => positions[index]), [[1, 1], [1, 10], [10, 10], [10, 1]]);
  assert.equal(new Set(positions.map(position => position.join(','))).size, 36);
  for (const [index, [row, column]] of positions.entries()) {
    assert.ok(row >= 1 && row <= 10 && column >= 1 && column <= 10);
    assert.ok([row, column].some(coordinate => coordinate === 1 || coordinate === 10));
    const [nextRow, nextColumn] = positions[(index + 1) % positions.length];
    assert.equal(Math.abs(nextRow - row) + Math.abs(nextColumn - column), 1);
  }
  assert.equal(board[29].short, 'Naantalin Energia');
  assert.equal(board[9].name, 'Vankila');
  assert.equal(board[27].name, 'Mene vankilaan');
  assert.ok(board.filter(tile => tile.type === 'event').every(tile => tile.name === 'Yllätys'));
  assert.ok(board.filter(tile => tile.type === 'post').every(tile => tile.name === 'Posti'));
});

test('passing LÄHTÖ credits salary, landing creates a purchase, and doubles preserve the turn', () => {
  const { game, players: [ada, ben], click } = setup('Ada', 'Ben');
  ada.position = 35;
  click(ada, 'roll', {}, [2, 2]);
  assert.equal(ada.position, 3);
  assert.equal(ada.cash, 1700);
  assert.equal(game.phase, 'purchase');
  click(ada, 'buy');
  assert.equal(game.assets[3].owner, ada.id);
  assert.equal(ada.cash, 1640);
  assert.equal(game.phase, 'roll');
  assert.throws(() => click(ben, 'roll'), /not your turn/);
});

test('building, hotel conversion, even selling and mortgage redemption use the group rules', () => {
  const { game, players: [ada], click } = setup('Ada', 'Ben');
  const [ruona, karvetti] = groupTiles.brown;
  game.assets[ruona.id] = deed(ada);
  assert.throws(() => click(ada, 'build', { tileId: ruona.id }), /entire unmortgaged/);
  game.assets[karvetti.id] = deed(ada);
  assert.equal(rentFor(game, ruona, 7), 4);
  click(ada, 'build', { tileId: ruona.id });
  assert.throws(() => click(ada, 'build', { tileId: ruona.id }), /evenly/);
  assert.throws(() => click(ada, 'mortgage', { tileId: karvetti.id }), /all improvements/);
  click(ada, 'build', { tileId: karvetti.id });
  for (let level = 2; level <= 5; level++) {
    click(ada, 'build', { tileId: ruona.id });
    click(ada, 'build', { tileId: karvetti.id });
  }
  assert.equal(game.assets[ruona.id].level, 5);
  assert.equal(rentFor(game, ruona, 7), 250);
  click(ada, 'sellBuilding', { tileId: karvetti.id });
  assert.throws(() => click(ada, 'sellBuilding', { tileId: karvetti.id }), /evenly/);
  click(ada, 'sellBuilding', { tileId: ruona.id });
  for (let level = 4; level > 0; level--) {
    click(ada, 'sellBuilding', { tileId: ruona.id });
    click(ada, 'sellBuilding', { tileId: karvetti.id });
  }
  click(ada, 'mortgage', { tileId: ruona.id });
  assert.equal(ada.cash, 1280);
  assert.equal(rentFor(game, ruona, 7), 0);
  click(ada, 'unmortgage', { tileId: ruona.id });
  assert.equal(ada.cash, 1247);
});

test('auction accepts any challenger, removes passed bidders, and charges the winner only', () => {
  const { game, players: [ada, ben, carl], click } = setup('Ada', 'Ben', 'Carl');
  click(ada, 'roll', {}, [1, 2]);
  click(ada, 'auction');
  assert.equal(game.auction.bidder, ben.id);
  assert.equal(game.deadline, 7000);
  assert.throws(() => click(ben, 'bid', { amount: 2 }), /at least/);
  click(ben, 'bid', { amount: 10 });
  click(carl, 'passBid');
  click(ada, 'bid', { amount: 30 });
  assert.equal(ada.cash, 1500);
  click(ben, 'passBid');
  assert.equal(game.assets[3].owner, ada.id);
  assert.equal(ada.cash, 1470);
  assert.equal(ben.cash, 1500);
  assert.equal(game.phase, 'end');
});

test('debt can be settled by a deed sale to another player', () => {
  const { game, players: [ada, ben, carl], click } = setup('Ada', 'Ben', 'Carl');
  ada.cash = 2;
  game.assets[1] = deed(ada);
  game.assets[3] = deed(ben);
  click(ada, 'roll', {}, [1, 2]);
  assert.equal(game.debt.amount, 4);
  assert.equal(game.phase, 'debt');
  click(ada, 'proposeTrade', { target: carl.id, giveCash: 0, giveDeeds: [1], takeCash: 27, takeDeeds: [] });
  const offerId = game.offer.id;
  assert.throws(() => click(ben, 'acceptTrade', { offerId }), /Only the recipient/);
  click(carl, 'acceptTrade', { offerId });
  assert.equal(game.assets[1].owner, carl.id);
  assert.equal(ada.cash, 25);
  assert.equal(carl.cash, 1473);
  assert.equal(ben.cash, 1504);
  assert.equal(game.debt, null);
  assert.equal(game.phase, 'end');
});

test('timeout on unpaid rent eliminates the debtor, transfers property, and announces the winner', () => {
  const { game, players: [ada, ben], click } = setup('Ada', 'Ben');
  ada.cash = 1;
  game.assets[1] = deed(ada);
  game.assets[3] = deed(ben);
  click(ada, 'roll', {}, [1, 2]);
  assert.equal(expireDecision(game, game.deadline - 1), false);
  assert.equal(expireDecision(game, game.deadline), true);
  assert.equal(ada.bankrupt, true);
  assert.equal(ada.cash, 0);
  assert.equal(ben.cash, 1501);
  assert.equal(game.assets[1].owner, ben.id);
  assert.equal(game.status, 'finished');
  assert.equal(game.winner, ben.id);
});

test('Vankila supports entry, paid release, doubles, a Vara-avain and third-attempt bail', () => {
  const { game, players: [ada, ben], click } = setup('Ada', 'Ben');
  ada.position = 21;
  click(ada, 'roll', {}, [2, 4]);
  assert.equal(ada.position, jailIndex);
  assert.equal(ada.jail, 0);
  click(ada, 'end');
  click(ben, 'roll', {}, [1, 2]);
  click(ben, 'buy');
  click(ben, 'end');
  click(ada, 'bail');
  assert.equal(ada.jail, null);
  assert.equal(ada.cash, 1450);
  ada.jail = 0;
  click(ada, 'roll', {}, [1, 1]);
  assert.equal(ada.jail, null);
  assert.equal(game.phase, 'purchase');
  click(ada, 'buy');
  assert.equal(game.phase, 'end');
  game.turn = ada.id;
  game.phase = 'roll';
  ada.jail = 2;
  ada.position = jailIndex;
  click(ada, 'roll', {}, [2, 3]);
  assert.equal(ada.jail, null);
  assert.equal(ada.position, 14);
  assert.equal(ada.cash, 1250);
  game.phase = 'roll';
  ada.jail = 0;
  ada.pardons = 1;
  click(ada, 'pardon');
  assert.equal(ada.jail, null);
  assert.equal(ada.pardons, 0);
});

test('the card decks apply Naantali-themed events and movement', () => {
  const { game, players: [ada], click } = setup('Ada', 'Ben');
  game.decks.event = [1, 0, 2, 3, 4, 5, 6, 7];
  ada.position = 15;
  click(ada, 'roll', {}, [2, 3]);
  assert.equal(game.card.title, 'Muumimaailman lipunmyynti');
  assert.equal(ada.cash, 1620);
  game.phase = 'roll';
  ada.position = 15;
  click(ada, 'roll', {}, [2, 3]);
  assert.equal(game.card.title, 'Presidentti Kultarannassa');
  assert.equal(ada.position, 32);
  assert.equal(game.purchase, 32);
});

test('transport and utility rents depend on holdings and the landing roll', () => {
  const { game, players: [ada] } = setup('Ada', 'Ben');
  for (const id of [5, 14, 23, 11]) game.assets[id] = deed(ada);
  assert.equal(rentFor(game, board[5], 6), 100);
  assert.equal(rentFor(game, board[11], 6), 24);
  game.assets[29] = deed(ada);
  assert.equal(rentFor(game, board[11], 6), 60);
  game.assets[11].mortgaged = true;
  assert.equal(rentFor(game, board[11], 6), 0);
});


test('ownership cards name the current deed, skip ineligible cards and fund the stash', () => {
  const { game, players: [ada], click } = setup('Ada', 'Ben');
  const index = title => decks.event.findIndex(card => card.title === title);
  const tax = index('Ravintolan veromätkyt');
  const upi = index('Upi otti juoksut');
  ada.position = 15;
  game.decks.event = [tax, upi];
  click(ada, 'roll', {}, [2, 3]);
  assert.equal(ada.cash, 1550);
  assert.equal(game.card.image, 'upi.webp');

  game.phase = 'roll';
  ada.position = 15;
  game.assets[22] = deed(ada);
  game.decks.event = [tax, upi];
  click(ada, 'roll', {}, [2, 3]);
  assert.match(game.card.text, /Nakepi/);
  assert.equal(ada.cash, 1350);
  assert.equal(game.vacationPot, 200);

  game.phase = 'roll';
  ada.position = 15;
  click(ada, 'roll', {}, [1, 2]);
  assert.equal(board[ada.position].name, 'Muumimailma Stash');
  assert.equal(ada.cash, 1550);
  assert.equal(game.vacationPot, 0);
});

test('host settings select the alternate map, starting cash, 8 seats and optional bots', () => {
  const ada = makePlayer('Ada', 'a', 0);
  const game = makeRoom('A1B2C3D4E5F6', ada, 1000);
  applyAction(game, ada.id, {
    type: 'configure',
    options: { maxPlayers: 8, startingCash: 2500, map: 'islands', auctions: false, allowBots: true },
  }, 2000);
  assert.equal(boardFor(game.options.map)[21].name, 'Naantalin Kaivohuone');
  assert.equal(boardFor(game.options.map)[2].type, 'event');
  for (let seat = 1; seat < 7; seat++) joinRoom(game, makePlayer(`Pelaaja ${seat}`, `hash-${seat}`, seat));
  applyAction(game, ada.id, { type: 'addBot' }, 2000);
  assert.equal(game.players.length, 8);
  assert.throws(() => joinRoom(game, makePlayer('Ninth', 'n', 8)), /full/);
  applyAction(game, ada.id, { type: 'start' }, 2000);
  assert.ok(game.players.every(player => player.cash === 2500));
  const bot = game.players.find(player => player.bot);
  game.turn = bot.id;
  assert.equal(playBotDecision(game, 3000), true);
  assert.equal(game.dice.length, 2);
});

test('rent, auctions, mortgages and even building respect the room toggles', () => {
  const { game, players: [ada, ben], click } = setup('Ada', 'Ben');
  game.options = { ...game.options, doubleRent: false, noJailRent: true, mortgage: false, evenBuild: false, auctions: false };
  game.assets[1] = deed(ada);
  game.assets[3] = deed(ada);
  assert.equal(rentFor(game, board[3], 7), 4);
  ada.jail = 0;
  assert.equal(rentFor(game, board[3], 7), 0);
  ada.jail = null;
  assert.throws(() => click(ada, 'mortgage', { tileId: 1 }), /pois käytöstä/);
  click(ada, 'build', { tileId: 1 });
  click(ada, 'build', { tileId: 1 });
  assert.equal(game.assets[1].level, 2);
  game.turn = ben.id;
  ben.position = 2;
  click(ben, 'roll', {}, [1, 2]);
  click(ben, 'auction');
  assert.equal(game.phase, 'end');
  assert.equal(game.auction, null);
  assert.equal(game.assets[5], undefined);
});

test('any challenger gets a fresh five seconds, passing never resets it and timeout awards once', () => {
  const {game,players:[a,b,c],click}=setup('A','B','C');
  click(a,'roll',{},[1,2]);
  click(a,'auction');
  applyAction(game,c.id,{type:'bid',amount:40},6999);
  assert.equal(game.deadline,11999);
  assert.throws(()=>applyAction(game,c.id,{type:'bid',amount:50},7000));
  assert.throws(()=>applyAction(game,b.id,{type:'bid',amount:41},7100));
  applyAction(game,b.id,{type:'passBid'},8100);
  assert.equal(game.deadline,11999);
  assert.throws(()=>applyAction(game,b.id,{type:'bid',amount:60},8400));
  applyAction(game,a.id,{type:'bid',amount:70},11998);
  assert.equal(game.deadline,16998);
  assert.equal(expireDecision(game,16997),false);
  assert.throws(()=>applyAction(game,c.id,{type:'bid',amount:80},16998));
  assert.equal(expireDecision(game,16998),true);
  assert.equal(game.assets[3].owner,a.id);
  assert.equal(game.phase,'end');
  assert.equal(expireDecision(game,16999),false);
  assert.deepEqual([a.cash,b.cash,c.cash],[1430,1500,1500]);
});

test('two other players trade without taking over the dice or spending the leading bid', () => {
  const {game,players:[a,b,c],click}=setup('A','B','C');
  game.assets[1]=deed(c);
  const offer={target:c.id,giveCash:200,giveDeeds:[],takeCash:0,takeDeeds:[1]};
  click(b,'proposeTrade',offer);
  click(c,'acceptTrade',{offerId:game.offer.id});
  assert.equal(game.assets[1].owner,b.id);
  assert.equal(game.turn,a.id);
  assert.throws(()=>click(b,'roll'));
  click(a,'roll',{},[1,2]);
  click(a,'auction');
  click(b,'proposeTrade',{...offer,takeDeeds:[]});
  click(b,'bid',{amount:1250});
  assert.throws(()=>click(c,'acceptTrade',{offerId:game.offer.id}));
  assert.equal(b.cash,1300);
  click(c,'bankrupt');
  assert.equal(game.offer,null);
  assert.equal(game.turn,a.id);
  assert.equal(game.auction.leader,b.id);
  assert.equal(game.deadline,7000);
  click(a,'bankrupt');
  assert.equal(game.winner,b.id);
  assert.equal(game.auction,null);
});

test('bankruptcy during another player’s debt cannot pay the wrong creditor or skip the turn', () => {
  const {game,players:[a,b,c],click}=setup('A','B','C');
  a.cash=0;
  game.assets[3]=deed(b);
  game.assets[1]=deed(c);
  click(a,'roll',{},[1,2]);
  click(c,'bankrupt');
  assert.equal(b.cash,1500);
  assert.equal(game.assets[1],undefined);
  assert.equal(game.turn,a.id);
  assert.equal(game.debt.creditor,b.id);
  assert.throws(()=>click(c,'bankrupt'));
});

test('a bankrupt leader reopens bidding and the auction survives the roller leaving', () => {
  const {game,players:[a,b,c,d],click}=setup('A','B','C','D');
  click(a,'roll',{},[1,2]);click(a,'auction');
  click(b,'bid',{amount:150});
  applyAction(game,b.id,{type:'bankrupt'},4000);
  assert.equal(game.auction.leader,null);
  assert.equal(game.deadline,9000);
  applyAction(game,c.id,{type:'bid',amount:80},4200);
  applyAction(game,a.id,{type:'bankrupt'},4500);
  assert.deepEqual(game.auction.bidders,[c.id,d.id]);
  expireDecision(game,9200);
  assert.equal(game.assets[3].owner,c.id);
  assert.equal(game.turn,c.id);
  assert.equal(game.phase,'roll');
});
