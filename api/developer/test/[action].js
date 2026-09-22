// Segmento dinamico singolo: /api/developer/test/jev e /api/developer/test/fallback.
// Stessa architettura di api/developer/[action].js (vedi nota sui catch-all).
import { handleRequest } from '../../../src/services/jev/jevVercel.js';
export default handleRequest;
