import { applyAction, joinRoom, makePlayer, makeRoom, playBotDecision } from './game.js?v=1.12.0';
import { board, groups, groupTiles } from './board.js?v=1.12.0';
import { defaultOptions } from './options.js?v=1.11.0';

const names = ['fasti', 'Hilla', 'Eetu', 'Nelli', 'Arttu'];
export const maxBots = names.length;

export function createSolo(name, count = maxBots, now = Date.now(), color = 0) {
  if (!Number.isInteger(count) || count < 1 || count > maxBots) throw new RangeError('Valitse 1–5 bottia.');
  const opponents = names.slice(0, count);
  const nickname = name.trim().slice(0, 24) || 'Pelaaja 1';
  const taken = opponents.some(n => n.toLowerCase() === nickname.toLowerCase());
  const human = makePlayer(taken ? nickname + ' (sinä)' : nickname, null, 0, color);
  const game = makeRoom('bots', human, now, { ...defaultOptions, allowBots: true, maxPlayers: count + 1 });
  game.solo = true;
  opponents.forEach((bot, i) => joinRoom(game, { ...makePlayer(bot, null, i + 1), bot: true }));
  applyAction(game, human.id, { type: 'start' }, now);
  return game;
}

export function soloDone(game) {
  return game.status === 'finished' || game.players.find(p => p.id === game.host)?.bankrupt;
}

// Auction participation follows the bidder, independently of whose dice were rolled.
export function nextBot(game) {
  if (!game?.solo || game.status !== 'playing' || soloDone(game)) return null;
  const id = game.phase === 'auction' ? game.auction.bidder : game.turn;
  return game.players.find(p => p.id === id && p.bot && !p.bankrupt) ?? null;
}

function siblingsOwned(game, tile, owner) {
  const family = tile.type === 'wellness' ? board.filter(t => t.type === tile.type) : groupTiles[tile.group];
  return family?.filter(other => other.id !== tile.id && game.assets[other.id]?.owner === owner).length ?? 0;
}

export function replyToTrade(game, now = Date.now()) {
  const offer = game.offer;
  const bot = game.players.find(p => p.id === offer?.to && p.bot);
  if (!game.solo || !bot) return;
  const value = side => side.deeds.reduce((sum, id) => {
    const tile = board[id];
    const bonus = siblingsOwned(game, tile, bot.id) * .2;
    const multiplier = game.assets[id].mortgaged ? .45 : 1 + bonus;
    return sum + Math.round(tile.price * multiplier);
  }, side.cash);
  const net = offer.give.cash - offer.take.cash;
  const fair = value(offer.give) >= value(offer.take) && (net >= 0 || bot.cash + net >= 100);
  applyAction(game, bot.id, { type: fair ? 'acceptTrade' : 'declineTrade', offerId: offer.id }, now);
  return bot.name + (fair ? ' hyväksyi tarjouksen.' : ' hylkäsi tarjouksen.');
}

function improve(game, bot) {
  const budget = bot.cash - 200;
  for (const tile of board) {
    const asset = game.assets[tile.id];
    if (asset?.owner !== bot.id) continue;
    if (asset.mortgaged && budget >= Math.ceil(Math.floor(tile.price / 2) * 11 / 10)) {
      return { type: 'unmortgage', tileId: tile.id };
    }
    if (!tile.group || budget < groups[tile.group].build || asset.level >= 5) continue;
    const canBuild = groupTiles[tile.group].every(other => {
      const owned = game.assets[other.id];
      return owned?.owner === bot.id && !owned.mortgaged && owned.level >= asset.level;
    });
    if (canBuild) return { type: 'build', tileId: tile.id };
  }
}

// Execute a single legal decision at a time so saving is safe between actions.
export function playSoloStep(game, now = Date.now()) {
  const bot = nextBot(game);
  if (!bot) return false;
  let action;
  if (game.phase === 'auction') {
    const tile = board[game.auction.tile];
    const limit = Math.min(bot.cash - 90, tile.price * (.85 + .15 * siblingsOwned(game, tile, bot.id)));
    const amount = Math.max(game.auction.bid + 10, Math.floor(tile.price * .06) * 10);
    action = amount <= limit ? { type: 'bid', amount } : { type: 'passBid' };
  } else if (game.phase === 'roll' && bot.jail !== null && bot.pardons) {
    action = { type: 'pardon' };
  } else if (game.phase === 'end') {
    action = improve(game, bot);
  }
  if (!action) return playBotDecision(game, now);
  applyAction(game, bot.id, action, now);
  return true;
}
