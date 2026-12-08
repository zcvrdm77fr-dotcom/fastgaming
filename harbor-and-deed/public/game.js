import { board, groups, groupTiles, jailIndex, settings } from './board.js?v=1.3.0';
import { decks } from './cards.js?v=1.3.0';

export class GameError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function requireThat(condition, message, status) {
  if (!condition) throw new GameError(message, status);
}

const addLog = (game, text) => {
  game.log.push({ id: ++game.logId, text });
  if (game.log.length > 80) game.log.shift();
};

function randomBelow(limit) {
  const values = new Uint32Array(1);
  const ceiling = 2 ** 32 - (2 ** 32 % limit);
  do { crypto.getRandomValues(values); } while (values[0] >= ceiling);
  return values[0] % limit;
}

const shuffle = length => {
  const values = Array.from({ length }, (_, index) => index);
  for (let index = length - 1; index > 0; index--) {
    const other = randomBelow(index + 1);
    [values[index], values[other]] = [values[other], values[index]];
  }
  return values;
};

export function makePlayer(name, credential, seat) {
  return {
    id: crypto.randomUUID(), credential, name, seat, cash: settings.startingCash,
    position: 0, jail: null, pardons: 0, bankrupt: false, idle: 0,
  };
}

export function makeRoom(code, player, now) {
  return {
    schema: 1, code, host: player.id, status: 'lobby', players: [player],
    turn: null, round: 0, phase: 'lobby', dice: null, doubles: 0, repeat: false,
    deadline: null, purchase: null, auction: null, debt: null, offer: null, card: null,
    assets: {}, log: [], logId: 0, chat: [], chatId: 0, revision: 0, sequence: 0,
    winner: null, updatedAt: now,
    decks: Object.fromEntries(Object.entries(decks).map(([key, cards]) => [key, shuffle(cards.length)])),
  };
}

const findPlayer = (game, id) => game.players.find(player => player.id === id);
const activePlayer = game => findPlayer(game, game.turn);
const activePlayers = game => game.players.filter(player => !player.bankrupt);
const money = amount => `€${amount.toLocaleString('en-IE')}`;
const owns = (game, tile, player) => game.assets[tile.id]?.owner === player.id;

function setPhase(game, phase, seconds = settings.turnSeconds) {
  game.phase = phase;
  game.deadline = game.now + seconds * 1000;
}

function advanceTurn(game) {
  const live = activePlayers(game);
  game.purchase = null;
  game.auction = null;
  game.debt = null;
  game.offer = null;
  game.card = null;
  game.doubles = 0;
  game.repeat = false;
  game.dice = null;
  if (live.length <= 1) {
    game.status = 'finished';
    game.phase = 'finished';
    game.turn = null;
    game.deadline = null;
    game.winner = live[0]?.id ?? null;
    if (live[0]) addLog(game, `${live[0].name} wins Harbor & Deed!`);
    return;
  }
  const index = game.players.findIndex(player => player.id === game.turn);
  const next = game.players.slice(index + 1).find(player => !player.bankrupt) ?? live[0];
  if (next === live[0]) game.round++;
  game.turn = next.id;
  setPhase(game, 'roll');
  addLog(game, `${next.name} is up.`);
}

function finishLanding(game) {
  setPhase(game, game.repeat ? 'roll' : 'end');
  game.repeat = false;
}

function sendToJail(game, player) {
  player.position = jailIndex;
  player.jail = 0;
  game.doubles = 0;
  game.repeat = false;
  addLog(game, `${player.name} joutui vankilaan.`);
  finishLanding(game);
}

function moveForward(game, player, count) {
  const next = player.position + count;
  if (next >= board.length) {
    player.cash += settings.salary;
    addLog(game, `${player.name} sai 200 €, kun ohitti LÄHTÖ-ruudun.`);
  }
  player.position = next % board.length;
}

export function rentFor(game, tile, diceTotal) {
  const asset = game.assets[tile.id];
  if (!asset || asset.mortgaged) return 0;
  const matching = board.filter(other => other.type === tile.type && game.assets[other.id]?.owner === asset.owner);
  if (tile.type === 'transport') return 25 * 2 ** (matching.length - 1);
  if (tile.type === 'utility') return diceTotal * (matching.length === 2 ? 10 : 4);
  if (asset.level) return tile.rents[asset.level];
  const monopoly = groupTiles[tile.group].every(other => game.assets[other.id]?.owner === asset.owner);
  return tile.rents[0] * (monopoly ? 2 : 1);
}

function settle(game, player, obligation) {
  const { amount, creditor, reason, continuation } = obligation;
  player.cash -= amount;
  if (creditor) findPlayer(game, creditor).cash += amount;
  addLog(game, `${player.name} paid ${money(amount)} for ${reason}.`);
  game.debt = null;
  if (continuation === 'releaseRoll') {
    player.jail = null;
    setPhase(game, 'roll');
  } else if (continuation === 'releaseMove') {
    player.jail = null;
    moveForward(game, player, game.dice[0] + game.dice[1]);
    land(game, player);
  } else {
    finishLanding(game);
  }
}

function charge(game, player, amount, reason, creditor = null, continuation = 'landing') {
  const obligation = { amount, creditor, reason, continuation };
  if (player.cash >= amount) {
    settle(game, player, obligation);
  } else {
    game.debt = obligation;
    setPhase(game, 'debt');
    addLog(game, `${player.name} owes ${money(amount)} for ${reason}.`);
  }
}

function checkDebt(game) {
  const player = activePlayer(game);
  if (game.phase === 'debt' && player.cash >= game.debt.amount) settle(game, player, game.debt);
}

function drawCard(game, player, key, depth) {
  const order = game.decks[key];
  const index = order.shift();
  order.push(index);
  const card = decks[key][index];
  game.card = { title: card.title, text: card.text, deck: key };
  addLog(game, `${player.name} nosti kortin ”${card.title}”. ${card.text}`);
  if (card.jail) return sendToJail(game, player);
  if (card.pardon) player.pardons++;
  if (card.cash > 0) player.cash += card.cash;
  if (card.cash < 0) return charge(game, player, -card.cash, card.title);
  if (card.repairs) {
    const cost = Object.values(game.assets).filter(asset => asset.owner === player.id)
      .reduce((sum, asset) => sum + (asset.level === 5 ? 100 : asset.level * 25), 0);
    if (cost) return charge(game, player, cost, card.title);
  }
  if (Number.isInteger(card.move) || card.back) {
    if (card.back) player.position = (player.position + board.length - card.back) % board.length;
    else moveForward(game, player, (card.move - player.position + board.length) % board.length || board.length);
    return land(game, player, depth + 1);
  }
  finishLanding(game);
}

function land(game, player, depth = 0) {
  const tile = board[player.position];
  addLog(game, `${player.name} landed on ${tile.name}.`);
  if (tile.type === 'goToJail') return sendToJail(game, player);
  if (tile.type === 'fee') return charge(game, player, tile.amount, tile.name);
  if ((tile.type === 'event' || tile.type === 'post') && depth < 8) return drawCard(game, player, tile.type, depth);
  if (tile.price) {
    const asset = game.assets[tile.id];
    if (!asset) {
      game.purchase = tile.id;
      return setPhase(game, 'purchase');
    }
    const rent = asset.owner === player.id ? 0 : rentFor(game, tile, game.dice[0] + game.dice[1]);
    if (rent) return charge(game, player, rent, `rent at ${tile.name}`, asset.owner);
  }
  finishLanding(game);
}

function roll(game, player, rollDice) {
  game.card = null;
  game.dice = rollDice();
  const [first, second] = game.dice;
  const isDouble = first === second;
  const total = first + second;
  addLog(game, `${player.name} rolled ${first} + ${second}.`);
  if (player.jail !== null) {
    if (isDouble) {
      player.jail = null;
      addLog(game, `${player.name} heitti tuplat ja pääsi pois vankilasta.`);
    } else {
      player.jail++;
      if (player.jail < 3) return finishLanding(game);
      return charge(game, player, settings.bail, 'vankilan vapautusmaksu', null, 'releaseMove');
    }
  } else if (isDouble) {
    game.doubles++;
    if (game.doubles === 3) return sendToJail(game, player);
    game.repeat = true;
  }
  moveForward(game, player, total);
  land(game, player);
}

function awardDeed(game, player, tileId, price) {
  player.cash -= price;
  game.assets[tileId] = { owner: player.id, level: 0, mortgaged: false };
  addLog(game, `${player.name} bought ${board[tileId].name} for ${money(price)}.`);
}

function advanceAuction(game) {
  const auction = game.auction;
  const challengers = auction.bidders.filter(id => id !== auction.leader);
  if (!challengers.length) {
    if (auction.leader) awardDeed(game, findPlayer(game, auction.leader), auction.tile, auction.bid);
    else addLog(game, `${board[auction.tile].name} received no bids.`);
    game.auction = null;
    return finishLanding(game);
  }
  const index = game.players.findIndex(player => player.id === auction.bidder);
  const order = [...game.players.slice(index + 1), ...game.players.slice(0, index + 1)];
  auction.bidder = order.find(player => challengers.includes(player.id)).id;
  setPhase(game, 'auction', settings.bidSeconds);
}

function startAuction(game, player) {
  const tile = game.purchase;
  game.purchase = null;
  game.offer = null;
  game.auction = { tile, bid: 0, leader: null, bidder: player.id, bidders: activePlayers(game).map(member => member.id) };
  addLog(game, `${board[tile].name} is up for auction.`);
  advanceAuction(game);
}

function passAuction(game, player) {
  game.auction.bidders = game.auction.bidders.filter(id => id !== player.id);
  addLog(game, `${player.name} passed in the auction.`);
  advanceAuction(game);
}

const canManage = phase => ['roll', 'purchase', 'end', 'debt'].includes(phase);
const sellValue = tile => Math.floor(groups[tile.group].build / 2);

function manageAsset(game, player, type, tileId) {
  const asset = game.assets[tileId];
  const tile = board[tileId];
  requireThat(tile?.price && asset?.owner === player.id, 'You do not own that deed.');
  const set = tile.group ? groupTiles[tile.group] : [];
  const levels = set.map(other => game.assets[other.id]?.level ?? 0);
  const loan = Math.floor(tile.price / 2);
  const release = Math.ceil(loan * 11 / 10);
  let detail;
  if (type === 'build') {
    requireThat(game.phase !== 'debt', 'Settle the debt before building.');
    requireThat(set.length && set.every(other => owns(game, other, player) && !game.assets[other.id].mortgaged), 'Own the entire unmortgaged color group to build.');
    requireThat(asset.level < 5 && asset.level === Math.min(...levels), 'Build evenly across the color group, up to one hotel per deed.');
    const cost = groups[tile.group].build;
    requireThat(player.cash >= cost, 'Not enough cash to build.');
    player.cash -= cost;
    asset.level++;
    detail = asset.level === 5 ? 'built a hotel at' : 'built a house at';
  } else if (type === 'sellBuilding') {
    requireThat(asset.level > 0 && asset.level === Math.max(...levels), 'Sell evenly, starting with a most-developed deed.');
    player.cash += sellValue(tile);
    asset.level--;
    detail = 'sold an improvement at';
  } else if (type === 'mortgage') {
    requireThat(!asset.mortgaged && levels.every(level => level === 0), 'Sell all improvements in the color group before mortgaging.');
    asset.mortgaged = true;
    player.cash += loan;
    detail = 'mortgaged';
  } else {
    requireThat(game.phase !== 'debt' && asset.mortgaged && player.cash >= release, `Release a mortgage for ${money(release)} after settling any debt.`);
    asset.mortgaged = false;
    player.cash -= release;
    detail = 'released the mortgage on';
  }
  addLog(game, `${player.name} ${detail} ${tile.name}.`);
  checkDebt(game);
}

function tradeSide(game, player, cash, deeds) {
  requireThat(Number.isSafeInteger(cash) && cash >= 0 && cash <= player.cash, 'A player cannot offer more cash than they have.');
  requireThat(Array.isArray(deeds) && deeds.length <= board.length && new Set(deeds).size === deeds.length, 'Choose each trade deed once.');
  for (const id of deeds) {
    const tile = Number.isInteger(id) ? board[id] : null;
    requireThat(tile?.price && owns(game, tile, player), 'A trade includes a deed the player does not own.');
    requireThat(!tile.group || groupTiles[tile.group].every(other => !game.assets[other.id]?.level), 'Sell all improvements in a color group before trading a deed from it.');
  }
  return { cash, deeds };
}

function proposeTrade(game, player, action) {
  const target = findPlayer(game, action.target);
  requireThat(target && target !== player && !target.bankrupt, 'Choose an active trading partner.');
  requireThat(!game.offer, 'Resolve the current trade offer first.');
  const give = tradeSide(game, player, action.giveCash, action.giveDeeds);
  const take = tradeSide(game, target, action.takeCash, action.takeDeeds);
  requireThat(give.cash || take.cash || give.deeds.length || take.deeds.length, 'Include cash or at least one deed.');
  game.offer = { id: crypto.randomUUID(), from: player.id, to: target.id, give, take };
  addLog(game, `${player.name} proposed a trade to ${target.name}.`);
}

function finishTrade(game, player, action) {
  const offer = game.offer;
  requireThat(offer?.id === action.offerId && canManage(game.phase), 'This trade offer expired.');
  const from = findPlayer(game, offer.from);
  const to = findPlayer(game, offer.to);
  if (action.type === 'cancelTrade') {
    requireThat(player === from, 'Only the sender can withdraw this offer.', 403);
    addLog(game, `${from.name} withdrew the trade offer.`);
  } else {
    requireThat(player === to, 'Only the recipient can answer this offer.', 403);
    if (action.type === 'acceptTrade') {
      const give = tradeSide(game, from, offer.give.cash, offer.give.deeds);
      const take = tradeSide(game, to, offer.take.cash, offer.take.deeds);
      from.cash += take.cash - give.cash;
      to.cash += give.cash - take.cash;
      for (const id of give.deeds) game.assets[id].owner = to.id;
      for (const id of take.deeds) game.assets[id].owner = from.id;
      addLog(game, `${from.name} and ${to.name} completed a trade.`);
    } else {
      addLog(game, `${to.name} declined the trade.`);
    }
  }
  game.offer = null;
  checkDebt(game);
}

function bankrupt(game, player) {
  const creditor = game.debt?.creditor ? findPlayer(game, game.debt.creditor) : null;
  for (const [id, asset] of Object.entries(game.assets)) {
    if (asset.owner !== player.id) continue;
    if (creditor) {
      if (asset.level) player.cash += asset.level * sellValue(board[id]);
      asset.level = 0;
      asset.owner = creditor.id;
    } else {
      delete game.assets[id];
    }
  }
  if (creditor) {
    creditor.cash += player.cash;
    creditor.pardons += player.pardons;
  }
  player.cash = 0;
  player.pardons = 0;
  player.bankrupt = true;
  addLog(game, `${player.name} has been eliminated.`);
  advanceTurn(game);
}

export function joinRoom(game, player) {
  requireThat(game.status === 'lobby', 'This game has already started.', 409);
  requireThat(game.players.length < settings.maxPlayers, 'This room is full.', 409);
  requireThat(!game.players.some(member => member.name.toLocaleLowerCase() === player.name.toLocaleLowerCase()), 'That name is already in this room.', 409);
  game.players.push(player);
  addLog(game, `${player.name} joined the room.`);
}

export function applyAction(game, playerId, action, now, rollDice = () => [1 + randomBelow(6), 1 + randomBelow(6)]) {
  const player = findPlayer(game, playerId);
  requireThat(player, 'Your seat is no longer available.', 403);
  game.now = now;
  try {
    if (action.type === 'start') {
      requireThat(game.status === 'lobby' && game.host === player.id, 'Only the host can start the game.', 403);
      requireThat(game.players.length >= 2, 'Invite at least one other player.');
      game.status = 'playing';
      addLog(game, 'The game began.');
      return advanceTurn(game);
    }
    if (action.type === 'leave') {
      requireThat(game.status === 'lobby', 'You can leave a seat before the game begins.');
      game.players = game.players.filter(member => member !== player);
      if (game.host === player.id) game.host = game.players[0]?.id ?? null;
      addLog(game, `${player.name} left the room.`);
      return;
    }
    if (action.type === 'host') {
      const next = findPlayer(game, action.target);
      requireThat(game.status === 'lobby' && game.host === player.id && next && next !== player, 'Choose another player in your lobby.');
      game.host = next.id;
      addLog(game, `${next.name} is now hosting.`);
      return;
    }
    requireThat(game.status === 'playing' && !player.bankrupt, 'You do not have an active seat.');
    if (['acceptTrade', 'declineTrade', 'cancelTrade'].includes(action.type)) return finishTrade(game, player, action);
    if (action.type === 'bid' || action.type === 'passBid') {
      requireThat(game.phase === 'auction' && game.auction.bidder === player.id, 'It is not your bid.', 403);
      if (action.type === 'passBid') return passAuction(game, player);
      requireThat(Number.isSafeInteger(action.amount) && action.amount >= game.auction.bid + 10 && action.amount <= player.cash, 'Bid at least €10 above the current bid and within your cash.');
      game.auction.bid = action.amount;
      game.auction.leader = player.id;
      addLog(game, `${player.name} bid ${money(action.amount)}.`);
      return advanceAuction(game);
    }
    requireThat(game.turn === player.id, 'It is not your turn.', 403);
    if (canManage(game.phase) && ['build', 'sellBuilding', 'mortgage', 'unmortgage'].includes(action.type)) {
      requireThat(Number.isInteger(action.tileId), 'Choose a deed.');
      return manageAsset(game, player, action.type, action.tileId);
    }
    if (canManage(game.phase) && action.type === 'proposeTrade') return proposeTrade(game, player, action);
    if (action.type === 'roll' && game.phase === 'roll') {
      player.idle = 0;
      return roll(game, player, rollDice);
    }
    if (game.phase === 'roll' && player.jail !== null && ['bail', 'pardon'].includes(action.type)) {
      if (action.type === 'bail') return charge(game, player, settings.bail, 'vankilan vapautusmaksu', null, 'releaseRoll');
      requireThat(player.pardons > 0, 'Sinulla ei ole vara-avainta.');
      player.pardons--;
      player.jail = null;
      addLog(game, `${player.name} käytti vara-avaimen ja pääsi pois vankilasta.`);
      return setPhase(game, 'roll');
    }
    if (game.phase === 'purchase' && action.type === 'buy') {
      const tile = board[game.purchase];
      requireThat(player.cash >= tile.price, 'Not enough cash to buy this deed.');
      awardDeed(game, player, tile.id, tile.price);
      game.purchase = null;
      return finishLanding(game);
    }
    if (game.phase === 'purchase' && action.type === 'auction') return startAuction(game, player);
    if (game.phase === 'end' && action.type === 'end') return advanceTurn(game);
    if (game.phase === 'debt' && action.type === 'bankrupt') return bankrupt(game, player);
    throw new GameError('That action is unavailable now.');
  } finally {
    delete game.now;
  }
}

export function expireDecision(game, now) {
  if (game.status !== 'playing' || game.deadline > now) return false;
  game.now = now;
  const player = activePlayer(game);
  try {
    if (game.phase === 'auction') {
      passAuction(game, findPlayer(game, game.auction.bidder));
    } else if (game.phase === 'purchase') {
      startAuction(game, player);
    } else if (game.phase === 'debt') {
      bankrupt(game, player);
    } else if (game.phase === 'roll' && !game.dice && ++player.idle >= 3) {
      addLog(game, `${player.name} missed three turns.`);
      bankrupt(game, player);
    } else {
      addLog(game, `${player.name} ran out of time.`);
      advanceTurn(game);
    }
    return true;
  } finally {
    delete game.now;
  }
}
