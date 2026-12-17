# Harbor & Deed

Harbor & Deed is an original property-trading browser game set in Naantali, Finland. Two to eight players share a 36-space board, buy and develop deeds, negotiate deals, and race to become the last solvent player. The game uses a custom visual identity and a compact layout designed for small screens.

![Harbor & Deed Naantalissa](pelipoyta.webp)

## Pelaa selaimessa

Avaa [Harbor & Deed GitHub Pagesissa](https://zcvrdm77fr-dotcom.github.io/fastgaming/harbor-and-deed/public/?v=1.5.0). Valitse **Luo huone**, jaa kutsulinkki ja aloita peli, kun vähintään yksi kaveri on liittynyt.

GitHub Pages käyttää FastFishin-Supabasen `harbor-rooms`-toimintoa. Pelaajat liittyvät ilman käyttäjätiliä. Palvelin tarkistaa pelipaikan tunnisteen ja tallentaa siirrot PostgreSQL:n `harbor_deed`-skeemaan. Selain hakee muutokset noin kahden sekunnin välein. Huoneen vetäjä voi valita Classic- tai Saaristokierros-kartan ja muuttaa sääntöjä ennen pelin alkua. Yksityiseen huoneeseen tarvitaan koko kutsulinkki. Julkiset aulat näkyvät **Avoimet huoneet** ‑listassa.

Muumimailma Stashin pottiasetus ohjaa verot, sakot ja muut pankille oikeasti maksetut rahat potiksi. Pelaajien keskinäiset vuokrat ja kauppamaksut menevät edelleen suoraan maksun saajalle. Ruudulle saapuva pelaaja saa potin.

## Run locally

Asenna **Node.js 24 LTS** ja aja tämä komento `harbor-and-deed`-kansiossa:

```sh
npm start
```

1. Avaa [http://localhost:3000](http://localhost:3000) ja paina **Luo huone**. Pelaajanimi on valinnainen.
2. Jaa aulassa näkyvä kutsulinkki. Kaveri avaa linkin ja painaa **Liity huoneeseen**. Huonekoodin voi myös kirjoittaa käsin.
3. Paina aulassa **Aloita peli**, kun huoneessa on vähintään kaksi pelaajaa. Sama kutsulinkki palauttaa pelaajan paikalleen, kun hän käyttää samaa selainprofiilia.

Jos pelaatte samalla lähiverkolla, avaa pelipöytä palvelinkoneen lähiverkko-osoitteella ennen linkin jakamista. Toiseen laitteeseen tarvitaan tämän laitteen saavutettavissa oleva osoite. Samalla koneella voit testata vieraspaikkaa toisella selainprofiililla tai yksityisikkunassa.

The app uses Node.js built-ins with zero third-party runtime dependencies. Run `npm test` to verify the rules and synchronization. Use `npm run dev` to restart the process when loaded server or shared modules change. Refresh the browser to see frontend edits.

## Railway-julkaisu

Yhdistetty palvelu käynnistyy repon juuresta komennolla `npm start`. Railway-palvelun lähde on repon `main`-haara, ja sen Docker-koonnin juurihakemisto voi olla `/` tai nykyisen Kortteli-palvelun `/kortteli`. Kumpikin käynnistää yhteisen palvelimen. Nykyinen verkkotunnus, portti ja tallennuslevy säilytetään.

Korttelin reitit pysyvät palvelimen juuressa. Harbor & Deedin reitit ovat osoitepolussa `/harbor-and-deed`. Pelien tallenteet ovat eri tiedostoissa. Jos Railway ilmoittaa liitetyn levyn muuttujassa `RAILWAY_VOLUME_MOUNT_PATH`, Harbor & Deed tallentaa sen `harbor-and-deed/`-alikansioon. `HARBOR_DB_PATH` asettaa tarvittaessa erillisen SQLite-polun. Palvelulle riittää yksi instanssi.

Tarkista julkaisun jälkeen `/api/status` (Kortteli), `/harbor-and-deed/healthz` (Harbor & Deed), ja kokeile Pagesin kutsulinkkiä eri selainprofiileista.

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Network listener. Set `127.0.0.1` for local-only play. |
| `PORT` | `3000` | HTTP port. |
| `DB_PATH` | `data/harbor.sqlite` | SQLite database under the project directory by default. Use a persistent absolute path in production or `:memory:` for disposable play. |
| `PUBLIC_ORIGIN` | The request host on a direct connection | Canonical origin for browser requests. Set this when using an HTTPS reverse proxy or custom domain. |
| `MAX_ROOMS` | `500` | Maximum retained rooms per instance. Size the instance for expected traffic and raise this only after measuring it. |
| `TRUST_PROXY` | Off | Set to `1` only behind a trusted proxy that appends the true client address as the final `X-Forwarded-For` entry. The app uses that address for IP-level rate limits. |

The server persists accepted actions before broadcasting them. SQLite uses WAL and full synchronization. Back up the entire persistent volume with a storage snapshot or use SQLite's online backup facilities. Restore backups with the service stopped and restrict access to the database directory. Disconnected lobbies, finished rooms, and in-progress rooms expire after one, three, and seven days since their last accepted player request, respectively. Room presence exists in memory and rebuilds on reconnect.

## GitHub Pagesin huonepalvelu

Palvelintoiminto käyttää samaa pelimoottoria kuin paikallinen Node-palvelin. Tietokannan rivin lukitus estää kahta samanaikaista siirtoa muuttamasta samaa vuoroa. Huoneen ajastin ja botit etenevät, kun huoneeseen yhdistetyt selaimet hakevat tilannetta. Tyhjäksi jääneet huoneet vanhenevat automaattisesti ja niiden tallenteet poistetaan seuraavan huoneen luonnin yhteydessä.

Aja `supabase/migrations/*_harbor_multiplayer_rooms.sql` kohdeprojektin tietokannassa kerran. Julkaise `harbor-and-deed/`-kansiosta Supabase CLI:llä `supabase functions deploy harbor-rooms --project-ref PROJECT_REF`. Asetus `verify_jwt = false` sallii tilittömän liittymisen. Toiminto tarkistaa pelipaikan salaisen tunnisteen itse. Projektia vaihtaessa päivitä palveluosoite tiedostossa `public/app.js` ja Pages-sivuston alkuperä toiminnon `index.js`-tiedostossa.

## Play

- **Move clockwise.** By default everyone starts with €1,500 and receives €200 for passing LÄHTÖ in the upper-left corner. Doubles earn another roll. Three consecutive doubles send you directly to Vankila.
- **Buy and auction.** Buy an unowned deed when you land there or put it up for auction when auctions are enabled. Anyone still in the auction can bid immediately. Bidding starts at €10 with a minimum raise of €10. Each valid bid restarts a shared five-second clock. Passing removes a player from that auction. The bank retains an unsold deed.
- **Collect and build.** Another player landing on an unmortgaged deed pays rent. A complete color group doubles undeveloped property rent. Build and sell improvements evenly across the group. Build level five converts four houses to a hotel. Transport rent starts at €25 and doubles for each additional transport deed you hold. Utility rent is four times the landing roll for one utility or ten times the roll when you own both.
- **Trade and mortgage.** Offer cash or deeds even during another player’s turn. The leading bid stays reserved. Sell a deed by offering it for cash. Sell all improvements in a group before trading or mortgaging one of its deeds. A mortgage pays half the deed's price. Releasing it costs that principal plus 10%, rounded up to a whole euro. Mortgaged deeds may be traded with their mortgages attached.
- **Leave Vankila.** Pay €50, play a Vara-avain from Posti, or roll doubles. On a third failed attempt, pay bail and move with that same roll. Visiting Vankila through regular movement carries no penalty.
- **Draw cards.** Yllätys and Posti have separate shuffled decks with fictional events set in Naantali. Draws can move you, charge you, grant cash, or provide a Vara-avain. The activity feed records the result.
- **Settle debts and win.** You can declare bankruptcy at any time using Konkurssi and confirming your choice. Sell improvements back to the bank for half their build cost, mortgage deeds, or trade for cash. A debt settles automatically once the debtor can pay. If they declare bankruptcy or the debt timer expires, they are eliminated. A player creditor receives the remaining cash and deeds. Bank debts send deeds back to the bank. The last active player wins.
- **Keep the game moving.** Ordinary decisions allow 150 seconds. Auctions open with five seconds on the clock. When a timer expires, the game advances, auctions the available deed, closes the auction, or resolves an unpaid debt. Three missed opening rolls eliminate a player. A fresh roll resets their idle count.

Click the dice or **Heitä noppia** on your turn. **Yllätys** and **Posti** open the deck descriptions. The activity log and chat are below the dice. Select a board space for its deed, purchase price, rent schedule, and available actions. **Omat omistukset** lists your deeds. On small screens, use the magnifying glass to zoom and pan. **Laudan ruudut** lists all spaces in play order and makes them easier to read on small screens.

## Repository layout

| Path | Role |
| --- | --- |
| `public/index.html`, `public/style.css`, `public/app.js` | Interface, responsive board, room lobby, controls, chat, and state updates |
| `../kortteli/shared/` | Shared board styles, icons and harbor illustration. Keep this folder alongside the game when hosting the frontend. |
| `public/board.js` | Shared board definition, name and valuation order, tile metadata, and token styles |
| `public/game.js`, `public/cards.js` | Authoritative rules and themed event decks |
| `public/options.js` | Lobby defaults, room settings, and map catalogue |
| `server/index.js` | Room service, authenticated HTTP commands, live SSE snapshots, rate limits, timers, and SQLite persistence |
| `test/` | Deterministic gameplay tests and real HTTP/SSE integration tests |

## How Node.js multiplayer state stays consistent

- **Room and seat access.** The app creates an unlisted, randomly generated invite code. Anyone with that code can claim an open lobby seat. The link does not give access to an existing seat. The browser saves a separate random seat credential, sends it in an authorization header, and the server stores only its hash.
- **Authoritative rules.** Only the server rolls dice, reveals cards, transfers cash and deeds, and advances turns. The server validates the caller, phase, ownership, cash, and revision before applying an action. Concurrent or repeated actions against the same revision cannot both succeed.
- **Live updates.** Authenticated server-sent events carry snapshots and presence. On reconnect the server sends current state. Chat updates use a separate sequence so chatting does not invalidate a pending gameplay revision.
- **Single writer.** One process owns the room timer and in-memory state, and commits each snapshot to SQLite before broadcasting. Horizontal scaling would require shared room ownership, timed transitions, and cross-instance event delivery.
- **Test coverage.** `npm test` exercises the exact board order, buying and renting, developments, mortgages, auctions, trading out of debt, Vankila, cards, and elimination. The integration test opens live streams for separate clients, joins a six-player room, creates and joins with optional names, rejects an extra seat and unauthorized actions, checks duplicate-action handling and chat, and reconnects after restarting the Node process.

The Upi card uses the supplied meme image. The gull card uses an original AI-generated image.
