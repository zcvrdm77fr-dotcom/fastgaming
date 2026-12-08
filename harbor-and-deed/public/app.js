import { board, groups, groupTiles, settings, tokens } from './board.js';

const byId = id => document.getElementById(id);
const table = byId('board');
const dialog = byId('dialog');
const stage = byId('stage');
const codePattern = /^[A-F0-9]{12}$/;
const staticPreview = location.hostname.endsWith('.github.io');
const diceGlyphs = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const euro = n => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
const seatKey = code => `harbor-seat-${code}`;
const draftKey = code => `harbor-draft-${code || 'new'}`;
const cache = new Map();
let code = new URL(location.href).searchParams.get('room')?.toUpperCase() ?? '';
if (staticPreview || !codePattern.test(code)) code = '';
let session = null;
let game = null;
let online = [];
let streamController;
let streamStatus = 'offline';
let activeTab = 'activity';
let seenChat = 0;
let actionPending = false;
let toastTimer;
let clockOffset = 0;

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)) ?? cache.get(key); }
  catch { return cache.get(key); }
}

function save(key, value) {
  if (value === undefined) cache.delete(key);
  else cache.set(key, value);
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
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

async function request(path, { data, token = session?.token } = {}) {
  const headers = {};
  if (data) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(path, {
    method: data ? 'POST' : 'GET', headers, body: data ? JSON.stringify(data) : undefined,
    cache: 'no-store', signal: AbortSignal.timeout(12_000),
  });
  const result = await response.json();
  const date = Date.parse(response.headers.get('date'));
  if (Number.isFinite(date)) clockOffset = date - Date.now();
  if (!response.ok) {
    if (result.state) applyState(result.state);
    throw new Error(result.error || 'The server rejected the request.');
  }
  return result;
}

async function act(type, details = {}, onSuccess) {
  if (!game || actionPending) return;
  actionPending = true;
  try {
    const result = await request(`/api/rooms/${code}/action`, { data: { ...details, type, revision: game.revision } });
    applyState(result.state);
    if (type === 'leave') return clearSeat('You left the room.');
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

function makeSecret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), number => number.toString(16).padStart(2, '0')).join('');
}

function updateUrl() {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(null, '', url.pathname + url.search);
}

function clearSeat(message, keepCode = false) {
  streamController?.abort();
  if (code) {
    save(seatKey(code), undefined);
    save(draftKey(code), undefined);
  }
  if (!keepCode) code = '';
  session = null;
  game = null;
  online = [];
  seenChat = 0;
  updateUrl();
  renderEverything();
  if (message) notice(message);
}

function chooseRoom(mode) {
  const joining = mode === 'join';
  const content = openDialog(joining ? 'Join a private room' : 'Create a private room');
  content.append(node('p', '', joining
    ? 'Enter the room code or paste the invitation link.'
    : 'Choose a name. You can invite up to five friends once the room opens.'));
  const controls = formWithSubmit(joining ? 'Join room' : 'Create room', async () => {
    let target = '';
    if (joining) {
      const value = codeField.input.value.trim();
      try { target = new URL(value).searchParams.get('room')?.toUpperCase() ?? ''; }
      catch { target = value.toUpperCase(); }
      if (!codePattern.test(target)) throw new Error('Enter a valid 12-character room code or invite link.');
    }
    const key = draftKey(target);
    const token = load(key) ?? makeSecret();
    save(key, token);
    const path = joining ? `/api/rooms/${target}/join` : '/api/rooms';
    const result = await request(path, { data: { name: nameField.input.value, token }, token });
    code = result.state.code;
    session = { token, playerId: result.playerId };
    save(seatKey(code), session);
    save(key, undefined);
    save('harbor-name', nameField.input.value.trim());
    updateUrl();
    game = null;
    applyState(result.state);
    dialog.close();
    void connect();
  });
  const nameField = field('Display name', 'display-name');
  nameField.input.required = true;
  nameField.input.maxLength = 24;
  nameField.input.autocomplete = 'nickname';
  nameField.input.value = load('harbor-name') ?? '';
  const codeField = field('Room code or invite link', 'room-code');
  if (joining) {
    codeField.input.value = code;
    codeField.input.required = true;
    codeField.input.maxLength = 300;
    codeField.input.spellcheck = false;
    codeField.input.autocapitalize = 'characters';
    controls.form.prepend(codeField.row, nameField.row);
  } else controls.form.prepend(nameField.row);
  content.append(controls.form);
  (joining && !code ? codeField.input : nameField.input).focus();
}

async function copyInvite() {
  if (!code) return;
  const invite = new URL(location.pathname, location.origin);
  invite.searchParams.set('room', code);
  try {
    await navigator.clipboard.writeText(invite.href);
    notice('Invite link copied.');
  } catch {
    const content = openDialog('Invite friends');
    const link = field('Invitation link', 'invite-link');
    link.input.value = invite.href;
    link.input.readOnly = true;
    content.append(link.row);
    link.input.select();
  }
}

byId('invite-button').addEventListener('click', copyInvite);
window.addEventListener('popstate', () => location.reload());

async function connect() {
  streamController?.abort();
  const controller = new AbortController();
  streamController = controller;
  let delay = 700;
  streamStatus = 'offline';
  renderConnection();
  while (!controller.signal.aborted && session) {
    const attempt = new AbortController();
    let heartbeat = setTimeout(() => attempt.abort(), 40_000);
    try {
      const result = await fetch(`/api/rooms/${code}/stream`, {
        headers: { Authorization: `Bearer ${session.token}`, Accept: 'text/event-stream' },
        signal: AbortSignal.any([controller.signal, attempt.signal]), cache: 'no-store',
      });
      if ([401, 404].includes(result.status)) {
        const problem = await result.json();
        clearSeat(problem.error, result.status !== 404);
        return;
      }
      if (!result.ok) throw new Error('Room stream unavailable.');
      const date = Date.parse(result.headers.get('date'));
      if (Number.isFinite(date)) clockOffset = date - Date.now();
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
            clearSeat('Your seat was removed.');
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
  game = state;
  if (!previous) seenChat = game.chatId;
  if (!previous || previous.revision !== game.revision) {
    renderStage();
    renderPlayers();
    renderBoard();
    renderOffer();
    renderFeed(byId('activity'), game.log, false);
  }
  if (!previous || previous.chatId !== game.chatId) renderFeed(byId('chat'), game.chat, true);
  renderConnection();
  renderTabs();
}

function clock() {
  const timer = byId('deadline');
  if (!timer || !game?.deadline) return;
  const seconds = Math.max(0, Math.ceil((game.deadline - Date.now() - clockOffset) / 1000));
  timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} remaining`;
}
setInterval(clock, 250);

function renderConnection() {
  const indicator = byId('connection');
  const status = !session ? 'Board preview' : streamStatus === 'live' ? 'Connected' : 'Connecting…';
  indicator.lastChild.textContent = ` ${status}`;
  indicator.dataset.mode = session ? streamStatus : 'preview';
  byId('invite-button').hidden = !game || game.status !== 'lobby';
}

function renderStage() {
  stage.classList.toggle('welcome', !game || game.status === 'lobby');
  const eyebrow = node('p', 'eyebrow');
  const title = node('h2');
  const description = node('p');
  const primary = node('div', 'primary-actions');
  const support = node('div', 'support-actions');
  stage.replaceChildren(eyebrow, title, description, primary, support);

  if (staticPreview) {
    eyebrow.textContent = 'BOARD PREVIEW';
    title.textContent = 'Explore the board';
    description.textContent = 'Select a space to see its deed. To play with friends, run the game server from the repository.';
    const setup = node('a', 'button button-primary', 'Source and setup');
    setup.href = 'https://github.com/zcvrdm77fr-dotcom/fastgaming/tree/main/harbor-and-deed#run-locally';
    primary.append(setup);
    return;
  }

  if (!game) {
    eyebrow.textContent = code ? 'INVITATION' : 'PRIVATE MULTIPLAYER';
    title.textContent = code ? 'Join the table' : 'Gather your crew';
    description.textContent = code ? 'Take a seat in the room you were invited to.' : 'Make a private room and share the invite with your friends.';
    if (!code) primary.append(button('＋ Create a room', () => chooseRoom('create'), 'button button-primary'));
    primary.append(button(code ? 'Join invited room' : 'Join with a code', () => chooseRoom('join'), `button button-${code ? 'primary' : 'secondary'}`));
    if (code) support.append(button('Back to preview', () => clearSeat(), 'text-button'));
    return;
  }

  const current = me();
  if (game.status === 'lobby') {
    eyebrow.textContent = game.host === current?.id ? 'YOU ARE HOSTING' : 'PRIVATE ROOM';
    title.textContent = 'Room lobby';
    description.textContent = game.players.length < 2 ? 'Invite at least one friend to start.' : game.host === current?.id ? 'Start whenever your crew is ready.' : 'Waiting for the host to start.';
    const roomCode = node('code', 'room-code', game.code);
    description.after(roomCode);
    if (game.host === current?.id) primary.append(actionButton('Start game', 'start', { style: 'primary', disabled: game.players.length < 2 }));
    primary.append(button('Copy invitation link', copyInvite, 'button button-secondary'));
    support.append(actionButton('Leave room', 'leave'));
    if (game.host === current?.id && game.players.length > 1) support.append(button('Pass host', hostDialog));
    return;
  }

  if (game.status === 'finished') {
    eyebrow.textContent = 'GAME OVER';
    title.textContent = game.winner ? `${playerFor(game.winner)?.name} wins!` : 'Game finished';
    description.textContent = 'That concludes this game of Harbor & Deed.';
    primary.append(button('Create another room', () => { clearSeat(); chooseRoom('create'); }, 'button button-primary'));
    return;
  }

  eyebrow.textContent = `ROUND ${game.round}`;
  const turnPlayer = playerFor(game.turn);
  title.textContent = myTurn() ? 'Your turn' : `${turnPlayer?.name}’s turn`;
  const timer = node('span', 'deadline');
  timer.id = 'deadline';
  description.after(timer);
  clock();

  if (game.phase === 'auction') {
    const auction = game.auction;
    title.textContent = 'Deed auction';
    const next = playerFor(auction.bidder);
    description.textContent = `${board[auction.tile].name} · ${auction.bid ? `${euro(auction.bid)} high bid` : 'Opening bid €10'}`;
    description.append(document.createElement('br'), document.createTextNode(next?.id === current?.id ? 'You are up to bid.' : `Waiting for ${next?.name}.`));
    if (auction.bidder === current?.id) {
      const bid = field('Your bid', 'bid-amount', 'number');
      bid.input.min = auction.bid + 10;
      bid.input.max = current.cash;
      bid.input.step = '1';
      bid.input.required = true;
      bid.input.value = auction.bid + 10;
      const controls = formWithSubmit('Place bid', () => act('bid', { amount: bid.input.valueAsNumber }));
      controls.form.prepend(bid.row);
      controls.submit.disabled = current.cash < auction.bid + 10;
      primary.append(controls.form, actionButton('Pass', 'passBid'));
    }
  } else if (game.phase === 'roll') {
    description.textContent = turnPlayer.jail !== null ? 'In Vanhakaupunki Lockup. Roll doubles or pay bail to leave.' : 'Roll both dice and move clockwise.';
    if (myTurn()) {
      primary.append(actionButton(turnPlayer.jail !== null ? 'Roll for doubles' : game.dice ? 'Roll again' : 'Roll dice', 'roll', { style: 'primary' }));
      if (turnPlayer.jail !== null) {
        primary.append(actionButton('Pay €50 bail', 'bail'));
        if (current.pardons) primary.append(actionButton('Use Spare Key', 'pardon'));
      }
    }
  } else if (game.phase === 'purchase') {
    const tile = board[game.purchase];
    description.textContent = `${tile.name} is available for ${euro(tile.price)}.`;
    if (myTurn()) primary.append(
      actionButton(`Buy · ${euro(tile.price)}`, 'buy', { style: 'primary', disabled: current.cash < tile.price }),
      actionButton('Put up for auction', 'auction'),
    );
  } else if (game.phase === 'debt') {
    description.textContent = `${turnPlayer.name} owes ${euro(game.debt.amount)} for ${game.debt.reason}.`;
    if (myTurn()) {
      description.append(document.createElement('br'), document.createTextNode('Sell improvements, mortgage a deed or trade to raise cash.'));
      primary.append(button('Declare bankruptcy', confirmBankruptcy, 'button button-danger'));
    }
  } else {
    description.textContent = myTurn() ? 'Manage your deeds or end the turn.' : 'Waiting for the turn to end.';
    if (myTurn()) primary.append(actionButton('End turn', 'end', { style: 'primary' }));
  }
  if (game.card) {
    const card = node('div', 'card-drawn');
    card.append(node('strong', '', game.card.title), node('span', '', game.card.text));
    timer.after(card);
  }
  if (canManage()) {
    support.append(button('Build / Manage', () => portfolio(current.id)));
    support.append(button('Trade', tradeDialog, 'button button-secondary', Boolean(game.offer)));
  }
}

function renderPlayers() {
  const list = byId('players');
  list.replaceChildren();
  const players = game?.players ?? [];
  byId('player-count').textContent = `${players.length} / ${settings.maxPlayers}`;
  for (const player of players) {
    const info = tokens[player.seat];
    const row = node('div', `player${game.turn === player.id ? ' is-turn' : ''}${player.bankrupt ? ' is-out' : ''}`);
    const icon = node('span', 'player-icon', info.icon);
    icon.style.setProperty('--token', info.color);
    icon.setAttribute('aria-hidden', 'true');
    const infoBlock = node('div');
    const name = node('div', 'player-name');
    const display = node('strong', '', player.name);
    display.title = player.name;
    const dot = node('span', `presence${online.includes(player.id) ? ' online' : ''}`);
    dot.title = online.includes(player.id) ? 'Connected' : 'Offline';
    dot.setAttribute('aria-label', dot.title);
    name.append(display, dot);
    infoBlock.append(name);
    if (game.status === 'lobby' || player.bankrupt) {
      const details = [player.bankrupt ? 'Eliminated' : player.id === game.host ? 'Host' : info.name];
      if (player.id === session?.playerId) details.push('You');
      infoBlock.append(node('small', '', details.join(' · ')));
    } else {
      const count = holdings(player.id).length;
      const portfolioButton = button(`${count} ${count === 1 ? 'deed' : 'deeds'}${player.id === session?.playerId ? ' · You' : ''}`, () => portfolio(player.id), 'text-button');
      portfolioButton.setAttribute('aria-label', `View ${player.name}’s deeds`);
      infoBlock.append(portfolioButton);
    }
    row.append(icon, infoBlock, node('span', 'player-cash', game.status === 'lobby' || player.bankrupt ? '' : euro(player.cash)));
    list.append(row);
  }
  if (!game || game.status === 'lobby') {
    for (let index = players.length; index < settings.maxPlayers; index++) {
      const row = node('div', 'player empty');
      const detail = node('div');
      detail.append(node('strong', '', 'Open seat'));
      row.append(node('span', 'player-icon', '＋'), detail);
      list.append(row);
    }
  }
}

function tilePlacement(i) {
  if (i <= 9) return `10 / ${10 - i}`;
  if (i <= 18) return `${19 - i} / 1`;
  if (i <= 27) return `1 / ${i - 17}`;
  return `${i - 26} / 10`;
}

const tileElements = board.map(tile => {
  const element = button('', () => viewTile(tile.id), `tile${tile.id % 9 === 0 ? ' corner' : ''}`);
  element.style.gridArea = tilePlacement(tile.id);
  element.dataset.type = tile.type;
  element.lang = 'fi';
  if (tile.group) {
    element.style.setProperty('--group', groups[tile.group].color);
    element.append(node('span', 'ribbon'));
  }
  if (tile.symbol) {
    const symbol = node('span', 'tile-symbol', tile.symbol);
    symbol.setAttribute('aria-hidden', 'true');
    element.append(symbol);
  }
  const label = node('span', 'tile-name', tile.short);
  label.lang = ['property', 'transport', 'utility'].includes(tile.type) ? 'fi' : 'en';
  element.append(label);
  if (tile.price || tile.amount || tile.type === 'start') {
    element.append(node('span', 'tile-price', euro(tile.price ?? tile.amount ?? settings.salary)));
  }
  const marker = node('span', 'ownership');
  marker.hidden = true;
  const pieces = node('span', 'tile-tokens');
  pieces.setAttribute('aria-hidden', 'true');
  element.append(marker, pieces);
  table.append(element);
  return { element, pieces, marker };
});

function renderBoard() {
  const playing = game?.status === 'playing' || game?.status === 'finished';
  board.forEach(tile => {
    const { element, pieces, marker } = tileElements[tile.id];
    const asset = game?.assets[tile.id];
    const owner = playerFor(asset?.owner);
    const visitors = playing ? game.players.filter(player => !player.bankrupt && player.position === tile.id) : [];
    const detail = owner ? `, owned by ${owner.name}${asset.mortgaged ? ', mortgaged' : ''}` : '';
    const occupants = visitors.length ? `, players here: ${visitors.map(player => player.name).join(', ')}` : '';
    element.setAttribute('aria-label', `${tile.name}${tile.price ? `, ${euro(tile.price)}` : ''}${detail}${occupants}`);
    element.title = tile.name + detail;
    element.classList.toggle('active-tile', visitors.some(player => player.id === game?.turn));
    element.classList.toggle('occupied', visitors.length > 0);
    element.classList.toggle('owner', Boolean(owner));
    marker.hidden = !owner;
    if (owner) {
      marker.style.setProperty('--token', tokens[owner.seat].color);
      marker.textContent = asset.mortgaged ? 'M' : asset.level === 5 ? 'H' : asset.level || '•';
    }
    pieces.replaceChildren(...visitors.map(player => {
      const token = tokens[player.seat];
      const piece = node('span', 'token', token.icon);
      piece.title = player.name;
      piece.style.setProperty('--token', token.color);
      return piece;
    }));
  });
  const dice = byId('dice');
  const values = game?.dice;
  dice.setAttribute('aria-label', values ? `Dice: ${values[0]} and ${values[1]}` : 'Dice have not been rolled');
  for (const [index, die] of [...dice.children].entries()) die.textContent = values ? diceGlyphs[values[index]] : '–';
}

function renderFeed(element, entries, chat) {
  const pane = element.parentElement;
  const nearBottom = pane.scrollHeight - pane.clientHeight - pane.scrollTop < 50;
  if (!entries.length) {
    const empty = node('div', 'empty-feed');
    const previewMessage = staticPreview ? 'Available during a game.' : 'Create or join a room to get started.';
    empty.append(node('span', 'empty-icon', chat ? '✉' : '☷'), node('strong', '', chat ? 'No messages yet' : 'The harbor is quiet'),
      node('span', '', game ? chat ? 'Say hello to your crew.' : 'Moves and deals will appear here.' : previewMessage));
    element.replaceChildren(empty);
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
  if (activeTab === 'chat' && game) seenChat = game.chatId;
  const unread = Math.min(80, (game?.chatId ?? 0) - seenChat);
  byId('unread').hidden = unread <= 0;
  byId('unread').textContent = unread;
  byId('chat-form').hidden = activeTab !== 'chat' || !game;
}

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
  renderStage();
  renderPlayers();
  renderBoard();
  renderOffer();
  renderConnection();
  renderTabs();
  renderFeed(byId('activity'), game?.log ?? [], false);
  renderFeed(byId('chat'), game?.chat ?? [], true);
}

function hostDialog() {
  const content = openDialog('Pass the host role');
  content.append(node('p', '', 'Choose who can start this game and manage the lobby.'));
  const actions = node('div', 'dialog-actions');
  for (const player of game.players.filter(player => player.id !== session.playerId)) {
    actions.append(actionButton(player.name, 'host', { details: { target: player.id }, after: () => dialog.close() }));
  }
  content.append(actions);
}

function confirmBankruptcy() {
  const content = openDialog('Declare bankruptcy?');
  content.append(node('p', '', 'This ends your game. Your remaining cash and deeds go to the player you owe, or your deeds return to the bank.'));
  const actions = node('div', 'dialog-actions');
  actions.append(button('Keep playing', () => dialog.close()), actionButton('Declare bankruptcy', 'bankrupt', { style: 'danger', after: () => dialog.close() }));
  content.append(actions);
}

function portfolio(id) {
  const player = playerFor(id);
  if (!player) return;
  const content = openDialog(`${player.name}’s deeds`);
  const deeds = holdings(id);
  content.append(node('p', '', `${euro(player.cash)} cash · ${deeds.length} ${deeds.length === 1 ? 'deed' : 'deeds'}`));
  if (id === session.playerId && !deeds.length) content.append(node('p', '', 'Buy a space you land on or win an auction to acquire a deed.'));
  if (deeds.length) content.append(deedList(deeds));
}

function deedList(tiles) {
  const list = node('ol', 'directory');
  for (const tile of tiles) {
    const asset = game?.assets[tile.id];
    const row = node('li');
    const handle = button('', () => viewTile(tile.id));
    const status = asset?.mortgaged ? 'Mortgaged' : asset?.level === 5 ? 'Hotel' : asset?.level ? `${asset.level} ${asset.level === 1 ? 'house' : 'houses'}` : tile.price ? euro(tile.price) : '';
    handle.append(node('span', '', tile.name), node('span', '', status));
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
  start: 'Collect €200 every time you pass or land on START while moving forward.',
  jail: 'Visitors may leave normally. If sent here, pay €50, play a Spare Key, or roll doubles to leave. After a third failed attempt, pay and move using that roll.',
  rest: 'Take a breather at the waterfront market. There is no payment or reward.',
  goToJail: 'Move directly to Vanhakaupunki Lockup. You do not collect €200 on the way.',
  post: 'Draw a Harbor Post card. The local mail can bring refunds, bills, trips and a Spare Key.',
  event: 'Draw an Island Events card. Local events may pay cash, charge a fee or send you across the board.',
};

function viewTile(id) {
  const tile = board[id];
  const content = openDialog(tile.name);
  const band = node('div', 'deed-band');
  if (tile.group) band.style.setProperty('--group', groups[tile.group].color);
  content.append(band);
  if (!tile.price) {
    content.append(node('p', '', specialDetails[tile.type] ?? `Pay ${euro(tile.amount)} to the bank when you land here.`));
    return;
  }
  const asset = game?.assets[id];
  const owner = playerFor(asset?.owner);
  const type = tile.group ? groups[tile.group].name : tile.type === 'utility' ? 'Utility' : 'Transport';
  content.append(node('p', '', `${type} · ${owner ? `Owned by ${owner.name}` : 'Unowned'}${asset?.mortgaged ? ' · Mortgaged' : ''}`));
  const loan = Math.floor(tile.price / 2);
  const release = Math.ceil(loan * 11 / 10);
  const rows = [['Purchase price', euro(tile.price)], ['Mortgage value', euro(loan)], ['Release cost', euro(release)]];
  if (tile.rents) {
    const labels = ['Base rent', '1 house', '2 houses', '3 houses', '4 houses', 'Hotel'];
    rows.push(...tile.rents.map((rent, index) => [labels[index], euro(rent)]));
    rows.push(['Build cost per level', euro(groups[tile.group].build)]);
  } else if (tile.type === 'transport') {
    rows.push(['1 / 2 / 3 / 4 owned', '€25 / €50 / €100 / €200']);
  } else {
    rows.push(['One utility owned', '4 × dice total'], ['Both utilities owned', '10 × dice total']);
  }
  content.append(rateTable(rows));
  if (tile.rents) content.append(node('p', '', 'Undeveloped rent doubles when one player owns the complete color group.'));
  if (!asset || asset.owner !== session?.playerId || !canManage()) return;
  const group = tile.group ? groupTiles[tile.group] : [];
  const levels = group.map(other => game.assets[other.id]?.level ?? 0);
  const hasSet = group.length && group.every(other => game.assets[other.id]?.owner === asset.owner && !game.assets[other.id]?.mortgaged);
  const actions = node('div', 'dialog-actions');
  const options = { details: { tileId: id }, after: () => viewTile(id) };
  if (hasSet && asset.level < 5 && asset.level === Math.min(...levels) && game.phase !== 'debt') {
    const title = asset.level === 4 ? 'Build hotel' : 'Build house';
    actions.append(actionButton(`${title} · ${euro(groups[tile.group].build)}`, 'build', { ...options, style: 'primary', disabled: me().cash < groups[tile.group].build }));
  }
  if (asset.level > 0 && asset.level === Math.max(...levels)) actions.append(actionButton('Sell improvement', 'sellBuilding', options));
  if (!asset.mortgaged && levels.every(level => !level)) actions.append(actionButton(`Mortgage · ${euro(loan)}`, 'mortgage', options));
  if (asset.mortgaged && game.phase !== 'debt') actions.append(actionButton(`Release mortgage · ${euro(release)}`, 'unmortgage', { ...options, disabled: me().cash < release }));
  content.append(actions);
}

function tradeDialog() {
  const current = me();
  const content = openDialog('Propose a trade');
  const partner = node('select');
  const partnerLabel = node('label', '', 'Trading partner');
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
  const controls = formWithSubmit('Send offer', () => {
    const readSide = key => [...columns.querySelectorAll(`input[name="${key}-deed"]:checked`)].map(input => Number(input.value));
    return act('proposeTrade', {
      target: partner.value, giveCash: byId('give-cash').valueAsNumber, takeCash: byId('take-cash').valueAsNumber,
      giveDeeds: readSide('give'), takeDeeds: readSide('take'),
    }, () => dialog.close());
  });
  function side(player, key, label) {
    const set = node('fieldset');
    set.append(node('legend', '', label));
    const cash = field('Cash (€)', `${key}-cash`, 'number');
    cash.input.value = '0';
    cash.input.min = '0';
    cash.input.max = player.cash;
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
      labelEl.append(check, document.createTextNode(tile.name + (asset.mortgaged ? ' (mortgaged)' : '')));
      set.append(labelEl);
    }
    return set;
  }
  const showPartner = () => {
    if (columns.children.length > 1) columns.lastChild.remove();
    columns.append(side(playerFor(partner.value), 'take', 'You receive'));
  };
  columns.append(side(current, 'give', 'You give'));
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
  const describe = ({ cash, deeds }) => [cash ? euro(cash) : '', ...deeds.map(id => board[id].name + (game.assets[id]?.mortgaged ? ' (mortgaged)' : ''))].filter(Boolean).join(', ') || 'No cash or deeds';
  panel.append(node('h2', '', offer.to === session?.playerId ? 'Incoming trade' : 'Trade offer'),
    node('p', '', `${from.name} offers ${describe(offer.give)}.`),
    node('p', '', `${to.name} offers ${describe(offer.take)}.`));
  const details = { offerId: offer.id };
  if (offer.to === session?.playerId) {
    panel.append(actionButton('Accept', 'acceptTrade', { details, style: 'primary' }), actionButton('Decline', 'declineTrade', { details }));
  }
  if (offer.from === session?.playerId) panel.append(actionButton('Withdraw', 'cancelTrade', { details }));
}

byId('directory-button').addEventListener('click', () => {
  const content = openDialog('Board directory');
  content.append(node('p', '', 'The spaces are listed clockwise, starting with START.'), deedList(board));
});
byId('post-button').addEventListener('click', () => viewTile(board.find(tile => tile.type === 'post').id));
byId('event-button').addEventListener('click', () => viewTile(board.find(tile => tile.type === 'event').id));
byId('rules-button').addEventListener('click', () => {
  const content = openDialog('How to play');
  const rules = node('div', 'rules-grid');
  const sections = [
    ['Start a table', 'Two to six players join a private room. Everyone starts with €1,500. The host starts the game and turns follow join order.'],
    ['Roll and buy', 'Roll two dice and move clockwise. Collect €200 when crossing START. Buy an unowned deed or send it to auction. Doubles earn another roll. Three consecutive doubles send you to Lockup.'],
    ['Collect rent and build', 'Visitors pay rent to the deed owner. A complete color group doubles undeveloped rent. Build evenly across a complete unmortgaged group. The fifth improvement replaces the four houses with a hotel.'],
    ['Trade and raise cash', 'During your turn, offer cash or deeds to another player. Sell improvements evenly at half price, then mortgage deeds for cash. Mortgaged deeds earn zero rent. Release a mortgage for the loan plus 10%.'],
    ['Pay debts and win', 'Debt is paid automatically when you raise enough cash. After 150 seconds on a decision, the game advances, auctions the deed, or resolves an unpaid debt as bankruptcy. Auction bids have 30 seconds. Three missed opening rolls eliminate a player. The last player remaining wins.'],
  ];
  for (const [heading, text] of sections) rules.append(node('h3', '', heading), node('p', '', text));
  content.append(rules);
});

if (code) {
  session = load(seatKey(code)) ?? null;
}
renderEverything();
if (session) void connect();
else if (code) chooseRoom('join');
