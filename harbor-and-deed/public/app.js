import { makeSounds, gameSounds, cardSound } from './sound.js?v=1.16.0';
import { startDice } from './dice.js?v=1.7.0';
import { inviteQR, readInvite, setInvite } from './invite.js?v=1.16.1';
import { cardPhoto } from './art.js?v=1.16.0';
import { decksFor, kauppis, kauppisResults } from './cards.js?v=1.16.0';
import { applyAction, expireDecision, retireGyms, joinRoom, makePlayer, makeRoom } from './game.js?v=1.16.0';
import { createSolo, maxBots, nextBot, playSoloStep, replyToTrade, soloDone } from './solo.js?v=1.16.0';
import { boardFor, groups, groupTiles, settings, tilePosition, tokens, tokenIndex, route, spaRent } from './board.js?v=1.16.0';
import { cashChoices, defaultOptions, maps } from './options.js?v=1.11.0';


const byId = id => document.getElementById(id);
const table = byId('board');
const dialog = byId('dialog');
const stage = byId('stage');
const icon = window.boardIcon;
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);

const zoom = byId('zoom');
zoom.addEventListener('click', () => {
  const viewport = table.parentElement;
  const enlarged = viewport.classList.toggle('zoomed');
  zoom.setAttribute('aria-pressed', String(enlarged));
  zoom.title = enlarged ? 'Näytä koko lauta' : 'Suurenna lautaa';
  zoom.setAttribute('aria-label', zoom.title);
  zoom.innerHTML = icon(enlarged ? 'unzoom' : 'zoom');
  const focus = viewport.querySelector('.active-tile') ?? byId('dice');
  const box = viewport.getBoundingClientRect();
  const tile = focus.getBoundingClientRect();
  viewport.scrollLeft = enlarged ? tile.left - box.left + (tile.width - box.width) / 2 : 0;
  viewport.scrollTop = enlarged ? tile.top - box.top + (tile.height - box.height) / 2 : 0;
});
const showDice = startDice(byId('dice-canvas'));
let demoFaces = [3, 5];
function previewDice() {
  const values = crypto.getRandomValues(new Uint32Array(2));
  demoFaces = Array.from(values, n => 1 + n % 6);
  sounds.play('dice');
  showDice(demoFaces, true);
  byId('dice').setAttribute('aria-label', 'Kokeile noppia. Nopat ' + demoFaces.join(' ja '));
  showTotal(demoFaces, true);
}
byId('dice').addEventListener('click', () => {
  if (!game || game.status === 'lobby') previewDice();
  else byId('roll-action').querySelector('button')?.click();
});

const fullscreen = byId('fullscreen');
fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { fullscreen.hidden = true; }
});
document.addEventListener('fullscreenchange', () => {
  fullscreen.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
});

const pages = location.hostname.endsWith('.github.io') || location.hostname === 'nlimonopoly.space';
// Keep existing Supabase invites and seat tokens on their original host.
const originalRoom = id => pages && /^[A-F0-9]{12}$/.test(id);
const originalApi = 'https://dlejaaorjeemvbxwgdvr.supabase.co/functions/v1/harbor-rooms';
const apiBase = pages ? 'https://kortteli-huoneet-production.up.railway.app/harbor-and-deed'
  : location.pathname.startsWith('/harbor-and-deed/') ? '/harbor-and-deed' : '';
const roomCodePattern = /^[RA-F0-9][A-F0-9]{11}$/;
const randomHex = length => Array.from(
  crypto.getRandomValues(new Uint8Array(length)), byte => byte.toString(16).padStart(2, '0'),
).join('');
let localGame = null;
const sharedKey = 'harbor-local-1';
const soloKey = 'harbor-bots-1';
let botTimer;
const lastRoomKey = 'harbor-recent-room';
let board = boardFor('classic');
const activeOptions = () => game?.options ?? defaultOptions;
const formatCurrency = new Intl.NumberFormat('fi-FI', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const euro = n => formatCurrency.format(n);
const seatKey = code => `harbor-http-seat-${code}`;
const draftKey = code => `harbor-draft-${code || 'new-r'}`;
const cachesByStorage = [new Map(), new Map()];
const params = new URL(location.href).searchParams;
let { code, invite: inviteToken } = readInvite(new URL(location.href));
if (!roomCodePattern.test(code)) code = '';
let session = null;
let game = null;
let online = [];
let streamController;
let streamStatus = 'offline';
let seenChat = 0;
let actionPending = false;
let manualJoin = false;
let toastTimer;
let clockOffset = 0;
let fastBots = load('harbor-fast-bots') === true;

const sounds = makeSounds(load('harbor-sound',true) !== false);
const speaker = byId('sound');
function renderSpeaker() {
  const on = sounds.enabled();
  const waves = on ? 'M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14' : 'M16 9l6 6m0-6-6 6';
  speaker.innerHTML = '<svg aria-hidden="true" class="symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3z' + waves + '"/></svg>';
  speaker.setAttribute('aria-pressed',String(on));
  speaker.title = on ? 'Mykistä peliäänet' : 'Ota peliäänet käyttöön';
}
renderSpeaker();
document.addEventListener('click',sounds.unlock,true);
document.addEventListener('keydown',sounds.unlock,true);
speaker.addEventListener('click', () => {
  save('harbor-sound', sounds.toggle(), true);
  renderSpeaker();
});

function load(key, persistent = false) {
  const cache = cachesByStorage[Number(persistent)];
  try {
    const storage = persistent ? localStorage : sessionStorage;
    return JSON.parse(storage.getItem(key)) ?? cache.get(key);
  }
  catch { return cache.get(key); }
}

function save(key, value, persistent = false) {
  const cache = cachesByStorage[Number(persistent)];
  if (value === undefined) cache.delete(key);
  else cache.set(key, value);
  try {
    const storage = persistent ? localStorage : sessionStorage;
    if (value === undefined) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // The active tab can still hold a seat when browser storage is disabled.
    return false;
  }
}

function node(tag, className = '', content) {
  const element = document.createElement(tag);
  element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function button(label, fn, className = 'button button-secondary', disabled = false) {
  const element = node('button', className, label);
  element.type = 'button';
  element.disabled = disabled;
  element.addEventListener('click', fn);
  return element;
}

function rememberSeat(persistent = false) {
  save(seatKey(code), session);
  const recent = { code, ...session, at: Date.now() };
  save(lastRoomKey, recent);
  if (persistent && !save(lastRoomKey, recent, true)) notice('Selain esti pelipaikan pysyvän tallennuksen.');
}

function recentRoom() {
  let found = null;
  for (const persistent of [false, true]) {
    const entry = load(lastRoomKey, persistent);
    if (!entry) continue;
    if (!roomCodePattern.test(entry.code) || !Number.isFinite(entry.at) || Date.now()-entry.at > 7*86400000) {
      save(lastRoomKey, undefined, persistent);
      if (roomCodePattern.test(entry.code) && load(seatKey(entry.code))?.token === entry.token) save(seatKey(entry.code), undefined);
      continue;
    }
    if (!found && (!code || entry.code === code)) found = entry;
  }
  return found;
}

function returnToRoom(entry) {
  code = entry.code;
  session = {token: entry.token, playerId: entry.playerId};
  rememberSeat();
  updateUrl();
  renderStage();
  void connect();
}

function playerFor(id) { return game?.players.find(player => player.id === id); }
function me() { return playerFor(session?.playerId); }
function myTurn() { return game?.status === 'playing' && game.turn === session?.playerId; }
function sharedDevice() { return localGame && !localGame.solo; }
function canManage() { return myTurn() && ['roll', 'purchase', 'end', 'debt'].includes(game.phase); }
function holdings(id) { return board.filter(tile => game?.assets[tile.id]?.owner === id); }

function notice(message) {
  const toast = byId('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

function field(label, id, type = 'text') {
  const row = node('div', 'field');
  const caption = node('label', '', label);
  caption.htmlFor = id;
  const input = node('input');
  input.id = id;
  input.type = type;
  row.append(caption, input);
  return { row, input };
}

function submitButton(label) {
  const element = node('button', 'button button-primary', label);
  element.type = 'submit';
  return element;
}

function formWithSubmit(label, handler) {
  const form = node('form', 'dialog-form');
  const error = node('p', 'field-error');
  error.setAttribute('role', 'alert');
  const submit = submitButton(label);
  form.append(error, submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    error.textContent = '';
    try { await handler(); }
    catch (failure) { error.textContent = failure.message; }
    finally { submit.disabled = false; }
  });
  return { form, error, submit };
}

function openDialog(title) {
  byId('dialog-title').textContent = title;
  const content = byId('dialog-content');
  content.replaceChildren();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  return content;
}

byId('dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });

async function request(path, { data, token = session?.token, signal } = {}) {
  const legacy = originalRoom(path.split('/')[3]);
  const headers = {};
  if (data) headers['Content-Type'] = 'application/json';
  if (token) {
    if (legacy) headers['X-Harbor-Seat'] = token;
    else headers.Authorization = `Bearer ${token}`;
  }
  const timeout = AbortSignal.timeout(18_000);
  let response;
  try {
    response = await fetch((legacy ? originalApi : apiBase) + path, {
      method: data ? 'POST' : 'GET', headers, body: data ? JSON.stringify(data) : undefined,
      cache: 'no-store', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    throw new Error('Yhteys katkesi. Tarkista verkko ja yritä uudelleen.');
  }
  let result;
  try { result = await response.json(); }
  catch { throw new Error('Pelipalvelimen vastausta ei saatu.'); }
  const date = Date.parse(response.headers.get('date'));
  if (Number.isFinite(date) && !game?.serverNow) clockOffset = date - Date.now();
  if (!response.ok) {
    if (result.state) applyState(result.state);
    throw Object.assign(new Error(result.error || 'Pelipalvelin ei hyväksynyt pyyntöä.'), { status: response.status });
  }
  return result;
}

async function act(type, details = {}, onSuccess, seat) {
  if (!game || actionPending || (game.status === 'playing' && table.classList.contains('tossing') && !['bankrupt','proposeTrade','acceptTrade','cancelTrade','declineTrade','bid','passBid'].includes(type))) return;
  if (localGame) {
    try {
      const next = structuredClone(localGame);
      const actor = next.solo ? next.host : seat ?? (['acceptTrade', 'declineTrade'].includes(type)
        ? next.offer?.to : type === 'cancelTrade' ? next.offer?.from : session.playerId);
      applyAction(next, actor, { ...details, type }, Date.now());
      const reply = next.solo && type === 'proposeTrade' && replyToTrade(next);
      commitLocal(next);
      onSuccess?.();
      if (reply) notice(reply);
    } catch (error) {
      notice(error.message);
      throw error;
    }
    return;
  }
  actionPending = true;
  try {
    const result = await request(`/api/rooms/${code}/action`, { data: { ...details, type, revision: game.revision } });
    if (type === 'leave') return clearSeat('Poistuit huoneesta.');
    applyState(result.state);
    onSuccess?.();
  } catch (error) {
    notice(error.message);
    throw error;
  } finally {
    actionPending = false;
  }
}

const actionButton = (label, type, options = {}) => button(label,
  () => { void act(type, options.details, options.after).catch(() => {}); },
  `button button-${options.style ?? 'secondary'}`, options.disabled ?? false);

function updateUrl() {
  const url = new URL(location.href);
  url.searchParams.delete('local');
  if (localGame) url.searchParams.set('local', localGame.solo ? 'bots' : '1');
  setInvite(url, code, inviteToken);
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

function clearSeat(message, keepCode = false) {
  clearTimeout(botTimer);
  streamController?.abort();
  if (code) {
    for (const persistent of [false,true]) {
      const entry = load(lastRoomKey, persistent);
      if (entry && entry.token === session?.token) save(lastRoomKey, undefined, persistent);
    }
    save(seatKey(code), undefined);
    save(draftKey(code), undefined);
  }
  if (!keepCode) { code = ''; inviteToken = ''; }
  localGame = null;
  manualJoin = false;
  streamStatus = 'offline';
  session = null;
  game = null;
  online = [];
  seenChat = 0;
  chatInput.value = chatError.textContent = '';
  updateUrl();
  renderEverything();
  if (message) notice(message);
}

function roomForm(joining) {
  const name = field('Nimimerkki (valinnainen)', 'display-name');
  name.input.maxLength = 24;
  name.input.autocomplete = 'nickname';
  name.input.value = load('harbor-name') ?? '';
  name.input.placeholder = 'Käytä nimimerkkiä, älä koko nimeäsi';
  const keep = node('input');
  keep.type = 'checkbox';
  keep.autocomplete = 'off';
  const remember = node('label', 'check remember-seat');
  remember.append(keep, document.createTextNode('Muista verkkopelin pelipaikka tällä laitteella 7 päivää'));

  const roomCode = field('Kutsulinkki tai avoimen huoneen koodi', 'room-code');
  roomCode.input.required = true;
  roomCode.input.maxLength = 300;
  roomCode.input.spellcheck = false;
  roomCode.input.autocapitalize = 'none';

  const label = joining ? 'Liity huoneeseen' : pages ? 'Luo huone · Railway' : 'Luo huone';
  const { form, submit } = formWithSubmit(label, async () => {
    submitLabel.textContent = 'Yhdistetään…';
    try { await enterRoom(); }
    finally { submitLabel.textContent = label; }
  });

  const submitLabel = submit.firstChild;
  async function enterRoom() {
    let target = code;
    let invite = inviteToken;
    if (joining && !code) {
      const value = roomCode.input.value.trim();
      try {
        const entered = readInvite(new URL(value));
        target = entered.code;
        invite = entered.invite;
      } catch {
        target = value.toUpperCase();
      }
      if (!roomCodePattern.test(target)) throw new Error('Kirjoita 12-merkkinen huonekoodi tai liitä kutsulinkki.');
    }
    const key = draftKey(target);
    const token = load(key) ?? randomHex(32);
    save(key, token);
    const path = joining ? `/api/rooms/${target}/join` : '/api/rooms';
    const data = { name: name.input.value.trim(), invite, color: selectedColor };
    if (!originalRoom(target)) data.token = token;
    if (!joining) data.options = { ...defaultOptions, allowBots: false };
    const result = await request(path, { data, token });
    code = result.state.code;
    session = { token, playerId: result.playerId };
    rememberSeat(keep.checked);
    save(key, undefined);
    save('harbor-name', name.input.value.trim());
    updateUrl();
    applyState(result.state);
    if (me() && tokenIndex(me()) !== selectedColor) {
      notice('Valittu väri oli varattu. Sait värin ' + pawnColor(me()).name + '. Voit vaihtaa väriä aulassa.');
    }
    void connect();
  }

  form.classList.add('room-form');
  const person = node('span', 'field-icon');
  person.innerHTML = icon('person');
  name.row.append(person);
  name.input.classList.add('name-input');
  const colors = palettePicker(selectedColor, i => { selectedColor = i; });
  form.prepend(name.row, colors, remember);
  if (joining && !code) form.prepend(roomCode.row);
  return form;
}

function inviteLink() {
  const url = new URL(location.pathname, location.origin);
  setInvite(url, code, activeOptions().privateRoom ? game.inviteKey : '');
  const link = field('Kutsulinkki', 'invite-link', 'url');
  link.input.value = url.href;
  link.input.readOnly = true;
  link.input.addEventListener('focus', () => link.input.select());
  return link;
}

async function shareInvite(link, native = false) {
  try {
    if (native && navigator.share) await navigator.share({ title: 'Harbor & Deed', url: link.value });
    else {
      await navigator.clipboard.writeText(link.value);
      notice('Kutsulinkki kopioitu.');
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
    link.focus();
    link.select();
    notice('Kopioi valittu linkki.');
  }
}

window.addEventListener('popstate', () => location.reload());

async function followSnapshots(signal) {
  let retry = 1000;
  while (!signal.aborted && session) {
    let delay;
    try {
      const result = await request(`/api/rooms/${code}/state?since=${game?.sequence ?? -1}`, { signal });
      if (signal.aborted) return;
      if (result.state) applyState(result.state);
      if (online.join() !== result.online.join()) {
        online = result.online;
        renderPlayers();
      }
      streamStatus = 'live';
      retry = 1000;
      delay = document.hidden ? 6500 : game?.auction ? 250 : 950;
    } catch (error) {
      if (signal.aborted) return;
      if (error.status === 401 || error.status === 404) {
        clearSeat(error.message, error.status !== 404);
        return;
      }
      streamStatus = 'offline';
      if (!game) renderStage();
      delay = retry;
      retry = Math.min(9000, retry * 2);
    }
    renderConnection();
    await new Promise(resolve => setTimeout(resolve, delay));
  }
}

async function connect() {
  streamController?.abort();
  const controller = new AbortController();
  streamController = controller;
  if (originalRoom(code)) return followSnapshots(controller.signal);
  let delay = 700;
  streamStatus = 'offline';
  renderConnection();
  while (!controller.signal.aborted && session) {
    const attempt = new AbortController();
    let heartbeat = setTimeout(() => attempt.abort(), 40_000);
    try {
      const result = await fetch(`${apiBase}/api/rooms/${code}/stream`, {
        headers: { Authorization: `Bearer ${session.token}`, Accept: 'text/event-stream' },
        signal: AbortSignal.any([controller.signal, attempt.signal]), cache: 'no-store',
      });
      if ([401, 404].includes(result.status)) {
        const problem = await result.json();
        clearSeat(problem.error, result.status !== 404);
        return;
      }
      if (!result.ok) throw new Error('Yhteys pelihuoneeseen ei auennut.');
      const date = Date.parse(result.headers.get('date'));
      if (Number.isFinite(date) && !game?.serverNow) clockOffset = date - Date.now();
      streamStatus = 'live';
      delay = 700;
      renderConnection();
      let buffer = '';
      for await (const chunk of result.body.pipeThrough(new TextDecoderStream())) {
        if (controller.signal.aborted) return;
        clearTimeout(heartbeat);
        heartbeat = setTimeout(() => attempt.abort(), 40_000);
        buffer += chunk;
        let boundary;
        while ((boundary = buffer.indexOf('\n\n')) >= 0) {
          const message = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const match = message.match(/^event: ([a-z]+)\ndata: (.+)$/s);
          if (!match) continue;
          const [, type, payload] = match;
          const data = JSON.parse(payload);
          if (type === 'state') applyState(data);
          if (type === 'presence') {
            online = data;
            renderPlayers();
          }
          if (type === 'removed') {
            clearSeat('Paikkasi pelihuoneessa poistettiin.');
            return;
          }
        }
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      console.debug('Room connection interrupted', error);
    } finally {
      clearTimeout(heartbeat);
    }
    if (controller.signal.aborted) return;
    online = [];
    streamStatus = 'offline';
    renderConnection();
    renderPlayers();
    await new Promise(resolve => setTimeout(resolve, delay));
    delay = Math.min(delay * 2, 9000);
  }
}

function applyState(state) {
  if (game && state.sequence <= game.sequence) return;
  if (game?.status === 'lobby' && state.status === 'playing') {
    dialog.close();
    if (matchMedia('(max-width: 975px)').matches) table.scrollIntoView({block:'center'});
  }
  const previous = game;
  if (Number.isFinite(state.serverNow)) clockOffset = state.serverNow - Date.now();
  game = state;
  if (game.inviteKey) {
    const currentInvite = activeOptions().privateRoom ? game.inviteKey : '';
    if (currentInvite !== inviteToken) {
      inviteToken = currentInvite;
      updateUrl();
    }
  }
  const journey = pawnJourney(previous);
  const cues = gameSounds(previous,game,session?.playerId);
  const bot = previous?.players.find(p=>p.id === (previous.auction?.bidder ?? previous.turn))?.bot;
  for (const [i,cue] of cues.entries()) {
    const delay = i && cues[0] === 'dice' && !(bot && fastBots) && !matchMedia('(prefers-reduced-motion: reduce)').matches ? .80 + (journey?.duration ?? 0)/1000 : i*.09;
    sounds.play(cue,delay,Boolean(bot));
  }
  if (previous?.auction && !game.auction) {
    const id = previous.auction.tile;
    const winner = playerFor(game.assets[id]?.owner);
    const sale = winner && game.log.find(entry => entry.id > previous.logId &&
      entry.text.startsWith(winner.name + ' osti kohteen ' + board[id].name + ' hintaan '));
    notice(sale?.text ?? (winner ? winner.name + ' voitti huutokaupan · ' + board[id].name : board[id].name + ' jäi ilman tarjouksia.'));
  }
  if (!previous) seenChat = game.chatId;
  if (!previous || previous.revision !== game.revision) {
    // A spectator can receive a purchase, bid or turn change mid-hop.
    // Finish this path against the latest snapshot unless a new roll takes over.
    const inFlight = game.status === 'playing' && previous?.status === 'playing' &&
      table.classList.contains('tossing') && previous.lastRoll?.id === game.lastRoll?.id;
    if (!inFlight) renderBoard(previous,journey);
    renderStage();
    renderPlayers();
    renderOwnDeeds();
    renderOffer();
    renderFeed(byId('activity'), game.log, false);
  }
  if (!previous || previous.chatId !== game.chatId) renderFeed(byId('chat'), game.chat, true);
  renderConnection();
  renderRoomTools();
  markChatRead();
}

function settleLocalAuction() {
  if (!localGame?.auction || Date.now() < localGame.deadline) return false;
  const next = structuredClone(localGame);
  expireDecision(next, Date.now());
  commitLocal(next);
  return true;
}

function clock() {
  const timer = byId('deadline');
  if (!timer || game?.auction || !game?.deadline || localGame) return;
  const seconds = Math.max(0, Math.ceil((game.deadline - Date.now() - clockOffset) / 1000));
  timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} jäljellä`;
}
setInterval(() => { if (!settleLocalAuction()) clock(); }, 100);

function renderConnection() {
  const indicator = byId('connection');
  indicator.hidden = !session || Boolean(localGame);
  byId('connection-label').textContent = streamStatus === 'live' ? 'Yhdistetty' : 'Yhdistetään…';
  indicator.dataset.mode = streamStatus;
}

function renderAuction() {
  const auction = game?.auction;
  if (!auction || (game.solo && me()?.bankrupt)) return window.showAuctionPanel(null);
  const tile = board[auction.tile];
  const legacy = originalRoom(code) && !game.serverNow;
  const seats = game.players.filter(p => !p.bankrupt && !p.bot && (sharedDevice() || p.id === session.playerId)
    && (!legacy || auction.bidder === p.id));
  window.showAuctionPanel({
    tile, color: groups[tile.group]?.color, price: auction.bid, min: auction.bid + 10,
    players: new Map(game.players.map(p => [p.id, { ...p, color: tokens[p.color ?? p.seat].color }])),
    seats: seats.map(p => p.id), leader: auction.leader, bidders: auction.bidders,
    remaining: () => game.deadline - Date.now() - (localGame ? 0 : clockOffset),
    bid: (id, amount) => act('bid', { amount }, null, id).catch(() => {}),
    fold: id => act('passBid', {}, null, id).catch(() => {}),
  });
}

function renderStage() {
  renderAuction();
  document.body.dataset.phase = game?.status ?? 'setup';
  const eyebrow = node('p', 'eyebrow');
  const title = node('h2');
  const description = node('p');
  const primary = node('div', 'primary-actions');
  const support = node('div', 'support-actions');
  const rollAction = byId('roll-action');
  rollAction.replaceChildren();
  table.dataset.decision = game?.status === 'playing' && !table.classList.contains('tossing') ? game.phase : '';
  rollAction.className = '';
  showLandedCard(game?.status === 'playing' && !table.classList.contains('tossing') ? game.card : null);
  if (!game || game.status === 'lobby') rollAction.append(button('Kokeile noppia', previewDice, 'trial-roll'));
  stage.replaceChildren(eyebrow, title, description, primary, support);

  document.body.classList.remove('has-invite');
  if (!game) {
    if (session) {
      title.textContent = 'Palataan huoneeseen';
      description.textContent = 'Yhdistetään pelipalvelimeen…';
      support.append(button('Palaa valikkoon', () => {
        streamController?.abort();
        code = inviteToken = '';
        session = null;
        updateUrl();
        renderEverything();
      }));
      return;
    }
    const joining = Boolean(code) || manualJoin;
    document.body.classList.toggle('has-invite', Boolean(code));
    eyebrow.textContent = joining ? 'VERKKOPELI' : `NAANTALI  /  ${defaultOptions.maxPlayers} PAIKKAA`;
    title.textContent = joining ? 'Liity huoneeseen' : 'Aloita peli';
    description.textContent = code ? 'Kutsu on valmiina. Liity yhdellä painalluksella.'
      : joining ? 'Yksityiseen huoneeseen pääset koko kutsulinkillä.' : 'Kutsu kaverit huoneeseen tai pelaa botteja vastaan.';
    const recent = recentRoom();
    if (recent && !manualJoin) primary.append(button('Palaa omaan huoneeseen', () => returnToRoom(recent)));
    primary.append(roomForm(joining));
    if (!joining) primary.append(soloControls());
    if (!joining) support.append(button('Avoimet huoneet', openRooms, 'button button-secondary'));
    support.append(button(joining ? 'Luo oma huone' : 'Liity koodilla', () => {
      if (code) clearSeat();
      else {
        manualJoin = !manualJoin;
        renderStage();
        if (manualJoin) byId('room-code').focus();
      }
    }, 'button button-secondary'));
    if (!joining) {
      support.firstChild.insertAdjacentHTML('afterbegin', icon('globe'));
      support.lastChild.insertAdjacentHTML('afterbegin', icon('key'));
      const local = button('Samalla laitteella', localSetup);
      local.insertAdjacentHTML('afterbegin', icon('users'));
      support.append(local);
      const stored = localSave(sharedKey);
      if (stored?.status === 'playing') support.append(button('Jatka paikallispeliä', () => setLocal(stored)));
    }
    primary.querySelector('form button[type=submit]').insertAdjacentHTML('afterbegin', icon(joining ? 'key' : 'plus'));
    return;
  }

  const current = me();
  if (game.status === 'lobby') {
    const hosting = game.host === current?.id;
    eyebrow.textContent = activeOptions().privateRoom ? 'YKSITYINEN HUONE' : 'AVOIN HUONE · ' + code;
    title.textContent = 'Peliaula';
    description.textContent = hosting
      ? game.players.length === activeOptions().maxPlayers ? 'Kaikki paikat täynnä. Voit aloittaa pelin.'
        : game.players.length < 2 ? 'Jaa linkki tai näytä QR-koodi kavereille.' : 'Aloita, kun kaikki ovat mukana.'
      : 'Huoneen vetäjä aloittaa pelin.';
    const link = inviteLink();
    const tools = node('div', 'invite-tools');
    const copy = button('Kopioi kutsulinkki', () => shareInvite(link.input),
      game.players.length < 2 ? 'button button-primary' : 'button button-secondary');
    tools.append(copy);
    if (navigator.share) tools.append(button('Jaa', () => shareInvite(link.input, true)));
    const qr = inviteQR(link.input.value);
    if (qr) tools.append(button('QR', () => {
      const content = openDialog('Liity kameralla');
      content.append(qr, node('p', 'qr-info', 'Skannaa koodi puhelimella ja valitse Liity huoneeseen.'));
    }));
    if (current) {
      const unavailable = game.players.filter(p => p !== current).map(tokenIndex);
      primary.append(palettePicker(tokenIndex(current), index => {
        if (actionPending) return false;
        void act('color', {color:index}).catch(() => {});
        return false; // Only the confirmed room state changes the displayed colour.
      }, unavailable));
    }
    primary.append(link.row, tools);
    if (hosting) {
      rollAction.replaceChildren(actionButton('Aloita peli', 'start', {
        style: 'primary', disabled: game.players.length < 2 && !activeOptions().allowBots,
      }));
      support.append(button('Huoneasetukset', optionsDialog));
      if (activeOptions().allowBots && game.players.length < activeOptions().maxPlayers) {
        support.append(actionButton('Lisää botti', 'addBot'));
      }
    }
    support.append(actionButton('Poistu huoneesta', 'leave'));
    if (hosting && game.players.some(player => player.id !== current.id && !player.bot)) support.append(button('Vaihda huoneen vetäjää', hostDialog));
    return;
  }

  if (game.solo && soloDone(game)) {
    eyebrow.textContent = 'BOTTIPELI · KIERROS ' + game.round;
    title.textContent = game.winner === game.host ? 'Voitit pelin!' : 'Putosit pelistä';
    if (game.winner && game.winner !== game.host) description.textContent = playerFor(game.winner).name + ' voitti pelin.';
    primary.append(button('Pelaa uudelleen', () => {
      const restart = createSolo(current.name, game.players.length - 1, Date.now(), tokenIndex(current));
      clearSeat();
      startSolo(restart);
    }, 'button button-primary'));
    support.append(button('Päävalikkoon', () => clearSeat()));
    return;
  }
  if (game.status === 'finished') {
    title.textContent = game.winner ? `${playerFor(game.winner)?.name} voitti!` : 'Peli päättyi';
    primary.append(button('Uusi peli', () => clearSeat(), 'button button-primary'));
    return;
  }

  eyebrow.textContent = (game.solo ? 'BOTTIPELI · ' : localGame ? 'PAIKALLISPELI · ' : '') + `KIERROS ${game.round}`;
  if (localGame) support.append(button('Tallenna ja poistu', () => {
    const key = game.solo ? soloKey : sharedKey;
    if (!save(key, game, true)) return notice('Selain esti tallennuksen. Pidä välilehti auki.');
    save(key, undefined);
    clearSeat('Peli tallennettu tälle laitteelle.');
  }));
  if (game.solo) {
    const speed = button(fastBots ? 'Normaali nopeus' : 'Nopeat botit', () => {
      fastBots = !fastBots;
      save('harbor-fast-bots', fastBots);
      speed.textContent = fastBots ? 'Normaali nopeus' : 'Nopeat botit';
      queueBot();
    });
    support.append(speed);
  }
  const turnPlayer = playerFor(game.turn);
  title.textContent = myTurn() && (!localGame || game.solo) ? 'Sinun vuorosi' : `Vuorossa ${turnPlayer?.name}`;
  const timer = node('span', 'deadline');
  timer.id = 'deadline';
  if (current && !current.bankrupt) support.append(button('Konkurssi', () => choosePlayer(confirmBankruptcy), 'button button-danger'));
  timer.hidden = Boolean(localGame) || !!game.auction;
  description.after(timer);
  clock();
  // Wait for dice and pawn before accepting a new decision.
  if (table.classList.contains('tossing')) {
    const mover = playerFor(game.lastRoll?.player) ?? turnPlayer;
    title.textContent = mover.name + (table.classList.contains('travelling') ? ' liikkuu' : ' heittää');
    return;
  }

  if (game.phase === 'kauppis' || game.phase === 'kauppisMore') {
    const second = game.phase === 'kauppisMore';
    if (myTurn()) {
      title.textContent = localGame && !game.solo ? turnPlayer.name + ' valitsee' : second ? 'Annatko vielä 5 €?' : 'Annatko 5 €?';
      description.textContent = current.cash < 5 ? 'Taskussa on alle vitonen.' :
        localGame ? 'Vain pelirahaa.' : 'Jos aika loppuu, pidät rahasi.';
      rollAction.append(
        actionButton(second ? 'Anna vielä 5 €' : 'Anna 5 €', second ? 'giveMore5' : 'give5', { style: 'primary', disabled: current.cash < 5 }),
        actionButton(second ? 'Ei enempää' : 'Älä anna', second ? 'stop5' : 'refuse5')
      );
    } else description.textContent = turnPlayer.name + ' miettii vitosen kohtaloa.';
  } else if (game.phase === 'krouvi') {
    if (myTurn()) {
      title.textContent = localGame && !game.solo ? turnPlayer.name + ' valitsee' : 'Annatko 20 €?';
      description.textContent = current.cash < 20 ? 'Taskussa on alle 20 €.' : localGame ? 'Valitse laudan keskeltä.' : 'Jos aika loppuu, et anna rahaa.';
      rollAction.append(
        actionButton('Anna 20 €', 'give20', { style: 'primary', disabled: current.cash < 20 }),
        actionButton('Älä anna', 'refuse20')
      );
    } else description.textContent = turnPlayer.name + ' miettii, antaako 20 €.';
  } else if (game.phase === 'auction') {
    title.textContent = 'Huutokauppa · ' + board[game.auction.tile].name;
    description.textContent = originalRoom(code) && !game.serverNow
      ? 'Vanha huone · Tarjousvuorossa ' + playerFor(game.auction.bidder)?.name
      : 'Jokainen tarjous palauttaa kelloon 5 sekuntia.';
  } else if (game.phase === 'roll') {
    description.textContent = turnPlayer.jail !== null ? 'Vankilassa. Heitä tuplat tai maksa 50 € päästäksesi pois.' : '';
    if (myTurn()) {
      const roll = actionButton(turnPlayer.jail !== null ? 'Yritä heittää tuplat' : game.dice ? 'Heitä uudelleen' : 'Heitä noppia', 'roll', { style: 'primary' });
      roll.insertAdjacentHTML('afterbegin', icon('dice'));
      rollAction.append(roll);
      if (turnPlayer.jail !== null) {
        rollAction.className = 'jail-actions';
        rollAction.append(actionButton('Maksa 50 €', 'bail', { disabled: current.cash < 50 }));
        if (current.pardons) rollAction.append(actionButton('Käytä vara-avain', 'pardon'));
      }
    }
  } else if (game.phase === 'purchase') {
    const tile = board[game.purchase];
    rollAction.className = 'buy-actions';
    rollAction.append(deedPreview(tile));
    if (myTurn()) {
      const choices = node('div', 'buy-row');
      choices.append(
        actionButton(activeOptions().auctions ? 'Huutokauppa' : 'Ohita', 'auction'),
        actionButton('Osta · ' + euro(tile.price), 'buy', { style: 'primary', disabled: current.cash < tile.price })
      );
      rollAction.append(choices);
    }
  } else if (game.phase === 'debt') {
    description.textContent = `${turnPlayer.name} on velkaa ${euro(game.debt.amount)} (${game.debt.reason}).`;
    if (myTurn()) {
      description.append(document.createElement('br'), document.createTextNode('Hanki rahaa myymällä rakennuksia, panttaamalla tontti tai käymällä kauppaa.'));
      rollAction.append(button('Omat kohteet', () => portfolio(current.id)));
    }
  } else {
    if (!myTurn()) description.textContent = game.solo ? game.log.at(-1)?.text : 'Odotetaan vuoron päättymistä.';
    if (myTurn()) rollAction.append(actionButton('Päätä vuoro', 'end', { style: 'primary' }));
  }
}

const pawnColor = player => tokens[tokenIndex(player)];
function pawn(index, className = '') {
  const piece = node('span', 'pawn ' + className);
  piece.style.setProperty('--token', tokens[index].color);
  piece.setAttribute('aria-hidden', 'true');
  return piece;
}
function playerToken(player, className) {
  const piece = pawn(tokenIndex(player), className);
  piece.title = player.name + ' · ' + pawnColor(player).name;
  return piece;
}

// The same colour follows a player through seat changes, trades and reconnects.
let selectedColor = 0;
function palettePicker(selected, onPick, unavailable = [], label = 'Nappulan väri') {
  const box = node('div', 'pawn-picker');
  box.setAttribute('role','group');
  box.setAttribute('aria-label', label);
  const title = node('div','picker-title',label);
  const current = node('span','',tokens[selected].name);
  title.append(current);
  const swatches = node('div','swatches');
  const choices = tokens.map(({name},index) => {
    const taken = unavailable.includes(index);
    const caption = name + (taken ? ' · varattu' : '');
    const option = button('', () => {
      if (selected === index) return;
      if (onPick(index) === false) return;
      selected = index;
      current.textContent = name;
      choices.forEach((choice,i) => choice.setAttribute('aria-pressed',String(i === index)));
    }, 'swatch', taken);
    option.setAttribute('aria-label',caption);
    option.setAttribute('aria-pressed',String(index === selected));
    option.title = caption;
    option.append(pawn(index));
    swatches.append(option);
    return option;
  });
  box.append(title,swatches);
  return box;
}

const actingId = () => game?.auction ? game.auction.leader : game?.turn;
const visitorsAt = id => game && game.status !== 'lobby'
  ? game.players.filter(p => !p.bankrupt && p.position === id) : [];
const squareName = id => ['event','post'].includes(board[id].type)
  ? board[id].name + ' · ruutu ' + (route.indexOf(id)+1) : board[id].name;

function fillVisitors(list, id) {
  const people = visitorsAt(id);
  list.hidden = !people.length;
  list.replaceChildren();
  if (!people.length) return;
  list.append(node('strong','visitors-title','Tässä ruudussa'));
  for (const player of people) {
    const line = node('span','visitor');
    line.append(playerToken(player,'visitor-face'),node('span','',player.name));
    if (player.id === actingId()) line.append(node('small','',game.auction ? 'Johdossa' : 'Vuorossa'));
    list.append(line);
  }
}

// A callout is anchored to the actual square, even with a zoomed board.
const pin = node('div','location-pin');
pin.hidden = true;
pin.setAttribute('role','status');
let pinTarget, pinTimeout;
function hidePin() {
  clearTimeout(pinTimeout);
  pinTimeout = null;
  pin.hidden = true;
  if (pinTarget) {
    pinTarget.classList.remove('located');
    pinTarget = null;
  }
}
function showPin(id, who = null, jump = false) {
  hidePin();
  const visitors = visitorsAt(id);
  if (!visitors.length) return;
  const {element,pieces} = tileElements[id];
  const selected = who ? visitors.find(p => p.id === who) : null;
  const accent = pawnColor(selected ?? visitors[0]).color;
  element.style.setProperty('--locate',accent);
  pinTarget = element;
  element.classList.add('located');
  for (const piece of pieces.children) {
    piece.classList.toggle('pin-selected', Boolean(selected) && piece.dataset.seat === String(selected.seat));
  }
  if (jump) {
    element.scrollIntoView({block:'center', inline:'center',
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  pin.replaceChildren();
  pin.style.setProperty('--locate',accent);
  pin.append(node('strong','pin-title',squareName(id)));
  for (const p of visitors) {
    const person = node('span', 'pin-person' + (p.id === who ? ' selected' : ''));
    person.append(playerToken(p,'visitor-face'),node('span','',p.name));
    pin.append(person);
  }
  if (!pin.parentElement) table.append(pin);
  pin.hidden = false;
  const edge = element.dataset.edge;
  const x = element.offsetLeft, y = element.offsetTop;
  const w = element.offsetWidth, h = element.offsetHeight;
  const dx = (w-pin.offsetWidth)/2, dy = (h-pin.offsetHeight)/2;
  const left = edge === 'west' ? x+w+6 : edge === 'east' ? x-pin.offsetWidth-6 : x+dx;
  const top = edge === 'north' ? y+h+6 : edge === 'south' ? y-pin.offsetHeight-6 : y+dy;
  // Keep the callout inside the track so the other three edges remain readable.
  const inset = tileElements[0].element.offsetWidth + 5;
  pin.style.left = Math.max(inset,Math.min(table.clientWidth-pin.offsetWidth-inset,left))+'px';
  pin.style.top = Math.max(inset,Math.min(table.clientHeight-pin.offsetHeight-inset,top))+'px';
  if (jump) pinTimeout = setTimeout(hidePin, 3300);
}
function connectLocator(control, id, playerId = null) {
  const show = () => { if (!pinTimeout || playerId) showPin(id,playerId); };
  control.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') show(); });
  control.addEventListener('focus', () => { if (control.matches(':focus-visible')) show(); });
  const leave = () => { if (!pinTimeout) hidePin(); };
  control.addEventListener('pointerleave', leave);
  control.addEventListener('blur', leave);
}
document.addEventListener('keydown', event => {if (event.key === 'Escape') hidePin();});
window.addEventListener('resize',hidePin);

function renderPlayers() {
  const list = byId('players');
  list.replaceChildren();
  const players = game?.players ?? [];
  byId('players-panel').hidden = !game;
  byId('player-count').textContent = game?.status === 'lobby' ? `${players.length} / ${activeOptions().maxPlayers}` : players.length;
  for (const player of players) {
    const info = pawnColor(player);
    const playing = game.status !== 'lobby' && !player.bankrupt;
    const find = () => showPin(player.position,player.id,true);
    const row = node('div', `player${actingId() === player.id ? ' is-turn' : ''}${player.bankrupt ? ' is-out' : ''}`);
    row.style.setProperty('--player-color',info.color);
    const avatar = playing ? button('',find,'find-player') : node('span','player-avatar');
    avatar.append(playerToken(player,'player-icon'));
    avatar.title = playing ? 'Näytä laudalla · ' + player.name + ' · ' + info.name : info.name;
    if (playing) {
      avatar.setAttribute('aria-label',avatar.title);
      connectLocator(avatar,player.position,player.id);
    }
    const infoBlock = node('div');
    const name = node('div', 'player-name');
    const display = node('strong', '', player.name);
    display.title = player.name;
    const dot = node('span', `presence${online.includes(player.id) ? ' online' : ''}`);
    dot.title = player.bot ? 'Botti' : online.includes(player.id) ? 'Yhdistetty' : 'Poissa';
    dot.setAttribute('aria-label', dot.title);
    name.append(display, dot);
    if (game.host === player.id) {
      const crown = node('span','crown-token');
      crown.title = 'Huoneen vetäjä';
      crown.innerHTML = icon('crown');
      name.append(crown);
    }
    infoBlock.append(name);
    if (playing) {
      const place = button(squareName(player.position), find, 'player-location');
      place.setAttribute('aria-label', player.name + ' · ' + squareName(player.position) + ' · Näytä laudalla');
      place.title = 'Näytä laudalla';
      connectLocator(place, player.position, player.id);
      infoBlock.append(place);
    }
    if (game.status === 'lobby' || player.bankrupt) {
      const details = [player.bankrupt ? 'Pudonnut' : player.bot ? 'Botti' : player.id === game.host ? 'Vetäjä' : ''];
      if (player.id === session?.playerId) details.push('Sinä');
      const role = details.filter(Boolean).join(' · ');
      if (role) infoBlock.append(node('small', '', role));
    } else {
      const deeds = holdings(player.id);
      const count = deeds.length;
      const portfolioButton = button(`${count} ${count === 1 ? 'omistus' : 'omistusta'}${player.id === session?.playerId ? ' · Sinä' : player.bot ? ' · Botti' : ''}`, () => portfolio(player.id), 'text-button');
      portfolioButton.setAttribute('aria-label', `Näytä pelaajan ${player.name} omistukset`);
      infoBlock.append(portfolioButton);
      if (count) {
        const strips = node('span', 'holdings');
        strips.setAttribute('aria-hidden', 'true');
        for (const tile of deeds) {
          const strip = node('i');
          strip.style.background = tileColor(tile);
          strip.title = tile.name;
          strips.append(strip);
        }
        infoBlock.append(strips);
      }
    }
    const trailing = game.status === 'lobby' && player.bot && me()?.id === game.host
      ? actionButton('Poista', 'removeBot', { details: { target: player.id } })
      : node('span', 'player-cash', game.status === 'lobby' || player.bankrupt ? '' : euro(player.cash));
    row.append(avatar, infoBlock, trailing);
    list.append(row);
  }
}

// Keep board data, abbreviated labels and prices in board.js. Alternate
// maps may replace a space in place, so deck icons follow type, not index.
const tileOwner = tile => playerFor(game?.assets[tile.id]?.owner);
const tileColor = tile => {
  const owner = tileOwner(tile);
  return owner ? pawnColor(owner).color : '#aaa';
};
const groupLabel = group => groups[group].name;
const landmarks = {
  0: 'roll', 1: 'houses', 3: 'tree', 5: 'bus', 6: 'school', 7: 'home', 8: 'apartments',
  9: 'jail', 10: 'cafe', 11: 'anchor', 12: 'market', 13: 'market', 14: 'ferry', 15: 'tree',
  16: 'home', 17: 'sail', 18: 'sun', 19: 'food', 22: 'cafe', 23: 'train', 24: 'manor',
  25: 'flower', 26: 'hill', 27: 'gojail', 29: 'bolt', 30: 'bridge', 32: 'manor', 34: 'home',
};
function tileIcon(tile) {
  if (tile.type === 'fee') return 'tax';
  if (tile.id === 21) return activeOptions().map === 'islands' ? 'manor' : 'pizza';
  return landmarks[tile.id] ?? tile.type;
}
const tileStyle = { fee: 'tax', goToJail: 'gojail' };
const deckTypes = ['post', 'event'];

const spaRule = 'Kylpylän vuokra on ' + euro(spaRent) + ' käynniltä. Pantattu kylpylä ei kerää vuokraa.';
const shortLabels = {
  4:'Satamamaksu', 5:'Föli 6 & 7', 6:'Naantalin\nlukio', 7:'Jusan\ntalo',
  14:'s/s Ukkopekka', 18:'Muumimaailma', 19:'Trappi', 21:'Pizzeria\n450',
  25:'Kultarannan\npuutarha', 27:'Mene vankilaan', 29:'Naantalin\nEnergia',
  30:'Luonnonmaan\nsilta', 32:'Presidentin\nkesäasunto', 38:'Naantalin\nkylpylä',
};
const places = {
  1:'ruona', 3:'karvetti', 6:'lukio', 13:'ukko-pekka', 14:'ukkopekka', 15:'soininen',
  17:'luonnonmaa', 18:'muumimaailma', 19:'trappi', 21:'pizzeria', 22:'nakepi', 23:'muumijuna',
  24:'kultaranta', 25:'puutarha', 26:'porhonkallio', 30:'silta', 32:'kesaasunto', 34:'romppa',
  38:'kylpyla',
};
function placeNames(tile) {
  if (tile.type === 'jail') return ['vankila'];
  if (tile.name === 'Naantalin Kaivohuone') return [];
  if (tile.id === 30) return ['silta','vanha-silta'];
  return places[tile.id] ? [places[tile.id]] : [];
}
const photoURL = name => './kohteet/' + name + '.webp';
function placeImage(tile, className, name = placeNames(tile)[0]) {
  if (!name) return null;
  const img = node('img', className);
  img.decoding = 'async';
  img.alt = className === 'place-large' ? tile.name + ' · pelin kuvitus' : '';
  img.src = name === 'vankila' ? './memes/vankila.webp' :
    className === 'place-large' ? photoURL(name) : photoURL(name + '-pieni');
  img.draggable = false;
  return img;
}

function deedPreview(tile) {
  const view = button('', () => viewTile(tile.id), 'deed-preview');
  const img = placeImage(tile, 'place-thumb');
  if (img) view.append(img);
  else view.insertAdjacentHTML('beforeend', icon(tileIcon(tile)));
  view.style.setProperty('--swatch',tileColor(tile));
  view.append(node('strong','',tile.name));
  view.insertAdjacentHTML('beforeend',icon('chevron'));
  view.setAttribute('aria-label', 'Näytä kohteen tiedot · ' + tile.name);
  return view;
}

let tileElements = [];

function buildTiles() {
  for (const type of deckTypes) {
    const deck = byId(`${type}-deck`);
    const space = board.find(tile => tile.type === type);
    deck.querySelector('strong').textContent = space.short;
    deck.onclick = () => showDeck(type);
  }
  const tiles = [];
  for (const [step, id] of route.entries()) {
    const tile = board[id];
    const element = button('', () => viewTile(tile.id), `tile ${tileStyle[tile.type] ?? tile.type}${step % 10 === 0 ? ' corner' : ''}`);
    element.style.gridArea = tilePosition(tile.id).join(' / ');
    connectLocator(element,tile.id);
    element.dataset.type = tile.type;
    if (tile.group) {
      element.dataset.group = tile.group;
      const highlight = active => {
        for (const member of groupTiles[tile.group]) {
          tiles[member.id].element.classList.toggle('same-group', active);
        }
      };
      element.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') highlight(true); });
      element.addEventListener('pointerleave', () => highlight(false));
      element.addEventListener('focus', () => { if (element.matches(':focus-visible')) highlight(true); });
      element.addEventListener('blur', () => highlight(false));
    }
    element.dataset.edge = ['north','east','south','west'][Math.floor(step / 10)];
    element.dataset.landmark = tileIcon(tile);
    element.lang = 'fi';
    const picture = placeImage(tile, 'tile-photo');
    if (picture) {
      element.classList.add('photographic');
      element.append(picture);
    } else element.insertAdjacentHTML('beforeend', icon(tileIcon(tile)));
    const label = node('span', 'tile-name', shortLabels[id] && tile.name !== 'Naantalin Kaivohuone' ? shortLabels[id] : tile.short);
    if (label.textContent.includes('\n')) label.classList.add('multiline');
    element.append(label);
    if (tile.price || tile.amount || tile.type === 'start') {
      element.append(node('span', 'price', euro(tile.price ?? tile.amount ?? settings.salary)));
    }
    const marker = node('span', 'ownership');
    marker.hidden = true;
    const pieces = node('span', 'tile-tokens');
    pieces.setAttribute('aria-hidden', 'true');
    element.append(marker, pieces);
    table.append(element);
    tiles[id] = { element, pieces, marker, label };
  }
  return tiles;
}

// Fit the actual typeface used by this device. Measure with the full-sized
// label first so resizing and zooming never accumulate rounding errors.
function fitLabels() {
  const tiles = tileElements;
  for (const {label} of tiles) label.style.removeProperty('font-size');
  const metrics = tiles.map(({element,label}) => {
    const width = label.getBoundingClientRect().width;
    const available = element.getBoundingClientRect().width * .925;
    return width > available ? parseFloat(getComputedStyle(label).fontSize) * available / width : 0;
  });
  tiles.forEach(({label},i) => { if (metrics[i]) label.style.fontSize = metrics[i] + 'px'; });
}
new ResizeObserver(fitLabels).observe(table);
document.fonts.ready.then(fitLabels);

function renderBoard(previous, journey) {
  stopRoll();
  hidePin();
  const nextBoard = boardFor(activeOptions().map);
  if (board !== nextBoard || !tileElements.length) {
    for (const tile of tileElements) tile.element.remove();
    board = nextBoard;
    tileElements = buildTiles();
    fitLabels();
  }
  // Keep the old pieces in their slots until the dice have landed.
  if (!journey) renderTiles();
  const dice = byId('dice');
  const values = game?.lastRoll?.faces ?? game?.dice;
  const rolled = previous && values && (game.lastRoll
    ? previous.lastRoll?.id !== game.lastRoll.id
    : !previous.dice || previous.doubles !== game.doubles || previous.dice.some((n,i) => n !== values[i]));
  const demo = !game || game.status === 'lobby';
  const toss = rolled && !(game.solo && fastBots && playerFor(game.lastRoll?.player)?.bot);
  showDice(values ?? demoFaces, toss);
  showTotal(values, toss, journey);
  for (const type of deckTypes) byId(`${type}-deck`).classList.toggle('drawn', game?.card?.deck === type);
  dice.disabled = !(demo || (myTurn() && game.phase === 'roll' && !table.classList.contains('tossing')));
  const label = values ? 'Nopat ' + values.join(' ja ') : '';
  dice.setAttribute('aria-label', demo ? 'Kokeile noppia' : dice.disabled ? label || 'Nopat' : 'Heitä noppia. ' + label);
  const status = byId('board-status');
  const statusText = game?.status === 'playing' && game.phase !== 'auction' && !(game.solo && soloDone(game)) && !(myTurn() && ['roll','krouvi','kauppis','kauppisMore','purchase','end','debt'].includes(game.phase))
    ? playerFor(game.turn)?.name ?? ''
    : '';
  const activePlayer = playerFor(game?.turn);
  const labelText = statusText ? statusText + ' on vuorossa' : '';
  status.replaceChildren();
  if (labelText && activePlayer) status.append(playerToken(activePlayer, 'token'));
  if (labelText) status.append(node('span', '', labelText));
  status.hidden = !statusText;
}

function renderTiles() {
  const viewed = byId('square-visitors');
  if (viewed && dialog.open) fillVisitors(viewed, Number(viewed.dataset.tile));
  board.forEach(tile => {
    const { element, pieces, marker } = tileElements[tile.id];
    const asset = game?.assets[tile.id];
    const owner = tileOwner(tile);
    const visitors = visitorsAt(tile.id);
    const group = tile.group ? ', ' + groupLabel(tile.group) : '';
    const detail = owner ? `, omistaja ${owner.name}${asset.mortgaged ? ', pantattu' : ''}` : '';
    const occupants = visitors.length ? `, pelaajat ${visitors.map(player => player.name).join(', ')}` : '';
    const price = element.querySelector('.price')?.textContent;
    element.setAttribute('aria-label', `${tile.name}${price ? `, ${price}` : ''}${group}${detail}${occupants}`);
    if (visitors.length) element.removeAttribute('title');
    else element.title = tile.name + group + detail;
    element.classList.toggle('active-tile', visitors.some(player => player.id === actingId()));
    element.classList.toggle('occupied', visitors.length > 0);
    pieces.dataset.count = visitors.length;
    pieces.classList.toggle('crowded', visitors.length > 4);
    element.classList.toggle('owner', Boolean(owner));
    marker.hidden = !owner;
    if (owner) {
      const color = pawnColor(owner).color;
      element.style.setProperty('--color',color);
      // The deep blue pawn is the one swatch requiring light text.
      element.style.setProperty('--on-owner',color === '#4763f5' ? '#fff' : '#101010');
      marker.style.setProperty('--token',color);
      marker.title = 'Omistaja · ' + owner.name;
      marker.textContent = asset.mortgaged ? 'M' : asset.level === 5 ? 'H' : asset.level || '';
    } else {
      element.style.removeProperty('--color');
      element.style.removeProperty('--on-owner');
      marker.style.removeProperty('--token');
      marker.title = marker.textContent = '';
    }
    pieces.replaceChildren(...visitors.map(player => {
      const piece = playerToken(player, 'token');
      piece.dataset.seat = String(player.seat);
      piece.classList.toggle('current-pawn',actingId() === player.id);
      return piece;
    }));
  });
}

function renderFeed(element, entries, chat) {
  const pane = element.parentElement;
  const nearBottom = pane.scrollHeight - pane.clientHeight - pane.scrollTop < 50;
  if (!entries.length) {
    element.replaceChildren(node('p', 'empty-feed', chat ? 'Ei viestejä vielä.' : 'Ei tapahtumia vielä.'));
    return;
  }
  const firstId = entries[0].id;
  while (element.firstElementChild && Number(element.firstElementChild.dataset.id ?? 0) < firstId) {
    element.firstElementChild.remove();
  }
  const lastId = Number(element.lastElementChild?.dataset.id ?? 0);
  for (const entry of entries.filter(entry => entry.id > lastId)) {
    const row = node('div', 'feed-line');
    row.dataset.id = entry.id;
    if (chat) {
      const sender = playerFor(entry.playerId);
      const mine = entry.playerId === session?.playerId;
      row.classList.toggle('my-message',mine);
      const meta = node('div','chat-byline');
      if (sender) meta.append(playerToken(sender,'chat-face'));
      meta.append(node('strong','',mine ? 'Sinä' : entry.name));
      if (entry.at) meta.append(node('time','',new Date(entry.at).toLocaleTimeString('fi-FI', {hour:'2-digit',minute:'2-digit'})));
      row.append(meta,node('p','',entry.message));
    } else {
      row.append(document.createTextNode(entry.text.replace(/ heitti [1-6] \+ [1-6] = (\d+)\.$/, ' heitti $1.')));
    }
    element.append(row);
  }
  if (nearBottom || pane.hidden) pane.scrollTop = pane.scrollHeight;
}

const chatWindow = byId('chat-window');
const activityWindow = byId('activity-window');
const chatPane = byId('chat-pane');
const chatInput = byId('chat-message');
const chatError = byId('chat-error');

function renderRoomTools() {
  const hasChat = game && !localGame;
  byId('chat-open').hidden = !hasChat;
  if (!hasChat && chatWindow.open) chatWindow.close();
  if (!game && activityWindow.open) activityWindow.close();
  const badge = byId('unread');
  const unread = Math.min(80, (game?.chatId ?? 0) - seenChat);
  badge.hidden = unread <= 0 || !hasChat;
  badge.textContent = unread;
  const caption = unread > 0 ? 'Avaa chat · ' + unread + (unread === 1 ? ' uusi viesti' : ' uutta viestiä') : 'Avaa chat';
  byId('chat-open').setAttribute('aria-label',caption);
  byId('chat-open').title = caption;
  for (const id of ['chat-turn','activity-turn']) {
    const back = byId(id);
    const bidding = game?.phase === 'auction';
    const turn = bidding ? game.auction.bidders.includes(session?.playerId) && game.auction.leader !== session?.playerId : myTurn();
    back.hidden = !turn || Boolean(localGame);
    back.textContent = bidding ? 'Huutokauppa · Palaa peliin' : 'Vuorosi · Palaa peliin';
  }
}
function markChatRead() {
  if (!game || !chatWindow.open || document.hidden) return;
  if (chatPane.scrollHeight - chatPane.clientHeight - chatPane.scrollTop < 50 && seenChat !== game.chatId) {
    seenChat = game.chatId;
    renderRoomTools();
  }
}
chatPane.addEventListener('scroll',markChatRead);
document.addEventListener('visibilitychange',markChatRead);
for (const name of ['activity','chat']) {
  const win = byId(name + '-window');
  const pane = byId(name + '-pane');
  byId(name + '-open').addEventListener('click', () => {
    if (!game || (localGame && name === 'chat')) return;
    hidePin();
    win.showModal();
    if (name === 'chat') chatInput.focus({preventScroll:true});
    else pane.focus({preventScroll:true});
    pane.scrollTop = pane.scrollHeight;
    markChatRead();
  });
  byId(name + '-close').addEventListener('click', () => win.close());
  byId(name + '-turn').addEventListener('click', () => {
    win.close();
    table.scrollIntoView({block:'center'});
  });
  win.addEventListener('click', event => { if (event.target === win) win.close(); });
}

byId('chat-form').addEventListener('submit', async event => {
  event.preventDefault();
  const send = event.currentTarget.querySelector('button');
  const value = chatInput.value.trim();
  if (!game || localGame || !value || send.disabled) return;
  const room = code;
  chatError.textContent = '';
  send.disabled = true;
  try {
    const result = await request(`/api/rooms/${room}/chat`, { data: { message: value } });
    if (code !== room) return;
    if (chatInput.value.trim() === value) chatInput.value = '';
    applyState(result.state);
    chatPane.scrollTop = chatPane.scrollHeight;
    markChatRead();
  } catch (error) {
    if (code === room) chatError.textContent = error.message;
  } finally {
    send.disabled = false;
    if (chatWindow.open) chatInput.focus({preventScroll:true});
  }
});

function renderEverything() {
  renderBoard();
  renderStage();
  renderPlayers();
  renderOwnDeeds();
  renderOffer();
  renderConnection();
  renderRoomTools();
  renderFeed(byId('activity'), game?.log ?? [], false);
  renderFeed(byId('chat'), game?.chat ?? [], true);
}

async function openRooms() {
  const content = openDialog('Avoimet huoneet');
  const list = node('div', 'open-rooms');
  list.textContent = 'Haetaan huoneita…';
  content.append(list);
  try {
    const { rooms } = await request('/api/rooms', {token: null});
    if (!dialog.open || list.parentElement !== content) return;
    if (!rooms.length) return void (list.textContent = 'Ei avoimia huoneita juuri nyt.');
    list.replaceChildren(...rooms.map(room =>
      button(`${room.host} · ${maps[room.map].name} · ${room.players}/${room.maxPlayers}`, () => {
        code = room.code;
        inviteToken = '';
        updateUrl();
        dialog.close();
        renderStage();
      })));
  } catch (error) {
    list.textContent = error.message;
  }
}

function optionSelect(label, id, entries, value) {
  const row = node('div', 'field');
  const caption = node('label', '', label);
  const select = node('select');
  select.id = id;
  caption.htmlFor = id;
  for (const [key, name] of entries) {
    const option = node('option', '', name);
    option.value = key;
    select.append(option);
  }
  select.value = value;
  row.append(caption, select);
  return { row, select };
}

const toggles = [
  ['privateRoom', 'Yksityinen huone', 'Liittyminen vaatii kutsulinkin. Jos poistat valinnan, huone ja vetäjän nimimerkki näkyvät avoimella listalla.'],
  ['allowBots', 'Salli botit · Beta', 'Lisää botteja aulassa. Yksinkin voi aloittaa, jolloin mukaan tulee botti.'],
  ['doubleRent', 'Tuplavuokra koko alueesta', 'Koko ryhmä tuplaa rakentamattoman kohteen vuokran.'],
  ['vacationCash', 'Muumimaailman potti', 'Verot, sakot ja muut maksut pankille menevät pottiin, jonka ruudulle saapuva pelaaja saa.'],
  ['auctions', 'Huutokauppa', 'Ostamatta jätetty kohde huutokaupataan.'],
  ['noJailRent', 'Vuokrat tauolla vankilassa', 'Vankilassa oleva omistaja ei saa vuokraa.'],
  ['mortgage', 'Panttaus', 'Panttaamalla kohteen saa puolet hinnasta. Pantattu kohde ei kerää vuokraa.'],
  ['evenBuild', 'Tasainen rakentaminen', 'Rakennukset ostetaan ja myydään tasaisesti saman alueen tonteille.'],
  ['randomOrder', 'Arvo vuorojärjestys', 'Pelaajien järjestys arvotaan pelin alussa.'],
];

function optionsDialog() {
  const current = activeOptions();
  const content = openDialog('Huoneasetukset');
  const maxPlayers = optionSelect('Suurin pelaajamäärä', 'option-capacity',
    Array.from({ length: 7 }, (_, index) => [index + 2, String(index + 2)]), current.maxPlayers);
  const startingCash = optionSelect('Aloitusraha', 'option-cash', cashChoices.map(value => [value, euro(value)]), current.startingCash);
  const map = optionSelect('Selaa karttoja', 'option-map', Object.entries(maps).map(([key, info]) => [key, info.name]), current.map);
  const description = node('p', 'option-description', maps[map.select.value].description);
  map.select.addEventListener('change', () => { description.textContent = maps[map.select.value].description; });
  map.row.append(description);
  const fields = node('div', 'option-fields');
  fields.append(maxPlayers.row, startingCash.row, map.row);
  const switches = node('fieldset', 'option-switches');
  switches.append(node('legend', '', 'Pelisäännöt'));
  const checkboxes = toggles.map(([key, title, note]) => {
    const row = node('label', 'option-toggle');
    const words = node('span');
    words.append(node('strong', '', title), node('small', '', note));
    const input = node('input');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-label', title);
    input.checked = current[key];
    const state = node('span', 'option-state', input.checked ? 'Päällä' : 'Pois');
    state.setAttribute('aria-hidden', 'true');
    input.addEventListener('change', () => { state.textContent = input.checked ? 'Päällä' : 'Pois'; });
    row.append(words, input, state);
    switches.append(row);
    return [key, input];
  });
  const controls = formWithSubmit('Tallenna asetukset', () => act('configure', {
    options: {
      ...Object.fromEntries(checkboxes.map(([key, input]) => [key, input.checked])),
      maxPlayers: Number(maxPlayers.select.value),
      startingCash: Number(startingCash.select.value),
      map: map.select.value,
    },
  }, () => dialog.close()));
  controls.form.prepend(fields, switches);
  content.append(controls.form);
}

function hostDialog() {
  const content = openDialog('Vaihda huoneen vetäjää');
  content.append(node('p', '', 'Valitse pelaaja, joka voi aloittaa pelin.'));
  const actions = node('div', 'dialog-actions');
  for (const player of game.players.filter(player => player.id !== session.playerId && !player.bot)) {
    actions.append(actionButton(player.name, 'host', { details: { target: player.id }, after: () => dialog.close() }));
  }
  content.append(actions);
}

function choosePlayer(run) {
  if (!sharedDevice()) return run(me());
  const content = openDialog('Kuka pelaa?');
  const choices = node('div', 'dialog-actions');
  for (const p of game.players.filter(p => !p.bankrupt && !p.bot)) {
    choices.append(button(p.name, () => run(p)));
  }
  content.append(choices);
}

function confirmBankruptcy(player) {
  const content = openDialog('Hakeudutko konkurssiin?');
  const creditor = game.turn === player.id && playerFor(game.debt?.creditor);
  content.append(node('p', '', player.name + ' putoaa pelistä pysyvästi. ' +
    (creditor ? 'Käteinen ja tontit siirtyvät pelaajalle ' + creditor.name + '.' : 'Tontit palautuvat pankille.')));
  const actions = node('div', 'dialog-actions');
  actions.append(button('Jatka peliä', () => dialog.close()), button('Hakeudu konkurssiin', () =>
    act('bankrupt', {}, () => dialog.close(), player.id).catch(() => {}), 'button button-danger'));
  content.append(actions);
}

function portfolio(id) {
  const player = playerFor(id);
  if (!player) return;
  const content = openDialog(`Pelaajan ${player.name} omistukset`);
  const deeds = holdings(id);
  content.append(node('p', '', `${euro(player.cash)} käteistä · ${deeds.length} ${deeds.length === 1 ? 'omistus' : 'omistusta'}`));
  if (id === session.playerId && !deeds.length) content.append(node('p', '', 'Voit ostaa vapaan kohteen, jolle saavut, tai voittaa sen huutokaupassa.'));
  if (deeds.length) content.append(deedList(deeds));
}

function renderOwnDeeds() {
  const tiles = session ? holdings(session.playerId) : [];
  byId('owned-count').textContent = tiles.length;
  const content = byId('owned-deeds');
  content.replaceChildren(tiles.length
    ? deedList(tiles)
    : node('p', 'owned-empty', game?.status === 'playing' ? 'Ei omistuksia vielä.' : 'Ostamasi kohteet näkyvät tässä.'));
  if (!tiles.length) content.firstChild.insertAdjacentHTML('afterbegin', icon('houses'));
}

function deedList(tiles) {
  const list = node('ol', 'directory');
  for (const tile of tiles) {
    const asset = game?.assets[tile.id];
    const row = node('li');
    const handle = button('', () => viewTile(tile.id));
    const status = asset?.mortgaged ? 'Pantattu' : tile.fixedRent && asset ? 'Vuokra ' + euro(tile.fixedRent) : asset?.level === 5 ? 'Hotelli' : asset?.level ? `${asset.level} ${asset.level === 1 ? 'talo' : 'taloa'}` : tile.price ? euro(tile.price) : '';
    const title = node('span', 'deed-label', tile.name);
    title.style.setProperty('--deed-color', tileColor(tile));
    const thumb = placeImage(tile, 'place-thumb');
    if (thumb) handle.append(thumb);
    handle.append(title, node('span', 'deed-status', status));
    row.append(handle);
    list.append(row);
  }
  return list;
}

function rateTable(rows) {
  const table = node('table', 'deed-table');
  for (const [key, value] of rows) {
    const tr = node('tr');
    const head = node('th', '', key);
    head.scope = 'row';
    tr.append(head, node('td', '', value));
    table.append(tr);
  }
  return table;
}

const specialDetails = {
  start: 'Saat 200 €, kun ohitat LÄHTÖ-ruudun tai saavut siihen kulkiessasi eteenpäin.',
  jail: 'Jos olet vierailulla, voit jatkaa normaalisti. Vankilasta pääset maksamalla 50 €, käyttämällä vara-avaimen tai heittämällä tuplat. Kolmannen epäonnistuneen heiton jälkeen maksat 50 € ja liikut heiton mukaan.',
  rest: 'Hengähdä Muumimaailmassa. Tästä ruudusta ei peritä maksua.',
  goToJail: 'Siirry suoraan vankilaan. Et saa matkalla 200 €:n lähtörahaa.',
  post: 'Nosta Posti-kortti. Naantalista voi saapua maksu, hyvitys, kutsu tai vara-avain vankilaan.',
  event: 'Nosta Yllätys-kortti. Naantalin tapahtumista voi seurata palkinto, maksu tai siirto toiselle ruudulle.',
};

function viewTile(id) {
  const tile = board[id];
  hidePin();
  const content = openDialog(tile.name);
  const band = node('div', 'deed-band');
  band.style.setProperty('--group', tileColor(tile));
  const occupants = node('div','square-visitors');
  occupants.id = 'square-visitors';
  occupants.dataset.tile = id;
  fillVisitors(occupants,id);
  content.append(band,occupants);
  if (tile.group) {
    const row = node('div','property-family');
    row.style.setProperty('--family',tileColor(tile));
    row.append(node('strong','',groupLabel(tile.group)));
    for (const member of groupTiles[tile.group]) {
      const other = board[member.id];
      const selected = id === other.id;
      const chip = button(other.name, () => viewTile(other.id),'family-member', selected);
      chip.style.setProperty('--family',tileColor(other));
      const owner = tileOwner(other);
      if (owner) chip.title = 'Omistaja · ' + owner.name;
      if (selected) chip.setAttribute('aria-current','true');
      row.append(chip);
    }
    content.append(row);
  }
  const pictures = placeNames(tile);
  if (pictures.length) {
    const photos = node('div', 'place-gallery');
    const large = placeImage(tile, 'place-large', pictures[0]);
    const enlarge = button('', () => photos.classList.toggle('expanded'), 'photo-button');
    enlarge.setAttribute('aria-label', 'Suurenna tai pienennä kohdekuvaa');
    enlarge.append(large);
    photos.append(enlarge);
    if (pictures.length > 1) {
      const strip = node('div', 'photo-switch');
      for (const [index, name] of pictures.entries()) {
        const tab = button(index ? 'Vanha silta' : 'Nykyinen silta', () => {
          large.src = photoURL(name);
          for (const other of strip.children) other.setAttribute('aria-pressed',String(other === tab));
        },'button');
        tab.setAttribute('aria-pressed',String(!index));
        tab.prepend(placeImage(tile,'place-thumb',name));
        strip.append(tab);
      }
      photos.append(strip);
    }
    photos.append(node('p','photo-credit', 'Pelin kuvitus · Tekoälyllä parannettu valokuva'));
    content.append(photos);
  }
  if (!tile.price) {
    if (tile.type === 'goToJail') content.append(jailScene());
    const details = node('p', '', specialDetails[tile.type] ?? `Maksa pankille ${euro(tile.amount)}, kun saavut tähän ruutuun.`);
    details.lang = 'fi';
    content.append(details);
    if (deckTypes.includes(tile.type)) {
      content.append(button('Näytä kortit', () => showDeck(tile.type), 'button button-secondary'));
    }
    if (tile.type === 'rest' && activeOptions().vacationCash) {
      details.textContent = `Potissa on ${euro(game?.vacationPot ?? 0)}. Saat potin, kun saavut tähän ruutuun.`;
    }
    return;
  }
  const asset = game?.assets[id];
  const owner = playerFor(asset?.owner);
  const type = tile.type === 'wellness' ? 'Hyvinvointi' : tile.group ? 'Kiinteistö' : tile.type === 'utility' ? 'Yhtiö' : 'Liikenne';
  content.append(node('p', '', `${type} · ${owner ? `Omistaja ${owner.name}` : 'Vapaa'}${asset?.mortgaged ? ' · Pantattu' : ''}`));
  const loan = Math.floor(tile.price / 2);
  const release = Math.ceil(loan * 11 / 10);
  const rows = [['Ostohinta', euro(tile.price)], ['Panttiarvo', euro(loan)], ['Lunastushinta', euro(release)]];
  if (tile.rents) {
    const labels = ['Perusvuokra', '1 talo', '2 taloa', '3 taloa', '4 taloa', 'Hotelli'];
    rows.push(...tile.rents.map((rent, index) => [labels[index], euro(rent)]));
    rows.push(['Rakennushinta', euro(groups[tile.group].build)]);
  } else if (tile.fixedRent) {
    rows.push(['Vuokra', euro(tile.fixedRent)]);
  } else if (tile.type === 'transport') {
    rows.push(['1 / 2 / 3 / 4 omistusta', '€25 / €50 / €100 / €200']);
  } else {
    rows.push(['Yksi yhtiö', '4 × silmäluku'], ['Molemmat yhtiöt', '10 × silmäluku']);
  }
  content.append(rateTable(rows));
  if (tile.rents && activeOptions().doubleRent) content.append(node('p', '', 'Koko alueen omistaminen tuplaa rakentamattoman tontin vuokran.'));
  if (!asset || asset.owner !== session?.playerId || !canManage()) return;
  const group = tile.group ? groupTiles[tile.group] : [];
  const levels = group.map(other => game.assets[other.id]?.level ?? 0);
  const hasSet = group.length && group.every(other => game.assets[other.id]?.owner === asset.owner && !game.assets[other.id]?.mortgaged);
  const actions = node('div', 'dialog-actions');
  const options = { details: { tileId: id }, after: () => viewTile(id) };
  if (hasSet && asset.level < 5 && (!activeOptions().evenBuild || asset.level === Math.min(...levels)) && game.phase !== 'debt') {
    const title = asset.level === 4 ? 'Rakenna hotelli' : 'Rakenna talo';
    actions.append(actionButton(`${title} · ${euro(groups[tile.group].build)}`, 'build', { ...options, style: 'primary', disabled: me().cash < groups[tile.group].build }));
  }
  if (asset.level > 0 && (!activeOptions().evenBuild || asset.level === Math.max(...levels))) actions.append(actionButton('Myy rakennus', 'sellBuilding', options));
  if (activeOptions().mortgage && !asset.mortgaged && levels.every(level => !level)) actions.append(actionButton(`Panttaa · ${euro(loan)}`, 'mortgage', options));
  if (activeOptions().mortgage && asset.mortgaged && game.phase !== 'debt') actions.append(actionButton(`Lunasta · ${euro(release)}`, 'unmortgage', { ...options, disabled: me().cash < release }));
  content.append(actions);
}

function tradeDialog(current) {
  const content = openDialog('Tee kauppatarjous');
  const partner = node('select');
  const partnerLabel = node('label', '', 'Kauppakumppani');
  partner.id = 'trade-partner';
  partnerLabel.htmlFor = partner.id;
  const candidates = game.players.filter(player => player !== current && !player.bankrupt);
  for (const player of candidates) {
    const option = node('option', '', player.name);
    option.value = player.id;
    partner.append(option);
  }
  const partnerField = node('div', 'field');
  partnerField.append(partnerLabel, partner);
  const columns = node('div', 'trade-columns');
  const controls = formWithSubmit('Lähetä tarjous', () => {
    const readSide = key => [...columns.querySelectorAll(`input[name="${key}-deed"]:checked`)].map(input => Number(input.value));
    return act('proposeTrade', {
      target: partner.value, giveCash: byId('give-cash').valueAsNumber, takeCash: byId('take-cash').valueAsNumber,
      giveDeeds: readSide('give'), takeDeeds: readSide('take'),
    }, () => dialog.close(), current.id);
  });
  function side(player, key, label) {
    const set = node('fieldset');
    set.append(node('legend', '', label));
    const cash = field('Käteinen (€)', `${key}-cash`, 'number');
    cash.input.value = '0';
    cash.input.min = '0';
    cash.input.max = player.cash - (game.auction?.leader === player.id ? game.auction.bid : 0);
    cash.input.required = true;
    set.append(cash.row);
    for (const tile of holdings(player.id)) {
      const check = node('input');
      check.name = `${key}-deed`;
      check.type = 'checkbox';
      check.value = tile.id;
      check.disabled = Boolean(tile.group && groupTiles[tile.group].some(other => game.assets[other.id]?.level));
      const asset = game.assets[tile.id];
      const labelEl = node('label', 'check');
      if (tile.price) {
        labelEl.classList.add('trade-property');
        labelEl.style.setProperty('--family',tileColor(tile));
      }
      labelEl.append(check);
      const thumb = placeImage(tile, 'place-thumb');
      if (thumb) labelEl.append(thumb);
      labelEl.append(document.createTextNode(tile.name + (asset.mortgaged ? ' (pantattu)' : '')));
      set.append(labelEl);
    }
    return set;
  }
  const showPartner = () => {
    if (columns.children.length > 1) columns.lastChild.remove();
    columns.append(side(playerFor(partner.value), 'take', 'Saat'));
  };
  columns.append(side(current, 'give', 'Annat'));
  showPartner();
  partner.addEventListener('change', showPartner);
  controls.form.prepend(partnerField, columns);
  content.append(controls.form);
}

function renderOffer() {
  const panel = byId('offer-panel');
  const offer = game?.offer;
  panel.hidden = game?.status !== 'playing';
  panel.replaceChildren();
  if (panel.hidden) return;
  if (!offer) {
    const row = node('div', 'panel-heading');
    const create = button('Tee tarjous', () => choosePlayer(tradeDialog), 'button button-primary', !me() || me().bankrupt);
    create.insertAdjacentHTML('afterbegin', icon('plus'));
    row.append(node('h2', '', 'Kaupat'), create);
    panel.append(row, node('p', '', 'Voit vaihtaa rahaa ja kohteita myös muiden vuoroilla.'));
    return;
  }
  const from = playerFor(offer.from);
  const to = playerFor(offer.to);
  const describe = ({ cash, deeds }) => [cash ? euro(cash) : '', ...deeds.map(id => board[id].name + (game.assets[id]?.mortgaged ? ' (pantattu)' : ''))].filter(Boolean).join(', ') || 'Ei rahaa tai omistuksia';
  panel.append(node('h2', '', offer.to === session?.playerId ? 'Saapunut tarjous' : 'Kauppatarjous'),
    node('p', '', `${from.name} tarjoaa ${describe(offer.give)}.`),
    node('p', '', `${to.name} tarjoaa ${describe(offer.take)}.`));
  const details = { offerId: offer.id };
  if ((localGame && !localGame.solo) || offer.to === session?.playerId) {
    panel.append(actionButton('Hyväksy', 'acceptTrade', { details, style: 'primary' }), actionButton('Hylkää', 'declineTrade', { details }));
  }
  if (sharedDevice() || offer.from === session?.playerId) panel.append(actionButton('Peru tarjous', 'cancelTrade', { details }));
}

function eraseBrowserData() {
  const panel = openDialog('Poistetaanko pelin selaintiedot?');
  panel.append(node('p', '', 'Menetät pelipaikan palautustiedot sekä tämän selaimen tallennetut bottipelit ja paikallispelit. Myös tämän välilehden peli sulkeutuu. Verkkohuone ja muiden pelaajien tiedot säilyvät palvelimella. Sulje ensin muut pelivälilehdet, etteivät ne tallenna peliä uudelleen.'));
  const controls = node('div', 'dialog-actions');
  controls.append(button('Peruuta', privacyDialog), button('Poista selaintiedot', () => {
    streamController?.abort();
    clearTimeout(botTimer);
    const fixed = [soloKey, sharedKey, lastRoomKey, 'harbor-name', 'harbor-fast-bots', 'harbor-sound'];
    const belongs = key => fixed.includes(key) || /^harbor-(http-seat-[RA-F0-9][A-F0-9]{11}|draft-(new(-r)?|[RA-F0-9][A-F0-9]{11}))$/.test(key);
    let ok = true;
    for (const persistent of [false,true]) {
      cachesByStorage[Number(persistent)].clear();
      try {
        const storage = persistent ? localStorage : sessionStorage;
        for (const key of Object.keys(storage).filter(belongs)) storage.removeItem(key);
      } catch { ok = false; }
    }
    fastBots = false;
    dialog.close();
    clearSeat(ok ? 'Pelin selaintiedot poistettu.' : 'Selain esti osan poistosta. Tarkista selaimen sivustotiedot.');
  }, 'button button-danger'));
  panel.append(controls);
}

function privacyDialog() {
  const content = openDialog('Tietosuoja ja tallennukset');
  const body = node('div', 'privacy-info');
  const section = (title, text) => body.append(node('h3','',title),node('p','',text));
  const link = (label, href) => {
    const a = node('a','',label);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  };
  body.append(node('p','','Harbor & Deed on maksuton peli. Pelirahaa ei voi ostaa, lunastaa tai vaihtaa palkintoihin. Korttien tapahtumat ovat keksittyjä. Kuvituksessa on tekoälyllä tuotettuja ja muokattuja kuvia. Henkilöiden ja yritysten nimet eivät tarkoita, että tapahtumat olisivat totta tai että ne olisivat pelin yhteistyökumppaneita.'));
  section('Tämä laite', 'Botti- ja paikallispelien siirrot jäävät selaimeen. Keskeneräinen peli, nimimerkki, nopeusvalinta ja verkkopelin istunto voivat säilyä välilehden ajan. Selain voi palauttaa myös aiemman istunnon. Äänivalinta säilyy selaimessa, kunnes vaihdat sen tai poistat selaintiedot. Tallenna ja poistu säilyttää paikallispelin tässä selaimessa, kunnes korvaat tai poistat sen. Jatketun tallennuksen muutokset tallentuvat automaattisesti.');
  body.append(node('p','','Pelipaikan muistaminen välilehden sulkemisen jälkeen on vapaaehtoista. Paluutieto vanhenee 7 päivässä ja poistetaan seuraavalla käynnillä. Voit perua valinnan alta. Avoimen välilehden istunto säilyy, kunnes suljet välilehden. Kutsulinkki ei korvaa omaa pelipaikan tunnistetta. Pelissä ei ole mainos- tai analytiikkaseurantaa.'));
  if (load(lastRoomKey, true)) {
    const forget = button('Lopeta pelipaikan muistaminen', () => {
      if (!save(lastRoomKey, undefined, true)) {
        forget.textContent = 'Tarkista selaimen sivustotiedot';
        return;
      }
      forget.textContent = 'Pelipaikkaa ei enää muisteta tällä laitteella';
      forget.disabled = true;
      if (!game && !session) renderStage();
    });
    body.append(forget);
  }
  if (!actionPending && !(session && !game)) body.append(button('Poista tämän pelin selaintiedot…', eraseBrowserData));
  section('Verkkopeli ja chat', 'Nimimerkki on vapaaehtoinen. Käytä keksittyä nimeä äläkä jaa henkilötietoja chatissa. Muut huoneen pelaajat näkevät nimimerkin, läsnäolon, viestit ja pelitapahtumat. Avoimen huoneen vetäjän nimi näkyy myös huonelistalla. Yksityiseen aulaan pääsee kutsulinkillä, joten jaa se vain pelikavereille.');
  body.append(node('p','','Verkkopeli edellyttää pelitilan, huone- ja pelaajatunnisteiden sekä yhteyden käsittelyä. Pelipaikan tunnisteesta tallennetaan tiiviste. IP-osoitteen perusteella rajoitetaan huoneiden massaluontia. Vanhoissa Supabase-huoneissa säilytetään myös huoneen luojan IP-osoitteen tiiviste. Huoneessa säilytetään enintään 80 viimeisintä viestiä ja 80 pelitapahtumaa.'));
  section('Säilytys', 'Viimeisestä tallennetusta pelaajatoiminnosta laskien aula vanhenee vuorokaudessa, käynnissä oleva peli 7 vuorokaudessa ja päättynyt peli 3 vuorokaudessa. Vanhentuneeseen huoneeseen ei pääse. Railway siivoaa vanhentuneet huoneet säännöllisesti, kun kaikki pelaajat ovat katkaisseet yhteyden. Supabase siivoaa vanhentuneet huoneet uuden huoneen luonnin yhteydessä. Palveluntarjoajien lokeilla ja varmuuskopioilla on omat säilytysaikansa.');
  section('Käsittelyn perusteet', 'Pelitiedot käsitellään pelaajan pyytämän pelipalvelun toteuttamiseksi. Väärinkäytösten torjunta ja toiminnan suojaaminen perustuvat ylläpitäjän oikeutettuun etuun. Valinnaisen pelipaikan muistamisen peruste on suostumus.');
  section('Sivusto ja palvelimet', 'GitHub Pages toimittaa sivun ja kirjaa kävijän IP-osoitteen turvallisuussyistä. Uudet verkkohuoneet toimivat Railwayssa Yhdysvalloissa. Aiemmat, ilman R-etuliitettä luodut huoneet toimivat edelleen Supabasessa Tukholmassa. Palveluntarjoajat voivat käsitellä teknisiä tietoja myös Euroopan talousalueen ulkopuolella. Tietoja siirroista, suojatoimista ja vakiosopimuslausekkeista löydät palveluntarjoajilta.');
  const suppliers = node('p');
  suppliers.append(link('Railway','https://railway.com/legal/privacy'), ' · ', link('GitHubin tietosuoja','https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement'),' · ', link('Supabasen tiedonsiirrot','https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq'));
  body.append(suppliers);
  section('Oikeutesi ja yhteydenotto', 'Voit pyytää pääsyä tietoihisi sekä tietojen oikaisua, poistoa, rajoittamista tai siirtoa soveltuvin osin. Voit vastustaa oikeutettuun etuun perustuvaa käsittelyä ja perua suostumuksen ilman vaikutusta aiempaan käsittelyyn.');
  const contact = node('p');
  contact.append('Pelin julkaisija GitHubissa on ',link('zcvrdm77fr-dotcom','https://github.com/zcvrdm77fr-dotcom'),'. Pyydä tarvittaessa ',link('pelin ylläpitäjältä','https://github.com/zcvrdm77fr-dotcom/fastgaming/issues'),' yksityistä yhteydenottotapaa. Älä julkaise henkilötietoja, kutsulinkkejä tai viestien sisältöä julkisesti. Voit tehdä valituksen ',link('tietosuojavaltuutetulle','https://www.tietosuoja.fi/tietoa-meista/asiointi/'),'.');
  body.append(contact,node('p','local-note','Päivitetty 17.12.2026'));
  content.append(body);
}
byId('privacy-button').addEventListener('click', privacyDialog);

byId('directory-button').addEventListener('click', () => {
  const content = openDialog('Laudan ruudut');
  content.append(node('p', '', 'Ruudut ovat järjestyksessä vasemman yläkulman LÄHTÖ-ruudusta myötäpäivään.'), deedList(route.map(id => board[id])));
});
byId('rules-button').addEventListener('click', () => {
  const content = openDialog('Pelisäännöt');
  const rules = node('div', 'rules-grid');
  const sections = [
    ['Aloita peli', 'Luo huone, valitse asetukset, jaa kutsulinkki ja aloita peli, kun mukana on vähintään kaksi pelaajaa.'],
    ['Heitä ja osta', 'Kierrä lautaa myötäpäivään. LÄHTÖ-ruudun ohittamisesta saat 200 €. Voit ostaa vapaan kohteen tai lähettää sen huutokauppaan. Tuplat antavat uuden heiton. Kolmet tuplat peräkkäin vievät vankilaan.'],
    ['Löydä pelaaja', 'Paina pelaajan nappulaa tai sijaintia pelaajalistassa. Näet ruudun korostettuna. Avaa ruutu nähdäksesi kaikki siinä olevat pelaajat.'],
    ['Huutokauppa', 'Korota vähintään 10 €. Pikatarjous lähetetään heti. Voit myös kirjoittaa oman summan ja painaa Tarjoa. Luovu lopettaa osallistumisesi tähän huutokauppaan.'],
    ['Kerää vuokraa ja rakenna', 'Muiden pelaajien tontilla maksat vuokraa. Koko ryhmän tuplavuokra ja tasainen rakentaminen riippuvat huoneen asetuksista. Neljän talon jälkeen voit rakentaa hotellin.'],
    ['Käy kauppaa ja hanki rahaa', 'Tarjoa rahaa tai tontteja omalla vuorollasi. Rakennukset voi myydä puoleen hintaan. Panttaamalla saat puolet hinnasta, kun panttaus on sallittu huoneessa.'],
    ['Omistajien värit', 'Vapaat kohteet ovat harmaita. Kun pelaaja ostaa kohteen, ruutu saa hänen nappulansa värin. Ruutuun pysähtyvä vieras ei vaihda sen väriä. Avaa ruutu nähdäksesi omistajan ja saman alueen muut kiinteistöt.'],
    ['Naantalin kylpylä', spaRule],
    ['Taimon Krouvi', 'Posti- tai Yllätys-ruudussa sinulta voidaan pyytää 20 €. Jos annat rahat, saat 30 € takaisin jommankumman seuraavan oman vuorosi alussa. Jos kieltäydyt tai aika loppuu, menetät 75 € seuraavan oman vuorosi alussa. Tuplat eivät aikaista tapahtumaa.'],
    ['Kauppis Final Boss', 'Yllätyskortissa voit antaa 5 pelieuroa tai kieltäytyä. Kauppis pyytää toista vitosta 20 %:n todennäköisyydellä. Saat päättää uudelleen. Ajan loppuessa et anna rahaa. 12 tuloksesta kaksi on isoja osumia, joiden yhteinen todennäköisyys on 1 % tulosta arvottaessa. Saat silloin puolet potista.'],
    ['Voita peli', 'Velka maksetaan automaattisesti, kun rahaa on tarpeeksi. Maksamaton velka voi johtaa konkurssiin. Vuoron eri toiminnoille on 150 sekuntia ja huutokauppavuorolle 30 sekuntia. Viimeinen jäljelle jäänyt voittaa.'],
  ];
  for (const [heading, text] of sections) rules.append(node('h3', '', heading), node('p', '', text));
  content.append(rules);
});

// The server records only squares actually visited by the last throw. Rejoining
// a room or receiving a chat update should never replay another player's move.
function pawnJourney(before) {
  if (before?.status !== 'playing' || game?.status !== 'playing' ||
      document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof table.animate !== 'function') return;
  const roll = game.lastRoll;
  const player = playerFor(roll?.player);
  if (!player || player.bankrupt || (game.solo && fastBots && player.bot)) return;
  const old = before.players.find(p => p.id === player.id);
  const path = game.lastPath;
  if (!old || !Array.isArray(path) || path.length < 2 || path[0] !== old.position ||
      path.at(-1) !== player.position || !path.every(id => board[id])) return;
  // A deferred jail payment can move a pawn without throwing the dice again.
  if (roll.id === before.lastRoll?.id && old.position === player.position) return;
  const steps = path.length - 1;
  const jump = player.jail === 0;
  const duration = Math.min(1480, steps * Math.max(100, 175 - 7*steps) + (jump ? 290 : 0)) + 105;
  return { player, path, duration, jump };
}

let traveller;
function movePawn({player, path, duration, jump}) {
  const seat = String(player.seat);
  const pieceAt = id => Array.from(tileElements[id].pieces.children).find(p => p.dataset.seat === seat);
  const origin = pieceAt(path[0])?.getBoundingClientRect();
  // Measure the real landing slot after the other pawns have made room for us.
  renderTiles();
  const destination = pieceAt(path.at(-1));
  const box = table.getBoundingClientRect();
  if (!origin?.width || !destination || !box.width) return finishRoll();
  const units = 100 / box.width;
  const midpoint = rect => ({
    x:(rect.left + rect.width/2 - box.left)*units,
    y:(rect.top + rect.height/2 - box.top)*units,
  });
  const landing = destination.getBoundingClientRect();
  const points = path.map((id,i) => {
    if (!i) return midpoint(origin);
    if (i === path.length - 1) return midpoint(landing);
    const {element} = tileElements[id];
    const rect = element.getBoundingClientRect();
    const point = midpoint(rect);
    // Stay on the image row, leaving the names legible while passing them.
    point.y -= rect.height*units*.19;
    return point;
  });
  const frame = (p,offset,scale,tilt = 0) => ({
    offset, transform:'translate3d(' + p.x + 'cqi,' + p.y + 'cqi,0) translate(-50%,-50%) rotate(' + tilt + 'deg) scale(' + scale + ')'
  });
  const end = 1 - 105/duration;
  const interval = end / (points.length - 1 + (jump ? 2 : 0));
  const frames = [frame(points[0],0,origin.width*units/4)];
  for (let i=1; i<points.length; i++) {
    const from = points[i-1], to = points[i];
    const last = i === points.length-1;
    const start = (i-1)*interval, stop = last ? end : i*interval;
    const lift = last && jump ? 6 : Math.min(1.48,(stop-start)*duration*.011);
    const lean = Math.sign(to.x-from.x)*9;
    for (const t of [.25,.5,.75,1]) {
      const height = 4*t*(1-t);
      const point = {
        x:from.x + (to.x-from.x)*t,
        y:Math.max(2.4,from.y + (to.y-from.y)*t - height*lift),
      };
      frames.push(frame(point,start+(stop-start)*t,.94+.18*height,lean*height));
    }
  }
  frames.push(frame(points.at(-1),1,landing.width*units/4));
  table.classList.add('travelling');
  stage.querySelector('h2').textContent = player.name + ' liikkuu';
  destination.style.visibility = 'hidden';
  traveller = playerToken(player,'moving-pawn');
  table.append(traveller);
  const flight = traveller.animate(frames,{duration,fill:'both'});
  const movingPiece = traveller;
  flight.onfinish = () => { if (traveller === movingPiece) finishRoll(); };
  // Never leave controls locked if the browser suspends the animation.
  settleTimer = setTimeout(finishRoll,duration+180);
}

let settleTimer = 0;
function stopRoll() {
  clearTimeout(settleTimer);
  traveller?.remove();
  traveller = null;
  table.classList.remove('travelling','tossing');
}
function finishRoll() {
  stopRoll();
  if (game?.status === 'playing') {
    renderBoard();
    renderStage();
    renderOffer();
    queueBot();
  }
}
function showTotal(values, toss, journey) {
  const total = byId('roll-total');
  total.hidden = !values;
  total.textContent = values ? String(values[0]+values[1]) : '';
  if (!values || toss || journey) {
    stopRoll();
    const moving = toss && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (moving || journey) {
      table.classList.add('tossing');
      settleTimer = setTimeout(() => {
        if (!journey || document.hidden) return finishRoll();
        try { movePawn(journey); }
        catch (error) {
          console.warn('Nappula siirrettiin ilman animaatiota.',error);
          finishRoll();
        }
      }, moving ? 825 : 0);
    }
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && table.classList.contains('tossing')) finishRoll();
});

// A shared device uses the same rules as network rooms. Only the player
// making the current decision controls the board. No online seat is needed.
function localSetup() {
  const content = openDialog('Samalla laitteella');
  const count = optionSelect('Pelaajia', 'player-total', Array.from({length:7},(_,i) => [i+2, i+2]), defaultOptions.maxPlayers);
  const fields = node('div', 'option-fields local-names');
  const colors = Array.from({length:8},(_,i) => i);
  if (selectedColor < colors.length) colors[selectedColor] = 0;
  colors[0] = selectedColor;
  const paletteHost = node('div','local-palette');
  let editing = null;
  function refreshPickers() {
    names.forEach(({swatch},i) => {
      swatch.replaceChildren(pawn(colors[i]));
      swatch.setAttribute('aria-label', 'Pelaaja ' + (i+1) + ', vaihda väriä · ' + tokens[colors[i]].name);
      swatch.setAttribute('aria-expanded', String(i === editing));
    });
    paletteHost.replaceChildren();
    paletteHost.hidden = editing === null;
    if (editing === null) return;
    const target = editing;
    const taken = colors.slice(0,Number(count.select.value)).filter((_,i) => i !== target);
    const picker = palettePicker(colors[target], next => {
      const other = colors.indexOf(next);
      if (other !== -1) colors[other] = colors[target];
      colors[target] = next;
      editing = null;
      refreshPickers();
      names[target].swatch.focus();
    }, taken, 'Pelaaja ' + (target+1) + ' · Nappulan väri');
    paletteHost.append(picker);
    picker.scrollIntoView({block:'nearest'});
  }
  const names = Array.from({length:8}, (_, i) => {
    const name = field('Pelaaja ' + (i+1), 'local-name-' + i);
    name.input.maxLength = 24;
    name.input.placeholder = 'Pelaaja ' + (i+1);
    name.input.autocomplete = 'off';
    name.swatch = button('', () => {
      editing = editing === i ? null : i;
      refreshPickers();
    },'local-swatch');
    name.row.append(name.swatch);
    fields.append(name.row);
    return name;
  });
  const update = () => {
    names.forEach((f,i) => { f.row.hidden = i >= Number(count.select.value); });
    editing = null;
    refreshPickers();
  };
  count.select.onchange = update;
  update();
  const {form} = formWithSubmit('Aloita paikallispeli', () => {
    const players = names.filter(f => !f.row.hidden).map(({input}, i) =>
      makePlayer(input.value.trim() || input.placeholder, null, i, colors[i]));
    const state = makeRoom('local', players[0], Date.now(), { ...defaultOptions, maxPlayers: 8 });
    for (const player of players.slice(1)) joinRoom(state, player);
    applyAction(state, state.host, {type: 'start'}, Date.now());
    dialog.close();
    setLocal(state);
    table.scrollIntoView({block:'center'});
  });
  form.prepend(count.row, fields, paletteHost);
  if (localSave(sharedKey)?.status === 'playing') {
    form.prepend(node('p', '', 'Uusi peli korvaa tämän laitteen aiemman paikallispelin.'));
  }
  content.append(form);
}

function startSolo(state) {
  setLocal(state);
  table.scrollIntoView({ block: 'center' });
}

function localSave(key) {
  return load(key) ?? load(key, true);
}

function savedSolo() {
  const saved = localSave(soloKey);
  return saved?.solo && !soloDone(saved) ? saved : null;
}

function soloControls() {
  const row = node('div', 'solo-controls');
  const choices = Array.from({ length: maxBots }, (_, i) => [i+1, i ? (i+1) + ' bottia' : '1 botti']);
  const { select } = optionSelect('Bottien määrä', 'bot-count', choices, maxBots);
  select.setAttribute('aria-label', 'Bottien määrä');
  const start = () => {
    const name = byId('display-name').value.trim();
    if (name) save('harbor-name', name);
    startSolo(createSolo(name, Number(select.value), Date.now(), selectedColor));
  };
  const play = button('Pelaa botteja vastaan', () => {
    if (!savedSolo()) return start();
    const content = openDialog('Aloitetaanko uusi bottipeli?');
    const actions = node('div', 'dialog-actions');
    actions.append(button('Peruuta', () => dialog.close()), button('Aloita uusi peli', () => {
      dialog.close();
      start();
    }, 'button button-primary'));
    content.append(node('p', '', 'Uusi peli korvaa keskeneräisen bottipelin.'), actions);
  }, 'button solo-play');
  play.insertAdjacentHTML('afterbegin', icon('dice'));
  row.append(play, select);
  if (savedSolo()) row.append(button('Jatka bottipeliä', () => {
    const saved = savedSolo();
    if (saved) startSolo(saved);
    else renderStage();
  }, 'button button-secondary solo-resume'));
  return row;
}

function queueBot() {
  clearTimeout(botTimer);
  const state = localGame;
  if (!nextBot(state) || table.classList.contains('tossing') || document.hidden) return;
  const showCard = state.card && state.phase !== 'auction';
  const feature = state.card?.image === 'vankila' || state.card?.image?.startsWith('kauppis-');
  const delay = showCard ? (fastBots ? 550 : feature ? 2650 : 1550) : fastBots ? 125 :
    state.phase === 'auction' ? 750 : 425;
  botTimer = setTimeout(() => {
    if (localGame !== state || document.hidden || settleLocalAuction()) return;
    const next = structuredClone(state);
    if (playSoloStep(next)) commitLocal(next);
  }, delay);
}

function commitLocal(next) {
  next.revision++;
  next.sequence++;
  setLocal(next);
}

function setLocal(state) {
  const entering = !localGame;
  if (entering) retireGyms(state);
  if (state.auction && state.deadline > Date.now() + 5000) state.deadline = Date.now() + 5000;
  localGame = state;
  code = inviteToken = '';
  session = {playerId: state.solo ? state.host : (state.auction?.bidder ?? state.turn ?? state.winner)};
  online = state.players.map(p => p.id);
  const key = state.solo ? soloKey : sharedKey;
  // A new game is temporary until the player explicitly saves it. Resumed
  // persistent saves keep updating, including during automatic bot turns.
  const stored = load(key, true);
  if (stored?.host === state.host) {
    if (!save(key, state, true)) save(key, state);
  } else save(key, state);
  if (entering) {
    updateUrl();
    if (!state.revision) sounds.play('banjo');
  }
  applyState(state);
  queueBot();
}

// Static previews are separate from the server's shuffled card order.
const pictures = {
  miro: 'Oranssitukkainen Miro viiskymppisen kanssa Naantalin rannassa',
  laptop: 'Rikkinäinen läppäri Naantalin lukion portaissa',
  found: 'Viidenkympin seteli mukulakivillä',
  charger: 'Tyhjä akku ja viidenkympin laturi',
  krouvi: 'Keltapipoinen mies pyytää lainaa Taimon Krouvin edessä',
  loan: 'Kaksikymppinen vaihtaa omistajaa',
  repaid: 'Krouvin tuttu tuo kaksikymppisen ja kympin',
  robbed: 'Tyhjä lompakko ja kaksi karkuun juoksevaa tyyppiä',
  pizza: 'Lokki varastamassa pizzaa rannassa',
  dj: 'Aurinkolasipäinen kissa levysoittimien takana',
  hirvi: 'Hirvi vaahtokylvyssä',
};
function jailScene(reason = '') {
  const scene = node('article','jail-scene');
  const photo = node('img','jail-photo');
  photo.src = './memes/vankila.webp';
  photo.alt = 'Kaksi sinipukuista vartijaa ja karvainen vanki Muumimaailman kaltereiden takana. Muokattu kuva.';
  const gate = node('div','jail-gate');
  gate.setAttribute('aria-hidden','true');
  scene.append(photo,gate,node('strong','','Mene vankilaan'));
  if (reason) scene.append(node('p','',reason));
  return scene;
}

function picture(card) {
  const photo = cardPhoto(card.title, card.image);
  if (photo) {
    const image = node('div', 'card-meme still');
    image.setAttribute('role', 'img');
    image.setAttribute('aria-label', photo.alt + (photo.edited ? ' Tekoälyllä muokattu kuva.' : ''));
    if (photo.edited) {
      image.classList.add('kkona-photo');
      image.append(node('span', 'ai-note', 'Tekoälymuokkaus'));
    }
    image.style.backgroundImage = 'url("' + photo.src + '")';
    image.style.backgroundSize = photo.size;
    image.style.backgroundPosition = photo.position;
    return image;
  }
  const seltzers = card.image === 'pantti';
  if (seltzers || ['upi.webp','lokki.webp'].includes(card.image)) {
    const img = node('img','card-meme');
    img.src = seltzers ? './memes/juspe.webp' : './memes/' + card.image;
    img.alt = seltzers ? 'Pesukarhu palauttamassa kärryllistä Juspe Seltzer -tölkkejä' : card.title;
    return img;
  }
  if (!Object.hasOwn(pictures,card.image)) return null;
  const image = node('div','card-meme meme-' + card.image);
  image.setAttribute('role','img');
  image.setAttribute('aria-label',pictures[card.image]);
  return image;
}
function drawCard(card) {
  if (card.image === 'vankila') return jailScene(card.text);
  // Refresh previously saved cards without changing their monetary result.
  if (card.image === 'pantti') card = decksFor(activeOptions().map).post.find(entry => entry.image === 'pantti');
  const replacement = card.image === 'kkona-taksi' ? 'kkona-dippi' : card.image === 'kkona-vene' ? 'kkona-vaahto' : null;
  if (replacement) card = decksFor(activeOptions().map).event.find(entry => entry.image === replacement);
  const item = node('article','card-drawn');
  const heading = node('div','meme-heading');
  heading.append(node('strong','',card.title));
  if (card.pot) item.classList.add('big-hit');
  if (card.spent !== undefined) {
    if (card.spent) heading.append(node('b',card.cash > 0 ? 'gain' : card.cash < 0 ? 'loss' : '',
      'Netto ' + (card.cash > 0 ? '+' : '') + euro(card.cash)));
  } else if (card.cash) heading.append(node('b',card.cash > 0 ? 'gain' : 'loss',(card.cash > 0 ? '+' : '')+euro(card.cash)));
  const art = picture(card);
  if (art) item.append(art);
  item.append(heading,node('p','',card.text));
  return item;
}

// The illustration stays still. Separate, animated euro notes follow the cash direction.
function showLandedCard(card) {
  const box = byId('turn-card');
  if (!card) {
    box.hidden = true;
    box.replaceChildren();
    box.dataset.key = '';
    return;
  }
  const key = [game.turn,game.round,game.lastRoll?.id,card.image,card.title].join('/');
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.dataset.kind = card.image === 'vankila' ? 'jail' : card.image?.startsWith('kauppis-') ? 'kauppis' : 'standard';
  if (box.dataset.kind === 'jail') {
    box.replaceChildren(drawCard(card));
    box.hidden = false;
    return;
  }
  box.dataset.flow = card.cash > 0 ? 'gain' : card.cash < 0 ? 'loss' : 'story';
  box.dataset.choice = ['krouvi','kauppis','kauppisMore'].includes(game.phase) ? 'yes' : 'no';
  const face = drawCard(card);
  const label = node('span','card-source', card.deck === 'krouvi' ? 'Taimon Krouvi' : card.deck === 'post' ? 'Posti' : 'Yllätys');
  if (box.dataset.kind === 'kauppis') {
    label.textContent = card.spent !== undefined
      ? 'Annoit ' + euro(card.spent) + ' · Sait ' + euro(card.payout)
      : game.phase === 'kauppisMore' ? 'Kauppis · lisäpyyntö' : 'Yllätys · pelirahaa';
  }
  face.prepend(label);
  if (!face.querySelector('.card-meme')) {
    const stamp = node('div', 'stamp');
    stamp.innerHTML = icon(card.deck === 'post' ? 'post' : 'event');
    face.prepend(stamp);
  }
  const burst = node('div','money-motion');
  burst.setAttribute('aria-hidden','true');
  if (card.cash && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (let i=0; i<5; i++) {
      const note = node('i','','€');
      note.style.setProperty('--tilt', (i*23-50)+'deg');
      note.style.setProperty('--offset', (i*2.7-5.4)+'cqi');
      note.style.animationDelay = (280 + i*82)+'ms';
      burst.append(note);
    }
  }
  box.replaceChildren(face,burst);
  box.hidden = false;
}

function previewJail() {
  const content = openDialog('Muumimaailman vankila');
  const replay = () => {
    content.replaceChildren(jailScene('Et saa lähtörahaa.'),button('Näytä uudelleen', replay));
    sounds.play('jail');
  };
  replay();
}

// The gallery never calls act() or consumes a draw, including in an online room.
function showKauppis() {
  const content = openDialog('Kauppis Final Boss');
  const choices = node('div','meme-list boss-choices');
  choices.append(...Object.values(kauppis).map(drawCard));
  const results = node('div','meme-list');
  for (const card of [...kauppisResults].reverse()) {
    const face = drawCard(card);
    const amount = card.payout ? 'Saat ' + euro(card.payout) : 'Ei palautusta';
    face.append(node('div','boss-payout',amount + ' · ' + (card.weight / 10).toLocaleString('fi-FI') + ' %'));
    results.append(face);
  }
  content.append(node('p','', 'Esikatselu · Kaikki rahat ovat pelirahaa. Kuvat ovat tekoälyllä tehtyjä.'),
    choices, node('h3','','12 mahdollista loppua'),
    node('p','', 'Lisävitosta kysytään 20 %:n todennäköisyydellä. Jos kieltäydyt, ensimmäinen vitonen jää Kauppikselle. Alla näkyy, paljonko saat takaisin, kun tulos arvotaan.'),
    results, button('Katso myös vankila-animaatio',previewJail));
}

function showDeck(type) {
  const content = openDialog(type === 'event' ? 'Yllätys' : type === 'post' ? 'Posti' : 'Meemikortit');
  const decks = decksFor(activeOptions().map);
  const list = node('div','meme-list');
  const cards = type ? decks[type] : [...decks.event,...decks.post];
  // Keep the new cards together in the preview only. Never sort the live deck.
  const priority = card => card.choice === 'kauppis' ? -3 : card.jail ? -2 : ['kkona-dippi','kkona-vaahto'].includes(card.image) ? -1 : card.image?.startsWith('kkona-') ? 0 : 1;
  for (const card of [...cards].sort((a,b) => priority(a) - priority(b))) {
    // The preview has no owner. Only a drawn card names the player's property.
    const preview = card.properties ? { ...card, text: card.text.replace(' {property}', '') } : card;
    const face = drawCard(preview);
    if (card.choice === 'kauppis') face.append(button('Näytä 12 loppua', showKauppis,'button button-primary'));
    if (card.jail) face.append(button('Katso animaatio', previewJail,'button button-secondary'));
    const listen = button('Kuuntele ääni', () => sounds.play(cardSound(card)), 'sample-sound', !sounds.enabled());
    listen.setAttribute('aria-label','Kuuntele ääni · ' + card.title);
    if (!sounds.enabled()) listen.textContent = 'Peliäänet mykistetty';
    else listen.insertAdjacentHTML('afterbegin',speaker.innerHTML);
    face.append(listen);
    list.append(face);
  }
  content.append(node('p','', 'Korttien tapahtumat ovat keksittyjä. Kuvituksessa on käytetty tekoälyä.'),list);
}

// Keep asset URLs anchored when opening an old GitHub Pages bookmark.
if (pages && /\/harbor-and-deed\/public\/(index\.html)?$/.test(location.pathname)) {
  const base = document.createElement('base');
  base.href = new URL('.', location.href).href;
  document.head.prepend(base);
  const short = new URL('../../h/', base.href);
  history.replaceState(null, '', short.pathname + location.search + location.hash);
}
if (code || params.has('v') || params.has('room') || params.has('invite')) updateUrl();
const returning = recentRoom();
if (code) session = load(seatKey(code)) ?? (returning ? {token: returning.token, playerId: returning.playerId} : null);
const restored = !code && params.has('local') && localSave(params.get('local') === 'bots' ? soloKey : sharedKey);
if (restored) setLocal(restored);
else {
  renderEverything();
  if (session) void connect();
  else if (!code && params.get('kortti') === 'kauppis') showKauppis();
  else if (!code && params.get('kortti') === 'vankila') previewJail();
}
function reconnect() {
  if (session && !localGame && !document.hidden) void connect();
}
window.addEventListener('online',reconnect);
document.addEventListener('visibilitychange',reconnect);
document.addEventListener('visibilitychange',queueBot);
