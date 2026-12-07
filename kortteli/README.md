# Kortteli

Suomenkielinen kiinteistöpeli 2–4 pelaajalle Naantalin saaristossa. Osta Hollit, neuvottele Ukko-Pekasta tai kerää Muumimaailman vuokrat. Viluluoto on 28 ruudun laudan kallein tontti: hinta 480 €, perusvuokra 48 € ja hotellin vuokra 576 €.

![Naantalin saaristolauta ja pelaajien vuoronäkymä](pelipoyta.webp)

## Pelaa heti

**[Avaa peli GitHub Pagesissa](https://zcvrdm77fr-dotcom.github.io/fastgaming/kortteli/)** ja valitse **Heitä noppia**. Voit pelata botteja vastaan tai samalla laitteella kavereiden kanssa.

Jos haluat pelata ilman verkkoyhteyttä, [lataa arkisto](https://github.com/zcvrdm77fr-dotcom/fastgaming/archive/refs/heads/main.zip), pura se ja avaa `kortteli/index.html` selaimessa. Ensimmäinen peli alkaa valmiiksi sinulla ja kolmella botilla. **Pelivalikko → Uusi paikallispeli** vaihtaa pelaajamäärää, nimiä ja botteja. Samalla laitteella voi pelata myös useampi ihminen. Peli tallentaa tilanteen selaimeen, kun selain sallii paikallisen tallennuksen.

## Pelaa kavereiden kanssa eri laitteilla

Tarvitset palvelimelle Node.js 20:n tai uudemman. Peli käyttää Noden mukana tulevia kirjastoja, joten paketteja ei tarvitse asentaa.

```sh
git clone https://github.com/zcvrdm77fr-dotcom/fastgaming.git
cd fastgaming/kortteli
npm start
```

1. Avaa pelin osoite selaimessa. Isäntäkoneella se on `http://localhost:3000`. Lähiverkossa käytä isäntäkoneen lähiverkko-osoitetta ja porttia `3000` myös omassa selaimessasi, jotta kopioitu kutsulinkki toimii kavereillakin.
2. Valitse **Pelivalikko → Pelaa verkossa → Luo huone**. Jaa kutsulinkki tai pelin osoite ja kuusimerkkinen huonekoodi.
3. Kun huoneessa on 2–4 pelaajaa, isäntä valitsee **Aloita verkkopeli**. Internetin yli pelattaessa Node-palvelimen osoitteen on oltava kaikkien pelaajien tavoitettavissa.

Palvelin ratkaisee heitot ja tarkistaa siirrot. Se säilyttää huoneet oletuksena `data/`-kansiossa, joten peli jatkuu myös palvelimen uudelleenkäynnistyksen jälkeen. Osoitteen, portin ja tallennuskansion voi asettaa ympäristömuuttujilla `HOST`, `PORT` ja `DATA_DIR`. Käytä yhtä palvelinprosessia tallennuskansiota kohden. Seitsemän päivää ilman siirtoja ollut huone vanhenee. Sama selain muistaa viimeisimmän huonepaikan. Huoneesta poistuminen pelivalikon kautta luovuttaa käynnissä olevan pelin.

Pelivalikon vieressä oleva **3D** kallistaa laudan. Pienellä näytöllä suurennuslasi avaa vieritettävän lähikuvan. Valitse ruutu nähdäksesi sen hinnan, vuokran ja seuraavan rakennuksen tuoton.

## Säännöt lyhyesti

- Jokainen aloittaa 1 500 eurolla. Heitä kahta noppaa. Tuplilla heität uudelleen, mutta kolmannet peräkkäiset tuplat vievät putkaan. Saat 200 € kierroksesta ja voit ostaa vapaan tontin, jolle saavut.
- Muiden omistamilla tonteilla maksat vuokraa. Koko väriryhmä kaksinkertaistaa perusvuokran. Valitse **Omistukset** ja tontti rakentaaksesi enintään yhden talon vuorossa ja kolme taloa tontille. Kolmen talon jälkeen voit avata hotellin. Hotellilla vuokra on kaksitoista kertaa perusvuokra.
- **Kauppa** avaa mahdollisuuden tarjota rahaa toisen pelaajan rakentamattomasta kohteesta. Myyjä voi hyväksyä tai hylätä tarjouksen.
- Sattumakortit, verot ja putka vaikuttavat kassaan ja vuoroihin. Näet yksittäisen ruudun tiedot valitsemalla sen laudalta.
- Jos käteinen ei riitä pakolliseen maksuun, pelaaja menee konkurssiin. Viimeinen jäljelle jäänyt voittaa. Muuten peli päättyy 30 kierrokseen, ja suurin käteisen, tonttien ja rakennusten yhteisarvo voittaa. Tasatulos jaetaan.

## Kehitys

```sh
npm test
```

`game.js` sisältää selaimen ja palvelimen yhteiset säännöt sekä botit. `app.js`, `style.css` ja `index.html` muodostavat käyttöliittymän. `art.js` piirtää ruutujen ja pelinappuloiden pienoismallit. `server.js` tarjoaa huoneet ja palvelee pelitiedostoja. `test/` sisältää sääntötestit, sadan kokonaisen bottipelin simulaation ja palvelimen integraatiotestin.

Koodi ja pelin oma kuvitus on julkaistu [MIT-lisenssillä](LICENSE). Barlow Condensed -otsikkofontti käyttää [SIL Open Font License -lisenssiä](fonts/OFL.txt).

