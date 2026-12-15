export const cashChoices = [500, 1000, 1500, 2000, 2500, 3000];

export const maps = {
  classic: { name: 'Perinteinen', description: 'Naantalin 40 ruudun pelilauta.' },
  islands: { name: 'Saaristokierros', description: 'Uusia pysähdyksiä ja yllätyksiä Naantalin saaristossa.' },
};

export const defaultOptions = {
  maxPlayers: 6,
  privateRoom: true,
  allowBots: false,
  map: 'classic',
  doubleRent: true,
  vacationCash: true,
  auctions: true,
  noJailRent: false,
  mortgage: true,
  evenBuild: true,
  startingCash: 1500,
  randomOrder: false,
};

export function roomOptions(room) {
  return room.options ?? defaultOptions;
}
