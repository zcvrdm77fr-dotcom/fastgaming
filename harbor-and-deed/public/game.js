import { board, boardFor, groups, groupTiles, jailIndex, settings, route, stepFrom, tokens, availableColor } from './board.js?v=1.16.0';
import { cashChoices, defaultOptions, maps, roomOptions } from './options.js?v=1.11.0';
import { decksFor, kauppis, kauppisResults } from './cards.js?v=1.16.0';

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

function requireColor(index) {
  requireThat(Number.isInteger(index) && index >= 0 && index < tokens.length, 'Valitse nappulalle kelvollinen väri.');
}

export function makePlayer(name, credential, seat, color = seat) {
  requireColor(color);
  return {
    id: crypto.randomUUID(), credential, name, seat, color, cash: settings.startingCash,
    position: 0, jail: null, pardons: 0, bankrupt: false, idle: 0,
  };
}

export function validateOptions(input = {}, current = defaultOptions) {
  requireThat(input && typeof input === 'object' && !Array.isArray(input), 'Virheelliset huoneasetukset.');
  const result = {};
  for (const [key, fallback] of Object.entries(defaultOptions)) {
    const value = input[key] ?? current[key] ?? fallback;
    if (typeof fallback === 'boolean') requireThat(typeof value === 'boolean', 'Virheellinen kytkimen arvo.');
    if (key === 'maxPlayers') requireThat(Number.isInteger(value) && value >= 2 && value <= settings.maxPlayers, 'Valitse 2–8 pelaajaa.');
    if (key === 'startingCash') requireThat(cashChoices.includes(value), 'Valitse sallittu aloitusraha.');
    if (key === 'map') requireThat(typeof value === 'string' && Object.hasOwn(maps, value), 'Valitse tunnettu kartta.');
    result[key] = value;
  }
  return result;
}

const tileAt = (game, id) => boardFor(roomOptions(game).map)[id];

function dealDecks(map) {
  const orders = {};
  for (const [key, cards] of Object.entries(decksFor(map))) {
    const order = shuffle(cards.length);
    // Keep both choices in the first six draws, in distinct random slots.
    const early = shuffle(6);
    for (const kind of ['kauppis', 'krouvi']) {
      const choice = order.findIndex(i => cards[i].choice === kind);
      if (choice < 0) continue;
      const first = early.pop();
      [order[first], order[choice]] = [order[choice], order[first]];
    }
    orders[key] = order;
  }
  return orders;
}

export function makeRoom(code, player, now, options = defaultOptions, inviteKey = null) {
  return {
    schema: 1, code, host: player.id, status: 'lobby', players: [player], options: validateOptions(options), inviteKey, vacationPot: 0,
    turn: null, round: 0, phase: 'lobby', dice: null, doubles: 0, repeat: false,
    deadline: null, purchase: null, auction: null, debt: null, offer: null, card: null,
    assets: {}, log: [], logId: 0, chat: [], chatId: 0, revision: 0, sequence: 0,
    winner: null, updatedAt: now,
    decks: dealDecks(options.map), deckEdition: 4,
  };
}

const findPlayer = (game, id) => game.players.find(player => player.id === id);
const activePlayer = game => findPlayer(game, game.turn);
const activePlayers = game => game.players.filter(player => !player.bankrupt);
const money = amount => `${amount.toLocaleString('fi-FI')} €`;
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
  if (live.length <= 1) game.offer = null;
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
    if (live[0]) addLog(game, `${live[0].name} voitti pelin!`);
    return;
  }
  const index = game.players.findIndex(player => player.id === game.turn);
  const next = game.players.slice(index + 1).find(player => !player.bankrupt) ?? live[0];
  if (next === live[0]) game.round++;
  game.turn = next.id;
  setPhase(game, 'roll');
  addLog(game, `${next.name} on vuorossa.`);
  // Advances only on a fresh personal turn. A double is still the same turn.
  if (next.krouvi && --next.krouvi.turns <= 0) resolveKrouvi(game, next);
}

function finishLanding(game) {
  setPhase(game, game.repeat ? 'roll' : 'end');
  game.repeat = false;
}

function sendToJail(game, player) {
  const reason = game.doubles === 3 ? 'Kolmet tuplat peräkkäin.' :
    game.card?.title ? game.card.title + '.' : 'Vartijat ottivat kiinni.';
  game.card = { deck: 'jail', image: 'vankila', title: 'Mene vankilaan', text: reason + ' Et saa lähtörahaa.' };
  game.lastPath?.push(jailIndex);
  player.position = jailIndex;
  player.jail = 0;
  game.doubles = 0;
  game.repeat = false;
  addLog(game, `${player.name} joutui vankilaan.`);
  finishLanding(game);
}

// Preserve each step, including card detours, for all clients. Use deed IDs
// instead of array offsets: some newer squares sit between older ones.
function walk(game, player, count) {
  game.lastPath ??= [player.position];
  for (let i=0; i<Math.abs(count); i++) {
    player.position = stepFrom(player.position, Math.sign(count));
    game.lastPath.push(player.position);
  }
}

function moveForward(game, player, count) {
  const next = route.indexOf(player.position) + count;
  if (next >= route.length) {
    player.cash += settings.salary;
    addLog(game, `${player.name} sai 200 €, kun ohitti LÄHTÖ-ruudun.`);
  }
  walk(game, player, count);
}

export function rentFor(game, tile, diceTotal) {
  const asset = game.assets[tile.id];
  if (!asset || asset.mortgaged) return 0;
  if (roomOptions(game).noJailRent && findPlayer(game, asset.owner)?.jail != null) return 0;
  if (tile.fixedRent) return tile.fixedRent;
  const matching = board.filter(other => other.type === tile.type && game.assets[other.id]?.owner === asset.owner);
  if (tile.type === 'transport') return 25 * 2 ** (matching.length - 1);
  if (tile.type === 'utility') return diceTotal * (matching.length === 2 ? 10 : 4);
  if (asset.level) return tile.rents[asset.level];
  const monopoly = groupTiles[tile.group].every(other => game.assets[other.id]?.owner === asset.owner);
  return tile.rents[0] * (monopoly && roomOptions(game).doubleRent ? 2 : 1);
}

function payBank(game, player, amount) {
  player.cash -= amount;
  if (roomOptions(game).vacationCash) game.vacationPot = (game.vacationPot ?? 0) + amount;
}

function settle(game, player, obligation) {
  const { amount, creditor, reason, continuation } = obligation;
  if (creditor) {
    player.cash -= amount;
    findPlayer(game, creditor).cash += amount;
  } else payBank(game, player, amount);
  addLog(game, `${player.name} maksoi ${money(amount)} (${reason}).`);
  game.debt = null;
  if (continuation === 'beforeRoll') {
    setPhase(game, 'roll');
  } else if (continuation === 'releaseRoll') {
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
    addLog(game, `${player.name} jäi velkaa ${money(amount)} (${reason}).`);
  }
}

function checkDebt(game) {
  const player = activePlayer(game);
  if (game.phase === 'debt' && player.cash >= game.debt.amount) settle(game, player, game.debt);
}

// IDs 36 and 37 are now card spaces. Migrate once on loading a saved board,
// without moving anyone or drawing a card for an old landing.
export function retireGyms(game, now = Date.now()) {
  const retired = [36, 37];
  const pending = retired.includes(game.purchase) || retired.includes(game.auction?.tile);
  const offered = game.offer && [game.offer.give,game.offer.take]
    .some(side => side.deeds.some(id => retired.includes(id)));
  if (!pending && !offered && !retired.some(id => game.assets[id])) return false;
  game.now = now;
  try {
    for (const id of retired) {
      const asset = game.assets[id];
      if (!asset) continue;
      const owner = findPlayer(game,asset.owner);
      if (owner) {
        const amount = asset.mortgaged ? 125 : 250;
        owner.cash += amount;
        addLog(game, owner.name + ' sai poistetusta kuntosalista hyvityksen ' + money(amount) + '.');
      }
      delete game.assets[id];
    }
    if (offered) {
      game.offer = null;
      addLog(game,'Poistettua kohdetta koskeva kauppatarjous raukesi.');
    }
    if (pending) {
      game.purchase = null;
      game.auction = null;
      addLog(game,'Poistetun kohteen myynti päättyi ilman veloitusta.');
      finishLanding(game);
    }
    if (game.phase === 'debt') checkDebt(game);
    game.revision++;
    game.sequence++;
    return true;
  } finally { delete game.now; }
}

function chooseKrouvi(game, player, give) {
  requireThat(game.phase === 'krouvi' && !player.krouvi, 'Tämä valinta ei ole enää avoinna.');
  if (give) {
    requireThat(player.cash >= 20, 'Tarvitset 20 € käteistä.');
    // The loan goes to the character, not the bank or the holiday pot.
    player.cash -= 20;
    player.krouvi = { gave: true, turns: 1 + randomBelow(2) };
    game.card = { deck: game.card.deck, title: 'Kaksikymppiä lainaan', cash: -20, image: 'loan',
      text: '”Luota muhun.” Saat 30 € takaisin jommallakummalla seuraavista vuoroistasi.' };
    addLog(game, `${player.name} lainasi 20 € Taimon Krouvin edessä.`);
  } else {
    player.krouvi = { gave: false, turns: 1 };
    game.card = { deck: game.card.deck, title: 'Ei heru', image: 'krouvi',
      text: '”No, nähdään vielä.” Pidit rahat taskussa.' };
    addLog(game, `${player.name} ei antanut kahtakymppiä.`);
  }
  finishLanding(game);
}

function resolveKrouvi(game, player) {
  const { gave } = player.krouvi;
  delete player.krouvi;
  if (gave) {
    player.cash += 30;
    game.card = { deck: 'krouvi', title: 'Se maksoi takas!', image: 'repaid', cash: 30,
      text: 'Krouvin tuttu piti sanansa. Sait kaksikymppisen ja kympin päälle.' };
    addLog(game, `${player.name} sai Taimon Krouvilta 30 € takaisin.`);
  } else {
    game.card = { deck: 'krouvi', title: 'Niparit rullas sut', image: 'robbed', cash: -75,
      text: 'Taimon Krouvin porukka tuli taas vastaan. Lompakosta hävisi 75 €.' };
    addLog(game, `Taimon Krouvin porukka rullasi pelaajan ${player.name}. Menetys 75 €.`);
    charge(game, player, 75, 'Taimon Krouvi', null, 'beforeRoll');
  }
}

function chooseKauppis(game, player, give, random) {
  const second = game.phase === 'kauppisMore';
  const spent = (second ? 5 : 0) + (give ? 5 : 0);
  let result = second ? kauppis.stop : kauppis.pass;
  if (give) {
    requireThat(player.cash >= 5, 'Tarvitset vitosen käteistä.');
    // This is a loan to the character. It never feeds the vacation pot.
    player.cash -= 5;
    addLog(game, player.name + (second ? ' antoi Kauppikselle toisen vitosen.' : ' antoi Kauppikselle 5 €.'));
    if (!second && random(5) === 0) {
      game.card = { deck: 'event', ...kauppis.more };
      return setPhase(game, 'kauppisMore');
    }
    let ticket = random(1000);
    result = kauppisResults.find(row => (ticket -= row.weight) < 0);
  }
  const { title, image, text, payout = 0, pot = 0 } = result;
  player.cash += payout;
  // The card shows the full story's net, even when the first five were
  // already debited in the preceding decision. Only payout is credited.
  game.card = { deck: 'event', title, image, text, payout, pot, spent, cash: payout - spent };
  addLog(game, player.name + ' · ' + title + ' ' + (pot ? money(pot) + ' puoliksi. ' : '') +
    'Annoit ' + money(spent) + ', sait ' + money(payout) + '.');
  finishLanding(game);
}

function updateDecks(game) {
  if (game.deckEdition >= 4) return;
  // Preserve the relative order of all old cards in older rooms.
  for (const [key, cards] of Object.entries(decksFor(roomOptions(game).map))) {
    const order = game.decks[key];
    for (let id = 0; id < cards.length; id++) {
      if (order.includes(id)) continue;
      const slots = cards[id].choice === 'kauppis' ? Math.min(order.length + 1, 6) : order.length + 1;
      order.splice(randomBelow(slots), 0, id);
    }
  }
  game.deckEdition = 4;
}

function drawCard(game, player, key, depth) {
  updateDecks(game);
  const order = game.decks[key];
  const cards = decksFor(roomOptions(game).map)[key];
  let card;
  let property;
  for (let attempt = 0; attempt < order.length; attempt++) {
    const index = order.shift();
    order.push(index);
    const candidate = cards[index];
    if (candidate.choice === 'krouvi' && player.krouvi) continue;
    const owned = candidate.properties?.filter(id => game.assets[id]?.owner === player.id);
    if (owned && !owned.length) continue;
    card = candidate;
    if (owned) property = tileAt(game, owned[randomBelow(owned.length)]).name;
    break;
  }
  if (!card) return finishLanding(game);
  const text = card.text.replace('{property}', property ?? '');
  game.card = { title: card.title, text, deck: key, image: card.image ?? null, cash: card.cash ?? null };
  addLog(game, `${player.name} nosti kortin ”${card.title}”. ${text}`);
  if (card.choice === 'krouvi' || card.choice === 'kauppis') {
    return setPhase(game, card.choice);
  }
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
    if (card.back) walk(game, player, -card.back);
    else moveForward(game, player, (route.indexOf(card.move) - route.indexOf(player.position) + route.length) % route.length || route.length);
    return land(game, player, depth + 1);
  }
  finishLanding(game);
}

function land(game, player, depth = 0) {
  const tile = tileAt(game, player.position);
  addLog(game, `${player.name} saapui ruutuun ${tile.name}.`);
  if (tile.type === 'goToJail') return sendToJail(game, player);
  if (tile.type === 'rest' && roomOptions(game).vacationCash && game.vacationPot > 0) {
    player.cash += game.vacationPot;
    addLog(game, `${player.name} sai Muumimaailman potista ${money(game.vacationPot)}.`);
    game.vacationPot = 0;
  }
  if (tile.type === 'fee') return charge(game, player, tile.amount, tile.name);
  if ((tile.type === 'event' || tile.type === 'post') && depth < 8) return drawCard(game, player, tile.type, depth);
  if (tile.price) {
    const asset = game.assets[tile.id];
    if (!asset) {
      game.purchase = tile.id;
      return setPhase(game, 'purchase');
    }
    const rent = asset.owner === player.id ? 0 : rentFor(game, tile, game.dice[0] + game.dice[1]);
    if (rent) return charge(game, player, rent, `vuokra · ${tile.name}`, asset.owner);
  }
  finishLanding(game);
}

function roll(game, player, rollDice) {
  game.card = null;
  game.dice = rollDice();
  const [first, second] = game.dice;
  // Keep the newest throw even after the turn ends, so a client that missed
  // a snapshot can animate it once. Chat and purchases never change this ID.
  game.lastPath = [player.position];
  game.lastRoll = { id: (game.lastRoll?.id ?? 0) + 1, player: player.id, faces: game.dice.slice() };
  const isDouble = first === second;
  const total = first + second;
  addLog(game, `${player.name} heitti ${total}.`);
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
  payBank(game, player, price);
  game.assets[tileId] = { owner: player.id, level: 0, mortgaged: false };
  addLog(game, `${player.name} osti kohteen ${tileAt(game, tileId).name} hintaan ${money(price)}.`);
}

function closeAuction(game) {
  const { leader, tile, bid } = game.auction;
  if (leader) awardDeed(game, findPlayer(game, leader), tile, bid);
  else addLog(game, `${tileAt(game, tile).name} jäi ilman tarjouksia.`);
  game.auction = null;
  if (activePlayer(game).bankrupt) return advanceTurn(game);
  finishLanding(game);
}

// All challengers share one deadline. The cursor only schedules bots and
// suggests a seat on a shared device. Passing never adds time.
function advanceAuction(game, after, restart = false) {
  const auction = game.auction;
  const index = game.players.findIndex(player => player.id === after);
  const order = [...game.players.slice(index + 1), ...game.players.slice(0, index + 1)];
  const challengers = order.filter(p => p.id !== auction.leader && auction.bidders.includes(p.id));
  if (!challengers.length) return closeAuction(game);
  auction.bidder = (challengers.find(p => p.bot) ?? challengers[0]).id;
  if (restart) setPhase(game, 'auction', settings.bidSeconds);
}

function startAuction(game, player) {
  const tile = game.purchase;
  game.purchase = null;
  if (!roomOptions(game).auctions) return finishLanding(game);
  game.auction = { tile, bid: 0, leader: null, bidders: activePlayers(game).map(member => member.id) };
  addLog(game, `${tileAt(game, tile).name} on huutokaupassa.`);
  advanceAuction(game, player.id, true);
}

function passAuction(game, player) {
  game.auction.bidders = game.auction.bidders.filter(id => id !== player.id);
  addLog(game, `${player.name} vetäytyi huutokaupasta.`);
  advanceAuction(game, player.id);
}

const canManage = phase => ['roll', 'purchase', 'end', 'debt'].includes(phase);
const sellValue = tile => Math.floor(groups[tile.group].build / 2);

function manageAsset(game, player, type, tileId) {
  const asset = game.assets[tileId];
  const tile = tileAt(game, tileId);
  requireThat(tile?.price && asset?.owner === player.id, 'You do not own that deed.');
  const set = tile.group ? groupTiles[tile.group] : [];
  const levels = set.map(other => game.assets[other.id]?.level ?? 0);
  const loan = Math.floor(tile.price / 2);
  const release = Math.ceil(loan * 11 / 10);
  let detail;
  if (type === 'build') {
    requireThat(game.phase !== 'debt', 'Settle the debt before building.');
    requireThat(set.length && set.every(other => owns(game, other, player) && !game.assets[other.id].mortgaged), 'Own the entire unmortgaged color group to build.');
    requireThat(asset.level < 5 && (!roomOptions(game).evenBuild || asset.level === Math.min(...levels)), 'Build evenly across the color group, up to one hotel per deed.');
    const cost = groups[tile.group].build;
    requireThat(player.cash >= cost, 'Not enough cash to build.');
    payBank(game, player, cost);
    asset.level++;
    detail = asset.level === 5 ? 'rakensi hotellin kohteeseen' : 'rakensi talon kohteeseen';
  } else if (type === 'sellBuilding') {
    requireThat(asset.level > 0 && (!roomOptions(game).evenBuild || asset.level === Math.max(...levels)), 'Sell evenly, starting with a most-developed deed.');
    player.cash += sellValue(tile);
    asset.level--;
    detail = 'myi rakennuksen kohteesta';
  } else if (type === 'mortgage') {
    requireThat(roomOptions(game).mortgage, 'Panttaus on pois käytöstä.');
    requireThat(!asset.mortgaged && levels.every(level => level === 0), 'Sell all improvements in the color group before mortgaging.');
    asset.mortgaged = true;
    player.cash += loan;
    detail = 'panttasi kohteen';
  } else {
    requireThat(game.phase !== 'debt' && asset.mortgaged && player.cash >= release, `Release a mortgage for ${money(release)} after settling any debt.`);
    asset.mortgaged = false;
    payBank(game, player, release);
    detail = 'lunasti kohteen';
  }
  addLog(game, `${player.name} ${detail} ${tile.name}.`);
  checkDebt(game);
}

function tradeSide(game, player, cash, deeds) {
  requireThat(Number.isSafeInteger(cash) && cash >= 0 && cash <= player.cash - (game.auction?.leader === player.id ? game.auction.bid : 0), 'A player cannot offer more cash than they have.');
  requireThat(Array.isArray(deeds) && deeds.length <= board.length && new Set(deeds).size === deeds.length, 'Choose each trade deed once.');
  for (const id of deeds) {
    const tile = Number.isInteger(id) ? tileAt(game, id) : null;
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
  addLog(game, `${player.name} teki tarjouksen pelaajalle ${target.name}.`);
}

function finishTrade(game, player, action) {
  const offer = game.offer;
  requireThat(offer && offer.id === action.offerId, 'This trade offer expired.');
  const from = findPlayer(game, offer.from);
  const to = findPlayer(game, offer.to);
  if (action.type === 'cancelTrade') {
    requireThat(player === from, 'Only the sender can withdraw this offer.', 403);
    addLog(game, `${from.name} perui tarjouksen.`);
  } else {
    requireThat(player === to, 'Only the recipient can answer this offer.', 403);
    if (action.type === 'acceptTrade') {
      const give = tradeSide(game, from, offer.give.cash, offer.give.deeds);
      const take = tradeSide(game, to, offer.take.cash, offer.take.deeds);
      from.cash += take.cash - give.cash;
      to.cash += give.cash - take.cash;
      for (const id of give.deeds) game.assets[id].owner = to.id;
      for (const id of take.deeds) game.assets[id].owner = from.id;
      addLog(game, `${from.name} ja ${to.name} tekivät kaupat.`);
    } else {
      addLog(game, `${to.name} hylkäsi tarjouksen.`);
    }
  }
  game.offer = null;
  checkDebt(game);
}

function bankrupt(game, player) {
  const creditor = game.turn === player.id && game.debt?.creditor ? findPlayer(game, game.debt.creditor) : null;
  for (const [id, asset] of Object.entries(game.assets)) {
    if (asset.owner !== player.id) continue;
    if (creditor) {
      if (asset.level) player.cash += asset.level * sellValue(tileAt(game, id));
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
  delete player.krouvi;
  player.bankrupt = true;
  addLog(game, `${player.name} putosi pelistä.`);
  if (game.offer?.from === player.id || game.offer?.to === player.id) game.offer = null;
  if (game.debt?.creditor === player.id) game.debt.creditor = null;
  if (activePlayers(game).length <= 1) return advanceTurn(game);
  if (game.auction) {
    const auction = game.auction;
    auction.bidders = auction.bidders.filter(id => id !== player.id);
    const lostLeader = auction.leader === player.id;
    if (lostLeader) {
      auction.leader = null;
      auction.bid = 0;
    }
    return advanceAuction(game, player.id, lostLeader);
  }
  if (game.turn === player.id) advanceTurn(game);
}

export function joinRoom(game, player) {
  requireThat(game.status === 'lobby', 'Peli on jo alkanut.', 409);
  requireThat(game.players.length < roomOptions(game).maxPlayers, 'Huone on täynnä.', 409);
  requireThat(!game.players.some(member => member.name.toLocaleLowerCase() === player.name.toLocaleLowerCase()), 'Nimi on jo käytössä. Valitse toinen nimi.', 409);
  // The chosen colour may have been taken while a guest was joining.
  player.color = availableColor(game.players, player.color ?? player.seat);
  game.players.push(player);
  addLog(game, `${player.name} liittyi huoneeseen.`);
}

export function applyAction(game, playerId, action, now, rollDice = () => [1 + randomBelow(6), 1 + randomBelow(6)], random = randomBelow) {
  const player = findPlayer(game, playerId);
  requireThat(player, 'Pelipaikka ei ole enää käytettävissä.', 403);
  game.now = now;
  try {
    if (['configure', 'addBot', 'removeBot', 'start'].includes(action.type)) {
      requireThat(game.status === 'lobby' && game.host === player.id, 'Vain huoneen vetäjä voi tehdä tämän aulassa.', 403);
    }
    const options = roomOptions(game);
    if (action.type === 'color') {
      requireThat(game.status === 'lobby', 'Väriä voi vaihtaa vain peliaulassa.');
      requireColor(action.color);
      requireThat(availableColor(game.players.filter(other => other !== player), action.color) === action.color,
        'Väri on jo käytössä. Valitse vapaa väri.', 409);
      player.color = action.color;
      return;
    }
    if (action.type === 'configure') {
      const updated = validateOptions(action.options, options);
      requireThat(updated.maxPlayers >= game.players.length, 'Pelaajaraja ei voi olla nykyistä pelaajamäärää pienempi.');
      requireThat(updated.allowBots || !game.players.some(member => member.bot), 'Poista botit ennen kuin suljet bottiasetuksen.');
      if (updated.map !== options.map) game.decks = dealDecks(updated.map);
      game.options = updated;
      return;
    }
    if (action.type === 'addBot') return addBot(game);
    if (action.type === 'removeBot') {
      requireThat(game.players.some(member => member.id === action.target && member.bot), 'Valitse poistettava botti.');
      game.players = game.players.filter(member => member.id !== action.target);
      return;
    }
    if (action.type === 'start') {
      if (game.players.length === 1 && options.allowBots) addBot(game);
      requireThat(game.players.length >= 2, 'Kutsu vähintään yksi kaveri.');
      if (options.randomOrder) game.players = shuffle(game.players.length).map(index => game.players[index]);
      for (const member of game.players) member.cash = options.startingCash;
      game.status = 'playing';
      addLog(game, 'Peli alkoi.');
      return advanceTurn(game);
    }
    if (action.type === 'leave') {
      requireThat(game.status === 'lobby', 'You can leave a seat before the game begins.');
      game.players = game.players.filter(member => member !== player);
      if (game.host === player.id) {
        game.host = game.players.find(member => !member.bot)?.id ?? null;
        if (!game.host) game.players = [];
      }
      addLog(game, `${player.name} poistui huoneesta.`);
      return;
    }
    if (action.type === 'host') {
      const next = findPlayer(game, action.target);
      requireThat(game.status === 'lobby' && game.host === player.id && next && next !== player && !next.bot, 'Choose another player in your lobby.');
      game.host = next.id;
      addLog(game, `${next.name} on nyt vetäjä.`);
      return;
    }
    requireThat(game.status === 'playing' && !player.bankrupt, 'You do not have an active seat.');
    requireThat(!game.auction || now < game.deadline, 'Huutokauppa päättyi jo.', 409);
    if (action.type === 'bankrupt') return bankrupt(game, player);
    if (action.type === 'proposeTrade') return proposeTrade(game, player, action);
    if (['acceptTrade', 'declineTrade', 'cancelTrade'].includes(action.type)) return finishTrade(game, player, action);
    if (action.type === 'bid' || action.type === 'passBid') {
      requireThat(game.phase === 'auction' && game.auction.bidders.includes(player.id) && game.auction.leader !== player.id, 'Et voi korottaa nyt.', 403);
      if (action.type === 'passBid') return passAuction(game, player);
      requireThat(Number.isSafeInteger(action.amount) && action.amount >= game.auction.bid + 10 && action.amount <= player.cash, 'Bid at least €10 above the current bid and within your cash.');
      game.auction.bid = action.amount;
      game.auction.leader = player.id;
      addLog(game, `${player.name} tarjosi ${money(action.amount)}.`);
      return advanceAuction(game, player.id, true);
    }
    requireThat(game.turn === player.id, 'It is not your turn.', 403);
    if (game.phase === 'kauppis' || game.phase === 'kauppisMore') {
      const first = game.phase === 'kauppis';
      const yes = first ? 'give5' : 'giveMore5';
      const no = first ? 'refuse5' : 'stop5';
      requireThat(action.type === yes || action.type === no, 'Valitse, annatko vitosen.');
      return chooseKauppis(game, player, action.type === yes, random);
    }
    if (canManage(game.phase) && ['build', 'sellBuilding', 'mortgage', 'unmortgage'].includes(action.type)) {
      requireThat(Number.isInteger(action.tileId), 'Choose a deed.');
      return manageAsset(game, player, action.type, action.tileId);
    }
    if (action.type === 'give20' || action.type === 'refuse20') {
      return chooseKrouvi(game, player, action.type === 'give20');
    }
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
      const tile = tileAt(game, game.purchase);
      requireThat(player.cash >= tile.price, 'Not enough cash to buy this deed.');
      awardDeed(game, player, tile.id, tile.price);
      game.purchase = null;
      return finishLanding(game);
    }
    if (game.phase === 'purchase' && action.type === 'auction') return startAuction(game, player);
    if (game.phase === 'end' && action.type === 'end') return advanceTurn(game);
    throw new GameError('That action is unavailable now.');
  } finally {
    delete game.now;
  }
}

function addBot(game) {
  requireThat(roomOptions(game).allowBots, 'Ota botit käyttöön huoneasetuksista.');
  requireThat(game.players.length < roomOptions(game).maxPlayers, 'Huone on täynnä.', 409);
  const seat = Array.from({ length: settings.maxPlayers }, (_, index) => index)
    .find(index => !game.players.some(member => member.seat === index));
  let number = seat + 1;
  while (game.players.some(member => member.name.toLocaleLowerCase() === `botti ${number}`)) number++;
  const bot = { ...makePlayer(`Botti ${number}`, null, seat), bot: true };
  joinRoom(game, bot);
}

export function playBotDecision(game, now) {
  if (game.status !== 'playing' || (game.auction && now >= game.deadline)) return false;
  const actor = game.phase === 'auction' ? findPlayer(game, game.auction.bidder) : activePlayer(game);
  if (game.offer && findPlayer(game, game.offer.to)?.bot) {
    applyAction(game, game.offer.to, { type: 'declineTrade', offerId: game.offer.id }, now);
    return true;
  }
  if (!actor?.bot) return false;
  let action;
  if (game.phase === 'kauppis') {
    action = { type: actor.cash >= 5 ? 'give5' : 'refuse5' };
  } else if (game.phase === 'kauppisMore') {
    action = { type: actor.cash >= 105 ? 'giveMore5' : 'stop5' };
  } else if (game.phase === 'krouvi') {
    action = { type: actor.cash >= 20 ? 'give20' : 'refuse20' };
  } else if (game.phase === 'auction') {
    const amount = game.auction.bid + 10;
    const tile = tileAt(game, game.auction.tile);
    action = { type: amount <= Math.min(actor.cash - 100, tile.price * .8) ? 'bid' : 'passBid', amount };
  } else if (game.phase === 'purchase') {
    action = { type: actor.cash >= tileAt(game, game.purchase).price + 100 ? 'buy' : 'auction' };
  } else if (game.phase === 'debt') {
    const owned = Object.entries(game.assets).filter(([, asset]) => asset.owner === actor.id);
    const building = owned.find(([id, asset]) => asset.level && (!roomOptions(game).evenBuild
      || groupTiles[tileAt(game, id).group].every(tile => (game.assets[tile.id]?.level ?? 0) <= asset.level)));
    const mortgage = roomOptions(game).mortgage && owned.find(([id, asset]) => {
      const group = tileAt(game, id).group;
      return !asset.mortgaged && (!group || groupTiles[group].every(tile => !game.assets[tile.id]?.level));
    });
    action = building ? { type: 'sellBuilding', tileId: Number(building[0]) }
      : mortgage ? { type: 'mortgage', tileId: Number(mortgage[0]) } : { type: 'bankrupt' };
  } else {
    action = { type: game.phase === 'roll' ? 'roll' : 'end' };
  }
  applyAction(game, actor.id, action, now);
  return true;
}

export function expireDecision(game, now) {
  if (game.status !== 'playing' || game.deadline > now) return false;
  game.now = now;
  const player = activePlayer(game);
  try {
    if (game.phase === 'kauppis' || game.phase === 'kauppisMore') {
      addLog(game, player.name + ' ei vastannut ajoissa.');
      chooseKauppis(game, player, false);
    } else if (game.phase === 'krouvi') {
      addLog(game, `${player.name} ei vastannut ajoissa.`);
      chooseKrouvi(game, player, false);
    } else if (game.phase === 'auction') {
      closeAuction(game);
    } else if (game.phase === 'purchase') {
      startAuction(game, player);
    } else if (game.phase === 'debt') {
      bankrupt(game, player);
    } else if (game.phase === 'roll' && !game.dice && ++player.idle >= 3) {
      addLog(game, `${player.name} jätti kolme vuoroa väliin.`);
      bankrupt(game, player);
    } else {
      addLog(game, `${player.name} ei ehtinyt toimia ajoissa.`);
      advanceTurn(game);
    }
    return true;
  } finally {
    delete game.now;
  }
}
