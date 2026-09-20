// Stato notifiche derivato da dati REALI, senza mischiare concetti diversi.
//
// Distingue esplicitamente:
// - backend push (server) disponibile o no
// - supporto del browser
// - permesso concesso / negato / non chiesto
// - subscription attiva o assente
// - notifiche effettivamente configurate (permesso concesso AND subscription)
//
// Un permesso non concesso o una subscription assente NON sono errori: sono lo
// stato normale quando l'utente non ha ancora attivato le notifiche.

export function deriveNotificationState({
  pushBackend = 'unknown',
  supported = false,
  permission = 'default',
  serverConfigured = false,
  subscription = false,
} = {}) {
  const configured = permission === 'granted' && subscription;
  let label;
  if (!supported) label = 'non supportate dal browser';
  else if (permission === 'denied') label = 'permesso negato';
  else if (permission !== 'granted') label = 'permesso non concesso';
  else if (!subscription) label = 'non configurate (subscription assente)';
  else label = 'configurate';

  return {
    pushBackend,
    pushBackendReady: pushBackend === 'ready',
    pushBackendUnsupported: pushBackend === 'unsupported',
    supported,
    permission,
    serverConfigured,
    subscription,
    configured,
    label,
  };
}
