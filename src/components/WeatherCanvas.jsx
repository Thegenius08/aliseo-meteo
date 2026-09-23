import React, { useCallback, useEffect, useRef } from 'react';

function getSolarMinutes(value, fallback) {
  if (!value) return fallback;
  const match = String(value).match(/T(\d{2}):(\d{2})/);
  if (match) return Number(match[1]) * 60 + Number(match[2]);

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.getHours() * 60 + date.getMinutes();
}

// Profili di rendering per livello di potenza del dispositivo:
// high = tutto al massimo, medium = DPR e particelle ridotti,
// low = niente luci additive né ombre sfocate (i colli di bottiglia su mobile)
const QUALITY_PROFILES = {
  high: { dprCap: 2, particles: 1.0, glow: true, rays: 1 },
  medium: { dprCap: 1.5, particles: 0.75, glow: true, rays: 0.7 },
  low: { dprCap: 1, particles: 0.45, glow: false, rays: 0.4 }
};

/**
 * Motore Canvas Atmosferico Cinematografico HD con Animazioni Avanzate:
 * - Rendering HiDPI a DevicePixelRatio (max 2x): nitido su display Retina
 * - Sole HDR con doppia corona, raggi volumetrici in dissolvenza e nucleo pulsante
 * - Luna 3D con terminatore, mari ombreggiati e stelle con diffraction spikes
 * - Nuvole bicolore (luce sopra / ombra sotto) con deriva fluida
 * - Pioggia in doppia passata motion-blur, fulmini con alone al plasma
 * - Neve Bokeh con alone sui fiocchi vicini, nebbia a doppio strato in parallasse
 * - Creste con foschia atmosferica e filo di luce, vignettatura cinematografica
 */
export default function WeatherCanvas({
  weatherType = 'clear',
  isDay = true,
  timePhase: timePhaseProp = null,
  sunrise = null,
  sunset = null,
  timezone = 'auto',
  reducedMotion = false,
  quality = 'high'
}) {
  const canvasRef = useRef(null);

  const getZonedMinutes = useCallback(() => {
    const safeZone = timezone && timezone !== 'auto'
      ? timezone
      : Intl.DateTimeFormat().resolvedOptions().timeZone;

    try {
      const parts = new Intl.DateTimeFormat('it-IT', {
        timeZone: safeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(new Date());

      const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
      const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
      return hour * 60 + minute;
    } catch {
      const now = new Date();
      return now.getHours() * 60 + now.getMinutes();
    }
  }, [timezone]);

  const getTimePhase = useCallback(() => {
    const nowMinutes = getZonedMinutes();
    const riseMinutes = getSolarMinutes(sunrise, 6 * 60 + 30);
    const setMinutes = getSolarMinutes(sunset, 20 * 60 + 15);

    if (nowMinutes >= riseMinutes - 45 && nowMinutes <= riseMinutes + 60) return 'sunrise';
    if (nowMinutes > riseMinutes + 60 && nowMinutes < setMinutes - 60) return 'day';
    if (nowMinutes >= setMinutes - 60 && nowMinutes <= setMinutes + 45) return 'sunset';
    if (nowMinutes > setMinutes + 45 && nowMinutes <= setMinutes + 90) return 'dusk';
    return 'night';
  }, [getZonedMinutes, sunrise, sunset]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId = null; // null = loop fermo (usato dalla pausa visibilità)

    // Alta definizione adattiva: rendering a DevicePixelRatio limitato dal
    // profilo di potenza (2x su top di gamma, 1x sui vecchi). Logica in pixel CSS.
    const profile = QUALITY_PROFILES[quality] || QUALITY_PROFILES.high;
    const DPR = Math.min(window.devicePixelRatio || 1, profile.dprCap);
    let width = window.innerWidth;
    let height = window.innerHeight;

    function fitCanvas() {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * DPR);
      canvas.height = Math.round(height * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    fitCanvas();

    // Fattore qualità adattivo: più particelle su schermi grandi, meno sui piccoli,
    // ulteriormente scalato dal profilo di potenza del dispositivo
    const qualityScale = () => Math.min(1.35, Math.max(0.65, (width * height) / (1440 * 900))) * profile.particles;

    // Fase dalla fonte di verita' (App) quando fornita; fallback al calcolo
    // interno con le stesse finestre, mai una terza logica.
    const timePhase = timePhaseProp ?? getTimePhase();

    const handleResize = () => {
      fitCanvas();
      initAtmosphere();
    };

    window.addEventListener('resize', handleResize);

    // Scene structures
    let rainDrops = [];
    let glassDroplets = [];
    let glassStreams = [];
    let ripples = [];
    let snowBokeh = [];
    let cloudClusters = [];
    let starfield = [];
    let shootingStars = [];
    let lightningBolt = { active: false, branches: [], flashAlpha: 0, timer: 0 };
    let volumetricRays = [];
    let goldenDustMotes = [];
    let hazeBands = [];
    let terrainLayers = [];

    function initAtmosphere() {
      rainDrops = [];
      glassDroplets = [];
      glassStreams = [];
      ripples = [];
      snowBokeh = [];
      cloudClusters = [];
      starfield = [];
      shootingStars = [];
      volumetricRays = [];
      goldenDustMotes = [];
      hazeBands = [];
      terrainLayers = [];

      const hazeCount = 5;
      for (let i = 0; i < hazeCount; i++) {
        hazeBands.push({
          y: height * (0.36 + i * 0.11),
          height: Math.random() * 90 + 70,
          speed: (Math.random() * 0.08 + 0.025) * (i % 2 === 0 ? 1 : -1),
          offset: Math.random() * width,
          alpha: Math.random() * 0.08 + 0.04
        });
      }

      for (let layer = 0; layer < 3; layer++) {
        const points = [];
        const baseline = height * (0.78 + layer * 0.075);
        const amplitude = 18 + layer * 20;
        const step = Math.max(48, width / 18);
        for (let x = -step; x <= width + step; x += step) {
          const wave = Math.sin((x * 0.006) + layer * 1.7) * amplitude;
          points.push({ x, y: baseline + wave + (Math.random() - 0.5) * amplitude });
        }
        terrainLayers.push({
          points,
          color: layer === 0 ? 'rgba(15, 23, 42, 0.18)' : layer === 1 ? 'rgba(8, 13, 26, 0.32)' : 'rgba(2, 6, 23, 0.55)',
          drift: layer * 0.03
        });
      }

      // 1. Pioggia & Gocce d'acqua fotorealistiche
      if (weatherType === 'rain' || weatherType === 'storm') {
        const Q = qualityScale();
        const dropCount = Math.round((weatherType === 'storm' ? 300 : 185) * Q);
        for (let i = 0; i < dropCount; i++) {
          rainDrops.push({
            x: Math.random() * (width + 250) - 100,
            y: Math.random() * height,
            len: Math.random() * 28 + 18,
            speed: Math.random() * 12 + 18,
            thickness: Math.random() * 1.8 + 0.8,
            alpha: Math.random() * 0.45 + 0.25,
            slant: -2.4
          });
        }

        const glassCount = Math.floor(width / 30);
        for (let i = 0; i < glassCount; i++) {
          glassDroplets.push({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: Math.random() * 4.5 + 2,
            alpha: Math.random() * 0.65 + 0.35,
            highlightOffset: Math.random() * 1.5 + 0.8
          });
        }

        for (let i = 0; i < 7; i++) {
          glassStreams.push({
            x: Math.random() * width,
            y: Math.random() * (height * 0.5),
            speed: Math.random() * 1.4 + 0.8,
            size: Math.random() * 3.5 + 2.5,
            trail: []
          });
        }
      }

      // 2. Neve 3D Bokeh
      if (weatherType === 'snow') {
        const flakeCount = Math.round(165 * qualityScale());
        for (let i = 0; i < flakeCount; i++) {
          const depth = Math.random();
          snowBokeh.push({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: depth > 0.85 ? Math.random() * 5 + 3.5 : depth > 0.5 ? Math.random() * 2.8 + 1.5 : Math.random() * 1.4 + 0.6,
            speed: depth * 1.6 + 0.6,
            alpha: depth > 0.85 ? 0.45 : depth > 0.5 ? 0.8 : 0.5,
            density: Math.random() * 100,
            wobbleSpeed: Math.random() * 0.02 + 0.01
          });
        }
      }

      // 3. Nuvole volumetriche in movimento fluido
      if (weatherType === 'cloudy' || weatherType === 'partly-cloudy' || weatherType === 'rain' || weatherType === 'storm') {
        const clusterCount = weatherType === 'cloudy' ? 6 : 4;
        for (let i = 0; i < clusterCount; i++) {
          const puffs = [];
          const puffCount = Math.floor(Math.random() * 6 + 6);
          for (let p = 0; p < puffCount; p++) {
            puffs.push({
              dx: (Math.random() - 0.5) * 190,
              dy: (Math.random() - 0.5) * 75,
              rad: Math.random() * 65 + 48,
              // Ombreggiatura: scuro in basso, illuminato in alto
              shade: Math.random() * 0.5 + 0.25,
              bobPhase: Math.random() * Math.PI * 2,
              bobAmp: Math.random() * 5 + 2
            });
          }
          cloudClusters.push({
            x: Math.random() * width,
            y: Math.random() * (height * 0.4) + 20,
            speed: Math.random() * 0.22 + 0.08,
            puffs,
            alpha: weatherType === 'storm' ? 0.42 : 0.24
          });
        }
      }

      // 4. Pulviscolo Solare Dorato (Golden Light Motes)
      if (timePhase === 'day' || timePhase === 'sunrise' || timePhase === 'sunset') {
        const moteCount = Math.round(55 * qualityScale());
        for (let i = 0; i < moteCount; i++) {
          goldenDustMotes.push({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: Math.random() * 2.2 + 0.8,
            alpha: Math.random() * 0.5 + 0.2,
            speedX: (Math.random() - 0.5) * 0.4,
            speedY: -Math.random() * 0.5 - 0.2,
            pulseSpeed: Math.random() * 0.03 + 0.01,
            pulseDir: 1
          });
        }

        const rayCount = Math.max(4, Math.round(12 * profile.rays));
        for (let i = 0; i < rayCount; i++) {
          volumetricRays.push({
            angle: (i * Math.PI * 2) / rayCount,
            length: Math.random() * 380 + 260,
            opacity: Math.random() * 0.13 + 0.04,
            width: Math.random() * 22 + 14,
            rotSpeed: (Math.random() * 0.0012 + 0.0005) * (i % 2 === 0 ? 1 : -1)
          });
        }
      }

      // 5. Starfield Notturno
      if (timePhase === 'night' || timePhase === 'dusk' || !isDay) {
        const starCount = Math.round((timePhase === 'dusk' ? 80 : 210) * qualityScale());
        for (let i = 0; i < starCount; i++) {
          const type = Math.random();
          let col = 'rgba(255, 255, 255,';
          if (type > 0.85) col = 'rgba(186, 230, 253,';
          else if (type > 0.7) col = 'rgba(254, 240, 138,';

          const starR = Math.random();
          starfield.push({
            x: Math.random() * width,
            y: Math.random() * (height * 0.75),
            radius: starR > 0.93 ? Math.random() * 1.4 + 2.2 : Math.random() * 1.8 + 0.4,
            alpha: Math.random() * 0.85 + 0.15,
            twinkleSpeed: Math.random() * 0.03 + 0.008,
            twinkleDir: Math.random() > 0.5 ? 1 : -1,
            color: col,
            // Le più luminose hanno bagliore a croce (diffraction spike)
            cross: starR > 0.93
          });
        }
      }
    }

    initAtmosphere();

    function createLightningFork(startX, startY) {
      const branches = [];
      let curX = startX;
      let curY = startY;
      const count = Math.floor(Math.random() * 10 + 12);

      for (let i = 0; i < count; i++) {
        const nextX = curX + (Math.random() * 70 - 35);
        const nextY = curY + (Math.random() * 45 + 20);
        branches.push({ x1: curX, y1: curY, x2: nextX, y2: nextY, width: 2.8 });

        if (Math.random() > 0.5) {
          branches.push({
            x1: curX,
            y1: curY,
            x2: curX + (Math.random() * 100 - 50),
            y2: curY + (Math.random() * 35 + 15),
            width: 1.4
          });
        }

        curX = nextX;
        curY = nextY;
      }
      return branches;
    }

    let frame = 0;
    // Su profilo basso niente luci additive né ombre sfocate (costosissime su vecchie GPU)
    const useGlow = profile.glow;

    function drawAtmosphericDepth() {
      const skyGlow = ctx.createLinearGradient(0, 0, 0, height);
      if (timePhase === 'sunrise') {
        skyGlow.addColorStop(0, 'rgba(76, 29, 149, 0.12)');
        skyGlow.addColorStop(0.45, 'rgba(251, 146, 60, 0.14)');
        skyGlow.addColorStop(1, 'rgba(15, 23, 42, 0.30)');
      } else if (timePhase === 'sunset') {
        skyGlow.addColorStop(0, 'rgba(49, 46, 129, 0.18)');
        skyGlow.addColorStop(0.42, 'rgba(249, 115, 22, 0.18)');
        skyGlow.addColorStop(1, 'rgba(2, 6, 23, 0.34)');
      } else if (timePhase === 'night' || timePhase === 'dusk' || !isDay) {
        skyGlow.addColorStop(0, 'rgba(2, 6, 23, 0.18)');
        skyGlow.addColorStop(0.62, 'rgba(15, 23, 42, 0.22)');
        skyGlow.addColorStop(1, 'rgba(2, 6, 23, 0.45)');
      } else {
        skyGlow.addColorStop(0, 'rgba(125, 211, 252, 0.10)');
        skyGlow.addColorStop(0.48, 'rgba(186, 230, 253, 0.08)');
        skyGlow.addColorStop(1, 'rgba(8, 47, 73, 0.26)');
      }
      ctx.fillStyle = skyGlow;
      ctx.fillRect(0, 0, width, height);

      hazeBands.forEach((band, index) => {
        band.offset += band.speed;
        const grad = ctx.createLinearGradient(0, band.y - band.height * 0.5, 0, band.y + band.height * 0.5);
        const hazeColor = weatherType === 'fog'
          ? '203, 213, 225'
          : weatherType === 'rain' || weatherType === 'storm'
          ? '148, 163, 184'
          : '226, 232, 240';
        grad.addColorStop(0, `rgba(${hazeColor}, 0)`);
        grad.addColorStop(0.5, `rgba(${hazeColor}, ${band.alpha + (index * 0.012)})`);
        grad.addColorStop(1, `rgba(${hazeColor}, 0)`);
        ctx.fillStyle = grad;
        ctx.save();
        ctx.translate(Math.sin(frame * 0.002 + index) * 18, 0);
        ctx.fillRect(-40, band.y - band.height * 0.5, width + 80, band.height);
        ctx.restore();
      });
    }

    function drawTerrainDepth() {
      // Creste lontane azzurrate per foschia atmosferica, vicine quasi nere
      const ridgePalette = [
        { top: 'rgba(51, 65, 85, 0.30)', bottom: 'rgba(15, 23, 42, 0.42)', edge: 'rgba(148, 184, 220, 0.35)' },
        { top: 'rgba(30, 41, 59, 0.42)', bottom: 'rgba(8, 13, 26, 0.55)', edge: 'rgba(125, 180, 220, 0.22)' },
        { top: 'rgba(15, 23, 42, 0.62)', bottom: 'rgba(2, 6, 23, 0.78)', edge: 'rgba(186, 220, 240, 0.14)' }
      ];
      terrainLayers.forEach((layer, index) => {
        ctx.save();
        ctx.translate(Math.sin(frame * 0.001 + index) * 5, 0);
        ctx.beginPath();
        ctx.moveTo(layer.points[0].x, height + 40);
        layer.points.forEach((point, pointIndex) => {
          if (pointIndex === 0) ctx.lineTo(point.x, point.y);
          else {
            const prev = layer.points[pointIndex - 1];
            const cx = (prev.x + point.x) / 2;
            const cy = (prev.y + point.y) / 2;
            ctx.quadraticCurveTo(prev.x, prev.y, cx, cy);
          }
        });
        ctx.lineTo(width + 80, height + 40);
        ctx.closePath();
        const pal = ridgePalette[index] || ridgePalette[2];
        const topY = Math.min(...layer.points.map(p => p.y));
        const terrGrad = ctx.createLinearGradient(0, topY, 0, height + 40);
        terrGrad.addColorStop(0, pal.top);
        terrGrad.addColorStop(1, pal.bottom);
        ctx.fillStyle = terrGrad;
        ctx.fill();
        // Filo di luce sul crinale (controluce lunare/solare)
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        layer.points.forEach((point, pointIndex) => {
          if (pointIndex === 0) ctx.moveTo(point.x, point.y);
          else {
            const prev = layer.points[pointIndex - 1];
            const cx = (prev.x + point.x) / 2;
            const cy = (prev.y + point.y) / 2;
            ctx.quadraticCurveTo(prev.x, prev.y, cx, cy);
          }
        });
        ctx.stroke();
        ctx.restore();
      });
    }

    function render() {
      frame++;
      ctx.clearRect(0, 0, width, height);
      drawAtmosphericDepth();

      // A. SOLE FOTOREALISTICO & PARTICELLE DI LUCE
      if (timePhase === 'sunrise' || timePhase === 'day' || timePhase === 'sunset') {
        let sunX = width * 0.82;
        let sunY = height * 0.16;
        let coreColor = 'rgba(255, 255, 255, 0.98)';
        let haloColor1 = 'rgba(254, 240, 138, 0.45)';
        let haloColor2 = 'rgba(251, 191, 36, 0.22)';
        let coronaRadius = 340;

        if (timePhase === 'sunrise') {
          sunX = width * 0.72;
          sunY = height * 0.42;
          haloColor1 = 'rgba(251, 146, 60, 0.5)';
          haloColor2 = 'rgba(244, 114, 182, 0.25)';
        } else if (timePhase === 'sunset') {
          sunX = width * 0.25;
          sunY = height * 0.52;
          coreColor = 'rgba(254, 215, 170, 0.98)';
          haloColor1 = 'rgba(234, 88, 12, 0.55)';
          haloColor2 = 'rgba(192, 38, 211, 0.2)';
        }

        // Luci additive: i bagliori si sommano invece di coprirsi (effetto HDR)
        if (useGlow) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
        }

        // Corona esterna ampia (alone atmosferico)
        const outerHalo = ctx.createRadialGradient(sunX, sunY, coronaRadius * 0.3, sunX, sunY, coronaRadius * 1.7);
        outerHalo.addColorStop(0, haloColor2);
        outerHalo.addColorStop(0.55, 'rgba(251, 191, 36, 0.07)');
        outerHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = outerHalo;
        ctx.beginPath();
        ctx.arc(sunX, sunY, coronaRadius * 1.7, 0, Math.PI * 2);
        ctx.fill();

        // Corona Atmosferica interna a più strati
        const corona = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, coronaRadius);
        corona.addColorStop(0, haloColor1);
        corona.addColorStop(0.25, haloColor2);
        corona.addColorStop(0.55, 'rgba(251, 191, 36, 0.10)');
        corona.addColorStop(0.8, 'rgba(251, 191, 36, 0.03)');
        corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = corona;
        ctx.beginPath();
        ctx.arc(sunX, sunY, coronaRadius, 0, Math.PI * 2);
        ctx.fill();

        // Raggi volumetrici con dissolvenza lungo la lunghezza
        volumetricRays.forEach(ray => {
          ray.angle += ray.rotSpeed;
          ctx.save();
          ctx.translate(sunX, sunY);
          ctx.rotate(ray.angle);
          const w = ray.width || 30;
          const rayGrad = ctx.createLinearGradient(0, 0, 0, ray.length);
          rayGrad.addColorStop(0, `rgba(254, 240, 138, ${ray.opacity})`);
          rayGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-w, ray.length);
          ctx.lineTo(w, ray.length);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        });
        if (useGlow) ctx.restore();

        // Nucleo Solare ad alta definizione: disco netto + alone pulsante
        const pulse = 1 + Math.sin(frame * 0.02) * 0.03;
        const coreGlow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 40 * pulse);
        coreGlow.addColorStop(0, '#FFFFFF');
        coreGlow.addColorStop(0.45, coreColor);
        coreGlow.addColorStop(0.75, haloColor1);
        coreGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 40 * pulse, 0, Math.PI * 2);
        ctx.fill();
        // Disco fotosferico con bordo definito
        ctx.fillStyle = '#FFFDF5';
        ctx.beginPath();
        ctx.arc(sunX, sunY, 21, 0, Math.PI * 2);
        ctx.fill();

        // Pulviscolo dorato fluttuante
        goldenDustMotes.forEach(mote => {
          mote.x += mote.speedX;
          mote.y += mote.speedY;
          mote.alpha += mote.pulseSpeed * mote.pulseDir;
          if (mote.alpha > 0.6) { mote.alpha = 0.6; mote.pulseDir = -1; }
          else if (mote.alpha < 0.1) { mote.alpha = 0.1; mote.pulseDir = 1; }

          if (mote.y < -10) mote.y = height + 10;
          if (mote.x < 0) mote.x = width;
          if (mote.x > width) mote.x = 0;

          ctx.fillStyle = `rgba(254, 240, 138, ${mote.alpha})`;
          ctx.beginPath();
          ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // B. LUNA & NOTTE STELLATA
      if ((timePhase === 'night' || timePhase === 'dusk' || !isDay) && weatherType !== 'storm') {
        const moonX = width * 0.85;
        const moonY = height * 0.18;

        // Alone lunare a doppio strato in luce additiva
        if (useGlow) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
        }
        const moonCorona = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 230);
        moonCorona.addColorStop(0, 'rgba(224, 242, 254, 0.38)');
        moonCorona.addColorStop(0.3, 'rgba(147, 197, 253, 0.16)');
        moonCorona.addColorStop(0.65, 'rgba(147, 197, 253, 0.05)');
        moonCorona.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = moonCorona;
        ctx.beginPath();
        ctx.arc(moonX, moonY, 230, 0, Math.PI * 2);
        ctx.fill();
        if (useGlow) ctx.restore();

        // Disco lunare con terminatore 3D (ombra crescente a destra)
        const moonGrad = ctx.createRadialGradient(moonX - 9, moonY - 9, 4, moonX, moonY, 30);
        moonGrad.addColorStop(0, '#FFFFFF');
        moonGrad.addColorStop(0.7, '#E2E8F0');
        moonGrad.addColorStop(1, '#94A3B8');
        ctx.fillStyle = moonGrad;
        ctx.beginPath();
        ctx.arc(moonX, moonY, 26, 0, Math.PI * 2);
        ctx.fill();

        // Mari lunari con bordo d'ombra per profondità
        const maria = [
          { x: -7, y: -6, r: 8 }, { x: 6, y: 4, r: 11 }, { x: -5, y: 10, r: 6 },
          { x: 9, y: -9, r: 4.5 }, { x: -12, y: 3, r: 3.5 }
        ];
        maria.forEach(m => {
          ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
          ctx.beginPath();
          ctx.arc(moonX + m.x, moonY + m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.beginPath();
          ctx.arc(moonX + m.x - m.r * 0.25, moonY + m.y - m.r * 0.25, m.r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        });

        starfield.forEach(s => {
          s.alpha += s.twinkleSpeed * s.twinkleDir;
          if (s.alpha > 0.95) { s.alpha = 0.95; s.twinkleDir = -1; }
          else if (s.alpha < 0.15) { s.alpha = 0.15; s.twinkleDir = 1; }

          // Alone morbido dietro le stelle luminose
          if (s.cross) {
            const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.radius * 4);
            glow.addColorStop(0, `${s.color} ${Math.min(0.8, s.alpha)})`);
            glow.addColorStop(1, `${s.color} 0)`);
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.radius * 4, 0, Math.PI * 2);
            ctx.fill();
            // Bagliore a croce (diffraction spike)
            ctx.strokeStyle = `${s.color} ${s.alpha * 0.7})`;
            ctx.lineWidth = 1;
            const L = s.radius * 5;
            ctx.beginPath();
            ctx.moveTo(s.x - L, s.y); ctx.lineTo(s.x + L, s.y);
            ctx.moveTo(s.x, s.y - L); ctx.lineTo(s.x, s.y + L);
            ctx.stroke();
          }

          ctx.fillStyle = `${s.color} ${s.alpha})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
          ctx.fill();
        });

        if (frame % 340 === 0 && Math.random() > 0.2) {
          shootingStars.push({
            x: Math.random() * width * 0.7,
            y: Math.random() * (height * 0.3),
            len: Math.random() * 120 + 70,
            life: 30
          });
        }

        for (let i = shootingStars.length - 1; i >= 0; i--) {
          const st = shootingStars[i];
          st.life--;
          ctx.strokeStyle = `rgba(255, 255, 255, ${st.life / 30})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(st.x, st.y);
          ctx.lineTo(st.x + st.len, st.y + st.len * 0.45);
          ctx.stroke();

          if (st.life <= 0) shootingStars.splice(i, 1);
        }
      }

      // C. NUVOLE VOLUMETRICHE con luce/ombra (illuminate sopra, scure sotto)
      const stormy = weatherType === 'storm';
      cloudClusters.forEach(c => {
        c.x += c.speed;
        if (c.x > width + 250) c.x = -250;

        ctx.save();
        ctx.translate(c.x, c.y);

        c.puffs.forEach(p => {
          const bobY = p.dy + Math.sin(frame * 0.008 + (p.bobPhase || 0)) * (p.bobAmp || 3);
          // Lobo d'ombra inferiore
          const shade = ctx.createRadialGradient(p.dx, bobY + p.rad * 0.25, 0, p.dx, bobY + p.rad * 0.25, p.rad);
          if (stormy) {
            shade.addColorStop(0, `rgba(15, 23, 42, ${c.alpha * (p.shade || 0.4)})`);
            shade.addColorStop(1, 'rgba(0,0,0,0)');
          } else {
            shade.addColorStop(0, `rgba(100, 116, 139, ${c.alpha * (p.shade || 0.4) * 0.55})`);
            shade.addColorStop(1, 'rgba(100, 116, 139, 0)');
          }
          ctx.fillStyle = shade;
          ctx.beginPath();
          ctx.arc(p.dx, bobY + p.rad * 0.25, p.rad, 0, Math.PI * 2);
          ctx.fill();
          // Lobo illuminato superiore
          const lit = ctx.createRadialGradient(p.dx, bobY - p.rad * 0.2, 0, p.dx, bobY - p.rad * 0.2, p.rad * 0.95);
          if (stormy) {
            lit.addColorStop(0, `rgba(51, 65, 85, ${c.alpha})`);
            lit.addColorStop(0.75, `rgba(30, 41, 59, ${c.alpha * 0.55})`);
            lit.addColorStop(1, 'rgba(0,0,0,0)');
          } else {
            lit.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.85, c.alpha + 0.28)})`);
            lit.addColorStop(0.65, `rgba(241, 245, 249, ${c.alpha * 0.6})`);
            lit.addColorStop(1, 'rgba(255, 255, 255, 0)');
          }
          ctx.fillStyle = lit;
          ctx.beginPath();
          ctx.arc(p.dx, bobY - p.rad * 0.2, p.rad * 0.95, 0, Math.PI * 2);
          ctx.fill();
        });

        ctx.restore();
      });

      // D. PIOGGIA, TEMPORALE & GOCCE SU VETRO
      if (weatherType === 'rain' || weatherType === 'storm') {
        if (weatherType === 'storm') {
          if (Math.random() < 0.008 && !lightningBolt.active) {
            lightningBolt.active = true;
            const lx = Math.random() * (width * 0.8) + width * 0.1;
            lightningBolt.branches = createLightningFork(lx, Math.random() * 40);
            lightningBolt.flashAlpha = 1.0;
            lightningBolt.timer = 12;
          }

          if (lightningBolt.active) {
            // Doppio lampo: pre-flash tenue + flash principale
            const flash = lightningBolt.flashAlpha;
            ctx.fillStyle = `rgba(224, 231, 255, ${flash * 0.4})`;
            ctx.fillRect(0, 0, width, height);

            ctx.save();
            ctx.shadowColor = `rgba(125, 211, 252, ${flash})`;
            ctx.shadowBlur = useGlow ? 28 : 0;
            ctx.strokeStyle = `rgba(186, 230, 253, ${flash})`;
            ctx.lineWidth = 6;
            ctx.beginPath();
            lightningBolt.branches.forEach(b => {
              ctx.moveTo(b.x1, b.y1);
              ctx.lineTo(b.x2, b.y2);
            });
            ctx.stroke();
            ctx.restore();

            // Nucleo incandescente
            ctx.save();
            ctx.shadowColor = `rgba(255, 255, 255, ${flash})`;
            ctx.shadowBlur = useGlow ? 12 : 0;
            ctx.strokeStyle = `rgba(255, 255, 255, ${flash})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            lightningBolt.branches.forEach(b => {
              ctx.moveTo(b.x1, b.y1);
              ctx.lineTo(b.x2, b.y2);
            });
            ctx.stroke();
            ctx.restore();

            lightningBolt.timer--;
            lightningBolt.flashAlpha -= 0.09;
            if (lightningBolt.timer <= 0) lightningBolt.active = false;
          }
        }

        // Pioggia in doppia passata: scia tenue larga + nucleo luminoso (motion blur)
        ctx.lineCap = 'round';
        const rainTint = weatherType === 'storm' ? '186, 230, 253' : '125, 211, 252';

        ctx.strokeStyle = `rgba(${rainTint}, 0.22)`;
        rainDrops.forEach(r => {
          ctx.lineWidth = r.thickness + 2.2;
          ctx.beginPath();
          ctx.moveTo(r.x, r.y - r.len * 0.4);
          ctx.lineTo(r.x + r.slant, r.y + r.len);
          ctx.stroke();
        });

        ctx.strokeStyle = `rgba(${rainTint}, 0.75)`;
        rainDrops.forEach(r => {
          ctx.lineWidth = r.thickness;
          ctx.beginPath();
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(r.x + r.slant, r.y + r.len);
          ctx.stroke();

          r.y += r.speed;
          r.x += r.slant * 0.5;

          if (r.y > height) {
            if (Math.random() > 0.6) {
              ripples.push({
                x: r.x,
                y: height - Math.random() * 35,
                radius: 1,
                maxRadius: Math.random() * 16 + 6,
                alpha: 0.55
              });
            }
            r.y = -25;
            r.x = Math.random() * (width + 250) - 100;
          }
        });

        // Gocce rifrattive su vetro
        glassDroplets.forEach(g => {
          const dropGrad = ctx.createRadialGradient(g.x - g.highlightOffset, g.y - g.highlightOffset, 0, g.x, g.y, g.radius);
          dropGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
          dropGrad.addColorStop(0.4, `rgba(186, 230, 253, ${g.alpha})`);
          dropGrad.addColorStop(1, 'rgba(15, 23, 42, 0.25)');

          ctx.fillStyle = dropGrad;
          ctx.beginPath();
          ctx.arc(g.x, g.y, g.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
          ctx.beginPath();
          ctx.arc(g.x - g.radius * 0.35, g.y - g.radius * 0.35, g.radius * 0.25, 0, Math.PI * 2);
          ctx.fill();
        });

        // Scie fluide
        glassStreams.forEach(st => {
          st.y += st.speed;
          st.trail.push({ x: st.x, y: st.y });
          if (st.trail.length > 20) st.trail.shift();

          ctx.strokeStyle = 'rgba(186, 230, 253, 0.4)';
          ctx.lineWidth = st.size * 0.6;
          ctx.beginPath();
          st.trail.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.size, 0, Math.PI * 2);
          ctx.fill();

          if (st.y > height + 50) {
            st.y = -20;
            st.x = Math.random() * width;
            st.trail = [];
          }
        });

        // Ripples
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          ctx.strokeStyle = `rgba(56, 189, 248, ${rp.alpha})`;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(rp.x, rp.y, rp.radius, rp.radius * 0.35, 0, 0, Math.PI * 2);
          ctx.stroke();

          rp.radius += 0.7;
          rp.alpha -= 0.02;

          if (rp.alpha <= 0 || rp.radius >= rp.maxRadius) {
            ripples.splice(i, 1);
          }
        }
      }

      // E. NEVE BOKEH con anello luminoso sui fiocchi vicini
      if (weatherType === 'snow') {
        snowBokeh.forEach(sn => {
          const near = sn.radius > 3;
          if (near) {
            // Alone bokeh sfocato
            const halo = ctx.createRadialGradient(sn.x, sn.y, 0, sn.x, sn.y, sn.radius * 2.6);
            halo.addColorStop(0, `rgba(224, 242, 254, ${sn.alpha * 0.5})`);
            halo.addColorStop(1, 'rgba(224, 242, 254, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(sn.x, sn.y, sn.radius * 2.6, 0, Math.PI * 2);
            ctx.fill();
            // Nucleo cristallino con mini-bagliore
            ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, sn.alpha + 0.25)})`;
          } else {
            ctx.fillStyle = `rgba(240, 249, 255, ${sn.alpha})`;
          }
          ctx.beginPath();
          ctx.arc(sn.x, sn.y, sn.radius, 0, Math.PI * 2);
          ctx.fill();

          sn.y += sn.speed;
          sn.x += Math.sin(frame * sn.wobbleSpeed + sn.density) * 0.9;

          if (sn.y > height + 20) {
            sn.y = -10;
            sn.x = Math.random() * width;
          }
        });
      }

      // F. NEBBIA a doppio strato in deriva opposta (parallasse)
      if (weatherType === 'fog') {
        const fogLayers = [
          { y0: 0.15, y1: 0.75, peak: 0.22, drift: 0.35, tone: '203, 213, 225' },
          { y0: 0.45, y1: 1.0, peak: 0.38, drift: -0.22, tone: '148, 163, 184' }
        ];
        fogLayers.forEach((L, li) => {
          const off = Math.sin(frame * 0.0016 * (li + 1) + li * 2.1) * width * 0.06 * Math.sign(L.drift);
          const fogGrad = ctx.createLinearGradient(0, height * L.y0, 0, height * L.y1);
          fogGrad.addColorStop(0, `rgba(${L.tone}, 0)`);
          fogGrad.addColorStop(0.55, `rgba(${L.tone}, ${L.peak})`);
          fogGrad.addColorStop(1, `rgba(${L.tone}, ${L.peak * 1.4})`);
          ctx.fillStyle = fogGrad;
          ctx.fillRect(off - 60, height * L.y0, width + 120, height * (L.y1 - L.y0));
        });
      }

      drawTerrainDepth();

      // Vignettatura cinematografica finale: bordi scuri, centro luminoso
      const vignette = ctx.createRadialGradient(
        width / 2, height * 0.42, Math.min(width, height) * 0.35,
        width / 2, height * 0.5, Math.max(width, height) * 0.75
      );
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vignette.addColorStop(1, 'rgba(2, 6, 23, 0.42)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      // Rispetta reduced-motion: un solo frame statico, nessun loop
      if (reducedMotion) return;

      // Pausa reale quando la scheda è in background: niente GPU/batteria
      // sprecati (su iPhone il canvas fermo evita calore e drain).
      if (document.hidden) {
        animationFrameId = null;
        return;
      }
      animationFrameId = requestAnimationFrame(render);
    }

    render();

    // Ferma/riparte il loop in base alla visibilità della scheda
    const onVisibility = () => {
      if (reducedMotion) return;
      if (document.hidden) {
        if (animationFrameId !== null) {
          cancelAnimationFrame(animationFrameId);
          animationFrameId = null;
        }
      } else if (animationFrameId === null) {
        animationFrameId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
    };
  }, [weatherType, isDay, timePhaseProp, sunrise, sunset, timezone, getTimePhase, reducedMotion, quality]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0 transition-opacity duration-1000"
      style={{ width: '100vw', height: '100vh' }}
    />
  );
}
