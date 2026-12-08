export const groups = {
  brown: { name: 'Ruona district', color: '#9d5e43', build: 50 },
  sky: { name: 'School quarter', color: '#65b9d1', build: 50 },
  rose: { name: 'Old town', color: '#bb688e', build: 100 },
  orange: { name: 'Western shores', color: '#e08a46', build: 100 },
  red: { name: 'Restaurant row', color: '#c8594d', build: 150 },
  gold: { name: 'Kultaranta gardens', color: '#e0b548', build: 150 },
  blue: { name: 'Presidential estates', color: '#4566a6', build: 200 },
};

const property = (name, group, price, rents, short = name) =>
  ({ name, short, type: 'property', group, price, rents });
const space = (name, type, symbol, extras = {}) => ({ name, short: name, type, symbol, ...extras });
const transport = (name, short) => space(name, 'transport', '↝', { short, price: 200 });
const utility = (name, symbol, short = name) => space(name, 'utility', symbol, { short, price: 150 });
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
  space('Muumimailma Stash', 'rest', '☀︎'),
  property('Ravintola Trap', 'red', 220, [18, 90, 250, 700, 875, 1050]),
  event(),
  property('Pizzeria 450', 'red', 220, [18, 90, 250, 700, 875, 1050]),
  property('Nakepi', 'red', 240, [20, 100, 300, 750, 925, 1100]),
  transport('Moomin train', 'Moomin train'),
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
].map((tile, id) => ({ id, ...tile }));

const islandBoard = [...board];
islandBoard[2] = { ...board[20], id: 2 };
islandBoard[20] = { ...board[2], id: 20 };
islandBoard[21] = { ...board[21], name: 'Naantalin Kaivohuone', short: 'Kaivohuone' };

export const boardFor = map => map === 'islands' ? islandBoard : board;

export function tilePosition(id) {
  const edgeLength = board.length / 4;
  const last = edgeLength + 1;
  if (id <= edgeLength) return [1, id + 1];
  if (id <= edgeLength * 2) return [id - edgeLength + 1, last];
  if (id <= edgeLength * 3) return [last, edgeLength * 3 - id + 1];
  return [edgeLength * 4 - id + 1, 1];
}

export const tokens = [
  { icon: '⚓︎', name: 'Anchor', color: '#246653' },
  { icon: '✦', name: 'North Star', color: '#ae4935' },
  { icon: '⛵︎', name: 'Sailboat', color: '#345788' },
  { icon: '☀︎', name: 'Sun', color: '#8a581e' },
  { icon: '◆', name: 'Sea Glass', color: '#774c78' },
  { icon: '♜', name: 'Tower', color: '#655544' },
  { icon: '●', name: 'Buoy', color: '#2d707d' },
  { icon: '▲', name: 'Pennant', color: '#995a53' },
];

export const settings = { startingCash: 1500, salary: 200, bail: 50, maxPlayers: 8, turnSeconds: 150, bidSeconds: 30 };
export const jailIndex = board.findIndex(tile => tile.type === 'jail');
export const groupTiles = Object.fromEntries(Object.keys(groups).map(group =>
  [group, board.filter(tile => tile.group === group)]));
