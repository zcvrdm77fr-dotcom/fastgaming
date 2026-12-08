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
  ],
};
