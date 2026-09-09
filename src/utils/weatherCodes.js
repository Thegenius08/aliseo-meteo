// Mappatura codici WMO (World Meteorological Organization)
export const WMO_CODES = {
  0: {
    label: 'Cielo Sereno',
    icon: 'Sun',
    nightIcon: 'Moon',
    theme: 'sunny',
    nightTheme: 'clear-night',
    description: 'Cielo limpido e senza nubi',
    type: 'clear'
  },
  1: {
    label: 'Prevalentemente Sereno',
    icon: 'SunDim',
    nightIcon: 'CloudMoon',
    theme: 'sunny',
    nightTheme: 'clear-night',
    description: 'Poche nubi sparse, prevalenza di sole',
    type: 'partly-cloudy'
  },
  2: {
    label: 'Parzialmente Nuvoloso',
    icon: 'CloudSun',
    nightIcon: 'CloudMoon',
    theme: 'cloudy',
    nightTheme: 'clear-night',
    description: 'Nubi irregolari alternate a schiarite',
    type: 'partly-cloudy'
  },
  3: {
    label: 'Coperto / Molto Nuvoloso',
    icon: 'Cloud',
    nightIcon: 'Cloud',
    theme: 'cloudy',
    nightTheme: 'cloudy',
    description: 'Cielo coperto da nuvole compatte',
    type: 'cloudy'
  },
  45: {
    label: 'Nebbia',
    icon: 'CloudFog',
    nightIcon: 'CloudFog',
    theme: 'foggy',
    nightTheme: 'foggy',
    description: 'Visibilità ridotta a causa della nebbia',
    type: 'fog'
  },
  48: {
    label: 'Nebbia con Brina',
    icon: 'CloudFog',
    nightIcon: 'CloudFog',
    theme: 'foggy',
    nightTheme: 'foggy',
    description: 'Nebbia fitta con depositi di galaverna',
    type: 'fog'
  },
  51: {
    label: 'Pioviggine Leggera',
    icon: 'CloudDrizzle',
    nightIcon: 'CloudDrizzle',
    theme: 'rainy',
    nightTheme: 'rainy',
    description: 'Gocce fini e deboli',
    type: 'rain'
  },
  53: {
    label: 'Pioviggine Moderata',
    icon: 'CloudDrizzle',
    nightIcon: 'CloudDrizzle',
    theme: 'rainy',
    nightTheme: 'rainy',
    description: 'Pioviggine continua e diffusa',
    type: 'rain'
  },
  55: {
    label: 'Pioviggine Fitta',
    icon: 'CloudDrizzle',
    nightIcon: 'CloudDrizzle',
    theme: 'rainy',
    nightTheme: 'rainy',
    description: 'Pioviggine densa e persistente',
    type: 'rain'
  },
  56: {
    label: 'Pioviggine Gelicidio Lieve',
    icon: 'CloudDrizzle',
    nightIcon: 'CloudDrizzle',
    theme: 'snowy',
    nightTheme: 'snowy',
    description: 'Pioggia congelantesi di lieve entità',
    type: 'snow'
  },
  57: {
    label: 'Pioviggine Gelicidio Intensa',
    icon: 'CloudDrizzle',
    nightIcon: 'CloudDrizzle',
    theme: 'snowy',
    nightTheme: 'snowy',
    description: 'Pioggia congelantesi ad alta densità',
    type: 'snow'
  },
  61: {
    label: 'Pioggia Leggera',
    icon: 'CloudRain',
    nightIcon: 'CloudRain',
    theme: 'rainy',
    nightTheme: 'rainy',
    description: 'Precipitazioni deboli intermittenti',
    type: 'rain'
  },
  63: {
    label: 'Pioggia Moderata',
    icon: 'CloudRain',
    nightIcon: 'CloudRain',
    theme: 'rainy',
    nightTheme: 'rainy',
    description: 'Pioggia regolare e ben organizzata',
    type: 'rain'
  },
  65: {
    label: 'Pioggia Forte',
    icon: 'CloudRainWind',
    nightIcon: 'CloudRainWind',
    theme: 'rainy',
    nightTheme: 'rainy',
    description: 'Precipitazioni intense e abbondanti',
    type: 'rain'
  },
  66: {
    label: 'Pioggia Congelantesi',
    icon: 'CloudRain',
    nightIcon: 'CloudRain',
    theme: 'snowy',
    nightTheme: 'snowy',
    description: 'Pioggia ghiacciata al suolo',
    type: 'snow'
  },
  67: {
    label: 'Forte Pioggia Congelantesi',
    icon: 'CloudRainWind',
    nightIcon: 'CloudRainWind',
    theme: 'snowy',
    nightTheme: 'snowy',
    description: 'Forte gelicidio pericoloso',
    type: 'snow'
  },
  71: {
    label: 'Nevicata Leggera',
    icon: 'CloudSnow',
    nightIcon: 'CloudSnow',
    theme: 'snowy',
    nightTheme: 'snowy',
    description: 'Fiocchi di neve radi e deboli',
    type: 'snow'
  },
  73: {
    label: 'Nevicata Moderata',
    icon: 'CloudSnow',
    nightIcon: 'CloudSnow',
    theme: 'snowy',
    nightTheme: 'snowy',
    description: 'Neve regolare con accumulo al suolo',
    type: 'snow'
  },
  75: {
    label: 'Forte Nevicata',
    icon: 'Snowflake',
    nightIcon: 'Snowflake',
    theme: 'snowy',
    nightTheme: 'snowy',
    description: 'Bufera o nevicate abbondanti e fitte',
    type: 'snow'
  },
  77: {
    label: 'Granuli di Neve',
    icon: 'Snowflake',
    nightIcon: 'Snowflake',
    theme: 'snowy',
    nightTheme: 'snowy',
    description: 'Granuli di ghiaccio opaco e neve tonda',
    type: 'snow'
  },
  80: {
    label: 'Rovesci di Pioggia Deboli',
    icon: 'CloudRain',
    nightIcon: 'CloudRain',
    theme: 'rainy',
    nightTheme: 'rainy',
    description: 'Acquazzoni brevi e intermittenti',
    type: 'rain'
  },
  81: {
    label: 'Rovesci di Pioggia Moderati',
    icon: 'CloudRainWind',
    nightIcon: 'CloudRainWind',
    theme: 'rainy',
    nightTheme: 'rainy',
    description: 'Acquazzoni improvvisi a carattere moderato',
    type: 'rain'
  },
  82: {
    label: 'Nubifragio / Rovesci Violenti',
    icon: 'CloudRainWind',
    nightIcon: 'CloudRainWind',
    theme: 'stormy',
    nightTheme: 'stormy',
    description: 'Rovesci torrenziali e violenti',
    type: 'storm'
  },
  85: {
    label: 'Rovesci di Neve Deboli',
    icon: 'CloudSnow',
    nightIcon: 'CloudSnow',
    theme: 'snowy',
    nightTheme: 'snowy',
    description: 'Rovesci improvvisi di neve debole',
    type: 'snow'
  },
  86: {
    label: 'Rovesci di Neve Forti',
    icon: 'Snowflake',
    nightIcon: 'Snowflake',
    theme: 'snowy',
    nightTheme: 'snowy',
    description: 'Rovesci violenti di neve e bufera',
    type: 'snow'
  },
  95: {
    label: 'Temporale',
    icon: 'CloudLightning',
    nightIcon: 'CloudLightning',
    theme: 'stormy',
    nightTheme: 'stormy',
    description: 'Attività elettrica con tuoni e fulmini',
    type: 'storm'
  },
  96: {
    label: 'Temporale con Grandine Debole',
    icon: 'CloudHail',
    nightIcon: 'CloudHail',
    theme: 'stormy',
    nightTheme: 'stormy',
    description: 'Temporale accompagnato da piccoli chicchi di grandine',
    type: 'storm'
  },
  99: {
    label: 'Temporale Violento con Grandine',
    icon: 'CloudHail',
    nightIcon: 'CloudHail',
    theme: 'stormy',
    nightTheme: 'stormy',
    description: 'Forte temporale con grandinata distruttiva e raffiche di vento',
    type: 'storm'
  }
};

export function getWeatherInfo(code, isDay = true) {
  const defaultInfo = {
    label: 'Variabile',
    icon: isDay ? 'Sun' : 'Moon',
    theme: isDay ? 'sunny' : 'clear-night',
    description: 'Condizioni atmosferiche variabili',
    type: 'clear'
  };

  const info = WMO_CODES[code] || defaultInfo;
  return {
    ...info,
    activeIcon: isDay ? info.icon : (info.nightIcon || info.icon),
    activeTheme: isDay ? info.theme : (info.nightTheme || info.theme)
  };
}
