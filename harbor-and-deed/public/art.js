// Render existing cards from the title shared by saved and online games.
// Each file is a grid of square photos with a fixed row count. Keep this independent
// of deck indices so map-specific cards and shuffled games share the same art.
const photos = new Map([
  ["Nakepin iso dippi", ["dippi-vaahto", 0, 2, "Pukumies dippaa yhtä ranskalaista valtavaan ämpärilliseen valkosipulikastiketta.", 1]],
  ["”Heitä toi pois”", ["kkona", 1, 3, "Pukumies hämmästelee pitkää panttikuittia palautusautomaatilla.", 2]],
  ["Live jäi päälle", ["kkona", 2, 3, "Pukumies ottaa nokoset eteisessä puhelimen kuvatessa.", 2]],
  ["Vielä yhen kerkee", ["kkona", 3, 3, "Pukumies vilkuttaa laiturilta lähtevälle laivalle.", 2]],
  ["Kultarannan pitopalvelu", ["kkona", 4, 3, "Pukumies kantaa kahta juomakoria puutarhajuhlissa.", 2]],
  ["Pasi, yks tippa!", ["dippi-vaahto", 1, 2, "Pukumies istuu vaahdon peittämässä porealtaassa tyhjä tiskiainepullo kädessään.", 1]],
  ["Presidentti Kultarannassa", ["yllatys", 0, 4, "Portinvartija esittelee Kultarannan porttia ja graniittitornia."]],
  ["Muumimaailman lipunmyynti", ["yllatys", 1, 4, "Lipunmyyjä on kietoutunut vaaleanpunaisiin pääsylippuihin."]],
  ["Naantalin Unikeonpäivät", ["yllatys", 2, 4, "Unikeko molskahtaa mereen tyyny päänsä päällä."]],
  ["Yöllinen oikaisu Vanhassakaupungissa", ["yllatys", 3, 4, "Yöllinen oikaisija jää kiinni valkoiselle aidalle."]],
  ["Ukkopekan lähtö Naantalista", ["yllatys", 4, 4, "Kapteeni vilkuttaa höyrylaivan kannelta."]],
  ["Vastatuuli Luonnonmaalla", ["yllatys", 5, 4, "Merituuli vääntää punaisen sateenvarjon nurin."]],
  ["Vanhankaupungin kunnostus", ["yllatys", 6, 4, "Kunnostaja sai maalitelasta punaista maalia kasvoilleen."]],
  ["Naantalin kesäkauden avaus", ["yllatys", 7, 4, "Kesäkauden avaaja kirmaa maalinauhan läpi."]],
  ["Muumijuna kääntyi väärästä risteyksestä", ["yllatys", 8, 4, "Katujunan kuljettaja lukee karttaa umpikujassa."]],
  ["Ravintolan veromätkyt", ["yllatys", 9, 4, "Kokki tuijottaa verolaskua laskin kädessään."]],
  ["Viiden tähden arvostelu", ["yllatys", 10, 4, "Kokki esittelee viiden kultatähden palkintoaan."]],
  ["Yöllinen ryöstö", ["yllatys", 11, 4, "Naamioitunut varas kantaa säästöpossua ja lamppua."]],
  ["Mökkivieraiden kiitos", ["laituri", 0, 4, "Seteleistä taiteltu sydän mökin portailla."]],
  ["Venäjän hyökkäyshälytys", ["laituri", 1, 4, "Siivilä päässä varautuva mies hamstraa vessapaperia."]],
  ["Kultarannan valtiovierailu", ["laituri", 2, 4, "Kaksi juhlapukuista vierasta kättelee Suomen lippujen edessä."]],
  ["Pasin pihakeikka", ["laituri", 3, 4, "Valtava kaiutin peittää melkein koko kantajansa."]],
  ["Rompan muuttokeikka", ["laituri", 4, 4, "Oranssi sohva nousee köysillä parvekkeelle."]],
  ["Yöllinen taksikyyti", ["laituri", 5, 4, "Matkustaja nukkuu taksissa oman talonsa edessä."]],
  ["Vanhankaupungin torimyynti", ["laituri", 6, 4, "Torimyyjä pitelee jättimäistä mansikkaa."]],
  ["Kultarannan puutarha-avustus", ["laituri", 7, 4, "Puutarhuri halaa seteleitä kasvavaa puuta."]],
  ["Pyörähuolto Karvetissa", ["laituri", 8, 4, "Pyöräkorjaaja pitelee solmuun vääntynyttä vannetta."]],
  ["Fölin kausilippu", ["laituri", 9, 4, "Matkustaja esittelee korttiaan keltaisen bussin edessä."]],
  ["Kultarannan puutarhakierros", ["laituri", 10, 4, "Keltahattuinen vieras kurkistaa pensasaidan yli."]],
  ["Vierasvenesataman hyvitys", ["laituri", 11, 4, "Veneilijä esittelee rahojaan vierasvenesatamassa."]],
  ["Vara-avain Naantalin satamasta", ["posti", 0, 3, "Sataman vara-avain punaisessa kellukkeessa."]],
  ["Myrsky Naantalin rannassa", ["posti", 1, 3, "Sadetakkinen mies raahaa rantakalusteita myrskyssä."]],
  ["Palkkapäivä", ["posti", 2, 3, "Kesätyöntekijä esittelee setelinippuaan."]],
  ["Huppari pesuun", ["posti", 3, 3, "Hupparin taskusta löytyi kaksi kahdenkympin seteliä."]],
  ["Tuli tuplana", ["posti", 4, 3, "Kaksi pizzakuskia ilmestyi samalle ovelle."]],
  ["Pihaparkki", ["posti", 5, 3, "Omakotitalon piha on täynnä festarivieraiden autoja."]],
  ["Vielä yks jakso", ["posti", 6, 3, "Katsoja nukahti sohvalle puhelin kädessään."]],
  ["Rymättylän silakkabingon päävoitto", ["posti", 7, 3, "Kalastaja esittelee silakkaa ja bingokuponkia."]],
  ["Velkuan laiturille tullut ylläripaketti", ["posti", 8, 3, "Avoimessa paketissa on villasukka ja rahaa."]],
]);

const bossAlts = [
  'Kauppis ojentaa kätensä ja näyttää puhelinta.', 'Kauppis anelee vielä yhtä vitosta.',
  'Kauppis kohauttaa olkiaan.', 'Tyhjästä lompakosta lentää koi.',
  'Kauppis repii hiuksiaan puhelinta tuijottaen.', 'Kauppis peittää kasvonsa kebabpaperin ääressä.',
  'Lokki vie setelin kädestä.', 'Puhelin putoaa laiturilta mereen.',
  'Kauppis poseeraa kruunu päässä.', 'Kauppis ojentaa yhden euron kolikon.',
  'Kauppis palauttaa viiden euron setelin.', 'Kauppis tanssii setelit kädessä.',
  'Kauppis esittelee valtavaa pizzaa.', 'Kauppis esittelee seteliviuhkaa kravatti kaulassa.',
  'Kauppis pitelee jättimäistä kultakolikkoa kultasateessa.', 'Kauppis juhlii kahden pokaalin kanssa setelisateessa.',
];
export function cardPhoto(title, image) {
  const index = /^kauppis-([0-9]|1[0-5])$/.exec(image)?.[1];
  const frame = index === undefined ? photos.get(title) : ['kauppis', Number(index), 4, bossAlts[index], 4];
  if (!frame) return null;
  const [sheet, position, cols, alt, rows = 3] = frame;
  const x = position % cols, y = Math.floor(position / cols);
  // A tiny inset on all edges keeps neighbouring frames out at fractional CSS sizes.
  const scale = 1.035;
  const offset = (index, count) => 100 * (scale * (index + .5) - .5) / (count * scale - 1);
  return {
    src: './memes/' + sheet + '.webp', alt, edited: sheet === 'kkona' || sheet === 'dippi-vaahto',
    size: (100 * cols * scale) + '% ' + (100 * rows * scale) + '%',
    position: offset(x,cols) + '% ' + offset(y,rows) + '%',
  };
}
