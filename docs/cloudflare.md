# De Worker

De Worker bewaart e-mailadressen en kijkgedrag in een D1-database, geeft kijktokens uit voor afgeschermde video's en toont per video een deelbare pagina.

## Online zetten

```bash
npx wrangler d1 create prestige-player        # zet het id in wrangler.jsonc
npx wrangler d1 migrations apply prestige-player --remote
npx wrangler secret put ADMIN_TOKEN           # kies een lang willekeurig wachtwoord
npm run build && npx wrangler deploy
```

Vul in `wrangler.jsonc` bij `ALLOWED_ORIGINS` de websites in waar de speler op staat. Wil je elk nieuw e-mailadres doorsturen naar je mailprogramma, zet het webhookadres dan in de secret `EMAIL_WEBHOOK`.

De koppeling `STREAM` vereist dat Cloudflare Stream aanstaat in je account. Gebruik je alleen YouTube of Loom, haal die regel dan weg.

## Adressen

| Adres | Wie | Doet |
| --- | --- | --- |
| `POST /api/views` | speler | Kijkrapport opslaan |
| `POST /api/emails` | speler | E-mailadres opslaan |
| `GET /api/media/:id` | iedereen met toegang | Gepubliceerde video ophalen |
| `POST /api/token/:id` | kijker met toegang | Kijktoken, zes uur geldig |
| `GET /v/:id` | iedereen met toegang | Deelbare videopagina |
| `GET /api/stats?videoId=&from=&to=` | beheer | Kijkcijfers, past in `VideoReport` |
| `GET /api/emails`, `/api/emails.csv` | beheer | E-mailadressen |
| `GET`, `PUT`, `DELETE /api/media/:id` | beheer | Mediabibliotheek |
| `POST /api/captions/:id` | beheer | Ondertitels laten maken: `{ "language": "nl" }` |

Beheer vraagt om de kop `Authorization: Bearer ADMIN_TOKEN`. Gebruik dat token alleen op een server, nooit in de browser.

```bash
curl -X PUT https://video.jouwdomein.nl/api/media/les-1 -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"title":"Les 1","published":true,"private":true,"config":{"src":"CLOUDFLARE_VIDEO_ID"}}'
```

## Afgeschermde video

1. Zet bij de video in Cloudflare Stream "Require signed URLs" aan. Zonder die stap is de video met de gewone link nog steeds te zien.
2. Sla de video op met `"private": true`.
3. Vertel in `server/entry.ts` wie mag kijken. Zolang dat niet is ingevuld krijgt niemand toegang.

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
