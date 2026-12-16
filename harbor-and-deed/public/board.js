export const groups = {
  brown: { name: 'Ruonan alue', shade: 'Vihreä', color: '#47dd83', build: 50 },
  sky: { name: 'Koulukortteli', shade: 'Vaaleansininen', color: '#49cfff', build: 50 },
  rose: { name: 'Vanhakaupunki', shade: 'Pinkki', color: '#ff65cf', build: 100 },
  orange: { name: 'Länsirannat', shade: 'Oranssi', color: '#ff932f', build: 100 },
  red: { name: 'Ravintolakortteli', shade: 'Punainen', color: '#ff4b57', build: 150 },
  gold: { name: 'Kultarannan alue', shade: 'Keltainen', color: '#ffe044', build: 150 },
  blue: { name: 'Arvoasunnot', shade: 'Sininen', color: '#5978ff', build: 200 },
};

const property = (name, group, price, rents, short = name) =>
  ({ name, short, type: 'property', group, price, rents });
const space = (name, type, symbol, extras = {}) => ({ name, short: name, type, symbol, ...extras });
const transport = (name, short) => space(name, 'transport', '↝', { short, price: 200 });
const utility = (name, symbol, short = name) => space(name, 'utility', symbol, { short, price: 150 });
export const spaRent = 83;
const post = () => space('Posti', 'post', '✉');
const event = () => space('Yllätys', 'event', '✦');
const fee = (name, amount, short = name) => space(name, 'fee', '€', { amount, short });

export const board = [
  space('LÄHTÖ', 'start', '→'),
  property('Ruona', 'brown', 60, [2, 10, 30, 90, 160, 250]),
  post(),
  property('Karvetti', 'brown', 60, [4, 20, 60, 180, 320, 450]),
  fee('Naantalin satamamaksu', 150, 'Satamamaksu'),
  transport('Föli-bussi 6 & 7', 'Föli 6 & 7'),
  property('Naantalin lukio', 'sky', 100, [6, 30, 90, 270, 400, 550]),
  property('Jusan talo', 'sky', 100, [6, 30, 90, 270, 400, 550]),
  property('Nuhjala', 'sky', 120, [8, 40, 100, 300, 450, 600]),
  space('Vankila', 'jail', '▥'),
  property('Hollit', 'rose', 140, [10, 50, 150, 450, 625, 750]),
  utility('Naantalin Satama', '⚓︎', 'Satama'),
  property('Konditit', 'rose', 140, [10, 50, 150, 450, 625, 750]),
  property('Ukko Pekka', 'rose', 160, [12, 60, 180, 500, 700, 900]),
  transport('Höyrylaiva s/s Ukkopekka', 's/s Ukkopekka'),
  property('Soininen', 'orange', 180, [14, 70, 200, 550, 750, 950]),
  property('Pasin talo', 'orange', 180, [14, 70, 200, 550, 750, 950]),
  property('Luonnonmaa', 'orange', 200, [16, 80, 220, 600, 800, 1000]),
  space('Muumimaailman potti', 'rest', '☀︎'),
  property('Ravintola Trappi', 'red', 220, [18, 90, 250, 700, 875, 1050]),
  event(),
  property('Pizzeria 450', 'red', 220, [18, 90, 250, 700, 875, 1050]),
  property('Nakepi', 'red', 240, [20, 100, 300, 750, 925, 1100]),
  transport('Muumijuna', 'Muumijuna'),
  property('Kultaranta', 'gold', 260, [22, 110, 330, 800, 975, 1150]),
  property('Kultarannan puutarha', 'gold', 260, [22, 110, 330, 800, 975, 1150], 'Kultarannan puutarha'),
  property('Porhonkallio', 'gold', 280, [24, 120, 360, 850, 1025, 1200]),
  space('Mene vankilaan', 'goToJail', '↪'),
  event(),
  utility('Naantalin Energia', 'ϟ'),
  transport('Luonnonmaan silta', 'Luonnonmaan silta'),
  fee('Naantalin rannan kunnossapito', 100, 'Rantamaksu'),
  property('Presidentin kesäasunto', 'blue', 350, [35, 175, 500, 1100, 1300, 1500], 'Presidentin kesäasunto'),
  event(),
  property('Rompan talo', 'blue', 400, [50, 200, 600, 1400, 1700, 2000]),
  post(),
  event(),
  post(),
  space('Naantalin kylpylä', 'wellness', '✚', { short: 'Kylpylä', price: 250, fixedRent: spaRent }),
  post(),
].map((tile, id) => ({ id, ...tile }));

const islandBoard = [...board];
islandBoard[2] = { ...board[20], id: 2 };
islandBoard[20] = { ...board[2], id: 20 };
islandBoard[21] = { ...board[21], name: 'Naantalin Kaivohuone', short: 'Kaivohuone' };

export const boardFor = map => map === 'islands' ? islandBoard : board;

// Positions in saves, cards, trades and auctions are permanent deed IDs.
// Insert one space on each side without changing any of those identifiers.
const insertAfter = new Map([[7, 36], [14, 37], [20, 38], [29, 39]]);
export const route = board.slice(0, 36).flatMap(({id}) =>
  insertAfter.has(id) ? [id, insertAfter.get(id)] : [id]);
export const stepFrom = (id, steps) => route[(route.indexOf(id) + steps + route.length) % route.length];

export function tilePosition(tileId) {
  const id = route.indexOf(tileId);
  const edgeLength = board.length / 4;
  const last = edgeLength + 1;
  if (id <= edgeLength) return [1, id + 1];
  if (id <= edgeLength * 2) return [id - edgeLength + 1, last];
  if (id <= edgeLength * 3) return [last, edgeLength * 3 - id + 1];
  return [edgeLength * 4 - id + 1, 1];
}

// Keep the first eight defaults distinct. Older saves only have a seat.
export const tokens = [
  {name:'Lime', color:'#b6e546'},
  {name:'Taivaansininen', color:'#49b9ff'},
  {name:'Pinkki', color:'#ff5995'},
  {name:'Keltainen', color:'#ffcf38'},
  {name:'Violetti', color:'#9871ff'},
  {name:'Turkoosi', color:'#22dbb2'},
  {name:'Oranssi', color:'#ff883f'},
  {name:'Vaalea', color:'#f2f3ff'},
  {name:'Punainen', color:'#f04348'},
  {name:'Sininen', color:'#4763f5'},
  {name:'Vihreä', color:'#34b953'},
  {name:'Lila', color:'#df8dfb'},
];

export const tokenIndex = player => player.color ?? player.seat;
export const availableColor = (players, desired) => {
  const free = index => !players.some(player => tokenIndex(player) === index);
  return free(desired) ? desired : tokens.findIndex((_, index) => free(index));
};

export const settings = { startingCash: 1500, salary: 200, bail: 50, maxPlayers: 8, turnSeconds: 150, bidSeconds: 30 };
export const jailIndex = board.findIndex(tile => tile.type === 'jail');
export const groupTiles = Object.fromEntries(Object.keys(groups).map(group =>
  [group, board.filter(tile => tile.group === group)]));
