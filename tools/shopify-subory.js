#!/usr/bin/env node
'use strict';
/* Nahrá do Shopify → Obsah → Súbory všetko zo shopify-tema/SUBORY-DO-OBCHODU.txt,
 * čo tam ešte nie je. Téma odkazuje na koverta.sk/cdn/shop/files/<meno>, takže
 * fotka, ktorá chýba, by na webe bola prázdne miesto.
 *
 *   node tools/shopify-subory.js            nahrá chýbajúce a overí všetky
 *   node tools/shopify-subory.js --kontrola len overí, nič nenahrá
 *
 * Existenciu overuje cez verejnú adresu obchodu (bez tokenu). Nahráva cez
 * Admin API (SHOPIFY_STORE, SHOPIFY_ADMIN_TOKEN, právo write_files).
 * Súbor s rovnakým menom, ktorý už v obchode je, sa nikdy neprepíše. */
const fs = require('fs');
const path = require('path');

const KOREN = path.join(__dirname, '..');
const ZOZNAM = path.join(KOREN, 'shopify-tema', 'SUBORY-DO-OBCHODU.txt');
const OBCHOD = 'https://koverta.sk/cdn/shop/files/';
const API = process.env.SHOPIFY_API_VERSION || '2026-07';
const LEN_KONTROLA = process.argv.includes('--kontrola');

const OBRAZKY = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
const SUBORY = { '.svg': 'image/svg+xml', '.webm': 'video/webm', '.mp4': 'video/mp4', '.gz': 'application/gzip', '.webmanifest': 'application/json' };

function zoznam() {
  return fs.readFileSync(ZOZNAM, 'utf8').split('\n').slice(2).filter(Boolean).map((r) => {
    const [meno, rel] = r.split('\t');
    const pripona = path.extname(meno).toLowerCase();
    const obrazok = !!OBRAZKY[pripona];
    return { meno, rel, cesta: path.join(KOREN, rel), obrazok, mime: OBRAZKY[pripona] || SUBORY[pripona] || 'application/octet-stream' };
  });
}

async function paralelne(polozky, kolko, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: kolko }, async () => {
    while (i < polozky.length) { const p = polozky[i++]; await fn(p); }
  }));
}

async function jeVObchode(meno) {
  for (let pokus = 0; pokus < 3; pokus++) {
    try {
      const r = await fetch(OBCHOD + encodeURIComponent(meno), { headers: { Range: 'bytes=0-0' }, redirect: 'follow' });
      await r.arrayBuffer().catch(() => {});
      if (r.status === 200 || r.status === 206) return true;
      if (r.status === 404) return false;
    } catch (e) { /* skúsi znova */ }
    await new Promise((s) => setTimeout(s, 1000 * (pokus + 1)));
  }
  return false;
}

async function chybajuce(polozky) {
  const chyba = [];
  await paralelne(polozky, 16, async (p) => { if (!(await jeVObchode(p.meno))) chyba.push(p); });
  return chyba;
}

async function gql(query, variables) {
  const store = process.env.SHOPIFY_STORE, token = process.env.SHOPIFY_ADMIN_TOKEN;
  if (!store || !token) throw Error('chýba SHOPIFY_STORE alebo SHOPIFY_ADMIN_TOKEN');
  const host = store.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  for (let pokus = 0; ; pokus++) {
    const res = await fetch('https://' + host + '/admin/api/' + API + '/graphql.json', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
      body: JSON.stringify({ query, variables })
    });
    const j = await res.json().catch(() => ({}));
    const skrtene = res.status === 429 || (j.errors || []).some((e) => e.extensions && e.extensions.code === 'THROTTLED');
    if (skrtene && pokus < 8) { await new Promise((s) => setTimeout(s, 2000 * (pokus + 1))); continue; }
    if (!res.ok || j.errors) throw Error('Shopify API ' + res.status + ': ' + JSON.stringify(j.errors || j).slice(0, 500));
    return j.data;
  }
}

async function nahraj(davka) {
  const s = await gql(`mutation S($input:[StagedUploadInput!]!){stagedUploadsCreate(input:$input){
    stagedTargets{url resourceUrl parameters{name value}} userErrors{field message}}}`, {
    input: davka.map((p) => ({ filename: p.meno, mimeType: p.mime, resource: p.obrazok ? 'IMAGE' : 'FILE', httpMethod: 'POST', fileSize: String(fs.statSync(p.cesta).size) }))
  });
  const v = s.stagedUploadsCreate;
  if (v.userErrors.length) throw Error('stagedUploadsCreate: ' + JSON.stringify(v.userErrors));
  await paralelne(davka.map((p, i) => [p, v.stagedTargets[i]]), 6, async ([p, t]) => {
    for (let pokus = 0; ; pokus++) {
      const form = new FormData();
      for (const { name, value } of t.parameters) form.append(name, value);
      form.append('file', new Blob([fs.readFileSync(p.cesta)], { type: p.mime }), p.meno);
      const r = await fetch(t.url, { method: 'POST', body: form });
      await r.arrayBuffer().catch(() => {});
      if (r.ok) { p.zdroj = t.resourceUrl; return; }
      if (pokus >= 2) throw Error('nahratie ' + p.meno + ' zlyhalo: HTTP ' + r.status);
      await new Promise((s2) => setTimeout(s2, 2000));
    }
  });
  const f = await gql(`mutation F($files:[FileCreateInput!]!){fileCreate(files:$files){files{id} userErrors{field message code}}}`, {
    files: davka.map((p) => ({ originalSource: p.zdroj, filename: p.meno, contentType: p.obrazok ? 'IMAGE' : 'FILE', duplicateResolutionMode: 'RAISE_ERROR' }))
  });
  if (f.fileCreate.userErrors.length) throw Error('fileCreate: ' + JSON.stringify(f.fileCreate.userErrors).slice(0, 800));
}

(async () => {
  const vsetky = zoznam();
  const neexistuju = vsetky.filter((p) => !fs.existsSync(p.cesta));
  if (neexistuju.length) throw Error('v repozitári chýba: ' + neexistuju.map((p) => p.rel).join(', '));
  const velke = vsetky.filter((p) => fs.statSync(p.cesta).size > 20e6);
  if (velke.length) throw Error('nad 20 MB (Shopify ich neprijme): ' + velke.map((p) => p.rel).join(', '));

  let chyba = await chybajuce(vsetky);
  console.log('Súborov v zozname: ' + vsetky.length + ', v obchode chýba: ' + chyba.length);
  if (!chyba.length) return;
  if (LEN_KONTROLA) { console.error(chyba.slice(0, 30).map((p) => '  ' + p.meno).join('\n')); process.exit(1); }

  for (let i = 0; i < chyba.length; i += 50) {
    await nahraj(chyba.slice(i, i + 50));
    console.log('Nahraté ' + Math.min(i + 50, chyba.length) + ' / ' + chyba.length);
  }
  /* Shopify súbor spracuje o chvíľu (obrázky aj minúty). Téma sa smie
   * preniesť až keď sú všetky naozaj na adrese obchodu. */
  const koniec = Date.now() + 15 * 60e3;
  while (chyba.length && Date.now() < koniec) {
    await new Promise((s) => setTimeout(s, 15e3));
    chyba = await chybajuce(chyba);
    console.log('Čaká sa na spracovanie: ' + chyba.length);
  }
  if (chyba.length) {
    console.error('Po 15 minútach stále chýba:\n' + chyba.slice(0, 30).map((p) => '  ' + p.meno).join('\n'));
    process.exit(1);
  }
  console.log('Všetky súbory sú v obchode.');
})().catch((e) => { console.error(e.message || e); process.exit(1); });
