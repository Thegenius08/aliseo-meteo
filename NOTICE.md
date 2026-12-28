# Note su dati, servizi e software di terze parti

Aliseo è distribuito con licenza MIT (vedi [`LICENSE`](LICENSE)). Dati,
servizi e software di terze parti restano dei rispettivi proprietari e sono
soggetti alle loro licenze e condizioni, riassunte qui sotto. Questo elenco
descrive ciò che l'app usa davvero; nessun ente citato sponsorizza o approva
Aliseo.

## Dati e servizi

- **Dati meteo**: [Open-Meteo.com](https://open-meteo.com/), licenza
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) con attribuzione;
  l'uso gratuito dell'API è per scopi non commerciali. I modelli sono dei
  rispettivi servizi meteorologici (ECMWF, DWD, NOAA, Météo-France, CMC,
  UK Met Office, JMA, CMA, KNMI, DMI, MET Norway, ItaliaMeteo/ARPAE e gli
  altri elencati nel registry delle fonti). Le voci «Stima Italia 1/2
  (derivata)» sono sintesi calcolate da Aliseo a partire da quei modelli:
  non sono dati di 3B Meteo, dell'Aeronautica Militare o di altri enti, che
  non sono fornitori di dati di questa app.
- **Radar precipitazioni**: [RainViewer](https://www.rainviewer.com/),
  uso gratuito non commerciale con attribuzione.
- **Satellite (nuvole osservate Meteosat MTG)**: EUMETSAT EUMETView.
  Contains modified EUMETSAT Meteosat product 2026 (l'anno è quello di
  pubblicazione/distribuzione dei dati mostrati).
- **Mappe di base**: [OpenFreeMap](https://openfreemap.org/) con schema
  [OpenMapTiles](https://openmaptiles.org/); dati ©
  [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors,
  licenza [ODbL](https://opendatacommons.org/licenses/odbl/).
- **Reverse geocoding** (nome della località dal GPS):
  [BigDataCloud](https://www.bigdatacloud.com/), API client-side gratuita
  secondo le loro condizioni.
- **Motore decisionale opzionale (Jev)**: [TypeSafe AI](https://typesafe.ai),
  servizio a pagamento chiamato solo lato server con la chiave del
  proprietario dell'istanza.
- **Storage server-side** (metriche aggregate e rate limit):
  [Upstash](https://upstash.com/) Redis / Vercel KV, quando configurato.
- **Notifiche push**: servizio push del browser dell'utente (Google FCM,
  Apple, Mozilla o Microsoft) tramite protocollo Web Push standard.

## Software di terze parti

Le dipendenze npm sono elencate in `package.json`/`package-lock.json`
(push-server in `push-server/package.json`) e restano sotto le rispettive
licenze: in prevalenza MIT, ISC, Apache-2.0 e BSD. In particolare:

- **MapLibre GL JS** (rendering mappa, incluso il worker copiato in
  `public/maplibre/`): BSD-3-Clause, testo completo in
  [`public/maplibre/LICENSE.txt`](public/maplibre/LICENSE.txt).
- Componenti con copyleft debole usati come librerie non modificate:
  binari **sharp** (LGPL-3.0-or-later, solo in sviluppo per le icone),
  **lightningcss** (MPL-2.0, build) e **web-push** (MPL-2.0, push-server).
  Nessuna di queste licenze si estende al codice di Aliseo.

Font di sistema, nessuna analytics, nessuna pubblicità, nessun CDN di
tracciamento. La provenienza delle icone/splash PNG in `public/app-icon/` e
`public/splash/` non è documentata nel repository.
