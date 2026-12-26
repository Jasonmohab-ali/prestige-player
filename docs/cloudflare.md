# De Worker

De Worker bewaart e-mailadressen en kijkgedrag in een D1-database, geeft kijktokens uit voor afgeschermde video's, toont per video een deelbare pagina en bevat het beheer.

## Online zetten

```bash
npx wrangler d1 create prestige-player        # zet het id in wrangler.jsonc
npx wrangler d1 migrations apply prestige-player --remote
npx wrangler secret put ADMIN_TOKEN           # kies een lang willekeurig wachtwoord
npm run build && npx wrangler deploy
```

Open daarna `/beheer` en log in met het wachtwoord van `ADMIN_TOKEN`. Vul bij Instellingen de websites in waar de speler op staat. `ALLOWED_ORIGINS` in `wrangler.jsonc` werkt ook en telt erbij op. Wil je elk nieuw e-mailadres doorsturen naar je mailprogramma, zet het webhookadres dan in de secret `EMAIL_WEBHOOK`.

De koppeling `STREAM` vereist dat Cloudflare Stream aanstaat in je account. Gebruik je alleen YouTube of Loom, haal die regel dan weg.

## Beheer

| Scherm | Doet |
| --- | --- |
| Video's | Toevoegen met een link, uit Cloudflare of door te uploaden (tot 200 MB). Hoofdstukken, ondertitels, teksten in beeld, e-mailformulier, aanbod en de code om te plaatsen |
| Stijlen | Vorm, kleur, startknop, laadsymbool, bedieningsbalk, knoppen, logo en watermerk, met direct voorbeeld |
| Kijkcijfers | Per video en per periode, met het punt waar kijkers afhaken |
| E-mailadressen | Zoeken, downloaden als CSV en verwijderen |
| Instellingen | Toegestane websites en de standaardstijl |

Er is één wachtwoord voor iedereen die het beheer gebruikt. Inloggen blijft twaalf uur geldig. Wijzig je `ADMIN_TOKEN`, dan is iedereen meteen uitgelogd. `LOGIN_LIMITER` in `wrangler.jsonc` remt het raden van wachtwoorden.

Geüploade afbeeldingen en ondertitels mogen 1 MB zijn, staan in D1 en zijn voor iedereen met de link te openen.

## Adressen

| Adres | Wie | Doet |
| --- | --- | --- |
| `POST /api/views` | speler | Kijkrapport opslaan |
| `POST /api/emails` | speler | E-mailadres opslaan |
| `GET /api/player/:id` | iedereen | Gepubliceerde video met zijn stijl |
| `GET /embed/:id` | iedereen | Alleen de speler, voor een iframe |
| `GET /files/:id` | iedereen | Geüploade afbeelding of ondertitels |
| `POST /api/token/:id` | kijker met toegang | Kijktoken, zes uur geldig |
| `GET /v/:id` | iedereen | Deelbare videopagina |
| `GET /api/stats?videoId=&from=&to=` | beheer | Kijkcijfers, past in `VideoReport` |
| `GET /api/emails`, `/api/emails.csv` | beheer | E-mailadressen |
| `GET`, `PUT`, `DELETE /api/media/:id` | beheer | Mediabibliotheek |
| `GET`, `PUT`, `DELETE /api/styles/:id` | beheer | Stijlen |
| `GET`, `PUT /api/settings` | beheer | Instellingen |
| `POST /api/files` | beheer | Afbeelding of ondertitels uploaden |
| `GET`, `POST /api/stream` | beheer | Video's in Cloudflare bekijken of uploaden |
| `DELETE /api/emails` | beheer | E-mailadres verwijderen |
| `POST /api/captions/:id` | beheer | Ondertitels laten maken: `{ "language": "nl" }` |

Beheer werkt met de inlog van `/beheer` of, vanaf een server, met de kop `Authorization: Bearer ADMIN_TOKEN`. Zet dat token nooit in de code van een website.

```bash
curl -X PUT https://video.jouwdomein.nl/api/media/les-1 -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"title":"Les 1","published":true,"private":true,"config":{"src":"CLOUDFLARE_VIDEO_ID"}}'
```

## Afgeschermde video

1. Zet in het beheer bij de video Afschermen aan. De Worker zet dan bij Cloudflare "Require signed URLs" aan, zodat de gewone link niet meer werkt.
2. Vertel in `server/entry.ts` wie mag kijken. Zolang dat niet is ingevuld krijgt niemand toegang.

```ts
export default createWorker({
  authorize: async (request) => {
    const antwoord = await fetch('https://jouwdomein.nl/api/ik', { headers: { Cookie: request.headers.get('Cookie') ?? '' } });
    return antwoord.ok;
  },
});
```

Haal in je website het token op met `getToken`:

```tsx
<PrestigePlayer
  src="CLOUDFLARE_VIDEO_ID"
  getToken={async () => {
    const antwoord = await fetch('https://video.jouwdomein.nl/api/token/les-1', { method: 'POST', credentials: 'include' });
    if (!antwoord.ok) throw new Error('Je hebt geen toegang tot deze video.');
    return (await antwoord.json()).token;
  }}
/>
```

Draait je server niet op Cloudflare, gebruik dan `signStreamToken` uit `prestige-player/server`.

Afschermen werkt alleen bij Cloudflare. Een token stopt het doorsturen van links. Schermopnames kan geen enkele speler tegenhouden; het watermerk laat dan wel zien van wie de opname komt.
