/**
 * Diagnosi hero Liquid Glass (istanze locali dell'app, es. :4173).
 * Uso:
 *   node scripts/verify-glass.mjs [baseUrl] [--mobile|--desktop|--both]
 *   node scripts/verify-glass.mjs --serve [--mobile|--desktop|--both]
 *     (--serve: avvia `vite preview` sulla dist appena buildata in un
 *     processo figlio e lo spegne alla fine. Nessun processo orfano.)
 * Non tocca il repo: screenshot e dump in os.tmpdir().
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const serve = args.includes('--serve');
const baseUrl = args.find((a) => a.startsWith('http')) || (serve ? 'http://localhost:5199' : 'http://localhost:4173');
const arg = args.find((a) => a.startsWith('--') && a !== '--serve') || '--both';
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lg-verify-'));

const viewports =
  arg === '--mobile'
    ? [{ name: 'mobile', width: 390, height: 844 }]
    : arg === '--desktop'
      ? [{ name: 'desktop', width: 1440, height: 900 }]
      : [
          { name: 'mobile', width: 390, height: 844 },
          { name: 'desktop', width: 1440, height: 900 },
        ];

const browser = await chromium.launch();
let failures = 0;
let server = null;

if (serve) {
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const cmd = process.platform === 'win32'
    ? 'npx.cmd vite preview --port 5199 --strictPort'
    : 'npx vite preview --port 5199 --strictPort';
  server = spawn(cmd, { cwd: root, stdio: 'ignore', shell: true });
  // Attende la porta (max ~25s), poi parte comunque: se giù, i goto falliscono
  // con messaggio chiaro e il server viene spento nel finally.
  const t0 = Date.now();
  for (;;) {
    try {
      const res = await fetch(baseUrl + '/');
      if (res.ok) break;
    } catch {
      // non ancora su
    }
    if (Date.now() - t0 > 25000) break;
    await new Promise((r) => setTimeout(r, 500));
  }
}

try {

for (const vp of viewports) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`PAGEERROR: ${String(e.message).slice(0, 300)}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/app-icon|api\/subscribe|Push-server/i.test(m.text())) {
      errors.push(`CONSOLE: ${m.text().slice(0, 300)}`);
    }
  });

  try {
    await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  } catch (e) {
    console.log(`\n===== ${vp.name}: server non raggiungibile (${baseUrl}) — ${String(e.message).slice(0, 120)}`);
    failures += 1;
    await page.close();
    continue;
  }
  await page.waitForSelector('.lg-hero h1', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(3500);

  const info = await page.evaluate(() => {
    const r = (el) => {
      const b = el.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
    };
    const cs = (el) => {
      const s = getComputedStyle(el);
      return { display: s.display, position: s.position, visibility: s.visibility, opacity: s.opacity, zIndex: s.zIndex };
    };
    const html = document.documentElement;
    const hero = document.querySelector('.lg-hero');
    if (!hero) return { noHero: true };
    const lens = hero.querySelector('.lg-hero__lens');
    const kids = [...hero.children].map((el) => ({
      tag: el.tagName,
      cls: (el.className?.baseVal ?? el.className ?? '').toString().slice(0, 80),
      rect: r(el),
      style: cs(el),
      text: (el.innerText || '').replace(/\s+/g, ' ').slice(0, 60),
    }));
    return {
      ua: navigator.userAgent.slice(0, 80),
      mode: html.getAttribute('data-lg-mode'),
      effective: html.getAttribute('data-lg-effective'),
      theme: html.getAttribute('data-lg-theme'),
      storedMode: (() => { try { return localStorage.getItem('meteo_liquid_glass_mode_v1'); } catch { return '(no)'; } })(),
      heroRect: r(hero),
      heroStyle: cs(hero),
      heroClasses: hero.className,
      lens: lens
        ? { rect: r(lens), style: cs(lens), glassAttr: lens.hasAttribute('data-liquid-glass'), kids: lens.childElementCount, htmlLen: lens.innerHTML.length }
        : null,
      children: kids,
    };
  });

  await page.screenshot({ path: path.join(outDir, `hero-${vp.name}.png`), fullPage: false });
  console.log(`\n===== ${vp.name} ${vp.width}x${vp.height} =====`);
  console.log(JSON.stringify(info, null, 1));
  if (errors.length) {
    failures += 1;
    console.log('ERRORI:');
    for (const e of errors.slice(0, 10)) console.log('  ' + e);
  } else {
    console.log('(nessun errore JS)');
  }
  await page.close();
}

} finally {
  await browser.close().catch(() => {});
  if (server) server.kill();
  console.log(`\nScreenshot in: ${outDir}`);
  if (failures) process.exitCode = 1;
}
