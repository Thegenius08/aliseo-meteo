// Genera l'HASH della password per il Developer Mode.
//
// Uso:
//   npm run dev-password            (chiede la password)
//   node set-developer-password.mjs "la-mia-password"
//
// Copia il valore stampato in push-server/.env come:
//   DEVELOPER_PASSWORD_HASH=...
//
// Preferisce bcrypt (bcryptjs, gia' dipendenza del push-server); se non
// disponibile usa scrypt built-in. NON viene mai salvata la password in chiaro.

import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output, argv } from 'node:process';
import { hashPasswordScrypt } from '../src/services/developer/developerAuth.js';

async function hashBcrypt(password) {
  try {
    const mod = await import('bcryptjs');
    const bcrypt = mod.default || mod;
    return `bcrypt:${bcrypt.hashSync(password, 12)}`;
  } catch {
    return null;
  }
}

async function readPassword() {
  const fromArg = argv[2];
  if (typeof fromArg === 'string' && fromArg.length > 0) return fromArg;
  const rl = createInterface({ input, output });
  const answer = await rl.question('Nuova password developer: ');
  rl.close();
  return answer;
}

const password = await readPassword();
if (!password || password.length < 8) {
  console.error('Password troppo corta: usa almeno 8 caratteri.');
  process.exit(1);
}

const bcrypt = await hashBcrypt(password);
const hash = bcrypt ? bcrypt.slice('bcrypt:'.length) : hashPasswordScrypt(password);

console.log('\nAggiungi questa riga a push-server/.env (e riavvia):\n');
console.log(`DEVELOPER_PASSWORD_HASH=${hash}`);
console.log(`\nFormato: ${bcrypt ? 'bcrypt' : 'scrypt (built-in Node)'}`);
