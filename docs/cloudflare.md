# De Worker

De Worker bewaart e-mailadressen en kijkgedrag in een D1-database, levert video's met kopieerslot versleuteld aan de speler, toont per video een deelbare pagina en bevat het beheer.

## Online zetten

```bash
npx wrangler d1 create prestige-player        # zet het id in wrangler.jsonc
npx wrangler d1 migrations apply prestige-player --remote
npx wrangler secret put ADMIN_TOKEN           # kies een lang willekeurig wachtwoord
npm run build && npx wrangler deploy
```

Open daarna `/beheer` en log in met het wachtwoord van `ADMIN_TOKEN`. Vul bij Instellingen de websites in waar de speler op staat. `ALLOWED_ORIGINS` in `wrangler.jsonc` werkt ook en telt erbij op. Wil je elk nieuw e-mailadres doorsturen naar je mailprogramma, zet het webhookadres dan in de secret `EMAIL_WEBHOOK`.

De koppeling `STREAM` vereist dat Cloudflare Stream aanstaat in je account. Zonder die koppeling kan geen enkele video op slot. Gebruik je alleen YouTube of Loom, haal die regel dan weg.

## Beheer

| Scherm | Doet |
| --- | --- |
| Video's | Toevoegen met een link, uit Cloudflare of door te uploaden (tot 200 MB). Hoofdstukken, ondertitels, teksten in beeld, e-mailformulier, aanbod en de code om te plaatsen |
| Stijlen | Vorm, kleur, startknop, laadsymbool, bedieningsbalk, knoppen, logo en watermerk, met direct voorbeeld |
| Beveiliging | Welke video's op slot zitten, en een kijkcode uit een gelekte opname opzoeken |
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
| `POST /api/play/:id` | kijker met toegang | Video met kopieerslot openen: ticket van tien minuten, kijkcode |
| `POST /api/part` | speler met ticket | Eén versleuteld stukje video |
| `GET /poster/:id` | iedereen | Stilstaand beeld van een gepubliceerde video met kopieerslot |
| `GET /api/plays/:code` | beheer | Wie er bij een kijkcode hoort |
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
  -d '{"title":"Les 1","published":true,"protected":true,"config":{"src":"CLOUDFLARE_VIDEO_ID"}}'
```

## Kopieerslot

Een Cloudflare-video krijgt bij het toevoegen meteen het kopieerslot. Aan- en uitzetten kan bij de video onder Beveiliging.

Zo werkt het:

1. De Worker zet bij Cloudflare "Require signed URLs" aan. De gewone link naar de video werkt daarna niet meer.
2. Speler en Worker spreken per kijker een sleutel af. De browser kan die sleutel gebruiken maar niet uitlezen.
3. Elk stukje video van een paar seconden komt versleuteld binnen via `POST /api/part`. In de netwerktab staat dus geen m3u8, geen mp4 en geen adres van Cloudflare.
4. In beeld staat altijd de kijker (als je website die doorgeeft) met een kijkcode van zes tekens. Haalt iemand dat watermerk weg, dan stopt de video.
5. `PART_LIMITER` in `wrangler.jsonc` laat ruim genoeg stukjes door om op dubbele snelheid te kijken en te spoelen, en remt wie de hele video in één keer wil ophalen.

### Wat het niet tegenhoudt

- Een schermopname of een camera voor het scherm. Het watermerk laat dan zien van wie de opname komt.
- Speciale software die de speler nabootst of de ontsleutelde video uit het geheugen van de browser haalt. Alleen DRM (Widevine en FairPlay) maakt dat moeilijker, en Cloudflare Stream biedt dat niet.
- YouTube, Loom, Vimeo en losse mp4- of m3u8-links. Die dienst geeft de video zelf vrij.

Het slot kost extra verzoeken aan de Worker: ongeveer 30 per bekeken minuut. Oude browsers zonder Media Source Extensions en iPhones met iOS 17.0 of ouder kunnen een video met kopieerslot niet afspelen.

De tabel `plays` bewaart per keer kijken de code, de video, de tijd en wat jij als `viewer` doorgeeft. Is dat een e-mailadres, noem dit dan in je privacyverklaring. Verwijder je dat adres bij E-mailadressen, dan verdwijnt het ook hier.

### Alleen voor leden

Zet bij de video ook Alleen voor leden aan en vertel in `server/entry.ts` wie mag kijken. Zolang dat niet is ingevuld krijgt niemand toegang.

```ts
export default createWorker({
  authorize: async (request) => {
    const antwoord = await fetch('https://jouwdomein.nl/api/ik', { headers: { Cookie: request.headers.get('Cookie') ?? '' } });
    if (!antwoord.ok) return false;
    const { email } = await antwoord.json();
    return { viewer: email };
  },
});
```

`viewer` komt in het watermerk en bij de kijkcode te staan. `return true` mag ook; dan staat alleen de code in beeld.

Op je website gebruik je `RemotePlayer`, `<prestige-player media="…">` of het iframe. Die regelen het slot zelf. Je website moet bij Instellingen staan, ook voor het iframe.

`getToken` en `signStreamToken` bestaan nog voor wie zonder deze Worker werkt. Let op: een token stopt alleen het doorsturen van links. Wie mag kijken, kan met dat token de video ook downloaden.
