METEOCONSENSUS — ICONA PERSONALIZZATA DELL'APP
=============================================

Via veloce: salva la tua icona come source.png qui dentro e lancia
`npm run icon` dalla cartella del progetto: crea lui icon-180/192/512.png.

(Solo esperti: puoi anche mettere a mano icon-180.png, icon-192.png e
icon-512.png, saltando source.png e lo script.)

L'app usa questi file DA SOLA, senza toccare codice: l'icona in alto
nella barra si aggiorna subito e iPhone userà questi file per il
segnalibro "Aggiungi alla schermata Home".

File riconosciuti (quadrati, PNG, sfondo pieno senza angoli arrotondati
— ci pensa iOS/Android a ritagliarli):
  icon-180.png   -> icona Home su iPhone + barra dell'app (CONSIGLIATO)
  icon-192.png   -> barra dell'app + favicon del browser
  icon-512.png   -> alta definizione (splash / store)

Basta anche solo icon-180.png: gli altri riusano lui in mancanza.

Come applicare:
  1. Copia qui il tuo PNG (es. icon-180.png da 180x180 pixel).
  2. Se usi `npm run dev`: ricarica la pagina, fatto.
     Se usi la build (`dist/` o MeteoConsensus.exe): rilancia `npm run build`.
  3. Su iPhone: per vedere la NUOVA icona sulla Home devi RI-AGGIUNGERE il
     segnalibro (Safari -> Condividi -> Aggiungi alla schermata Home):
     iOS fotografa l'icona al momento dell'aggiunta e non aggiorna quelle vecchie.

Questa cartella è l'UNICO modo di cambiare icona (dall'app non si può):
finché c'è almeno un file, l'app lo usa in alto, come favicon e per la
Home di iPhone. Togli i file per tornare all'icona originale.
