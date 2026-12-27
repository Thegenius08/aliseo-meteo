# Contribuire ad Aliseo

Grazie per l'interesse! Aliseo è un progetto personale: contributi piccoli
e mirati (bug fix, test, documentazione, miglioramenti del motore) sono i
più facili da revisionare e integrare.

## Setup

Requisiti: **Node.js ≥ 22.12**.

```bash
git clone https://github.com/Thegenius08/meteo-consensus-app.git
cd meteo-consensus-app
npm ci
npm run dev        # http://localhost:5173/
```

Senza configurazione l'app funziona con i dati Open-Meteo e il motore
statistico. Jev, Developer Mode e push sono opzionali: vedi la sezione
"Configurazione" del [README](README.md) e i file `.env.example` /
`push-server/.env.example`. **Non committare mai** `.env` veri, chiavi o
password (sono già in `.gitignore`).

## Prima di aprire una pull request

Esegui e fai passare tutti i controlli che esegue la CI:

```bash
npm run lint
npm test
node --test push-server/originGuard.test.mjs
node --check push-server/server.mjs
npm run build
```

- Aggiungi o aggiorna i **test** per il comportamento che modifichi
  (Vitest, file `*.test.js`/`*.test.jsx` accanto al codice).
- Se tocchi il motore meteo o Jev, mantieni il **fallback statistico**
  funzionante: l'app non deve mai bloccarsi o mostrare errori se una fonte
  o Jev non risponde, e non devono comparire metriche inventate (senza dati
  reali si mostra "N/D").
- Segreti solo lato server: mai chiavi nel frontend o in variabili `VITE_*`.

## GUI

L'interfaccia ha un design definito ("Liquid Glass" in stile iOS): **non
modificare layout, colori, componenti o testi della GUI** senza averlo prima
concordato in una issue. Bug fix visivi mirati sono benvenuti se descritti
con screenshot prima/dopo.

## Commit e pull request

- Commit brevi e descrittivi, in italiano o inglese, un argomento per commit
  (es. `fix: correggi il calcolo dello spread nel consenso`).
- Apri la PR verso `main` usando il template: descrivi cosa cambia, perché,
  come l'hai testato e se tocca GUI, motore, API o configurazione.
- Collega l'eventuale issue (`Closes #123`) e segnala esplicitamente
  modifiche che richiedono nuove variabili d'ambiente o azioni di deploy.

## Segnalazioni

- Bug e proposte: usa i template in **Issues → New issue**.
- Vulnerabilità: **mai** in issue pubbliche, segui
  [`SECURITY.md`](SECURITY.md).
