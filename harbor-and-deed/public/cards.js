const krouvi = {
  title: 'Taimon Krouvi', text: 'Nipari pyytää lainaan 20 €. ”Saat kolkyt takas, ihan oikeesti.”',
  image: 'krouvi', choice: 'krouvi',
};

// The first four frames are the two questions and two ways to walk away.
// The other twelve are mutually exclusive. Only the game engine draws one.
export const kauppis = {
  ask: { title: 'Kauppis Final Boss', choice: 'kauppis', image: 'kauppis-0',
    text: '”Heitäks vitosen ku depoon? Maksan takas sit ku voitan. Isot osumat puoliks!”' },
  more: { title: 'Vielä yks vitonen?', image: 'kauppis-1', cash: -5,
    text: '”Ei osunu. Heitäks viel viis? Vika kerta, vannon.” Eka vitonen meni jo.' },
  pass: { title: 'Pidit vitoses', image: 'kauppis-2',
    text: '”Ei sit. Onks sul heittää laturii?” Rahat jäi taskuun.' },
  stop: { title: 'Pankki meni kiinni', image: 'kauppis-3',
    text: 'Toista vitosta ei herunut. Lompakosta lensi ulos pelkkä koi.' },
};

// Weights per thousand, amounts in fictional game currency. For a split
// the gross pot is the source of truth for both the display and the credit.
export const kauppisResults = [
  { weight: 155, title: 'Yhen ohi!', text: '”Kato uusinta!” Katottiin. Ei osunu silläkään kertaa.' },
  { weight: 115, title: 'Depo meni Nakepiin', text: '”Oli pakko syödä ensin.” Sulle jäi tyhjä kebabpaperi.' },
  { weight: 110, title: 'Lokki kotiutti', text: 'Rannan lokki nappas setelin. Nyt se kiertää Kultarantaa.' },
  { weight: 95, title: 'Puhelin ui', text: 'Äijä tuuletti ennen osumaa. Puhelin löytyy nyt vierasvenesataman pohjasta.' },
  { weight: 95, title: 'Kruunu tuli', text: '”Mä voitin!” Palkinto oli pahvikruunu. Vuokraa sillä ei makseta.' },
  { weight: 100, payout: 1, title: 'Euro takas', text: '”Me sovittiin et maksan takas. Ei me sovittu paljonko.”' },
  { weight: 110, payout: 5, title: 'Vitonen takas', text: 'Äijä palautti vitosen. Pyysi vielä suositusta LinkedIniin.' },
  { weight: 75, payout: 15, title: 'Pikkutili', text: 'Kerrankin se osui! Sulle kilahti viisitoista ja ryhmään ääniviesti.' },
  { weight: 75, payout: 25, title: 'Pizzarahat', text: 'Osumasta riitti molemmille. Se haki jo omansa, sulle tuli rahaa.' },
  { weight: 60, payout: 50, title: 'Toimitusjohtaja', text: 'Yksi osuma ja heti kravatti kaulassa. Sulle siirtyi viiskymppiä.' },
  { weight: 7, pot: 3000, title: 'Hullu coinari!', text: 'Crazy Time osui! 3 000 € puoliksi. Sulle 1 500 €.' },
  { weight: 3, pot: 6000, title: 'Tuplacoinari!', text: 'Crazy Timesta 6 000 €! Kumpikin kuittas 3 000 €.' },
].map((row, i) => ({ ...row, image: 'kauppis-' + (i + 4), payout: row.pot ? row.pot / 2 : row.payout ?? 0 }));

export const decks = {
  event: [
    { title: 'Presidentti Kultarannassa', text: 'Siirry Presidentin kesäasunnon ruutuun.', move: 32 },
    { title: 'Muumimaailman lipunmyynti', text: 'Saat Muumimaailman ennakkolipuista 120 €.', cash: 120 },
    { title: 'Naantalin Unikeonpäivät', text: 'Saat Unikeonpäivien markkinapisteeltä 75 €.', cash: 75 },
    { title: 'Yöllinen oikaisu Vanhassakaupungissa', text: 'Oikaisit suljetulle alueelle Naantalin Vanhassakaupungissa. Mene suoraan vankilaan.', jail: true },
    { title: 'Ukkopekan lähtö Naantalista', text: 'Siirry ruutuun Höyrylaiva s/s Ukkopekka.', move: 14 },
    { title: 'Vastatuuli Luonnonmaalla', text: 'Vastatuuli hidastaa matkaa Luonnonmaalla. Siirry kolme ruutua taaksepäin.', back: 3 },
    { title: 'Vanhankaupungin kunnostus', text: 'Osallistu Naantalin Vanhankaupungin kunnostukseen. Maksa 25 € jokaisesta talostasi ja 100 € jokaisesta hotellistasi.', repairs: true },
    { title: 'Naantalin kesäkauden avaus', text: 'Siirry takaisin LÄHTÖ-ruutuun ja saat 200 €.', move: 0 },
    { title: 'Upi otti juoksut', text: 'Upi otti juoksut Kultarannasta ja toi sinulle 50 €.', cash: 50, image: 'upi.webp' },
    { title: 'Naantalin lokki sai sataman avaimen', text: 'Sataman lokki vaatii avaimesta lunnaat. Maksa 25 €.', cash: -25, image: 'lokki.webp' },
    { title: 'Muumijuna kääntyi väärästä risteyksestä', text: 'Kuski kysyy sinulta tietä. Saat 30 € reittiavusta.', cash: 30 },
    { title: 'Ravintolan veromätkyt', text: 'Pelin kirjanpitäjä unohti yhden nollan. Ravintolasi {property} saa 200 € lisälaskun.', cash: -200, properties: [19, 21, 22] },
    { title: 'Viiden tähden arvostelu', text: 'Ravintolasi {property} sai loistavia arvosteluja. Saat 50 € extraa myynnistä.', cash: 50, properties: [19, 21, 22] },
    { title: 'Yöllinen ryöstö', text: 'Kohteessa {property} kävi varkaita pelin yönä. Menetät 50 €.', cash: -50, properties: [7, 16, 34] },
    { title: 'Mökkivieraiden kiitos', text: 'Kohteesi {property} vieraat jättivät sinulle 60 € kiitokseksi.', cash: 60, properties: [7, 16, 34] },
    { title: 'Venäjän hyökkäyshälytys', text: 'Pelin hyökkäyshälytys aiheuttaa varautumiskuluja kohteessa {property}. Maksa 150 €.', cash: -150, properties: [24, 25, 32] },
    { title: 'Kultarannan valtiovierailu', text: 'Kohteessa {property} järjestetty vierailu toi 120 € tuloja.', cash: 120, properties: [24, 25, 32] },
    { title: 'DJ Karvapallo', text: 'Rompan kotibileissä kissa käveli mikserin yli. Kesän kovin biisi. Saat keikkapalkkiona 100 €.', cash: 100, image: 'dj' },
    { title: 'Paljussa on hirvi', text: 'Pasi sanoi, että paljuun mahtuu vielä yksi. Uusi pohja maksaa sinulle 100 €.', cash: -100, image: 'hirvi' },
    { title: 'Miro rullas sut', text: 'Naantalin kovin roadman lähti rannasta sun viiskymppisen kanssa.', cash: -50, image: 'miro' },
    { title: 'Läppäri otti portaat', text: 'Läppärisi tippui Naantalin lukion portaissa. Välilyönti löytyi vasta alakerrasta.', cash: -100, image: 'laptop' },
    { title: 'Viiskymppinen!', text: 'Löysit maasta 50 € Vanhassakaupungissa. Kerrankin kannatti katsoa jalkoihin.', cash: 50, image: 'found' },
    { title: 'Pasin pihakeikka', text: '”Mä kannoin vaan yhden kajarin.” Pasi maksoi silti koko illasta.', cash: 60 },
    { title: 'Rompan muuttokeikka', text: 'Sohva ei mahtunut ovesta. Sait sen parvekkeelta sisään ja Rompalta 80 €.', cash: 80 },
    { title: 'Yöllinen taksikyyti', text: 'Heräsit taksissa. Olit jo kotipihassa, kun tilasit sen.', cash: -35 },
    krouvi,
    { title: 'Nakepin iso dippi', text: 'Pyysit Romppaa tuomaan Nakepista ison dipin. Äijä tuli takas kymmenen litran ämpärin kans.', cash: -35, image: 'kkona-dippi' },
    { title: 'Kultarannan pitopalvelu', text: 'Kävelit kahen kopan kanssa väärään pihaan. Koko hallitus nous seisomaan.', cash: 100, image: 'kkona-juhlat' },
    { title: 'Pasi, yks tippa!', text: 'Pasi kysy paljonko tiskiainetta laitetaan porealtaaseen. Sä tarkotit yhtä tippaa. Pasi yhtä pulloa. Kylpylä laskutti sua.', cash: -120, image: 'kkona-vaahto' },
    kauppis.ask,
  ],
  post: [
    { title: 'Vanhankaupungin torimyynti', text: 'Saat Naantalin Vanhankaupungin torimyynnistä 100 €.', cash: 100 },
    { title: 'Kultarannan puutarha-avustus', text: 'Saat 60 € avustusta Kultarannan puutarhan kunnostukseen.', cash: 60 },
    { title: 'Pyörähuolto Karvetissa', text: 'Maksa Karvetissa tehdystä pyörähuollosta 40 €.', cash: -40 },
    { title: 'Fölin kausilippu', text: 'Maksa 50 € bussimatkoistasi Naantalin Föli-linjoilla 6 ja 7.', cash: -50 },
    { title: 'Kultarannan puutarhakierros', text: 'Siirry Kultarannan puutarhan ruutuun.', move: 25 },
    { title: 'Vierasvenesataman hyvitys', text: 'Saat Naantalin vierasvenesataman venepaikasta 90 € takaisin.', cash: 90 },
    { title: 'Vara-avain Naantalin satamasta', text: 'Naantalin sataman postista löytyi vara-avain. Säilytä kortti ja käytä se vapautuaksesi vankilasta.', pardon: true },
    { title: 'Myrsky Naantalin rannassa', text: 'Maksa 65 € myrskyn jälkien siivoamiseen Naantalin rannassa.', cash: -65 },
    { title: 'Juspen seltserit 😂😂', text: 'Juspe sanoi ottaneensa pari. Pesukarhu palautti tölkit ja toi sulle 45 € pantteja.', cash: 45, image: 'pantti' },
    { title: 'Lokin kotiinkuljetus', text: 'Tilasit kolme pizzaa rantaan. Lokki kuittasi tilauksen toimitetuksi. Maksat 45 €.', cash: -45, image: 'pizza' },
    { title: 'Akku loppui', text: 'Kännykästä loppui akku. Ostit uuden laturin ja löysit vanhan repusta.', cash: -50, image: 'charger' },
    { title: 'Palkkapäivä', text: 'Kesätyöpaikka maksoi viimein viime kesän sunnuntailisät.', cash: 100 },
    { title: 'Huppari pesuun', text: 'Tyhjensit taskut. Löysit kuitin, purkan ja kaksi kaksikymppistä.', cash: 40 },
    { title: 'Tuli tuplana', text: 'Tilasit pizzan kahdesti. Kuski kysyi, onko teillä juhlat. Ei ole.', cash: -30 },
    { title: 'Pihaparkki', text: 'Joku maksoi siitä, että sai jättää autonsa sun pihaan festareiden ajaksi.', cash: 45 },
    { title: 'Vielä yks jakso', text: 'Nukahdit puhelin kädessä ja tilasit vahingossa koko kauden.', cash: -25 },
    krouvi,
    { title: '”Heitä toi pois”', text: 'Juspe luuli sitä kauppakuitiks. Se oli panttikuitti.', cash: 80, image: 'kkona-kuitti' },
    { title: 'Live jäi päälle', text: '300 ihmistä katto ku nukuit eteisessä. Yks makso siitä, ettet herää.', cash: 60, image: 'kkona-live' },
    { title: 'Vielä yhen kerkee', text: 'Kävit kioskilla. Laiva lähti. Reppu on nyt Ruotsissa.', cash: -90, image: 'kkona-laiva' },
  ],
};

const islandDecks = {
  event: decks.event.map((card, index) => index === 2
    ? { title: 'Rymättylän silakkabingon päävoitto', text: 'Silakka, jonka numerot osuvat kohdalleen. Saat 75 €.', cash: 75 }
    : card),
  post: decks.post.map((card, index) => index === 2
    ? { title: 'Velkuan laiturille tullut ylläripaketti', text: 'Paketista löytyi 40 € ja yksinäinen villasukka.', cash: 40 }
    : card),
};

export const decksFor = map => map === 'islands' ? islandDecks : decks;
