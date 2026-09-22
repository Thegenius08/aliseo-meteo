// Catch-all Vercel: UNA sola Serverless Function per tutti gli endpoint
// /api/developer/* (login, logout, stats, jev, system, logs, metrics/reset,
// storage/test, test/jev, test/fallback). Il routing resta su req.url dentro
// handleRequest, quindi gli URL pubblici sono invariati e il frontend non cambia.
import { handleRequest } from '../../src/services/jev/jevVercel.js';
export default handleRequest;
