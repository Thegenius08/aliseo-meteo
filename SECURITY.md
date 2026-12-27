# Politica di sicurezza

## Versioni supportate

È supportata solo l'**ultima versione** pubblicata sul branch `main`
(attualmente la linea 3.4.x-beta). Le versioni precedenti non ricevono
correzioni di sicurezza: aggiorna all'ultima versione prima di segnalare
un problema.

## Segnalare una vulnerabilità

Se trovi una vulnerabilità, **non aprire una issue pubblica con i dettagli**
e non pubblicare exploit o dati sensibili.

Usa invece la segnalazione privata di GitHub:

1. Vai nella scheda **Security** del repository
   [Thegenius08/meteo-consensus-app](https://github.com/Thegenius08/meteo-consensus-app).
2. Scegli **Report a vulnerability** (GitHub Security Advisories / private
   vulnerability reporting) e descrivi il problema: impatto, passi per
   riprodurlo, versione o commit interessato ed eventuali log ripuliti da
   segreti e dati personali.

Se la segnalazione privata non fosse disponibile, apri una issue **generica**
che chieda un contatto privato, senza includere dettagli tecnici,
credenziali o dati degli utenti.

Riceverai una conferma di presa in carico appena possibile. Trattandosi di
un progetto personale, i tempi di risposta e correzione possono variare:
per favore concedi un tempo ragionevole per la correzione prima di rendere
pubblici i dettagli (divulgazione coordinata).

## Note per chi fa il deploy

- Le chiavi (`JEV_API_KEY`, chiavi VAPID private, token Redis/KV) e
  `DEVELOPER_PASSWORD_HASH` vivono **solo lato server**: variabili
  d'ambiente di Vercel o `push-server/.env`. Mai nel repository, mai in
  variabili `VITE_*` (finiscono nel bundle del browser), mai nei log.
- La Developer Mode è **fail-closed**: senza `DEVELOPER_PASSWORD_HASH` gli
  endpoint `/api/developer/*` restano chiusi (`503`). Imposta l'hash
  generato con `npm run dev-password:hash`, mai la password in chiaro.
- Le API Jev pubbliche hanno rate limit, cap sul body, validazione del
  payload e CORS ristretto; per un limite condiviso tra istanze serverless
  configura le variabili Redis REST (`KV_REST_API_*` oppure
  `UPSTASH_REDIS_REST_*`) e un tetto/alert di spesa lato provider Jev.
- Il push-server ascolta su `127.0.0.1` di default: esponilo sulla rete
  (`HOST=0.0.0.0`) solo se necessario e dietro HTTPS. Rate limit e lockout
  usano l'IP del socket: `X-Real-IP`/`X-Forwarded-For` vengono letti solo
  con `TRUST_PROXY=1`, da impostare unicamente dietro un proprio reverse
  proxy che sovrascrive quegli header.
- I token di sessione Developer sono firmati HMAC (stateless, validi tra
  istanze serverless): imposta `DEVELOPER_SESSION_SECRET` (lungo e casuale)
  oltre all'hash, specie su Vercel. Cambiare secret o password invalida le
  sessioni; il logout revoca sull'istanza che lo riceve, sulle altre il
  token scade comunque entro il TTL (default 30 minuti).
- Se sospetti che una chiave sia stata esposta, **ruotala subito** lato
  provider e aggiorna le variabili d'ambiente.

## Limiti residui noti (push-server)

- `/api/subscribe` e `/api/unsubscribe` sono senza autenticazione per design
  (default locale): il client si registra con la propria subscription Web
  Push (endpoint + chiavi per-dispositivo). Se il server è esposto oltre la
  LAN, imposta `PUSH_REGISTRATION_TOKEN` (il client lo passa da
  `VITE_PUSH_REGISTRATION_TOKEN`; essendo nel bundle è un cancello
  anti-flood, non un segreto forte con frontend pubblico). Protezioni
  presenti: CORS ristretto a origini locali/LAN e WebView Capacitor
  (`capacitor://localhost`), allowlist degli host push reali (FCM, Apple,
  Mozilla autopush, Windows WNS; niente endpoint arbitrari/SSRF), validazione
  chiavi subscription e coordinate, rate limit per IP dal socket (30/min),
  tetto iscrizioni (default 1000) con potatura per età/fallimenti e
  scritture serializzate con delta del poll (niente iscrizioni perse o
  resuscitate). Chi conosce l'endpoint esatto di una subscription puo'
  disiscriverla se non è impostato il token: tratta gli endpoint come
  segreti per-dispositivo.
- Il CORS non e' autenticazione: un client non-browser sulla stessa rete
  puo' chiamare il push-server. Per questo va tenuto su `127.0.0.1` o LAN
  fidata, mai esposto direttamente su Internet.
