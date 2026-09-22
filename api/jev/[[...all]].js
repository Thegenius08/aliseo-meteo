// Catch-all Vercel: UNA sola Serverless Function per tutti gli endpoint /api/jev/*
// (status, analyze, calibrate). Il routing resta su req.url dentro handleRequest,
// quindi gli URL pubblici sono invariati e il frontend non cambia.
import { handleRequest } from '../../src/services/jev/jevVercel.js';
export default handleRequest;
