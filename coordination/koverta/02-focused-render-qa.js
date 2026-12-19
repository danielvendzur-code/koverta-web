'use strict';

const fs = require('node:fs');
const path = require('node:path');
const PLAYWRIGHT = process.env.PLAYWRIGHT_PATH || 'playwright';
const { chromium } = require(PLAYWRIGHT);
const { prepareContext, setModelColors } = require('../../konfigurator/test/browser-qa');

const ROOT = path.resolve(__dirname, '..', '..');
const URL = process.env.KV_URL || 'http://127.0.0.1:8901/konfigurator/?page=koverta';
/* Rozdelenie podľa rozmerov, rovnako ako pri ostatných hlbokých kontrolách.
   Celá kontrola prejde tri rozmery a pri každom 72 azimutov × 5 sklonov plus
   prechodové a pomenované pohľady; na GitHub runneri to zakaždým narazilo na
   55-minútový limit úlohy a skončilo ako `cancelled` — výsledok, ktorý nikto
   nedostal. Delí sa počet rozmerov, nie počet pohľadov: každý shard prejde
   svoje rozmery celé. Bez premenných prostredia zbehne všetky tri. */
const SHARD_INDEX = Number(process.env.KV_SHARD_INDEX || 0);
const SHARD_TOTAL = Number(process.env.KV_SHARD_TOTAL || 1);
if (!Number.isInteger(SHARD_INDEX) || !Number.isInteger(SHARD_TOTAL) ||
    SHARD_TOTAL < 1 || SHARD_INDEX < 0 || SHARD_INDEX >= SHARD_TOTAL) {
  throw new Error('Neplatný shard ' + SHARD_INDEX + '/' + SHARD_TOTAL);
}
const ALL_DIMENSIONS = [[4000, 6000], [7000, 5200], [7000, 6000]];
const DIMENSIONS = ALL_DIMENSIONS.filter((_, i) => i % SHARD_TOTAL === SHARD_INDEX);
const FINE_AZ_STEPS = 72; // 5°
const FINE_ELEVATIONS = [-0.10, 0.12, 0.28, 0.50, 0.82];
const TRANSITION_AZIMUTHS = [-1.05, -0.35, 0.65, 1.35, 2.15];
const TRANSITION_OFFSETS = [-0.040, -0.020, -0.008, -0.002, 0.002, 0.008, 0.020, 0.040];
const NAMED_VIEWS = {
  front: [0.82, 0.22],
  side: [0.05, 0.10],
  corner: [-0.70, 0.34],
  top: [0.82, 1.12],
  under: [0.82, -0.16]
};

async function setDimensions(page, width, length) {
  const snapshot = await page.evaluate(async ({ width, length }) => {
    const set = (selector, value) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error('Missing control ' + selector);
      element.value = String(value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set('[data-sp-w]', width);
    set('[data-sp-l]', length);
    await new Promise(resolve => setTimeout(resolve, 100));
    return window.SP_TEST.snapshot();
  }, { width, length });
  if (snapshot.width !== width || snapshot.length !== length) {
    throw new Error('Dimension mismatch: ' + JSON.stringify(snapshot));
  }
  return snapshot;
}

async function setFrameColor(page, ral) {
  const updated = await page.evaluate(targetRal => {
    const button = Array.from(document.querySelectorAll('[data-sp-frame-color]'))
      .find(item => ((item.getAttribute('title') || '').includes(targetRal)));
    if (!button) return false;
    button.click();
    return true;
  }, ral);
  if (!updated) throw new Error('Missing frame colour ' + ral);
  await page.waitForTimeout(80);
  const snapshot = await page.evaluate(() => window.SP_TEST.snapshot());
  if (snapshot.frameColor !== ral) {
    throw new Error('Frame colour mismatch: expected ' + ral + ', got ' + snapshot.frameColor);
  }
}

async function renderProbe(page, az, el, sampleFascia) {
  return page.evaluate(async ({ az, el, sampleFascia }) => {
    const svg = document.querySelector('[data-sp-canvas]');
    if (!svg) throw new Error('Missing SVG canvas');
    window.SP_TEST.setView(az, el);
    window.SP_TEST.redraw();
    await new Promise(resolve => setTimeout(resolve, 18));

    const polygons = Array.from(svg.querySelectorAll('polygon'));
    let invalidPolygons = Number(svg.dataset.invalidFaceCount || 0);
    for (const polygon of polygons) {
      const points = (polygon.getAttribute('points') || '').trim().split(/\s+/).filter(Boolean);
      if (points.length < 3 || points.some(point => {
        const pair = point.split(',').map(Number);
        return pair.length !== 2 || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1]);
      })) invalidPolygons += 1;
    }

    const xml = window.SP_TEST.exportSVG();
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(xml)));
    });

    const vb = svg.getAttribute('viewBox').split(' ').map(Number);
    const canvas = document.createElement('canvas');
    canvas.width = vb[2];
    canvas.height = vb[3];
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0, vb[2], vb[3]);
    const pixels = context.getImageData(0, 0, vb[2], vb[3]).data;
    let silhouetteArea = 0;
    let greenPixels = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] > 40) silhouetteArea += 1;
      if (pixels[i + 1] > 150 && pixels[i] < 130 && pixels[i + 2] < 130) greenPixels += 1;
    }

    let fasciaBleed = 0;
    let fasciaSamples = 0;
    let fasciaUnresolved = 0;
    let firstBleed = null;
    if (sampleFascia) {
      const snapshot = window.SP_TEST.snapshot();
      const width = snapshot.width;
      const length = snapshot.length;
      const zFace = snapshot.height + snapshot.geometry.roof.lemH * 0.56;
      const ca = Math.cos(az);
      const sa = Math.sin(az);
      const viewX = -sa * Math.cos(el);
      const viewY = ca * Math.cos(el);
      const body = [];
      const STEP = 0.06;
      for (let t = 0.08; t <= 0.92; t += STEP) {
        /* Meraj plochu viditeľného zvislého líca, nie subpixelovú hornú
           siluetu. Vzdialené líce je strechou legitímne zakryté, preto sa v
           každej osi vyberá iba strana obrátená ku kamere. */
        /* Do not treat an exactly edge-on face as a visible surface. Its
           projected area is zero and that pixel legitimately belongs to the
           roof behind it; all camera-facing fascia surfaces remain sampled. */
        /* Ku každému bodu sa nesie aj nasledujúci bod po tom istom líci.
           Ich odstup v pixeloch hovorí, či sa na líce vôbec dá mieriť. */
        if (Math.abs(viewX) > 1e-6) body.push([viewX >= 0 ? length : 0, t * width, viewX >= 0 ? length : 0, (t + STEP) * width, viewX >= 0 ? 1 : -1, 0]);
        if (Math.abs(viewY) > 1e-6) body.push([t * length, viewY >= 0 ? width : 0, (t + STEP) * length, viewY >= 0 ? width : 0, 0, viewY >= 0 ? 1 : -1]);
      }

      /* Kamera je perspektívna. Smer pohľadu (viewX/viewY) vyberá líce
         správne, len kým nie je takmer z boku: pri azimute 5° stojí kamera
         ešte pred rovinou bočného lemovania, takže jeho vonkajšie líce je
         odvrátené a strecha ho zakrýva správne. Kým bolo rameno 240 mm,
         ležal bod náhodou pod ramenom; pri 120 mm padol na strechu a hlásil
         presvitanie, ktoré na obrázku nie je. Preto sa pre každý bod overí
         v obraze, či je líce naozaj obrátené ku kamere (orientácia
         priemetu dvoch dotyčníc so súčinom rovným vonkajšej normále). */
      const zrkadlo = (x, y, nx, ny) => {
        const p0 = window.SP_TEST.project(x, y, zFace);
        const p1 = window.SP_TEST.project(x - ny * 100, y + nx * 100, zFace);
        const p2 = window.SP_TEST.project(x, y, zFace + 100);
        return (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
      };
      for (const [x, y, nextX, nextY, nx, ny] of body) {
        /* V obraze os y ide dole, takže líce obrátené ku kamere má kladnú
           orientáciu. Odvrátené líce nie je vzorka ani nemerateľný bod —
           nie je čo merať; keby to vyradilo všetko, zhodí beh
           `fascia-sampling-degenerate`. */
        if (zrkadlo(x, y, nx, ny) <= 0) continue;
        const point = window.SP_TEST.project(x, y, zFace);
        const px = Math.round(point.x);
        const py = Math.round(point.y);
        if (px < 1 || py < 1 || px >= vb[2] - 1 || py >= vb[3] - 1) continue;
        /* Vyššie stojí, že líce presne z boku nie je viditeľná plocha. Test
           na to (`> 1e-6`) ale nevylúči nič: pri azimute 5° je líce od bočného
           pohľadu ďaleko dosť, aby prešlo, a pritom sa celé zmestí do hrsti
           pixelov — dva body vzdialené 240 mm padli na pixely 89 a 87, kým na
           čelnej stene je ten istý krok 56 pixelov. Jeden pixel vtedy pokrýva
           stovky milimetrov plechu aj kus strechy za jeho hranou a zaokrúhlený
           odber sa nedá pripísať lemovaniu: pri okraji kresby 8 % vyšiel čisto,
           pri 6 % dva body, pri 5 % zase čisto, pri 4 % dva. To nemeria plech,
           to meria zaokrúhľovanie. Hranica je preto merateľná — krok kratší než
           štyri pixely znamená líce priostro z boku a bod sa nepočíta ani ako
           vzorka. Diera v lemovaní, ktoré pixely rozlíšia, padne ďalej rovnako,
           a keby raz prestali byť merateľné takmer všetky body, zhodí to beh
           nález `fascia-sampling-degenerate` nižšie. */
        const along = window.SP_TEST.project(nextX, nextY, zFace);
        if (Math.hypot(along.x - point.x, along.y - point.y) < 4) { fasciaUnresolved += 1; continue; }
        fasciaSamples += 1;
        const isGreen = (sx, sy) => {
          const offset = (sy * vb[2] + sx) * 4;
          return pixels[offset + 1] > 150 && pixels[offset] < 130 && pixels[offset + 2] < 130;
        };
        let green = 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          if (isGreen(px + ox, py + oy)) green++;
        }
        /* Projekcia svetového bodu môže po zaokrúhlení skončiť na susednom
           pixeli za hranou. Skutočné presvitanie musí vyplniť väčšinu
           lokálneho 3 × 3 okolia, nie jediný subpixel siluety. */
        if (green >= 5) {
          fasciaBleed += 1;
          if (!firstBleed) {
            const offset = (py * vb[2] + px) * 4;
            firstBleed = { world: [x, y, zFace], pixel: [px, py], rgb: Array.from(pixels.slice(offset, offset + 4)) };
          }
        }
      }
    }

    return {
      polygonCount: Number(svg.dataset.faceCount || polygons.length),
      invalidPolygons,
      silhouetteArea,
      greenPixels,
      fasciaBleed,
      fasciaSamples,
      fasciaUnresolved,
      firstBleed
    };
  }, { az, el, sampleFascia });
}

async function saveCanvas(page, filename) {
  await page.locator('[data-sp-canvas]').screenshot({
    path: path.join(ROOT, 'qa-artifacts', filename)
  });
}

async function runMobileFullscreen(browser, findings, browserErrors) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1
  });
  await prepareContext(context);
  const page = await context.newPage();
  page.on('pageerror', error => browserErrors.push('mobile pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push('mobile console.error: ' + message.text());
  });

  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  const consent = page.getByRole('button', { name: 'Iba nevyhnutné' });
  if (await consent.count()) await consent.first().click();
  await page.waitForTimeout(2200);

  for (const ral of ['RAL 9010', 'RAL 9005']) {
    await setFrameColor(page, ral);
    for (const [width, length] of [[7000, 5200], [7000, 6000]]) {
      await setDimensions(page, width, length);

      for (const [viewName, values] of Object.entries(NAMED_VIEWS)) {
        const probe = await renderProbe(page, values[0], values[1], false);
        if (probe.invalidPolygons || probe.silhouetteArea <= 0 || probe.polygonCount <= 0) {
          findings.push({
            type: 'mobile-render-invalid',
            ral,
            width,
            length,
            view: viewName,
            probe
          });
        }
      }

      const open = page.locator('[data-sp-cfg-open]:visible, .kvx-tools__full:visible');
      if (!await open.count()) {
        /* Na telefóne tlačidlo celej obrazovky zámerne nie je (b4a13b11):
           konfigurátor tam vypĺňa celé okno a celá obrazovka schovávala
           tlačidlá pod lištu prehliadača. Overí sa teda priamo plátno. */
        const inline = await page.evaluate(() => {
          const canvas = document.querySelector('[data-sp-canvas]');
          const r = canvas && canvas.getBoundingClientRect();
          return {
            overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
            canvas: r ? { width: r.width, height: r.height } : null
          };
        });
        if (!inline.canvas || inline.canvas.width < 250 || inline.canvas.height < 250 || inline.overflowX > 2) {
          findings.push({ type: 'mobile-inline-stage-invalid', ral, width, length, inline });
        }
        continue;
      }
      await open.first().click();
      await page.waitForTimeout(100);
      const fullscreenMetrics = await page.evaluate(() => {
        const root = document.querySelector('.sp-cfg');
        const canvas = document.querySelector('[data-sp-canvas]');
        const stage = canvas && canvas.getBoundingClientRect();
        return {
          isFull: Boolean(root && root.classList.contains('is-full')),
          viewport: [window.innerWidth, window.innerHeight],
          overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
          canvas: stage ? {
            width: stage.width,
            height: stage.height,
            left: stage.left,
            right: stage.right,
            top: stage.top,
            bottom: stage.bottom
          } : null
        };
      });
      if (!fullscreenMetrics.isFull ||
          !fullscreenMetrics.canvas ||
          fullscreenMetrics.canvas.width < 250 ||
          fullscreenMetrics.canvas.height < 250 ||
          fullscreenMetrics.overflowX > 2) {
        findings.push({
          type: 'mobile-fullscreen-layout',
          ral,
          width,
          length,
          metrics: fullscreenMetrics
        });
      }

      const screenshotRal = ral.replace('RAL ', '');
      await renderProbe(page, NAMED_VIEWS.under[0], NAMED_VIEWS.under[1], false);
      if (width === 7000 && length === 6000) {
        await saveCanvas(page, 'mobile-full-7000x6000-' + screenshotRal + '-under.png');
      }

      const close = page.locator('[data-sp-cfg-close]:visible, .kvx-tools__full:visible');
      if (await close.count()) {
        await close.first().click();
        await page.waitForTimeout(80);
      }
    }
  }

  await context.close();
}

(async () => {
  fs.mkdirSync(path.join(ROOT, 'qa-artifacts'), { recursive: true });

  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const context = await browser.newContext({
    viewport: { width: 1200, height: 900 },
    deviceScaleFactor: 1
  });
  await prepareContext(context);
  await setModelColors(context, {
    trapezTopHex: '#00ff00',
    trapezSoffitHex: '#ff00ff'
  });

  const page = await context.newPage();
  const browserErrors = [];
  page.on('pageerror', error => browserErrors.push('desktop pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push('desktop console.error: ' + message.text());
  });

  const findings = [];
  const fineSweep = [];
  const transitions = [];

  try {
    await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
    const consent = page.getByRole('button', { name: 'Iba nevyhnutné' });
    if (await consent.count()) await consent.first().click();
    await page.waitForTimeout(2200);

    const ready = await page.evaluate(() =>
      Boolean(window.SP_TEST && window.SP_TEST.setView && window.SP_TEST.redraw &&
        window.SP_TEST.project && window.SP_TEST.snapshot)
    );
    if (!ready) throw new Error('SP_TEST hooks unavailable');

    const positive = await renderProbe(page, 0.82, 1.12, false);
    if (positive.greenPixels < 100) {
      throw new Error('Focused fascia QA positive control failed: contrasting roof is missing');
    }

    for (const [width, length] of DIMENSIONS) {
      const snapshot = await setDimensions(page, width, length);

      for (const elevation of FINE_ELEVATIONS) {
        for (let step = 0; step < FINE_AZ_STEPS; step += 1) {
          const az = -Math.PI + step * Math.PI * 2 / FINE_AZ_STEPS;
          const probe = await renderProbe(page, az, elevation, true);
          fineSweep.push({
            width,
            length,
            az,
            elevation,
            fasciaBleed: probe.fasciaBleed,
            fasciaSamples: probe.fasciaSamples,
            fasciaUnresolved: probe.fasciaUnresolved,
            invalidPolygons: probe.invalidPolygons
          });
          if (probe.invalidPolygons || probe.fasciaBleed) {
            findings.push({
              type: probe.invalidPolygons ? 'fine-invalid-polygon' : 'fine-fascia-bleed',
              width,
              length,
              az,
              elevation,
              probe
            });
          }
        }
      }

      const beam = await page.evaluate(() => {
        const script = document.querySelector('[data-sp-bio-data]');
        if (!script) throw new Error('Missing runtime model data');
        const data = JSON.parse(script.textContent || '{}');
        const snap = window.SP_TEST.snapshot();
        const active = data.models && data.models[snap.model];
        const value = Number(active && active.beam);
        if (!Number.isFinite(value)) throw new Error('Missing active model beam');
        return value;
      });
      const distance = Math.max(length, width, snapshot.height) * 2.9;
      const ratio = Math.max(-1, Math.min(1, (snapshot.height / 2 + beam) / distance));
      const threshold = Math.asin(ratio);

      for (const az of TRANSITION_AZIMUTHS) {
        let previous = null;
        const samples = [];
        for (const offset of TRANSITION_OFFSETS) {
          const elevation = threshold + offset;
          const probe = await renderProbe(page, az, elevation, true);
          samples.push({ offset, elevation, ...probe });

          if (probe.invalidPolygons || probe.fasciaBleed) {
            findings.push({
              type: probe.invalidPolygons ? 'transition-invalid-polygon' : 'transition-fascia-bleed',
              width,
              length,
              az,
              threshold,
              offset,
              probe
            });
          }

          if (previous) {
            const jump = Math.abs(probe.silhouetteArea - previous.silhouetteArea) /
              Math.max(1, probe.silhouetteArea, previous.silhouetteArea);
            if (jump > 0.22) {
              findings.push({
                type: 'transition-silhouette-jump',
                width,
                length,
                az,
                threshold,
                fromOffset: previous.offset,
                toOffset: offset,
                jump
              });
            }
          }
          previous = { offset, ...probe };
        }
        transitions.push({ width, length, az, threshold, samples });
      }
    }

    const transitionEvidence = transitions.filter(item =>
      item.width === 7000 && item.length === 6000
    ).slice(0, 2);
    for (let i = 0; i < transitionEvidence.length; i += 1) {
      const item = transitionEvidence[i];
      for (const [name, offset] of [['below', -0.002], ['above', 0.002]]) {
        await setDimensions(page, item.width, item.length);
        await renderProbe(page, item.az, item.threshold + offset, true);
        await saveCanvas(
          page,
          'transition-7000x6000-' + i + '-' + name + '.png'
        );
      }
    }

    const evidenceKeys = new Set();
    const evidenceFindings = [];
    for (const finding of findings) {
      if (!['fine-fascia-bleed', 'transition-fascia-bleed', 'fine-invalid-polygon', 'transition-invalid-polygon']
        .includes(finding.type)) continue;
      const key = [finding.type, finding.width, finding.length].join('|');
      if (evidenceKeys.has(key)) continue;
      evidenceKeys.add(key);
      evidenceFindings.push(finding);
      if (evidenceFindings.length >= 6) break;
    }
    for (let i = 0; i < evidenceFindings.length; i += 1) {
      const finding = evidenceFindings[i];
      await setDimensions(page, finding.width, finding.length);
      const elevation = Number.isFinite(finding.elevation)
        ? finding.elevation
        : finding.threshold + finding.offset;
      await renderProbe(page, finding.az, elevation, true);
      const safe = value => String(Math.round(value * 10000) / 10000)
        .replace('-', 'm').replace('.', 'p');
      await saveCanvas(
        page,
        'failure-' + i + '-' + finding.type + '-' + finding.width + 'x' + finding.length +
          '-az' + safe(finding.az) + '-el' + safe(elevation) + '.png'
      );
    }

    /* Odber, ktorý sa nedá rozlíšiť, sa nepočíta — a práve preto sa musí
       strážiť, koľko ich je. Keby raz niečo zúžilo všetky líca pod dva pixely,
       kontrola by prešla bez toho, aby čokoľvek zmerala. Drvivá väčšina bodov
       musí ostať merateľná. */
    const sweptSamples = fineSweep.reduce((sum, item) => sum + item.fasciaSamples, 0);
    const sweptUnresolved = fineSweep.reduce((sum, item) => sum + (item.fasciaUnresolved || 0), 0);
    if (!sweptSamples || sweptUnresolved > sweptSamples * 0.25) {
      findings.push({
        type: 'fascia-sampling-degenerate',
        sweptSamples,
        sweptUnresolved
      });
    }

    await runMobileFullscreen(browser, findings, browserErrors);

    if (browserErrors.length) {
      findings.push({
        type: 'first-party-browser-error',
        errors: browserErrors
      });
    }

    const result = {
      dimensions: DIMENSIONS,
      fineAzimuthSteps: FINE_AZ_STEPS,
      fineElevations: FINE_ELEVATIONS,
      transitionOffsets: TRANSITION_OFFSETS,
      fineSweep,
      transitions,
      firstPartyConsoleOrPageErrors: browserErrors,
      findings
    };
    fs.writeFileSync(
      path.join(ROOT, 'qa-artifacts', 'focused-render-qa.json'),
      JSON.stringify(result, null, 2)
    );

    if (findings.length) {
      console.log('FOCUSED_RENDER_QA_FAIL ' + findings.length + ' finding(s)');
      findings.slice(0, 30).forEach(finding => console.log(JSON.stringify(finding)));
    } else {
      console.log(
        'FOCUSED_RENDER_QA_PASS fine fascia sweep, roof-plane transition continuity, mobile/fullscreen'
      );
    }
    console.log('FIRST_PARTY_CONSOLE_PAGEERROR ' + browserErrors.length);
  } finally {
    await context.close();
    await browser.close();
  }

  process.exit(findings.length ? 1 : 0);
})().catch(error => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(2);
});
