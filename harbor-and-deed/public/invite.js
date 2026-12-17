// Fixed version 8-L QR for ASCII invite URLs up to 192 bytes. Keeping the
// encoder on-device avoids transmitting private invites to another service.
function parity(bytes) {
  function mul(a, b) {
    let v = 0;
    while (b) {
      if (b & 1) v ^= a;
      b >>>= 1;
      a = (a << 1) ^ ((a & 128) ? 0x11d : 0);
    }
    return v;
  }
  let polynomial = [1], root = 1;
  for (let k=0; k<24; k++) {
    polynomial = [...polynomial,0].map((n,i) => n ^ mul(polynomial[i-1] ?? 0, root));
    root = mul(root, 2);
  }
  const block = [...bytes, ...Array(24).fill(0)];
  for (let i=0; i<bytes.length; i++) {
    const factor = block[i];
    polynomial.forEach((v,j) => { block[i+j] ^= mul(v, factor); });
  }
  return block.slice(-24);
}

export function inviteMatrix(url) {
  const size = 49;
  if (url.length > 192 || /[^\x20-\x7e]/.test(url)) return null;
  const bits = (v, n) => Array.from({length:n}, (_,i) => (v >> (n-1-i)) & 1);
  const buffer = [0,1,0,0,...bits(url.length,8), ...Array.from(url, ch => bits(ch.charCodeAt(0),8)).flat(),0,0,0,0];
  const bytes = [];
  while (buffer.length) bytes.push(buffer.splice(0,8).reduce((a,b) => a*2+b, 0));
  for (let i=0; bytes.length<194; i++) bytes.push(i%2 ? 17 : 236);
  const left = bytes.slice(0,97), right = bytes.slice(97);
  left.push(...parity(left));
  right.push(...parity(right));
  const stream = left.flatMap((v,i) => [...bits(v,8), ...bits(right[i],8)]);
  const rows = Array.from({length:size}, () => Array(size).fill(null));
  function box(y,x,r,white) {
    for (let a=-r; a<=r; a++) for (let b=-r; b<=r; b++) {
      if (y+a>=0 && y+a<size && x+b>=0 && x+b<size)
        rows[y+a][x+b] = +!white.includes(Math.max(Math.abs(a),Math.abs(b)));
    }
  }
  for (const [y,x] of [[3,3],[3,45],[45,3]]) box(y,x,4,[2,4]);
  for (const y of [6,24,42]) for (const x of [6,24,42]) {
    if (rows[y][x] === null) box(y,x,2,[1]);
  }
  for (let i=8; i<size-8; i++) if (rows[6][i] === null) rows[6][i] = rows[i][6] = 1-(i%2);
  // Version 8, error correction L and checkerboard mask 0, BCH encoded.
  bits(0x085bc,18).reverse().forEach((v,i) => {
    const a = Math.floor(i/3), b = size-11+i%3;
    rows[a][b] = rows[b][a] = v;
  });
  bits(0x77c4,15).reverse().forEach((v,i) => {
    rows[i<6 ? i : i<8 ? i+1 : size-15+i][8] = v;
    rows[8][i<8 ? size-1-i : i===8 ? 7 : 14-i] = v;
  });
  rows[size-8][8] = 1;
  let idx = 0, up = true;
  for (let col=size-1; col>0; col-=2) {
    if (col===6) col--;
    for (let i=0; i<size; i++) {
      const row = up ? size-1-i : i;
      for (const j of [col,col-1]) if (rows[row][j] === null)
        rows[row][j] = stream[idx++] ^ +((row+j)%2===0);
    }
    up = !up;
  }
  return rows;
}

export function inviteQR(url) {
  const matrix = inviteMatrix(url);
  if (!matrix) return null;
  const canvas = document.createElement('canvas');
  canvas.className = 'invite-qr';
  canvas.width = canvas.height = (matrix.length+8)*6;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','Skannaa kutsu puhelimen kameralla');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#041221';
  matrix.forEach((line,y) => line.forEach((dark,x) => {
    if (dark) ctx.fillRect((x+4)*6,(y+4)*6,6,6);
  }));
  return canvas;
}

// Pack the 11 hex digits after R and the entire 128-bit key into 22 bytes.
// Keep the key after # so it never travels in a request for the game page.
function pack(code, key) {
  const hex = '0' + code.slice(1) + key;
  const bytes = hex.match(/../g).map(pair => parseInt(pair, 16));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function readInvite(url) {
  const value = url.hash.slice(1);
  if (/^[RA-F0-9][A-F0-9]{11}$/i.test(value)) return { code: value.toUpperCase(), invite: '' };
  if (/^[A-Za-z0-9_-]{29}[AQgw]$/.test(value)) {
    const bytes = atob(value.replaceAll('-', '+').replaceAll('_', '/') + '==');
    const hex = Array.from(bytes, ch => ch.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    if (hex[0] === '0') return { code: 'R' + hex.slice(1,12).toUpperCase(), invite: hex.slice(12) };
  }
  // Old links may contain a query or a named fragment. Never mix their keys.
  const fragment = new URLSearchParams(value);
  const parts = fragment.has('room') ? fragment : url.searchParams;
  return { code: (parts.get('room') ?? '').toUpperCase(), invite: parts.get('invite') ?? '' };
}

export function setInvite(url, code, invite) {
  for (const key of ['v','room','invite']) url.searchParams.delete(key);
  if (!code || !invite) url.hash = code || '';
  else if (/^R[0-9A-F]{11}$/.test(code) && /^[a-f0-9]{32}$/.test(invite)) url.hash = pack(code, invite);
  else url.hash = new URLSearchParams({ room: code, invite }).toString();
  return url;
}
