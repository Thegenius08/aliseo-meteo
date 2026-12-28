import React from 'react';
import {
  Sun,
  SunDim,
  Moon,
  Cloud,
  CloudSun,
  CloudMoon,
  CloudRain,
  CloudRainWind,
  CloudDrizzle,
  CloudLightning,
  CloudSnow,
  Snowflake,
  CloudFog,
  CloudHail,
  Wind
} from 'lucide-react';
import { resolveWeatherDisplay } from '../services/weather/display/weatherDisplay';

const ICONS = {
  Sun,
  SunDim,
  Moon,
  Cloud,
  CloudSun,
  CloudMoon,
  CloudRain,
  CloudRainWind,
  CloudDrizzle,
  CloudLightning,
  CloudSnow,
  Snowflake,
  CloudFog,
  CloudHail,
  Wind
};

// UNICA fonte: `resolved` (da resolveWeatherDisplay). Mai mescolare `code` della
// prop con il display: prima di questa correzione i colori/animazioni venivano
// sempre dal default code=0 (sole di giorno su ogni icona, glow luna di notte).
export default function WeatherIcon({
  code = null,
  isDay = null,
  size = 32,
  className = '',
  animate = true,
  display = null,
  time = null,
  sunrise = null,
  sunset = null,
  precipitation = null,
  precipitationProbability = null,
  snowfall = null,
  cloudCover = null,
  temperature = null,
  windGusts = null,
  cape = null,
}) {
  const resolved = display || resolveWeatherDisplay({
    code,
    time,
    sunrise,
    sunset,
    precipitation,
    precipitationProbability,
    snowfall,
    cloudCover,
    temperature,
    windGusts,
    cape,
    // `isDay` esplicito solo se booleano; altrimenti si deriva da orari solari
    // o dall'ora locale (mai "giorno" per default di notte).
    fallbackIsDay: typeof isDay === 'boolean' ? isDay : null,
  });
  const IconComponent = ICONS[resolved.icon] || (resolved.isDay ? Sun : Moon);
  const isDayResolved = resolved.isDay;

  // Classi di colore e glow in base al tipo di meteo (stesso oggetto dell'icona)
  let colorClass = 'text-amber-400';
  let animClass = '';

  switch (resolved.condition) {
    case 'clear':
      colorClass = isDayResolved ? 'text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.5)]' : 'text-indigo-300 drop-shadow-[0_0_10px_rgba(165,180,252,0.4)]';
      animClass = animate ? (isDayResolved ? 'animate-spin-slow' : 'animate-pulse-slow') : '';
      break;
    case 'partly-cloudy':
      colorClass = isDayResolved ? 'text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.3)]' : 'text-slate-300';
      animClass = animate ? 'animate-float' : '';
      break;
    case 'cloudy':
      colorClass = 'text-slate-300 drop-shadow-[0_0_6px_rgba(148,163,184,0.3)]';
      animClass = animate ? 'animate-float-slow' : '';
      break;
    case 'rain':
      colorClass = 'text-sky-400 drop-shadow-[0_0_10px_rgba(56,189,248,0.4)]';
      animClass = animate ? 'animate-bounce-subtle' : '';
      break;
    case 'storm':
      colorClass = 'text-purple-400 drop-shadow-[0_0_14px_rgba(168,85,247,0.5)]';
      animClass = animate ? 'animate-pulse' : '';
      break;
    case 'snow':
      colorClass = 'text-cyan-200 drop-shadow-[0_0_12px_rgba(165,243,252,0.6)]';
      animClass = animate ? 'animate-float' : '';
      break;
    case 'fog':
      colorClass = 'text-slate-400 drop-shadow-[0_0_8px_rgba(203,213,225,0.3)]';
      break;
    default:
      colorClass = 'text-sky-300';
  }

  return (
    <div className={`inline-flex items-center justify-center ${animClass} ${className}`}>
      <IconComponent size={size} className={colorClass} strokeWidth={1.75} />
    </div>
  );
}
