# FastGaming · Naantalin pelit

Ostatko Hollit heti vai säästätkö Viluluotoon? FastGamingissa on kaksi suomenkielistä kiinteistöpeliä. Molemmat toimivat selaimessa ilman asennusta tai käyttäjätiliä.

**[Avaa pelivalikko ↗](https://nlimonopoly.space/)**

| [Pelaa Harbor & Deediä](https://nlimonopoly.space/harbor-and-deed/public/) | [Pelaa Korttelia](https://nlimonopoly.space/kortteli/) |
| :--- | :--- |
| [![Harbor & Deedin pelilauta ja pelaajalista](https://raw.githubusercontent.com/zcvrdm77fr-dotcom/fastgaming/main/harbor-and-deed/pelipoyta.webp)](https://nlimonopoly.space/harbor-and-deed/public/) | [![Korttelin saaristolauta ja neljä pelaajaa](https://raw.githubusercontent.com/zcvrdm77fr-dotcom/fastgaming/main/kortteli/pelipoyta.webp)](https://nlimonopoly.space/kortteli/) |
| **Omilla laitteilla.** Luo verkkohuone 2–8 pelaajalle tai pelaa yksin 1–5 bottia vastaan. | **Samalla laitteella.** Jaa pelilauta 2–4 pelaajan kesken. Voit täyttää vapaat paikat boteilla. |
| Valitkaa Perinteinen tai Saaristokierros ja sopikaa omat säännöt. | Valitse 12, 20 tai 30 kierrosta. Lopussa ratkaisee koko omaisuuden arvo. |

## Harbor & Deed

**Kavereiden kanssa**

1. Valitse **Luo huone** ja avaa **Huoneasetukset**. Oletuksena mukaan mahtuu kuusi pelaajaa. Jos teitä on enemmän, nosta pelaajaraja kahdeksaan.
2. Pidä **Yksityinen huone** valittuna. Paina **Kopioi kutsulinkki** tai näytä aulan QR-koodi kavereille. Yksityiseen huoneeseen tarvitaan koko linkki.
3. Kaverit avaavat kutsun ja painavat **Liity huoneeseen**. Kun kaikki näkyvät aulassa, paina **Aloita peli**.

Jos haluat palata peliin välilehden sulkemisen jälkeen, valitse huonetta luodessasi tai siihen liittyessäsi **Muista verkkopelin pelipaikka tällä laitteella 7 päivää**. Pelkkä kutsulinkki ei palauta omaa paikkaasi.

**Yksin**

Valitse bottien määrä ja paina **Pelaa botteja vastaan**. Jos peli jää kesken, valitse **Tallenna ja poistu**. Samalla selaimella pääset takaisin painamalla **Jatka bottipeliä**.

## Kortteli

Ensimmäisellä pelikerralla vastassasi on kolme bottia. Voit heittää noppia heti. Jos pelaatte porukalla, avaa **Pelivalikko → Uusi paikallispeli**, valitse pelaajamäärä ja vaihda jokaisen kaverin ohjaukseksi **Ihminen**.

Viluluoto on 28 ruudun laudan kallein tontti. Se maksaa 480 €, mutta huutokauppa alkaa 240 eurosta. Jos muilla on käteinen vähissä, voit saada tontin puoleen hintaan. Hotellilla sen vuokra nousee 576 euroon.

Viimeinen konkurssin välttänyt pelaaja voittaa. Jos kierrokset loppuvat ensin, peli laskee yhteen jokaisen pelaajan käteisen, tontit ja rakennukset.

## Käynnistä molemmat pelit omalla koneella

Asenna **Git** ja **Node.js 24.x**. Node.js:n mukana tulee npm. Erillisiä paketteja ei tarvitse asentaa.

```sh
git clone https://github.com/zcvrdm77fr-dotcom/fastgaming.git
cd fastgaming
npm start
```

Jätä palvelin käyntiin ja avaa [Kortteli](http://localhost:3000/) tai [Harbor & Deed](http://localhost:3000/harbor-and-deed/). Pysäytä palvelin painamalla **Ctrl+C**.

### Pelaa Korttelia lähiverkossa

Yhdistä laitteet samaan verkkoon ja avaa peli palvelinkoneen lähiverkko-osoitteella. Jos koneen osoite on esimerkiksi `192.168.1.20`, avaa Kortteli osoitteessa `http://192.168.1.20:3000/`. Valitse **Kutsu kaveri → Luo huone → Kopioi kutsulinkki**. Kun muut ovat liittyneet, paina **Aloita verkkopeli**. Osoite `localhost` viittaa aina pelaajan omaan laitteeseen.

### Lähdekoodi ja testit

Pelaajaohjeet kuvaavat [julkaistua sivustoa](https://nlimonopoly.space/). Sen tiedostot ovat [`gh-pages`-haarassa](https://github.com/zcvrdm77fr-dotcom/fastgaming/tree/gh-pages). Kloonaus valitsee oletuksena [`main`-haaran](https://github.com/zcvrdm77fr-dotcom/fastgaming/tree/main), josta yllä olevat kuvat ovat. Harbor & Deedin erillistä bottipeliä pääset pelaamaan [suoraan selaimessa](https://nlimonopoly.space/harbor-and-deed/public/).

Valitse testi ja aja sen komento repon juuresta.

| Mitä haluat testata? | Komento | Lisätietoja |
| --- | --- | --- |
| Molemmat pelit | `npm test` | [Yhteinen palvelin](railway.mjs) |
| Harbor & Deed | `npm --prefix harbor-and-deed test` | [Huoneet ja pelisäännöt](harbor-and-deed/README.md) |
| Kortteli | `npm --prefix kortteli test` | [Pelilogiikka ja palvelin](kortteli/README.md) |

## Lisenssit ja tietosuoja

Korttelin koodi ja oma kuvitus on julkaistu [MIT-lisenssillä](kortteli/LICENSE). Barlow Condensed -fonttia koskee [SIL Open Font License](kortteli/fonts/OFL.txt).

[Tietosuoja ja evästeet](https://nlimonopoly.space/tietosuoja.html) · [Ilmoita virheestä GitHubissa](https://github.com/zcvrdm77fr-dotcom/fastgaming/issues)
