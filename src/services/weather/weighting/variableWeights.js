// Pesatura SPECIFICA PER VARIABILE.
// La fonte migliore per la temperatura non e' per forza la migliore per la
// pioggia, il vento o la nuvolosita'. Queste specializzazioni sono moltiplicatori
// (1 = neutro) applicati solo alla variabile indicata.

import { VARIABLES } from '../sources/weatherSources.js';

export const VARIABLE_SPECIALIZATION = {
  [VARIABLES.TEMPERATURE]: {
    ecmwf_ifs025: 1.3, ecmwf_aifs025: 1.2, icon_d2: 1.1, italia_meteo_arpae_icon_2i: 1.1,
    meteoswiss_icon_ch1: 1.1, meteoswiss_icon_ch2: 1.1, meteofrance_arome_france: 1.1,
  },
  [VARIABLES.PRECIPITATION]: {
    icon_d2: 1.7, italia_meteo_arpae_icon_2i: 1.6, knmi_harmonie_arome_europe: 1.6,
    meteofrance_arome_france: 1.5, meteofrance_arome_france_hd: 1.5, gfs_hrrr: 1.4,
    meteoswiss_icon_ch1: 1.4, metno_seamless: 1.4, icon_eu: 1.3, geosphere_arome_austria: 1.3,
    chmi_aladin_central_europe_2km: 1.2, gfs_global: 0.8, cma_grapes_global: 0.6,
  },
  [VARIABLES.PRECIPITATION_PROBABILITY]: {
    icon_d2: 1.5, icon_eu: 1.3, italia_meteo_arpae_icon_2i: 1.3, gfs_hrrr: 1.3,
    ecmwf_ifs025: 1.2, gfs_seamless: 1.1,
  },
  [VARIABLES.WIND_SPEED]: {
    icon_d2: 1.5, knmi_harmonie_arome_europe: 1.3, metno_seamless: 1.3, icon_eu: 1.2,
    ukmo_uk_deterministic_2km: 1.2, italia_meteo_arpae_icon_2i: 1.2, gfs_hrrr: 1.2,
  },
  [VARIABLES.WIND_GUSTS]: {
    icon_d2: 1.6, gfs_hrrr: 1.4, knmi_harmonie_arome_europe: 1.3, metno_seamless: 1.3,
    ukmo_uk_deterministic_2km: 1.2,
  },
  [VARIABLES.HUMIDITY]: {
    ecmwf_ifs025: 1.2, icon_eu: 1.15, metno_seamless: 1.1, italia_meteo_arpae_icon_2i: 1.1,
  },
  [VARIABLES.PRESSURE]: {
    ecmwf_ifs025: 1.3, ecmwf_aifs025: 1.15, gfs_global: 1.1, icon_global: 1.05,
  },
  [VARIABLES.CLOUD_COVER]: {
    icon_d2: 1.3, meteofrance_arome_france: 1.2, italia_meteo_arpae_icon_2i: 1.2, metno_seamless: 1.1,
  },
  [VARIABLES.VISIBILITY]: {
    icon_d2: 1.2, metno_seamless: 1.2, icon_eu: 1.1,
  },
  [VARIABLES.CAPE]: {
    icon_d2: 1.4, meteofrance_arome_france: 1.3, gfs_hrrr: 1.3, icon_eu: 1.2,
  },
  [VARIABLES.SNOWFALL]: {
    icon_d2: 1.5, meteoswiss_icon_ch1: 1.4, italia_meteo_arpae_icon_2i: 1.3, metno_seamless: 1.3,
  },
};

export function variableSkill(sourceId, variable) {
  const table = VARIABLE_SPECIALIZATION[variable];
  if (!table) return 1;
  return table[sourceId] ?? 1;
}
