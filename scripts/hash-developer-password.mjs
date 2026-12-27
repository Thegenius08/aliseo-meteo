// Genera l'hash scrypt per DEVELOPER_PASSWORD_HASH senza esporre la password:
// la chiede in modo nascosto (niente eco a schermo, niente cronologia shell,
// niente chat). Uso:
//   node scripts/hash-developer-password.mjs
//   npm run dev-password:hash
// Poi imposta il valore stampato come DEVELOPER_PASSWORD_HASH:
//   - Vercel: progetto meteo-consensus-app-1 -> Settings -> Environment
//     Variables (Production), poi redeploy.
//   - push-server locale: riga DEVELOPER_PASSWORD_HASH=... in push-server/.env
// Senza hash la Developer Mode e' CHIUSA (fail-closed): gli endpoint
// /api/developer/* rispondono 503 finche' non lo imposti.

import { hashPasswordScrypt } from '../src/services/developer/developerAuth.js';

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      // Fallback non interattivo: variabile temporanea (da cancellare dopo).
      const fromEnv = process.env.DEVELOPER_PASSWORD_INPUT || '';
      if (fromEnv) { resolve(fromEnv); return; }
      reject(new Error('Terminale non interattivo: esegui in un terminale oppure imposta temporaneamente DEVELOPER_PASSWORD_INPUT.'));
      return;
    }
    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\n' || ch === '\r') {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') { // Ctrl-C
          process.stdin.setRawMode(false);
          process.stdout.write('\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    process.stdin.on('data', onData);
  });
}

const password = await readHidden('Nuova password developer (min 12 caratteri, input nascosto): ');
if (!password || password.length < 12) {
  console.error('Password troppo corta: usa almeno 12 caratteri.');
  process.exit(1);
}
const confirm = await readHidden('Ripeti la password: ');
if (confirm !== password) {
  console.error('Le password non coincidono.');
  process.exit(1);
}

console.log('\nImposta questa variabile (Vercel Environment Variables o push-server/.env):\n');
console.log(`DEVELOPER_PASSWORD_HASH=${hashPasswordScrypt(password)}`);
console.log('\nFormato: scrypt (built-in Node). La password in chiaro non e\' stata salvata da nessuna parte.');
