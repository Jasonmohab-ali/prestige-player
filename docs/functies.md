# Functies vergeleken met Presto Player

Vergeleken met de publieke website en handleiding van Presto Player 4.5, december 2026.

## Gebouwd

| Functie | Waar |
| --- | --- |
| Cloudflare Stream, YouTube, Loom, Vimeo, HLS, mp4 en audio | `src` |
| Presets: default, course, simple, minimal, youtube, en eigen presets | `preset`, `presets` |
| Vijf skins, logo met link, en vrije keuze in ronding, rand, schaduw, kleuren, lettertype, startknop en bedieningsbalk | `skin`, `style` |
| Laadsymbool: ring, stippen, balkjes, golf of eigen afbeelding | `style.loader` |
| Beheer met direct voorbeeld | [`/beheer`](cloudflare.md#beheer) |
| Elke knop los aan of uit | `controls` |
| Snelheid, kwaliteit, klein venster, volledig scherm, 10 seconden spoelen | `controls` |
| Knoppen verbergen tijdens het kijken, resterende of verstreken tijd | `behavior` |
| Verder kijken waar je was | `behavior.savePosition` |
| Pauzeren als de speler uit beeld is | `behavior.focusMode` |
| Meebewegen in de hoek bij scrollen | `behavior.stickyOnScroll` |
| Stoppen, terug naar begin of herhalen aan het einde | `behavior.onEnd` |
| E-mailadres vragen op een gekozen moment | `emailCapture` |
| Aanbod met knop op een gekozen moment | `callToAction` |
| Actiebalk, ook als YouTube-abonneerknop | `actionBar` |
| Watermerk met tekst, afbeelding of gegevens van de kijker | `watermark` |
| Hoofdstukken in balk en menu | `chapters` |
| Ondertitels in meerdere talen, VTT en SRT, eigen achtergrond | `captions`, `style` |
| Zoeken in ondertitels, ook met tikfouten | `search` |
| Teksten, links en afbeeldingen op een tijdstip | `overlays` |
| Gedempt voorproefje met afbeelding of ondertitels, ook van alleen de eerste seconden | `mutedPreview`, `previewSeconds` |
| Drie laadstanden voor snelle pagina's | `performance` |
| Playlist, popup, tijdlinks in tekst | `Playlist`, `Popup`, `Timestamp` |
| Toestemming vragen voordat YouTube of een andere dienst laadt | `consent` |
| Gegevens voor Google | `VideoSchema` |
| Kijkcijfers met afhaakpunt, Google Analytics | `VideoReport`, `reportTo`, `googleAnalytics` |
| E-maillijst, CSV, webhook, mediabibliotheek, deelbare pagina, [kopieerslot](cloudflare.md#kopieerslot) met kijkcode, automatische ondertitels | [Worker](cloudflare.md) |

Loom en Vimeo als volwaardige bron en de versie zonder React zijn toegevoegd voor deze speler.

## Niet gebouwd

- Een beheerscherm voor playlists en popups. Die plaats je in code.
- Meerdere gebruikers met eigen rechten in het beheer. Er is één wachtwoord.
- Koppelingen die alleen in WordPress bestaan: paginabouwers, cursusplugins en SEO-plugins.
- Kant-en-klare koppelingen met losse mailprogramma's. De webhook stuurt adressen door naar Make, n8n of een eigen adres.
- Bunny.net als eigen bron. Een HLS-link van Bunny werkt wel, het kopieerslot niet.
- Presto Capture, het losse opnameprogramma, en de AI-opdrachten voor WordPress.

## Grenzen van de videodiensten

| Dienst | Grens |
| --- | --- |
| Loom | Snelheid is niet te wijzigen; die knop verdwijnt. Kwaliteit en ondertitels regelt Loom zelf. Loom toont kort eigen tekst bij het starten. |
| YouTube | Toont de eerste seconden titel en knoppen. `hideYoutubeUi` snijdt die buiten beeld, maar YouTube kan daar bezwaar tegen hebben; lees eerst hun voorwaarden. Bij de preset `youtube` staat dit aan. Kwaliteit is niet te kiezen. |
| Vimeo | Eigen knoppen verbergen kan alleen als het abonnement van de video-eigenaar dat toelaat. |
| YouTube, Loom, Vimeo | Geen kopieerslot en geen klein venster. |
| Ondertitels uit de stream zelf | Doorzoekbaar voor zover ze geladen zijn. Geef een VTT-bestand mee voor zoeken in de hele video. |
| iPhone | Volume is door websites niet te regelen; dempen wel. |
