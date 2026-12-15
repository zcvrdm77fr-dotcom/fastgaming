// Orthographic 3D dice. Draw just the visible surface of a rounded cube.
// The same basis vectors position the pips, so each face keeps its number.
const { cos, sin, PI } = Math;
const x = [1, 0, 0], y = [0, 1, 0], z = [0, 0, 1];
const neg = v => v.map(n => -n);
const faces = [
  [z, x, y], [neg(y), x, z], [x, neg(z), y],
  [neg(x), z, y], [y, x, neg(z)], [neg(z), neg(x), y],
];
const pips = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const landing = [[0, 0], [-PI/2, 0], [0, -PI/2], [0, PI/2], [PI/2, 0], [0, PI]];
const mix = (a, b, d) => a + (b - a) * d;
const unit = v => {
  const size = Math.hypot(...v);
  return v.map(w => w / size);
};
function rotation(rx, ry, rz) {
  const a = cos(rx), b = sin(rx), c = cos(ry), d = sin(ry), e = cos(rz), f = sin(rz);
  return ([i, j, k]) => {
    const v = a*j - b*k, w = b*j + a*k, u = c*i + d*w;
    return [e*u - f*v, f*u + e*v, c*w - d*i];
  };
}
const radius = .28, flat = 1 - radius;
// Split a cube along each bevel. Project each vertex onto the nearby
// cylindrical edge or spherical corner using its closest point on the core.
function buildSurface() {
  const steps = 5;
  const edge = Array.from({length: steps+1}, (_, i) => flat + radius*i/steps);
  const grid = [...edge.map(n => -n).reverse(), ...edge];
  const patches = [];
  for (const [normal, u, v] of faces) {
    const points = grid.map(i => grid.map(j => {
      const p = normal.map((n, k) => n + i*u[k] + j*v[k]);
      const core = p.map(w => Math.max(-flat, Math.min(flat, w)));
      const n = unit(p.map((w, k) => w - core[k]));
      return { vertex: core.map((w, k) => w + radius*n[k]), n };
    }));
    for (let i=1; i<grid.length; i++) for (let j=1; j<grid.length; j++) {
      const quad = [points[i-1][j-1], points[i][j-1], points[i][j], points[i-1][j]];
      const n = unit(x.map((_, k) => quad.reduce((s,p) => s + p.n[k], 0)));
      patches.push({ n, vertices: quad.map(p => p.vertex) });
    }
  }
  return patches;
}
const surface = buildSurface();

function enamel([a,b,c]) {
  const light = Math.max(0, -.34*a - .64*b + .68*c);
  const gloss = 48 * Math.max(0, -.24*a - .44*b + .865*c) ** 35;
  const warm = Math.max(0, -.9*a - .4*b) ** 4;
  const rim = (1 - c) ** 4;
  const value = 110*light + gloss + 48*rim;
  return 'rgb(' + (153+value+65*warm) + ',' + (171+value+22*warm) + ',' + (192+value*.78-14*warm) + ')';
}
function drawCube(ctx, rotate, scale) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineWidth = .95 / scale;
  ctx.lineJoin = 'round';
  for (const patch of surface) {
    const normal = rotate(patch.n);
    if (normal[2] <= 0) continue;
    ctx.beginPath();
    for (const vertex of patch.vertices) {
      const [x,y] = rotate(vertex);
      ctx.lineTo(x,y);
    }
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = enamel(normal);
    ctx.stroke();
    ctx.fill();
  }
  for (const [index, [normal,u,v]] of faces.entries()) {
    const [a,b,c] = rotate(normal);
    if (c < .018) continue;
    const [ux,uy] = rotate(u), [vx,vy] = rotate(v);
    ctx.save();
    ctx.transform(ux,uy,vx,vy,a,b);
    for (const pos of pips[index]) {
      const px = (pos%3 - 1)*.52, py = (Math.floor(pos/3)-1)*.52;
      const r = index === 0 ? .235 : .159;
      ctx.beginPath();
      ctx.arc(px,py,r,0,2*PI);
      ctx.lineWidth = .032;
      ctx.strokeStyle = 'rgba(255,255,255,.62)';
      ctx.stroke();
      const pit = ctx.createRadialGradient(px+r*.2,py+r*.48,0,px,py,r);
      pit.addColorStop(0, index === 0 ? '#fc7850' : '#2d4760');
      pit.addColorStop(.68, index === 0 ? '#d94628' : '#0d2038');
      pit.addColorStop(1,index === 0 ? '#872417' : '#020a19');
      ctx.fillStyle = pit;
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function startDice(canvas) {
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let result = [3,5], from = result, frame, start;
  // Angles in radians for the two final poses. The upper face is always
  // the largest. Rotation angles map the exact server roll to that face.
  function draw(t) {
    const s = canvas.width / 360;
    ctx.setTransform(s,0,0,s,0,0);
    ctx.clearRect(0,0,360,232);
    for (const i of [0,1]) {
      const sign = 2*i - 1;
      const progress = Math.min(1, Math.max(0, (t-.04*i)/.96));
      const arc = progress < .63 ? progress/.63 : progress < .88 ? (progress-.63)/.25 : (progress-.88)/.12;
      const height = 4*arc*(1-arc) * (progress < .63 ? 42-6*i : progress < .88 ? 9 : 2);
      const turn = 1-(1-progress)**1.65;
      const [ax,ay] = landing[from[i]-1], [bx,by] = landing[result[i]-1];
      const spin = rotation(mix(ax,bx,turn) + 2*PI*turn, mix(ay,by,turn) + sign*2*PI*turn, 0);
      const pose = rotation(.43+.035*i, sign*.345, sign*.225 + sign*sin(progress*PI)*.92);
      const cx = 180+sign*(82+5*sin(progress*PI)), cy = 120-sign*5;
      ctx.save();
      ctx.translate(cx,cy+58);
      ctx.scale(87,25);
      const shadow = ctx.createRadialGradient(0,0,0,0,0,1);
      shadow.addColorStop(0,'rgba(1,7,21,'+(.87-height*.013)+')');
      shadow.addColorStop(1,'rgba(1,7,21,0)');
      ctx.fillStyle = shadow;
      ctx.fillRect(-1,-1,2,2);
      ctx.restore();
      ctx.save();
      ctx.translate(cx,cy-height);
      drawCube(ctx, point => pose(spin(point)), 54 + height*.08);
      ctx.restore();
    }
  }
  function resize() {
    const w = Math.round(canvas.getBoundingClientRect().width * Math.min(3, Math.max(2, devicePixelRatio)));
    if (!w || canvas.width === w) return;
    canvas.width = w;
    canvas.height = Math.round(w*232/360);
    if (!frame) draw(1);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  return (values, toss) => {
    if (!toss && values.every((n,i) => n === result[i])) return;
    cancelAnimationFrame(frame);
    from = result;
    result = values.slice();
    start = performance.now();
    function animate(now) {
      const t = Math.min(1, (now-start)/820);
      draw(t);
      frame = t < 1 ? requestAnimationFrame(animate) : 0;
    }
    if (toss && !document.hidden && !reduced.matches) frame = requestAnimationFrame(animate);
    else { frame = 0; draw(1); }
  };
}
