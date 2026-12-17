# Kortteli

Suomenkielinen kiinteistöpeli 2–4 pelaajalle Naantalin saaristossa. Osta Hollit, neuvottele Ukko-Pekasta tai kerää Muumimaailman vuokrat. Viluluoto on 28 ruudun laudan kallein tontti: hinta 480 €, perusvuokra 48 € ja hotellin vuokra 576 €.

![Naantalin saaristolauta ja pelaajien vuoronäkymä](pelipoyta.webp)

## Pelaa heti

**[Avaa peli GitHub Pagesissa](https://zcvrdm77fr-dotcom.github.io/fastgaming/kortteli/)** ja valitse **Heitä noppia**. Voit pelata botteja vastaan, jakaa saman laitteen tai kutsua kaverit omilta laitteiltaan.

Jos haluat pelata ilman verkkoyhteyttä, [lataa arkisto](https://github.com/zcvrdm77fr-dotcom/fastgaming/archive/refs/heads/main.zip), pura se ja avaa `kortteli/index.html` selaimessa. Ensimmäinen peli alkaa valmiiksi sinulla ja kolmella botilla. **Pelivalikko → Uusi paikallispeli** vaihtaa pelaajamäärää, nimiä ja botteja. Samalla laitteella voi pelata myös useampi ihminen. Peli tallentaa tilanteen selaimeen, kun selain sallii paikallisen tallennuksen.

## Pelaa kavereiden kanssa eri laitteilla

1. Paina pelipöydällä **Kutsu kaveri**, kirjoita nimesi ja valitse 12, 20 tai 30 kierrosta. Paina **Luo huone**.
2. Paina **Kopioi kutsulinkki** ja lähetä se kavereille. Kaveri avaa linkin, kirjoittaa nimensä ja painaa **Liity peliin**. Myös kuusimerkkisellä huonekoodilla voi liittyä.
3. Kun kaikki näkyvät aulassa, isäntä painaa **Aloita verkkopeli**. Mukaan mahtuu 2–4 pelaajaa. Samalla selaimella voi palata omalle paikalle myös sivun sulkemisen jälkeen.

GitHub Pages tarjoaa pelilaudan ja Railway ylläpitää huoneita. Verkossa palvelin heittää nopat, tarkistaa vuorot ja tallentaa jokaisen hyväksytyn siirron pysyvälle levylle. Huone vanhenee seitsemän päivän kuluttua viimeisestä siirrosta.

## Oma palvelin

Tarvitset palvelimelle Node.js 20:n tai uudemman. Peli käyttää Noden mukana tulevia kirjastoja, joten paketteja ei tarvitse asentaa.

```sh
git clone https://github.com/zcvrdm77fr-dotcom/fastgaming.git
cd fastgaming/kortteli
npm start
```

Avaa `http://localhost:3000`. Lähiverkossa avaa peli isäntäkoneen lähiverkko-osoitteella, jotta sama osoite toimii jaetussa kutsussa. Palvelin tallentaa oletuksena kansioon `data/`. Käytä yhtä prosessia kutakin tallennuskansiota kohden. Voit asettaa osoitteen, portin ja tallennuskansion muuttujilla `HOST`, `PORT` ja `DATA_DIR`.

Railwayn Docker-julkaisu käynnistää Korttelin ja Harbor & Deedin samassa palvelussa. Palvelun juureksi käy sekä koko repo että `kortteli/`. Alikansion Dockerfile hakee yhteisen käynnistimen ja Harbor & Deedin samasta GitHub-commitista muuttujan `RAILWAY_GIT_COMMIT_SHA` avulla. Pelkästä alikansiosta tehdyssä paikallisessa Docker-koonnissa voit antaa halutun commitin samalla build-argumentilla. Liitä pysyvä levy polkuun `/data`. Palvelin käyttää Railwayn ilmoittamaa levyn liitospolkua. Jos julkaiset oman Pages-version, aseta palvelimen osoite `index.html`-tiedoston `kortteli-api`-kenttään ja Pages-sivuston alkuperä palvelimen `CORS_ORIGINS`-muuttujaan. Saat palvelun tilan osoitteesta `/api/status`.

Pelivalikon vieressä oleva **3D** kallistaa laudan. Pienellä näytöllä suurennuslasi avaa vieritettävän lähikuvan. Valitse ruutu nähdäksesi sen hinnan, vuokran ja seuraavan rakennuksen tuoton.

## Pelipöydän seuraaminen

**Satamasta kuultua** näyttää uusimman tapahtuman. Laudan keskellä olevasta **Sataman lokikirjasta** näet edelliset heitot, ostot ja maksut. Noppia painamalla voit heittää omalla vuorollasi. **Sattuma** avaa korttien ohjeen ja **Viluluoto** tontin tiedot. Pienellä näytöllä pelaajakassat pysyvät vierittäessä näytön yläreunassa. Paina pelaajan nimeä nähdäksesi, mitkä kohteet hän omistaa.

Säädä nappuloiden liikkumisnopeutta kohdasta **Pelivalikko → Asetukset**. Oletus on **Reipas**, ja valinta tallentuu tähän selaimeen myös verkkopeliä varten.

Vie hiiri tontin päälle tarkistaaksesi vuokran tai napauta ruutua avataksesi omistuskortin. Yläpalkin kaiuttimesta saat nopille ja kolikoille äänet. Jos laitteessa on käytössä vähennetty liike, nappulat ja saldot päivittyvät suoraan.

## Säännöt lyhyesti

- Jokainen aloittaa 1 500 eurolla. Heitä kahta noppaa. Tuplilla heität uudelleen, mutta kolmannet peräkkäiset tuplat vievät putkaan. Saat 200 € kierroksesta ja voit ostaa vapaan tontin, jolle saavut.
- Muiden omistamilla tonteilla maksat vuokraa. Koko väriryhmä kaksinkertaistaa perusvuokran. Valitse **Omistukset** ja tontti rakentaaksesi enintään yhden talon vuorossa ja kolme taloa tontille. Kolmen talon jälkeen voit avata hotellin. Hotellilla vuokra on kaksitoista kertaa perusvuokra.
- Vapaan tontin voi laittaa **huutokauppaan**. Lähtötarjous on puolet ostohinnasta ylöspäin lähimpään kymmeneen euroon pyöristettynä. Kuka tahansa mukana oleva voi korottaa vähintään 10 €. Yhteinen viiden sekunnin aika alkaa alusta jokaisesta tarjouksesta. Jos kaikki vetäytyvät ennen ensimmäistä tarjousta, tontti jää pankille.
- **Kauppa** antaa tarjota rahaa, omaa tonttia tai molempia toisen pelaajan rakentamattomasta kohteesta. Voit tehdä tarjouksen myös muiden vuoroilla. Myyjä voi hyväksyä tai hylätä tarjouksen.
- Sattumakortit, verot ja putka vaikuttavat kassaan ja vuoroihin. Näet yksittäisen ruudun tiedot valitsemalla sen laudalta.
- Voit valita **Konkurssi** milloin tahansa ja vahvistaa luopumisen. Jos käteinen ei riitä pakolliseen maksuun, pelaaja menee konkurssiin. Viimeinen jäljelle jäänyt voittaa. Muuten peli päättyy valittuun kierrosmäärään, ja suurin käteisen, tonttien ja rakennusten yhteisarvo voittaa. Tasatulos jaetaan.

## Kehitys

```sh
npm test
```

`game.js` sisältää selaimen ja palvelimen yhteiset säännöt sekä botit. `app.js`, `style.css` ja `index.html` muodostavat käyttöliittymän. Kansiossa `shared/` ovat Korttelin ja Harbor & Deedin yhteiset kuvakkeet, lautatyylit ja satamakuva. `art.js` piirtää 3D-näkymän pienoismallit ja pelaajahahmot. `server.js` tarjoaa huoneet ja palvelee pelitiedostoja. `test/` sisältää sääntötestit, sadan kokonaisen bottipelin simulaation ja palvelimen integraatiotestin.

Koodi ja pelin oma kuvitus on julkaistu [MIT-lisenssillä](LICENSE). Mukana toimitettu Barlow Condensed -fontti käyttää [SIL Open Font License -lisenssiä](fonts/OFL.txt).

