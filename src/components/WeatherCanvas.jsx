import React, { useCallback, useEffect, useRef } from 'react';

function getSolarMinutes(value, fallback) {
  if (!value) return fallback;
  const match = String(value).match(/T(\d{2}):(\d{2})/);
  if (match) return Number(match[1]) * 60 + Number(match[2]);

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.getHours() * 60 + date.getMinutes();
}

/**
 * Motore Canvas Atmosferico Cinematografico & Fotorealistico con Animazioni Avanzate:
 * - Pulviscolo solare dorato fluttuante (Golden Dust Motes) durante giorno, alba e tramonto
 * - Sole fotorealistico con corona di Rayleigh dinamica e raggi rotanti
 * - Luna realistica con texture dei mari lunari, alone morbido e stelle scintillanti
 * - Simulatore "Pioggia su Vetro" con gocce riflettenti, scie d'acqua e increspature dinamiche
 * - Temporali con lampi a plasma ramificati ad alta tensione
 * - Neve 3D con effetto Bokeh e turbolenza naturale del vento
 * - Nuvole volumetriche con sfumature fluide organiche
 */
export default function WeatherCanvas({
  weatherType = 'clear',
  isDay = true,
  sunrise = null,
  sunset = null,
  timezone = 'auto',
  reducedMotion = false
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
    let animationFrameId;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const timePhase = getTimePhase();

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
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
        const dropCount = weatherType === 'storm' ? 280 : 170;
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
        const flakeCount = 150;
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
              dx: (Math.random() - 0.5) * 180,
              dy: (Math.random() - 0.5) * 70,
              rad: Math.random() * 60 + 45
            });
          }
          cloudClusters.push({
            x: Math.random() * width,
            y: Math.random() * (height * 0.4) + 20,
            speed: Math.random() * 0.22 + 0.08,
            puffs,
            alpha: weatherType === 'storm' ? 0.4 : 0.22
          });
        }
      }

      // 4. Pulviscolo Solare Dorato (Golden Light Motes)
      if (timePhase === 'day' || timePhase === 'sunrise' || timePhase === 'sunset') {
        const moteCount = 45;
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

        for (let i = 0; i < 8; i++) {
          volumetricRays.push({
            angle: (i * Math.PI) / 4,
            length: Math.random() * 340 + 240,
            opacity: Math.random() * 0.14 + 0.05,
            rotSpeed: (Math.random() * 0.0012 + 0.0005) * (i % 2 === 0 ? 1 : -1)
          });
        }
      }

      // 5. Starfield Notturno
      if (timePhase === 'night' || timePhase === 'dusk' || !isDay) {
        const starCount = timePhase === 'dusk' ? 70 : 190;
        for (let i = 0; i < starCount; i++) {
          const type = Math.random();
          let col = 'rgba(255, 255, 255,';
          if (type > 0.85) col = 'rgba(186, 230, 253,';
          else if (type > 0.7) col = 'rgba(254, 240, 138,';

          starfield.push({
            x: Math.random() * width,
            y: Math.random() * (height * 0.75),
            radius: Math.random() * 1.8 + 0.4,
            alpha: Math.random() * 0.85 + 0.15,
            twinkleSpeed: Math.random() * 0.03 + 0.008,
            twinkleDir: Math.random() > 0.5 ? 1 : -1,
            color: col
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
        ctx.fillStyle = layer.color;
        ctx.fill();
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

        // Corona Atmosferica
        const corona = ctx.createRadialGradient(sunX, sunY, 15, sunX, sunY, coronaRadius);
        corona.addColorStop(0, haloColor1);
        corona.addColorStop(0.3, haloColor2);
        corona.addColorStop(0.7, 'rgba(251, 191, 36, 0.05)');
        corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = corona;
        ctx.beginPath();
        ctx.arc(sunX, sunY, coronaRadius, 0, Math.PI * 2);
        ctx.fill();

        // Nucleo Solare
        const coreGlow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 34);
        coreGlow.addColorStop(0, '#FFFFFF');
        coreGlow.addColorStop(0.6, coreColor);
        coreGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
        ctx.fill();

        // Raggi Solari
        volumetricRays.forEach(ray => {
          ray.angle += ray.rotSpeed;
          ctx.save();
          ctx.translate(sunX, sunY);
          ctx.rotate(ray.angle);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-30, ray.length);
          ctx.lineTo(30, ray.length);
          ctx.closePath();
          ctx.fillStyle = `rgba(253, 224, 71, ${ray.opacity})`;
          ctx.fill();
          ctx.restore();
        });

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

        const moonCorona = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 190);
        moonCorona.addColorStop(0, 'rgba(224, 242, 254, 0.35)');
        moonCorona.addColorStop(0.4, 'rgba(147, 197, 253, 0.15)');
        moonCorona.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = moonCorona;
        ctx.beginPath();
        ctx.arc(moonX, moonY, 190, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(moonX, moonY, 26, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(148, 163, 184, 0.3)';
        ctx.beginPath();
        ctx.arc(moonX - 7, moonY - 6, 8, 0, Math.PI * 2);
        ctx.arc(moonX + 6, moonY + 4, 11, 0, Math.PI * 2);
        ctx.arc(moonX - 5, moonY + 10, 6, 0, Math.PI * 2);
        ctx.fill();

        starfield.forEach(s => {
          s.alpha += s.twinkleSpeed * s.twinkleDir;
          if (s.alpha > 0.95) { s.alpha = 0.95; s.twinkleDir = -1; }
          else if (s.alpha < 0.15) { s.alpha = 0.15; s.twinkleDir = 1; }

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

      // C. NUVOLE VOLUMETRICHE
      cloudClusters.forEach(c => {
        c.x += c.speed;
        if (c.x > width + 250) c.x = -250;

        ctx.save();
        ctx.translate(c.x, c.y);

        c.puffs.forEach(p => {
          const grad = ctx.createRadialGradient(p.dx, p.dy, 0, p.dx, p.dy, p.rad);
          if (weatherType === 'storm') {
            grad.addColorStop(0, `rgba(30, 41, 59, ${c.alpha})`);
            grad.addColorStop(0.8, `rgba(15, 23, 42, ${c.alpha * 0.6})`);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
          } else {
            grad.addColorStop(0, `rgba(255, 255, 255, ${c.alpha})`);
            grad.addColorStop(0.7, `rgba(241, 245, 249, ${c.alpha * 0.5})`);
            grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.dx, p.dy, p.rad, 0, Math.PI * 2);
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
            ctx.fillStyle = `rgba(224, 231, 255, ${lightningBolt.flashAlpha * 0.45})`;
            ctx.fillRect(0, 0, width, height);

            ctx.strokeStyle = `rgba(186, 230, 253, ${lightningBolt.flashAlpha})`;
            ctx.lineWidth = 5.5;
            ctx.beginPath();
            lightningBolt.branches.forEach(b => {
              ctx.moveTo(b.x1, b.y1);
              ctx.lineTo(b.x2, b.y2);
            });
            ctx.stroke();

            ctx.strokeStyle = `rgba(255, 255, 255, ${lightningBolt.flashAlpha})`;
            ctx.lineWidth = 2.4;
            ctx.stroke();

            lightningBolt.timer--;
            lightningBolt.flashAlpha -= 0.09;
            if (lightningBolt.timer <= 0) lightningBolt.active = false;
          }
        }

        ctx.strokeStyle = weatherType === 'storm' ? 'rgba(186, 230, 253, 0.65)' : 'rgba(56, 189, 248, 0.5)';
        ctx.lineCap = 'round';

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

      // E. NEVE BOKEH
      if (weatherType === 'snow') {
        snowBokeh.forEach(sn => {
          ctx.beginPath();
          ctx.arc(sn.x, sn.y, sn.radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(240, 249, 255, ${sn.alpha})`;
          ctx.fill();

          sn.y += sn.speed;
          sn.x += Math.sin(frame * sn.wobbleSpeed + sn.density) * 0.9;

          if (sn.y > height + 20) {
            sn.y = -10;
            sn.x = Math.random() * width;
          }
        });
      }

      // F. NEBBIA
      if (weatherType === 'fog') {
        const fogGrad = ctx.createLinearGradient(0, height * 0.2, 0, height);
        fogGrad.addColorStop(0, 'rgba(203, 213, 225, 0)');
        fogGrad.addColorStop(0.4, 'rgba(203, 213, 225, 0.25)');
        fogGrad.addColorStop(1, 'rgba(148, 163, 184, 0.5)');
        ctx.fillStyle = fogGrad;
        ctx.fillRect(0, 0, width, height);
      }

      drawTerrainDepth();

      // Accessibilità: se riduci-animazioni, disegna un solo frame statico
      if (!reducedMotion) {
        animationFrameId = requestAnimationFrame(render);
      }
    }

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
    };
  }, [weatherType, isDay, sunrise, sunset, timezone, getTimePhase, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0 transition-opacity duration-1000"
      style={{ width: '100vw', height: '100vh' }}
    />
  );
}
