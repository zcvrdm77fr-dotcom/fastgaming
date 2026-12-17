// One auction panel for both boards. Only the game engine settles the sale.
(() => {
  const panel = document.createElement('section');
  panel.className = 'fg-sale';
  panel.setAttribute('aria-label', 'Huutokauppa');
  const money = n => n.toLocaleString('fi-FI') + ' €';
  let frame, model, selected, compact = false;
  function position() {
    if (!panel.isConnected) return;
    const board = document.getElementById('board').getBoundingClientRect();
    const x = Math.max(0, Math.min(innerWidth - panel.offsetWidth, board.x + (board.width - panel.offsetWidth) / 2));
    const y = Math.max(8, Math.min(innerHeight - panel.offsetHeight - 8, board.y + (board.height - panel.offsetHeight) / 2));
    panel.style.left = compact ? '12px' : Math.round(x) + 'px';
    panel.style.top = compact ? '12px' : Math.round(y) + 'px';
  }
  addEventListener('resize', position);
  addEventListener('scroll', position, { passive: true });
  const get = name => panel.querySelector('.fg-' + name);
  function tick() {
    const ms = Math.max(0, model.remaining());
    const time = (Math.ceil(ms / 100) / 10).toFixed(1).replace('.', ',') + ' s';
    if (get('time').textContent !== time) get('time').textContent = time;
    get('fill').style.transform = 'scaleX(' + Math.min(1, ms / 5000) + ')';
    panel.classList.toggle('urgent', ms <= 1500);
    if (ms > 0) frame = requestAnimationFrame(tick);
    else {
      for (const control of panel.querySelectorAll('form button, form input')) control.disabled = true;
      get('status').textContent = 'Aika päättyi';
    }
  }
  function show(next) {
    cancelAnimationFrame(frame);
    if (!next) {
      panel.remove();
      model = selected = null;
      compact = false;
      return;
    }
    const { tile, color, players, leader, price, min, seats, bidders, bid, fold } = next;
    const same = model && model.tile === tile;
    const custom = same && get('amount')?.dataset.edited && selected !== leader ? get('amount').value : '';
    const focused = same && document.activeElement === get('amount');
    const changedLeader = model?.leader !== leader;
    model = next;
    if (!same || !seats.includes(selected) || (selected === leader && changedLeader) || !bidders.includes(selected)) {
      selected = seats.find(id => id !== leader && bidders.includes(id)) ?? seats[0];
    }
    const me = players.get(selected);
    const top = players.get(leader);
    const active = me && selected !== leader && bidders.includes(selected);
    const canBid = active && me.cash >= min;
    panel.style.setProperty('--lot', color || '#91a5ff');
    panel.classList.toggle('compact', compact);
    panel.innerHTML = `
      <div class="fg-head">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m6 11 8-8 5 5-8 8zM5 10l7 7m1-15 7 7m-5 3 7 7M3 21h10"/>
        </svg>
        <span class="fg-label">Huutokauppa</span>
        <span class="fg-time"></span>
        <button type="button" class="fg-toggle"></button>
      </div>
      <div class="fg-track"><div class="fg-fill"></div></div>
      <div class="fg-body">
        <div class="fg-lot">
          <svg viewBox="0 0 146 66" aria-hidden="true" fill="currentColor">
            <path opacity=".23" d="M0 66V46l18-14 18 14v20m-7 0V30L50 9l21 21v36m12 0V22h29v44m-21-46 6-20 6 20z"/>
            <path opacity=".55" fill-rule="evenodd" d="M52 66V44l22-18 22 18v22H80V51H69v15zM101 66V32l20-13 20 13v34zm8-27v7h7v-7zm16 0v7h7v-7zm-16 13v7h7v-7zm16 0v7h7v-7z"/>
          </svg>
          <strong class="fg-name"></strong>
          <span class="fg-value"></span>
        </div>
        <div class="fg-standing" aria-live="polite">
          <div><small>${top ? 'Korkein tarjous' : 'Lähtöhinta'}</small><strong class="fg-price"></strong></div>
          <div><small class="fg-status"></small><b class="fg-leader"></b></div>
        </div>
        <div class="fg-wallet"><span class="fg-count"></span><span class="fg-cash"></span></div>
        <form>
          <div class="fg-quick"></div>
          <div class="fg-row">
            <input class="fg-amount" type="number" inputmode="numeric" step="1" required aria-label="Oma tarjous euroina">
            <button type="submit" class="fg-submit">Tarjoa</button>
            <button type="button" class="fg-fold">Vetäydy</button>
          </div>
        </form>
        <div class="fg-hint"></div>
      </div>`;
    get('toggle').textContent = compact ? '↗' : '−';
    get('toggle').ariaLabel = compact ? 'Avaa huutokauppa' : 'Pienennä huutokauppa';
    get('toggle').onclick = () => { compact = !compact; show(model); };
    get('name').textContent = tile.name;
    get('value').textContent = 'Ostohinta ' + money(tile.price);
    get('price').textContent = money(top ? price : min);
    get('status').textContent = top ? 'Johdossa' : 'Avoin kaikille';
    get('leader').textContent = top?.name ?? 'Ei tarjouksia';
    if (top) get('leader').style.setProperty('--leader', top.color);
    get('count').textContent = bidders.length + ' mukana';
    if (seats.length > 1) {
      const picker = document.createElement('select');
      picker.ariaLabel = 'Tarjoaja';
      seats.forEach((id, i) => picker.add(new Option(players.get(id).name, i, false, id === selected)));
      picker.onchange = () => { selected = seats[picker.selectedIndex]; show(model); };
      get('count').replaceChildren(picker);
    }
    get('cash').textContent = me ? 'Kassa ' + money(me.cash) : 'Katsojana';
    const input = get('amount');
    input.min = min;
    input.max = me?.cash ?? 0;
    input.value = custom || min;
    if (custom) input.dataset.edited = '1';
    const update = () => {
      const amount = input.valueAsNumber;
      const valid = canBid && input.validity.valid && Number.isSafeInteger(amount);
      get('submit').disabled = !valid;
      get('hint').textContent = !me ? 'Seuraat huutokauppaa' :
        selected === leader ? 'Johdat · Voittaessasi jää ' + money(me.cash - price) :
        !active ? 'Olet vetäytynyt huutokaupasta' : !canBid ? 'Kassasi ei riitä korotukseen' :
        valid ? 'Voittaessasi jää ' + money(me.cash - amount) : 'Tarjoa ' + money(min) + ' – ' + money(me.cash);
    };
    input.oninput = () => { input.dataset.edited = '1'; update(); };
    input.disabled = !canBid;
    panel.querySelector('form').onsubmit = e => {
      e.preventDefault();
      if (!get('submit').disabled && model.remaining() > 0) bid(selected, input.valueAsNumber);
    };
    get('fold').disabled = !active;
    get('fold').onclick = () => { if (model.remaining() > 0) fold(selected); };
    for (const value of [min, min + 40, min + 90]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.disabled = !canBid || value > me.cash;
      button.innerHTML = '<small>' + (top ? '+' + money(value - price) : value === min ? 'Avaus' : '+' + money(value - min)) + '</small><b>' + money(value) + '</b>';
      button.ariaLabel = 'Tarjoa ' + money(value);
      button.onclick = () => { if (model.remaining() > 0) bid(selected, value); };
      get('quick').append(button);
    }
    update();
    if (!panel.isConnected) document.body.append(panel);
    if (focused && canBid) input.focus({preventScroll:true});
    tick();
    position();
  }
  window.showAuctionPanel = show;
})();
