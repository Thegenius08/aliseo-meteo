// Tipi, enum e costanti condivise del motore decisionale Jev.
// Jev (TypeSafe AI, modello System One) interpreta i dati GIA' calcolati dal
// motore statistico di ATMO: non genera mai meteo grezzo, decide solo
// confidence / agreement / rischio / anomalia / notifica.
//
// Questo modulo e' importato sia dal frontend sia dal push-server (backend
// esistente): deve restare puro, senza dipendenze browser.

export const JEV_PAYLOAD_VERSION = 1; // alza per invalidare le cache Jev
export const JEV_DEFAULT_HORIZON_HOURS = 24;
export const JEV_DEFAULT_TIMEOUT_MS = 6000; // lato client
export const JEV_SERVER_TIMEOUT_MS = 4000; // lato server (piu' corto del client)
export const JEV_DEFAULT_CACHE_TTL_MS = 12 * 60 * 1000; // 12 minuti
export const JEV_DEFAULT_FAILURE_THRESHOLD = 3;
export const JEV_DEFAULT_COOLDOWN_MS = 60 * 1000; // 1 minuto
export const JEV_MAX_CACHE_ENTRIES = 300;

export const JEV_MODEL = 'jev-latest';

// Rubrica della confidence: 5 livelli -> score 0..4, normalizzato /4 in 0..1.
export const JEV_CONFIDENCE_LEVELS = [
  'Very low: models strongly disagree or the data is internally inconsistent',
  'Low: substantial disagreement across models or unstable data',
  'Medium: partial agreement, with notable uncertainty',
  'High: most models agree with only minor differences',
  'Very high: models are tightly aligned and the data is coherent',
];

export const MODEL_AGREEMENT = {
  VERY_LOW: 'very_low',
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  VERY_HIGH: 'very_high',
};
export const MODEL_AGREEMENT_VALUES = Object.values(MODEL_AGREEMENT);
export const MODEL_AGREEMENT_LABELS = {
  very_low: 'Molto basso',
  low: 'Basso',
  medium: 'Medio',
  high: 'Alto',
  very_high: 'Molto alto',
};

export const SEVERE_WEATHER_RISK = {
  NONE: 'none',
  LOW: 'low',
  MODERATE: 'moderate',
  HIGH: 'high',
  EXTREME: 'extreme',
};
export const SEVERE_WEATHER_RISK_VALUES = Object.values(SEVERE_WEATHER_RISK);
export const SEVERE_WEATHER_RISK_LABELS = {
  none: 'Nessuno',
  low: 'Basso',
  moderate: 'Moderato',
  high: 'Alto',
  extreme: 'Estremo',
};

export const NOTIFICATION_PRIORITY = {
  NONE: 'none',
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical',
};
export const NOTIFICATION_PRIORITY_VALUES = Object.values(NOTIFICATION_PRIORITY);
export const NOTIFICATION_PRIORITY_LABELS = {
  none: 'Nessuna',
  low: 'Bassa',
  medium: 'Media',
  high: 'Alta',
  critical: 'Critica',
};

export const JEV_SOURCES = {
  JEV: 'jev',
  STATISTICS: 'statistics',
};

// Soglie di default per convertire le probabilita' Noul in booleani.
export const JEV_ANOMALY_THRESHOLD = 0.5;
export const JEV_NOTIFY_THRESHOLD = 0.5;
