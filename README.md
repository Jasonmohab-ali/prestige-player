# Prestige Player

Videospeler voor React en gewone JavaScript. Eén speler met dezelfde knoppen en functies voor Cloudflare Stream, YouTube, Loom, Vimeo, HLS, mp4 en audio.

Nagebouwd op basis van wat Presto Player publiek laat zien en documenteert. Er is geen code van Presto Player gebruikt. Wat wel en niet is overgenomen staat in [docs/functies.md](docs/functies.md).

## Kopiëren tegenhouden

Video's op Cloudflare krijgen een kopieerslot: ze komen in versleutelde stukjes binnen, zonder link die iemand uit de ontwikkelaarstools kan halen, met een kijkcode in beeld om een lek terug te vinden. Het werkt via de Worker en het beheer, met `RemotePlayer`, `<prestige-player media="…">` of het iframe. Een `PrestigePlayer` met een losse `src` is niet beveiligd. Hoe het werkt en wat het niet tegenhoudt staat in [docs/cloudflare.md](docs/cloudflare.md#kopieerslot).

## Installeren

```bash
npm install github:MHBL-WORLD/prestige-player
```

## Gebruiken in React

```tsx
import { PrestigePlayer } from 'prestige-player';
import 'prestige-player/styles.css';

<PrestigePlayer
  src="https://customer-CODE.cloudflarestream.com/VIDEO_ID/manifest/video.m3u8"
  title="Les 1"
  chapters={[{ time: 0, title: 'Begin' }, { time: '1:20', title: 'Oefening' }]}
  preset="course"
/>
```

In `src` mag een gewone link van YouTube, Loom of Vimeo staan. De speler herkent de dienst zelf.

### Functies aanzetten

`options` past alleen aan wat je noemt. Alle mogelijkheden staan met uitleg in [src/core/types.ts](src/core/types.ts).

```tsx
<PrestigePlayer
  src="https://youtu.be/VIDEO_ID"
  options={{
    skin: 'pill',
    style: { brandColor: '#1f5fbf', logo: '/logo.svg' },
    behavior: { savePosition: true, stickyOnScroll: true },
    emailCapture: { enabled: true, at: 20, headline: 'Verder kijken?' },
    callToAction: { enabled: true, at: 100, headline: 'Meedoen?', link: '/aanbod' },
    watermark: { enabled: true, text: '{email}' },
  }}
  viewer={{ email: gebruiker.email }}
  onEmail={async (email, videoId) => { await opslaan(email, videoId); }}
/>
```

### Instellingen voor de hele website

```tsx
<PrestigeProvider
  media={{ intro: { src: '...', title: 'Introductie' } }}
  defaults={{ style: { brandColor: '#1f5fbf', logo: '/logo.svg' } }}
  analytics={[googleAnalytics(), reportTo('https://video.jouwdomein.nl/api/views')]}
>
  <PrestigePlayer mediaId="intro" />
</PrestigeProvider>
```

Geef vaste waarden mee die buiten het component staan, zodat de spelers niet onnodig opnieuw tekenen.

### Overige onderdelen

| Onderdeel | Doet |
| --- | --- |
| `<Playlist items={[...]} />` | Lijst met video's en aftellen naar de volgende |
| `<Popup buttonText="Bekijk" src="..." />` | Video in een venster over de pagina |
| `<Timestamp time="1:20" />` | Tekstlink die de video naar een moment laat springen |
| `<VideoSchema ... />` | Gegevens over de video voor Google |
| `<VideoReport stats={...} />` | Grafiek met het punt waar kijkers afhaken |
| `findPlayer('intro')` | Speler vanuit eigen code bedienen: `play()`, `pause()`, `seek(30)` |

Voor Engelse knoppen geef je `labels={english}` mee aan `PrestigeProvider`.

## Gebruiken zonder React

`npm run build` maakt `dist/standalone/`. Zet beide bestanden op je server.

```html
<script type="module" src="/prestige-player.js"></script>

<prestige-player src="https://www.loom.com/share/VIDEO_ID" preset="simple"></prestige-player>
<a href="#" data-prestige-seek="1:20">Ga naar 1:20</a>
```

Meer instellingen gaan als JSON in het attribuut `config`, of via `import { mount } from '/prestige-player.js'`.

## E-mails, kijkcijfers en afgeschermde video

Daarvoor is een Cloudflare Worker meegeleverd. Zie [docs/cloudflare.md](docs/cloudflare.md).

## Beheer

De Worker heeft een eigen beheer op `/beheer`. Daar voeg je video's toe, maak je stijlen met een direct voorbeeld ernaast en bekijk je kijkcijfers en e-mailadressen. Per video zie je in de lijst hoeveel kijkers er overblijven en of hij op slot zit. Onder het voorbeeld staat een tijdlijn met alles wat tijdens de video in beeld komt; een klik opent de instellingen erbij. Een video uit het beheer plaats je met zijn naam; wijzig je later de stijl, dan verandert hij overal mee.

```tsx
<RemotePlayer server="https://video.jouwdomein.nl" id="les-1" />
```

```html
<script type="module" src="https://video.jouwdomein.nl/prestige-player.js"></script>
<prestige-player media="les-1"></prestige-player>
```

Kan een website geen script plaatsen, gebruik dan het iframe uit het beheer.

## Sneltoetsen

Spatie of `k` speelt en pauzeert, pijltjes links en rechts spoelen 5 seconden, `j` en `l` 10 seconden, pijltjes omhoog en omlaag regelen het volume, `m` dempt, `f` opent volledig scherm, `c` zet ondertitels aan, `<` en `>` wijzigen de snelheid.

## Ontwikkelen

```bash
npm install
npm run dev            # demo op http://localhost:5188
npm run dev:admin      # beheer op http://localhost:5189, met `npx wrangler dev` ernaast
npm test               # snelle tests
npm run test:browser   # speelt echte video's af, internet nodig
npm run test:worker    # draait de Worker lokaal en doorloopt opslag en beheer
```

De laatste twee gebruiken Playwright. Installeer dat eenmalig met `npm install --no-save playwright && npx playwright install chromium`.
