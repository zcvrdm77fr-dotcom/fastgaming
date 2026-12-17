import { boardFor, groups, groupTiles, settings, tilePosition, tokens } from './board.js?v=1.15.0';
import { cashChoices, defaultOptions, maps } from './options.js?v=1.4.0';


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
byId('dice').addEventListener('animationend', event => {
  if (event.target === byId('dice').lastElementChild) byId('dice').classList.remove('rolling');
});
byId('dice').addEventListener('click', () => byId('roll-action').querySelector('button')?.click());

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
const apiBase = pages ? 'https://dlejaaorjeemvbxwgdvr.supabase.co/functions/v1/harbor-rooms'
  : location.pathname.startsWith('/harbor-and-deed/') ? '/harbor-and-deed' : '';
const roomCodePattern = /^[A-F0-9]{12}$/;
const randomHex = length => Array.from(
  crypto.getRandomValues(new Uint8Array(length)), byte => byte.toString(16).padStart(2, '0'),
).join('');
let backend = pages ? 'checking' : 'ready';
let board = boardFor('classic');
const activeOptions = () => game?.options ?? defaultOptions;
const dicePips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const formatCurrency = new Intl.NumberFormat('fi-FI', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const euro = n => formatCurrency.format(n);
const seatKey = code => `harbor-http-seat-${code}`;
const draftKey = code => `harbor-draft-${code || 'new'}`;
const cache = new Map();
const params = new URL(location.href).searchParams;
let code = params.get('room')?.toUpperCase() ?? '';
let inviteToken = params.get('invite') ?? '';
if (!roomCodePattern.test(code)) code = '';
let session = null;
let game = null;
let online = [];
let streamController;
let streamStatus = 'offline';
let activeTab = 'activity';
let seenChat = 0;
let actionPending = false;
let manualJoin = false;
let toastTimer;
let clockOffset = 0;

function load(key) {
  try {
    const storage = pages ? sessionStorage : localStorage;
    return JSON.parse(storage.getItem(key)) ?? cache.get(key);
  }
  catch { return cache.get(key); }
}

function save(key, value) {
  if (value === undefined) cache.delete(key);
  else cache.set(key, value);
  try {
    const storage = pages ? sessionStorage : localStorage;
    if (value === undefined) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    // The active tab can still hold a seat when browser storage is disabled.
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

function playerFor(id) { return game?.players.find(player => player.id === id); }
function me() { return playerFor(session?.playerId); }
function myTurn() { return game?.status === 'playing' && game.turn === session?.playerId; }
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
  return content;
}

byId('dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });

async function request(path, { data, token = session?.token, signal } = {}) {
  const headers = {};
  if (data) headers['Content-Type'] = 'application/json';
  if (token) {
    if (pages) headers['X-Harbor-Seat'] = token;
    else headers.Authorization = `Bearer ${token}`;
  }
  const timeout = AbortSignal.timeout(18_000);
  const response = await fetch(apiBase + path, {
    method: data ? 'POST' : 'GET', headers, body: data ? JSON.stringify(data) : undefined,
    cache: 'no-store', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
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

async function act(type, details = {}, onSuccess) {
  if (!game || actionPending) return;
  actionPending = true;
  try {
    const result = await request(`/api/rooms/${code}/action`, { data: { ...details, type, revision: game.revision } });
    applyState(result.state);
    if (type === 'leave') return clearSeat('Poistuit huoneesta.');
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
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  if (code && inviteToken) url.searchParams.set('invite', inviteToken);
  else url.searchParams.delete('invite');
  history.replaceState(null, '', url.pathname + url.search);
}

function clearSeat(message, keepCode = false) {
  streamController?.abort();
  if (code) {
    save(seatKey(code), undefined);
    save(draftKey(code), undefined);
  }
  if (!keepCode) { code = ''; inviteToken = ''; }
  manualJoin = false;
  session = null;
  game = null;
  online = [];
  seenChat = 0;
  updateUrl();
  renderEverything();
  if (message) notice(message);
}

function roomForm(joining) {
  const name = field('Pelaajanimi (valinnainen)', 'display-name');
  name.input.maxLength = 24;
  name.input.autocomplete = 'nickname';
  name.input.value = load('harbor-name') ?? '';

  const roomCode = field('Huonekoodi tai kutsulinkki', 'room-code');
  roomCode.input.required = true;
  roomCode.input.maxLength = 300;
  roomCode.input.spellcheck = false;
  roomCode.input.autocapitalize = 'characters';

  const label = joining ? 'Liity huoneeseen' : 'Luo huone';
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
        const entered = new URL(value).searchParams;
        target = entered.get('room')?.toUpperCase() ?? '';
        invite = entered.get('invite') ?? '';
      } catch {
        target = value.toUpperCase();
      }
      if (!roomCodePattern.test(target)) throw new Error('Kirjoita 12-merkkinen huonekoodi tai liitä kutsulinkki.');
    }
    const key = draftKey(target);
    const token = load(key) ?? randomHex(32);
    save(key, token);
    const path = joining ? `/api/rooms/${target}/join` : '/api/rooms';
    const result = await request(path, { data: { name: name.input.value.trim(), token, invite }, token });
    code = result.state.code;
    session = { token, playerId: result.playerId };
    save(seatKey(code), session);
    save(key, undefined);
    save('harbor-name', name.input.value.trim());
    updateUrl();
    applyState(result.state);
    void connect();
  }

  form.classList.add('room-form');
  const person = node('span', 'field-icon');
  person.innerHTML = icon('person');
  name.row.append(person);
  name.input.classList.add('name-input');
  form.prepend(name.row);
  if (joining && !code) form.prepend(roomCode.row);
  return form;
}

function inviteLink() {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('room', code);
  if (activeOptions().privateRoom && game.inviteKey) url.searchParams.set('invite', game.inviteKey);
  const link = field('Kutsulinkki', 'invite-link', 'url');
  link.input.value = url.href;
  link.input.readOnly = true;
  link.input.addEventListener('focus', () => link.input.select());
  return link;
}

async function shareInvite(link) {
  try {
    if (navigator.share) await navigator.share({ title: 'Harbor & Deed', url: link.value });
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
  if (pages) return followSnapshots(controller.signal);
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
  if (!previous) seenChat = game.chatId;
  if (!previous || previous.revision !== game.revision) {
    renderBoard(previous);
    renderStage();
    renderPlayers();
    renderOwnDeeds();
    renderOffer();
    renderFeed(byId('activity'), game.log, false);
  }
  if (!previous || previous.chatId !== game.chatId) renderFeed(byId('chat'), game.chat, true);
  renderConnection();
  renderTabs();
  if (!previous) byId('activity-pane').scrollTop = byId('activity-pane').scrollHeight;
}

function clock() {
  const timer = byId('deadline');
  if (!timer || game?.auction || !game?.deadline) return;
  const seconds = Math.max(0, Math.ceil((game.deadline - Date.now() - clockOffset) / 1000));
  timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} jäljellä`;
}
setInterval(clock, 250);

function renderConnection() {
  const indicator = byId('connection');
  indicator.hidden = !session;
  byId('connection-label').textContent = streamStatus === 'live' ? 'Yhdistetty' : 'Yhdistetään…';
  indicator.dataset.mode = streamStatus;
}

function renderAuction() {
  const auction = game?.auction;
  if (!auction) return window.showAuctionPanel(null);
  const tile = board[auction.tile];
  const seats = game.players.filter(p => !p.bankrupt && !p.bot && (p.id === session.playerId));
  window.showAuctionPanel({
    tile, color: groups[tile.group]?.color, price: auction.bid, min: auction.bid + 10,
    players: new Map(game.players.map(p => [p.id, { ...p, color: tokens[p.color ?? p.seat].color }])),
    seats: seats.map(p => p.id), leader: auction.leader, bidders: auction.bidders,
    remaining: () => game.deadline - Date.now() - clockOffset,
    bid: (id, amount) => act('bid', { amount }).catch(() => {}),
    fold: id => act('passBid').catch(() => {}),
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
  stage.replaceChildren(eyebrow, title, description, primary, support);

  if (backend !== 'ready') {
    title.textContent = 'Moninpeli';
    description.textContent = backend === 'checking' ? 'Yhdistetään pelipalvelimeen…' : 'Pelipalvelin ei vastannut. Kokeile hetken päästä uudelleen.';
    if (backend === 'offline') primary.append(button('Yritä uudelleen', checkBackend, 'button button-primary'));
    return;
  }

  if (!game) {
    if (session) {
      title.textContent = 'Palataan huoneeseen';
      description.textContent = 'Yhdistetään pelipalvelimeen…';
      return;
    }
    const joining = Boolean(code) || manualJoin;
    title.textContent = joining ? 'Liity huoneeseen' : 'Pelaa kavereiden kanssa';
    description.textContent = code ? 'Kutsulinkki on valmiina.'
      : joining ? '' : 'Luo huone 2–8 pelaajalle ja jaa kutsulinkki.';
    primary.append(roomForm(joining));
    if (!joining) support.append(button('Avoimet huoneet', openRooms, 'button button-secondary'));
    support.append(button(joining ? 'Luo oma huone' : 'Liity koodilla', () => {
      if (code) clearSeat();
      else {
        manualJoin = !manualJoin;
        renderStage();
        if (manualJoin) byId('room-code').focus();
      }
    }, 'button button-secondary'));
    const mark = node('span', 'stage-icon');
    mark.innerHTML = icon('users');
    title.before(mark);
    if (!joining) support.firstChild.insertAdjacentHTML('afterbegin', icon('globe'));
    support.lastChild.insertAdjacentHTML('afterbegin', icon(joining ? 'plus' : 'key'));
    primary.querySelector('button').insertAdjacentHTML('afterbegin', icon(joining ? 'key' : 'plus'));
    return;
  }

  const current = me();
  if (game.status === 'lobby') {
    const hosting = game.host === current?.id;
    title.textContent = 'Peliaula';
    description.textContent = hosting
      ? game.players.length < 2 ? 'Jaa kutsu vähintään yhdelle kaverille.' : 'Voit aloittaa pelin, kun kaikki ovat mukana.'
      : 'Huoneen luoja aloittaa pelin.';
    const link = inviteLink();
    primary.append(link.row, button(navigator.share ? 'Jaa kutsu' : 'Kopioi kutsu', () => shareInvite(link.input),
      game.players.length < 2 ? 'button button-primary' : 'button button-secondary'));
    if (hosting && (game.players.length >= 2 || activeOptions().allowBots)) primary.append(actionButton('Aloita peli', 'start', { style: 'primary' }));
    if (hosting) {
      support.append(button('Huoneasetukset', optionsDialog));
      if (activeOptions().allowBots && game.players.length < activeOptions().maxPlayers) {
        support.append(actionButton('Lisää botti', 'addBot'));
      }
    }
    support.append(actionButton('Poistu huoneesta', 'leave'));
    if (hosting && game.players.some(player => player.id !== current.id && !player.bot)) support.append(button('Vaihda huoneen vetäjää', hostDialog));
    return;
  }

  if (game.status === 'finished') {
    title.textContent = game.winner ? `${playerFor(game.winner)?.name} voitti!` : 'Peli päättyi';
    primary.append(button('Uusi peli', () => clearSeat(), 'button button-primary'));
    return;
  }

  eyebrow.textContent = `KIERROS ${game.round}`;
  const turnPlayer = playerFor(game.turn);
  title.textContent = myTurn() ? 'Sinun vuorosi' : `Vuorossa ${turnPlayer?.name}`;
  const timer = node('span', 'deadline');
  timer.id = 'deadline';
  if (current && !current.bankrupt) support.append(button('Konkurssi', () => confirmBankruptcy(current), 'button button-danger'));
  description.after(timer);
  clock();

  if (game.phase === 'auction') {
    timer.hidden = true;
    title.textContent = 'Huutokauppa · ' + board[game.auction.tile].name;
    description.textContent = 'Jokainen tarjous palauttaa kelloon 5 sekuntia.';
  } else if (game.phase === 'roll') {
    description.textContent = turnPlayer.jail !== null ? 'Vankilassa. Heitä tuplat tai maksa 50 € päästäksesi pois.' : '';
    if (myTurn()) {
      const roll = actionButton(turnPlayer.jail !== null ? 'Yritä heittää tuplat' : game.dice ? 'Heitä uudelleen' : 'Heitä noppia', 'roll', { style: 'primary' });
      roll.insertAdjacentHTML('afterbegin', icon('dice'));
      rollAction.append(roll);
      if (turnPlayer.jail !== null) {
        primary.append(actionButton('Maksa 50 €', 'bail'));
        if (current.pardons) primary.append(actionButton('Käytä vara-avain', 'pardon'));
      }
    }
  } else if (game.phase === 'purchase') {
    const tile = board[game.purchase];
    description.textContent = `${tile.name} on myynnissä.`;
    if (myTurn()) primary.append(
      actionButton(`Osta · ${euro(tile.price)}`, 'buy', { style: 'primary', disabled: current.cash < tile.price }),
      actionButton(activeOptions().auctions ? 'Huutokauppaan' : 'Ohita', 'auction'),
    );
  } else if (game.phase === 'debt') {
    description.textContent = `${turnPlayer.name} on velkaa ${euro(game.debt.amount)} (${game.debt.reason}).`;
    if (myTurn()) {
      description.append(document.createElement('br'), document.createTextNode('Hanki rahaa myymällä rakennuksia, panttaamalla tontti tai käymällä kauppaa.'));
    }
  } else {
    if (!myTurn()) description.textContent = 'Odotetaan vuoron päättymistä.';
    if (myTurn()) primary.append(actionButton('Päätä vuoro', 'end', { style: 'primary' }));
  }
  if (game.card) {
    const card = node('div', 'card-drawn');
    card.lang = 'fi';
    card.append(node('strong', '', game.card.title), node('span', '', game.card.text));
    if (['upi.webp', 'lokki.webp'].includes(game.card.image)) {
      const meme = node('img', 'card-meme');
      meme.src = './memes/' + game.card.image;
      meme.alt = game.card.title;
      card.append(meme);
    }
    timer.after(card);
  }
  if (current && !current.bankrupt) {
    support.append(button('Kauppa', () => tradeDialog(current), 'button button-secondary', Boolean(game.offer)));
  }
}

const tokenIcons = ['anchor', 'star', 'sail', 'sun', 'gem', 'tower', 'buoy', 'flag'];
function playerToken(seat, className) {
  const piece = node('span', className);
  piece.innerHTML = icon(tokenIcons[seat]);
  piece.style.setProperty('--token', tokens[seat].color);
  piece.setAttribute('aria-hidden', 'true');
  return piece;
}

function renderPlayers() {
  const list = byId('players');
  list.replaceChildren();
  const players = game?.players ?? [];
  byId('players-panel').hidden = !game;
  byId('player-count').textContent = game?.status === 'lobby' ? `${players.length} / ${activeOptions().maxPlayers}` : players.length;
  for (const player of players) {
    const info = tokens[player.seat];
    const row = node('div', `player${game.turn === player.id ? ' is-turn' : ''}${player.bankrupt ? ' is-out' : ''}`);
    const avatar = playerToken(player.seat, 'player-icon');
    avatar.title = info.name;
    const infoBlock = node('div');
    const name = node('div', 'player-name');
    const display = node('strong', '', player.name);
    display.title = player.name;
    const dot = node('span', `presence${online.includes(player.id) ? ' online' : ''}`);
    dot.title = player.bot ? 'Botti' : online.includes(player.id) ? 'Yhdistetty' : 'Poissa';
    dot.setAttribute('aria-label', dot.title);
    name.append(display, dot);
    infoBlock.append(name);
    if (game.status === 'lobby' || player.bankrupt) {
      const details = [player.bankrupt ? 'Pudonnut' : player.bot ? 'Botti' : player.id === game.host ? 'Vetäjä' : ''];
      if (player.id === session?.playerId) details.push('Sinä');
      const role = details.filter(Boolean).join(' · ');
      if (role) infoBlock.append(node('small', '', role));
    } else {
      const deeds = holdings(player.id);
      const count = deeds.length;
      const portfolioButton = button(`${count} ${count === 1 ? 'omistus' : 'omistusta'}${player.id === session?.playerId ? ' · Sinä' : ''}`, () => portfolio(player.id), 'text-button');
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
const palette = {
  brown: '#e69965', sky: '#57caff', rose: '#ef75bf', orange: '#ff973f',
  red: '#ff6173', gold: '#ffce53', blue: '#758bff',
  transport: '#6edbdb', utility: '#bd9fff',
};
const tileColor = tile => palette[tile.group ?? tile.type];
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

let tileElements = [];

function buildTiles() {
  for (const type of deckTypes) {
    const deck = byId(`${type}-deck`);
    const space = board.find(tile => tile.type === type);
    deck.querySelector('strong').textContent = space.short;
    deck.onclick = () => viewTile(space.id);
  }
  return board.map(tile => {
    const element = button('', () => viewTile(tile.id), `tile ${tileStyle[tile.type] ?? tile.type}${tile.id % 9 === 0 ? ' corner' : ''}`);
    element.style.gridArea = tilePosition(tile.id).join(' / ');
    element.dataset.type = tile.type;
    element.lang = 'fi';
    if (tileColor(tile)) element.style.setProperty('--color', tileColor(tile));
    if (tile.group) {
      element.classList.add('hasband');
      element.append(node('span', 'band'));
    }
    element.insertAdjacentHTML('beforeend', icon(tileIcon(tile)));
    if (tile.short.split(' ').some(word => word.length >= 10)) element.classList.add('long-label');
    const label = node('span', 'tile-name', tile.short);
    if (tile.name === 'Moomin train') label.lang = 'en';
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
    return { element, pieces, marker };
  });
}

function renderBoard(previous) {
  const nextBoard = boardFor(activeOptions().map);
  if (board !== nextBoard || !tileElements.length) {
    for (const tile of tileElements) tile.element.remove();
    board = nextBoard;
    tileElements = buildTiles();
  }
  const playing = game?.status === 'playing' || game?.status === 'finished';
  board.forEach(tile => {
    const { element, pieces, marker } = tileElements[tile.id];
    const asset = game?.assets[tile.id];
    const owner = playerFor(asset?.owner);
    const visitors = playing ? game.players.filter(player => !player.bankrupt && player.position === tile.id) : [];
    const detail = owner ? `, omistaja ${owner.name}${asset.mortgaged ? ', pantattu' : ''}` : '';
    const occupants = visitors.length ? `, pelaajat ${visitors.map(player => player.name).join(', ')}` : '';
    const price = element.querySelector('.price')?.textContent;
    element.setAttribute('aria-label', `${tile.name}${price ? `, ${price}` : ''}${detail}${occupants}`);
    element.title = tile.name + detail;
    element.classList.toggle('active-tile', visitors.some(player => player.id === game?.turn));
    element.classList.toggle('occupied', visitors.length > 0);
    pieces.classList.toggle('crowded', visitors.length > 4);
    element.classList.toggle('owner', Boolean(owner));
    marker.hidden = !owner;
    if (owner) {
      marker.style.setProperty('--token', tokens[owner.seat].color);
      marker.textContent = asset.mortgaged ? 'M' : asset.level === 5 ? 'H' : asset.level || '•';
    }
    pieces.replaceChildren(...visitors.map(player => {
      const piece = playerToken(player.seat, 'token');
      piece.title = player.name;
      return piece;
    }));
  });
  const dice = byId('dice');
  const values = game?.dice;
  // A buy, trade or chat update must not replay the same throw. Doubles can
  // result in the very same faces and another roll phase.
  const rolled = previous && values && (
    !previous.dice || previous.doubles !== game.doubles ||
    previous.dice.some((face, i) => face !== values[i]) ||
    (previous.phase === 'roll' && game.phase !== 'roll')
  );
  if (rolled) {
    dice.classList.add('rolling');
    for (const animation of dice.getAnimations({ subtree: true })) animation.currentTime = 0;
  }
  for (const type of deckTypes) byId(`${type}-deck`).classList.toggle('drawn', game?.card?.deck === type);
  dice.setAttribute('aria-label', values ? `Nopat ${values[0]} ja ${values[1]}` : 'Noppia ei ole vielä heitetty');
  dice.disabled = !(myTurn() && game.phase === 'roll');
  if (!dice.disabled) dice.setAttribute('aria-label', 'Heitä noppia. ' + dice.getAttribute('aria-label'));
  for (const [index, die] of [...dice.children].entries()) {
    const pips = dicePips[values?.[index] ?? (playing ? 1 : [3, 5][index])];
    die.replaceChildren(...pips.map(position => {
      const pip = node('span', 'on');
      pip.style.gridArea = `${Math.floor(position / 3) + 1} / ${position % 3 + 1}`;
      return pip;
    }));
  }
  const status = byId('board-status');
  const statusText = game?.status === 'playing' && !(myTurn() && game.phase === 'roll')
    ? game.phase === 'auction' ? 'Huutokauppa' : playerFor(game.turn)?.name ?? ''
    : '';
  if (status.textContent !== statusText) status.textContent = statusText;
  status.hidden = !statusText;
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
    if (chat) row.append(node('strong', '', entry.name));
    row.append(document.createTextNode(chat ? entry.message : entry.text));
    element.append(row);
  }
  if (nearBottom || pane.hidden) pane.scrollTop = pane.scrollHeight;
}

function renderTabs() {
  for (const name of ['activity', 'chat']) {
    const selected = name === activeTab;
    const tab = byId(`${name}-tab`);
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    byId(`${name}-pane`).hidden = !selected;
  }
  const roomFeed = byId('room-feed');
  roomFeed.hidden = !game;
  roomFeed.classList.toggle('chat-open', activeTab === 'chat');
  if (activeTab === 'chat' && roomFeed.open && game) seenChat = game.chatId;
  const unread = Math.min(80, (game?.chatId ?? 0) - seenChat);
  for (const id of ['unread', 'feed-unread']) {
    const badge = byId(id);
    badge.hidden = unread <= 0;
    badge.textContent = unread;
  }
  byId('chat-form').hidden = activeTab !== 'chat' || !game;
}

byId('room-feed').addEventListener('toggle', () => {
  renderTabs();
  if (byId('room-feed').open) {
    const pane = byId(`${activeTab}-pane`);
    pane.scrollTop = pane.scrollHeight;
  }
});

for (const name of ['activity', 'chat']) {
  const tab = byId(`${name}-tab`);
  tab.addEventListener('click', () => {
    activeTab = name;
    renderTabs();
    const pane = byId(`${name}-pane`);
    pane.scrollTop = pane.scrollHeight;
  });
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const other = event.key === 'Home' ? 'activity' : event.key === 'End' ? 'chat' : name === 'chat' ? 'activity' : 'chat';
    byId(`${other}-tab`).click();
    byId(`${other}-tab`).focus();
  });
}

byId('chat-form').addEventListener('submit', async event => {
  event.preventDefault();
  const input = byId('chat-message');
  const send = event.currentTarget.querySelector('button');
  const value = input.value;
  send.disabled = true;
  try {
    const result = await request(`/api/rooms/${code}/chat`, { data: { message: value } });
    if (input.value === value) input.value = '';
    applyState(result.state);
  } catch (error) { notice(error.message); }
  finally { send.disabled = false; }
});

function renderEverything() {
  renderBoard();
  renderStage();
  renderPlayers();
  renderOwnDeeds();
  renderOffer();
  renderConnection();
  renderTabs();
  renderFeed(byId('activity'), game?.log ?? [], false);
  renderFeed(byId('chat'), game?.chat ?? [], true);
}

async function openRooms() {
  const content = openDialog('Avoimet huoneet');
  const list = node('div', 'open-rooms');
  list.textContent = 'Haetaan huoneita…';
  content.append(list);
  try {
    const { rooms } = await request('/api/rooms');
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
  ['privateRoom', 'Yksityinen huone', 'Liittyminen vaatii kutsulinkin. Pois päältä huone näkyy avoimissa huoneissa.'],
  ['allowBots', 'Salli botit · Beta', 'Lisää botteja aulassa. Yksinkin voi aloittaa, jolloin mukaan tulee botti.'],
  ['doubleRent', 'Tuplavuokra koko väriryhmästä', 'Koko ryhmä tuplaa rakentamattoman kohteen vuokran.'],
  ['vacationCash', 'Muumimailma Stashin rahapotti', 'Verot, sakot ja muut maksut pankille menevät pottiin, jonka ruudulle saapuva pelaaja saa.'],
  ['auctions', 'Huutokauppa', 'Ostamatta jätetty kohde huutokaupataan.'],
  ['noJailRent', 'Vuokrat tauolla vankilassa', 'Vankilassa oleva omistaja ei saa vuokraa.'],
  ['mortgage', 'Panttaus', 'Panttaamalla kohteen saa puolet hinnasta. Pantattu kohde ei kerää vuokraa.'],
  ['evenBuild', 'Tasainen rakentaminen', 'Rakennukset ostetaan ja myydään tasaisesti väriryhmässä.'],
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

function confirmBankruptcy(player) {
  const content = openDialog('Hakeudutko konkurssiin?');
  const creditor = game.turn === player.id && playerFor(game.debt?.creditor);
  content.append(node('p', '', player.name + ' putoaa pelistä pysyvästi. ' +
    (creditor ? 'Käteinen ja tontit siirtyvät pelaajalle ' + creditor.name + '.' : 'Tontit palautuvat pankille.')));
  const actions = node('div', 'dialog-actions');
  actions.append(button('Jatka peliä', () => dialog.close()), button('Hakeudu konkurssiin', () =>
    act('bankrupt', {}, () => dialog.close()).catch(() => {}), 'button button-danger'));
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
    const status = asset?.mortgaged ? 'Pantattu' : asset?.level === 5 ? 'Hotelli' : asset?.level ? `${asset.level} ${asset.level === 1 ? 'talo' : 'taloa'}` : tile.price ? euro(tile.price) : '';
    const title = node('span', 'deed-label', tile.name);
    if (tileColor(tile)) title.style.setProperty('--deed-color', tileColor(tile));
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
  rest: 'Hengähdä Muumimailma Stashissa. Tästä ruudusta ei peritä maksua.',
  goToJail: 'Siirry suoraan vankilaan. Et saa matkalla 200 €:n lähtörahaa.',
  post: 'Nosta Posti-kortti. Naantalista voi saapua maksu, hyvitys, kutsu tai vara-avain vankilaan.',
  event: 'Nosta Yllätys-kortti. Naantalin tapahtumista voi seurata palkinto, maksu tai siirto toiselle ruudulle.',
};

function viewTile(id) {
  const tile = board[id];
  const content = openDialog(tile.name);
  const band = node('div', 'deed-band');
  if (tileColor(tile)) band.style.setProperty('--group', tileColor(tile));
  content.append(band);
  if (!tile.price) {
    const details = node('p', '', specialDetails[tile.type] ?? `Maksa pankille ${euro(tile.amount)}, kun saavut tähän ruutuun.`);
    details.lang = 'fi';
    content.append(details);
    if (tile.type === 'rest' && activeOptions().vacationCash) {
      details.textContent = `Potissa on ${euro(game?.vacationPot ?? 0)}. Saat potin, kun saavut tähän ruutuun.`;
    }
    return;
  }
  const asset = game?.assets[id];
  const owner = playerFor(asset?.owner);
  const type = tile.group ? groups[tile.group].name : tile.type === 'utility' ? 'Yhtiö' : 'Liikenne';
  content.append(node('p', '', `${type} · ${owner ? `Omistaja ${owner.name}` : 'Vapaa'}${asset?.mortgaged ? ' · Pantattu' : ''}`));
  const loan = Math.floor(tile.price / 2);
  const release = Math.ceil(loan * 11 / 10);
  const rows = [['Ostohinta', euro(tile.price)], ['Panttiarvo', euro(loan)], ['Lunastushinta', euro(release)]];
  if (tile.rents) {
    const labels = ['Perusvuokra', '1 talo', '2 taloa', '3 taloa', '4 taloa', 'Hotelli'];
    rows.push(...tile.rents.map((rent, index) => [labels[index], euro(rent)]));
    rows.push(['Rakennushinta', euro(groups[tile.group].build)]);
  } else if (tile.type === 'transport') {
    rows.push(['1 / 2 / 3 / 4 omistusta', '€25 / €50 / €100 / €200']);
  } else {
    rows.push(['Yksi yhtiö', '4 × silmäluku'], ['Molemmat yhtiöt', '10 × silmäluku']);
  }
  content.append(rateTable(rows));
  if (tile.rents && activeOptions().doubleRent) content.append(node('p', '', 'Koko väriryhmän omistaminen tuplaa rakentamattoman tontin vuokran.'));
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
    }, () => dialog.close());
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
      labelEl.append(check, document.createTextNode(tile.name + (asset.mortgaged ? ' (pantattu)' : '')));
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
  panel.hidden = !offer;
  panel.replaceChildren();
  if (!offer) return;
  const from = playerFor(offer.from);
  const to = playerFor(offer.to);
  const describe = ({ cash, deeds }) => [cash ? euro(cash) : '', ...deeds.map(id => board[id].name + (game.assets[id]?.mortgaged ? ' (pantattu)' : ''))].filter(Boolean).join(', ') || 'Ei rahaa tai omistuksia';
  panel.append(node('h2', '', offer.to === session?.playerId ? 'Saapunut tarjous' : 'Kauppatarjous'),
    node('p', '', `${from.name} tarjoaa ${describe(offer.give)}.`),
    node('p', '', `${to.name} tarjoaa ${describe(offer.take)}.`));
  const details = { offerId: offer.id };
  if (offer.to === session?.playerId) {
    panel.append(actionButton('Hyväksy', 'acceptTrade', { details, style: 'primary' }), actionButton('Hylkää', 'declineTrade', { details }));
  }
  if (offer.from === session?.playerId) panel.append(actionButton('Peru tarjous', 'cancelTrade', { details }));
}

byId('directory-button').addEventListener('click', () => {
  const content = openDialog('Laudan ruudut');
  content.append(node('p', '', 'Ruudut ovat järjestyksessä vasemman yläkulman LÄHTÖ-ruudusta myötäpäivään.'), deedList(board));
});
byId('rules-button').addEventListener('click', () => {
  const content = openDialog('Pelisäännöt');
  const rules = node('div', 'rules-grid');
  const sections = [
    ['Aloita peli', 'Luo huone, valitse asetukset, jaa kutsulinkki ja aloita peli, kun mukana on vähintään kaksi pelaajaa.'],
    ['Heitä ja osta', 'Kierrä lautaa myötäpäivään. LÄHTÖ-ruudun ohittamisesta saat 200 €. Voit ostaa vapaan kohteen tai lähettää sen huutokauppaan. Tuplat antavat uuden heiton. Kolmet tuplat peräkkäin vievät vankilaan.'],
    ['Kerää vuokraa ja rakenna', 'Muiden pelaajien tontilla maksat vuokraa. Koko ryhmän tuplavuokra ja tasainen rakentaminen riippuvat huoneen asetuksista. Neljän talon jälkeen voit rakentaa hotellin.'],
    ['Käy kauppaa ja hanki rahaa', 'Tarjoa rahaa tai tontteja omalla vuorollasi. Rakennukset voi myydä puoleen hintaan. Panttaamalla saat puolet hinnasta, kun panttaus on sallittu huoneessa.'],
    ['Voita peli', 'Velka maksetaan automaattisesti, kun rahaa on tarpeeksi. Maksamaton velka voi johtaa konkurssiin. Vuoron eri toiminnoille on 150 sekuntia ja huutokauppavuorolle 30 sekuntia. Viimeinen jäljelle jäänyt voittaa.'],
  ];
  for (const [heading, text] of sections) rules.append(node('h3', '', heading), node('p', '', text));
  content.append(rules);
});

async function checkBackend() {
  backend = 'checking';
  renderStage();
  try {
    const response = await fetch(apiBase + '/healthz', { cache: 'no-store', signal: AbortSignal.timeout(18_000) });
    const data = await response.json();
    backend = response.ok && data.game === 'harbor-and-deed' ? 'ready' : 'offline';
  } catch {
    backend = 'offline';
  }
  renderStage();
  if (backend === 'ready' && session) void connect();
}

if (code) session = load(seatKey(code)) ?? null;
renderEverything();
if (pages) void checkBackend();
else if (session) void connect();
