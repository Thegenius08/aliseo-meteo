// Segmento dinamico singolo (login, logout, stats, jev, system, logs).
// NOTA: il progetto e' Vite, non Next.js: i catch-all `[...]` multi-segmento
// NON sono supportati dalle Functions Vercel non-Next (restituiscono 404 a
// livello piattaforma). Un solo segmento dinamico `[action]` e' invece
// supportato: Vercel mantiene `req.url` originale e il routing resta in
// handleRequest. Una Function, URL pubblici invariati.
import { handleRequest } from '../../src/services/jev/jevVercel.js';
export default handleRequest;
