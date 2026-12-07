# fastgaming

## Kortteli

**[Pelaa Korttelia selaimessa](https://zcvrdm77fr-dotcom.github.io/fastgaming/kortteli/)**

Ostatko Kallion heti vai säästätkö Kaivopuistoon? Kortteli on suomenkielinen kiinteistöpeli 2–4 pelaajalle. Kierrä 28 ruudun Helsinki-lautaa, kerää vuokraa, rakenna taloja ja neuvottele tonttikaupoista.

[![Korttelin Helsinki-lauta, nopat ja neljä pelaajaa](kortteli/pelipoyta.webp)](https://zcvrdm77fr-dotcom.github.io/fastgaming/kortteli/)

### Pelitavat

- **Yksin.** Avaa pelilinkki ja heitä noppia. Vastassa on kolme bottia.
- **Yhdessä samalla laitteella.** Avaa **Pelivalikko → Uusi paikallispeli**. Valitse pelaajamäärä ja vaihda kavereiden ohjaukseksi **Ihminen**.
- **Eri laitteilla.** Käynnistä alla oleva Node-palvelin, luo verkkohuone ja jaa kavereille sen osoite ja huonekoodi. GitHub Pagesissa voi pelata yksin ja samalla laitteella.

### Käynnistä verkkopeli

Tarvitset Node.js 20:n tai uudemman. Erillisiä riippuvuuksia ei tarvitse asentaa.

```sh
git clone https://github.com/zcvrdm77fr-dotcom/fastgaming.git
cd fastgaming/kortteli
npm start
```

Avaa isäntäkoneella `http://localhost:3000`. Samassa Wi-Fi-verkossa kaverit avaavat isäntäkoneen lähiverkko-osoitteen portissa `3000`. Säännöt, testit ja tarkemmat huoneohjeet löytyvät [pelin README:stä](kortteli/README.md).

Pelin koodi ja kuvitus on julkaistu [MIT-lisenssillä](kortteli/LICENSE).
