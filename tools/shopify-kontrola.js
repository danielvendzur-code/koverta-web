#!/usr/bin/env node
/* Vygenerovaná téma sa kontroluje sama.
 *
 * Šesť súborov písma a otočená značka Koverta sa do témy nikdy nedostali:
 * štýl si ich pýta cez `url(...)` vnútri CSS, a tie adresy sa pri prevode
 * neprepisovali. Na obchode z toho bolo Archivo spadnuté na Arial a za
 * Častými otázkami prázdny čierny panel. Nikto si toho nevšimol, lebo prevod
 * skončil bez jediného nálezu — odkaz, ktorý nikam nevedie, mu bol jedno.
 *
 * Táto kontrola prejde hotovú tému a overí, že každý odkaz v nej niekam
 * vedie. Ide po tom, čo Shopify vyrobí až za behu, takže sa to inak zistí
 * najskôr v náhľade obchodu — a najneskôr na zákazníkovi.
 *
 *   node tools/shopify-kontrola.js
 *
 * Čo sa overuje
 * -------------
 *   asset_url    `{{ 'meno' | asset_url }}` musí mať súbor v `assets/`
 *   url() v CSS  relatívna adresa musí ležať vedľa v tej istej zložke
 *   include      `{% include 'x' %}` musí mať útržok v `snippets/`
 *   šablóny      téma musí mať úvod aj `page.json`, inak nemá domovskú
 *                stránku a stránky na `Default page` sú prázdne
 *   formulár     téma musí niesť vlastný Koverta formulár a nesmie načítavať
 *                starý Formful embed ani jeho launcher
 *   rozmery      každý katalógový rozmer musí viesť na skutočný Shopify
 *                produkt; nie na starú Page ani na GitHub Pages
 *   stránky      každý nový interný odkaz musí mať cieľový útržok v téme
 *   JSON         každá konfigurácia a šablóna musí byť platný JSON
 *   formuláre    každý dopyt musí mať POST, povinné polia a odoslanie
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const KOREN = path.resolve(__dirname, '..');
const TEMA = path.join(KOREN, 'shopify-tema');
const MAX_SNIPPET_BAJTOV = 180 * 1024;

const nalezy = [];
function nalez(kde, co) { nalezy.push(path.relative(KOREN, kde) + ': ' + co); }

if (!fs.existsSync(TEMA)) {
  console.error('Téma nie je vygenerovaná. Spravte to: node tools/shopify-tema.js');
  process.exit(1);
}

function subory(adresar, zoznam = []) {
  if (!fs.existsSync(adresar)) return zoznam;
  for (const p of fs.readdirSync(adresar, { withFileTypes: true })) {
    const cesta = path.join(adresar, p.name);
    if (p.isDirectory()) subory(cesta, zoznam);
    else zoznam.push(cesta);
  }
  return zoznam;
}

const vsetky = subory(TEMA);
const vAssets = new Set(fs.existsSync(path.join(TEMA, 'assets'))
  ? fs.readdirSync(path.join(TEMA, 'assets')) : []);
const vSnippets = new Set((fs.existsSync(path.join(TEMA, 'snippets'))
  ? fs.readdirSync(path.join(TEMA, 'snippets')) : []).map((m) => m.replace(/\.liquid$/, '')));

/* Veľký snippet vie GitHub niesť, ale Shopify ho pri synchronizácii vynechá.
   Odkazujúca sekcia potom na živej stránke zobrazí Liquid error. */
for (const subor of vsetky.filter((p) => /snippets\/.*\.liquid$/.test(p))) {
  const bajty = fs.statSync(subor).size;
  if (bajty > MAX_SNIPPET_BAJTOV) {
    nalez(subor, 'má ' + bajty + ' B — treba ho rozdeliť pod ' + MAX_SNIPPET_BAJTOV + ' B');
  }
}

/* 1 · asset_url a file_url ------------------------------------------------ */

const ASSET = /\{\{\s*'([^']+)'\s*\|\s*asset_url/g;
for (const subor of vsetky) {
  if (!/\.(liquid|json)$/.test(subor)) continue;
  const text = fs.readFileSync(subor, 'utf8');
  let m;
  while ((m = ASSET.exec(text))) {
    if (!vAssets.has(m[1])) nalez(subor, "asset_url '" + m[1] + "' — ten súbor v assets/ nie je");
  }
}

/* 2 · url() v CSS --------------------------------------------------------- */

const zoznamObchodu = path.join(TEMA, 'SUBORY-DO-OBCHODU.txt');
const vObchode = new Set(fs.existsSync(zoznamObchodu)
  ? fs.readFileSync(zoznamObchodu, 'utf8').split('\n').map((r) => r.split('\t')[0]).filter(Boolean) : []);
const CSS_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
for (const meno of vAssets) {
  if (!meno.endsWith('.css')) continue;
  const subor = path.join(TEMA, 'assets', meno);
  const text = fs.readFileSync(subor, 'utf8');
  let m;
  while ((m = CSS_URL.exec(text))) {
    const adresa = m[2].trim();
    if (!adresa || /^(?:https?:|data:|\/\/|#|\{\{|\{%)/i.test(adresa)) continue;
    const bez = adresa.split('?')[0].split('#')[0];
    if (!bez) continue;
    /* Fotka zo Súborov obchodu musí byť v zozname na nahratie. */
    if (bez.startsWith('/cdn/shop/files/')) {
      if (!vObchode.has(bez.slice(16))) nalez(subor, 'url(' + adresa + ') — nie je v SUBORY-DO-OBCHODU.txt');
      continue;
    }
    /* V téme je jedna plochá zložka: odkaz smie ukazovať len vedľa seba. */
    if (bez.includes('/')) {
      nalez(subor, 'url(' + adresa + ') — v téme podpriečinky nie sú, adresa nikam nevedie');
    } else if (!vAssets.has(bez)) {
      nalez(subor, 'url(' + adresa + ') — ten súbor v assets/ nie je');
    }
  }
}

/* 3 · include ------------------------------------------------------------- */

const INCLUDE = /\{%\s*include\s+'([^']+)'\s*%\}/g;
for (const subor of vsetky) {
  if (!subor.endsWith('.liquid')) continue;
  const text = fs.readFileSync(subor, 'utf8');
  let m;
  while ((m = INCLUDE.exec(text))) {
    if (!vSnippets.has(m[1])) nalez(subor, "include '" + m[1] + "' — ten útržok v snippets/ nie je");
  }
}

/* 4 · šablóny, bez ktorých téma nefunguje --------------------------------- */

for (const [mena, preco] of [
  [['index.liquid', 'index.json'], 'téma nemá domovskú stránku'],
  [['page.json', 'page.liquid'], 'stránky na „Default page" sú prázdne'],
]) {
  if (!mena.some((m) => fs.existsSync(path.join(TEMA, 'templates', m)))) {
    nalezy.push('shopify-tema/templates/' + mena[0] + ' chýba — ' + preco);
  }
}

/* Vlastný formulár nesmie dostať popri sebe druhý app formulár. */
const sekcia = path.join(TEMA, 'sections', 'kv-stranka.liquid');
if (!fs.existsSync(sekcia)) {
  nalezy.push('shopify-tema/sections/kv-stranka.liquid chýba');
} else if (/"type"\s*:\s*"@app"/.test(fs.readFileSync(sekcia, 'utf8'))) {
  nalez(sekcia, 'stále povoľuje app blok cudzieho formulára');
}


/* 4c · layout a košík ----------------------------------------------------- */
const layoutSubor = path.join(TEMA, 'layout', 'theme.liquid');
if (fs.existsSync(layoutSubor)) {
  const text = fs.readFileSync(layoutSubor, 'utf8');
  if (!/request\.page_type\s*==\s*['"]product['"]/.test(text)) nalez(layoutSubor, 'layout nemá dynamický product og:type');
  const zakladCss = fs.readFileSync(path.join(KOREN, 'shopify-zdroj/assets/koverta-shopify.css'), 'utf8');
  const vlozenyZaklad = text.includes('<style data-k-shopify-zaklad>' + zakladCss + '</style>');
  if (!/koverta-shopify\.css/.test(text) && !vlozenyZaklad) nalez(layoutSubor, 'layout nenačítava koverta-shopify.css ani jeho presnú vloženú verziu');
}
const headerSubor = path.join(TEMA, 'sections', 'kv-hlavicka.liquid');
if (fs.existsSync(headerSubor)) {
  const text = fs.readFileSync(headerSubor, 'utf8');
  if (!/kv-cart-link/.test(text) || !/routes\.cart_url/.test(text)) nalez(headerSubor, 'hlavička nemá Shopify košík');
}

/* 5 · vlastný formulár, bez Formfulu ------------------------------------- */

const nastavenia = path.join(TEMA, 'config', 'settings_data.json');
if (fs.existsSync(nastavenia)) {
  const text = fs.readFileSync(nastavenia, 'utf8');
  if (/formful/i.test(text)) nalez(nastavenia, 'starý Formful embed je stále zapnutý');
  try {
    const data = JSON.parse(text.slice(text.indexOf('{')));
    void data;
  } catch (e) {
    nalez(nastavenia, 'nie je platný JSON: ' + e.message);
  }
}

const formularove = vsetky.filter((p) => /snippets\/nove-.*\.liquid$/.test(p));
if (!formularove.some((p) => /<form id="dopyt"[\s\S]*data-k-dopyt/.test(fs.readFileSync(p, 'utf8')))) {
  nalezy.push('shopify-tema/snippets: chýba vlastný Koverta dopytový formulár');
}
for (const subor of formularove) {
  const text = fs.readFileSync(subor, 'utf8');
  if (/Formful\.openDialog|form_LaKRq0tyt4/.test(text)) nalez(subor, 'stále odkazuje na Formful');
}

/* 6 · katalógové rozmery sú skutočné Shopify produkty ----------------------
   Cenové tabuľky majú 60 automobilových a 12 záhradných rozmerov. Každý
   odkaz musí zostať na koverta.sk a smerovať na /products/. GitHub Pages je
   iba zdroj/náhľad, nie zákaznícka produktová adresa. */

const STARA_PAGE_ROZMER = /href="\/pages\/[^"]*-rozmer-[^"]*"/g;
const GITHUB_ROZMER = /href="https?:\/\/danielvendzur-code\.github\.io\/koverta-web\/(?:pristresky-pre-auta|zahradne-pristresky)\/rozmer\/[^"]+"/g;
const PRODUKT_ROZMER = /href="\/products\/(?:pristresok-koverta|zahradny-pristresok-koverta)-(\d+)x(\d+)"/g;
const PRODUKT_PODMIENENY = /(?:kv_zive contains '\||all_products\[')(?:pristresok-koverta|zahradny-pristresok-koverta)-(\d+)x(\d+)(?:\|'|'\]\.id) %\}\/products\//g;
const produktoveRozmery = new Set();

for (const subor of vsetky) {
  if (!/\.(liquid|json)$/.test(subor)) continue;
  const text = fs.readFileSync(subor, 'utf8');
  const stare = text.match(STARA_PAGE_ROZMER) || [];
  if (stare.length) nalez(subor, stare.length + ' rozmerových odkazov stále smeruje na /pages/');
  const github = text.match(GITHUB_ROZMER) || [];
  if (github.length) nalez(subor, github.length + ' rozmerových odkazov stále smeruje na GitHub Pages');
  let m;
  while ((m = PRODUKT_ROZMER.exec(text))) produktoveRozmery.add(m[1] + 'x' + m[2]);
  /* Rozmer bez starého produktu (6,4 a 6,8 m) vedie na produkt podmienene:
     kým nežije, ide odkaz do konfigurátora. Aj to je odkaz na produkt. */
  while ((m = PRODUKT_PODMIENENY.exec(text))) produktoveRozmery.add(m[1] + 'x' + m[2]);
}

if (produktoveRozmery.size !== 72) {
  nalezy.push('shopify-tema: očakávaných 72 unikátnych produktových rozmerov, našlo sa ' + produktoveRozmery.size);
}

for (const rel of ['templates/product.json', 'templates/cart.json',
  'sections/koverta-product.liquid', 'sections/koverta-cart.liquid']) {
  if (!fs.existsSync(path.join(TEMA, rel))) nalezy.push('shopify-tema/' + rel + ' chýba');
}
const produktSekcia = path.join(TEMA, 'sections', 'koverta-product.liquid');
if (fs.existsSync(produktSekcia)) {
  const text = fs.readFileSync(produktSekcia, 'utf8');
  if (!/{%\s*form\s+'product',\s*product/.test(text)) nalez(produktSekcia, 'chýba natívny Shopify product form');
  if (!/name="id"/.test(text)) nalez(produktSekcia, 'chýba variant id pre košík');
  if (!/data-kp-add/.test(text)) nalez(produktSekcia, 'chýba tlačidlo Pridať do košíka');
}
const cartSekcia = path.join(TEMA, 'sections', 'koverta-cart.liquid');
if (fs.existsSync(cartSekcia)) {
  const text = fs.readFileSync(cartSekcia, 'utf8');
  if (!/name="checkout"/.test(text)) nalez(cartSekcia, 'chýba prechod do Shopify checkout');
}

/* 7 · interné odkazy, JSON a každý formulár ------------------------------- */
const NOVE_HANDLES = new Set([...vSnippets].filter((meno) => meno.startsWith('nove-')));
const INTERNY_ODKAZ = new RegExp('(?:href|action)="/pages/(nove-[^"#?/]+)(?:[#?][^"]*)?"', 'g');
for (const subor of vsetky) {
  if (!/\.(liquid|json)$/.test(subor)) continue;
  const text = fs.readFileSync(subor, 'utf8');
  let m;
  while ((m = INTERNY_ODKAZ.exec(text))) {
    if (!NOVE_HANDLES.has(m[1])) nalez(subor, 'odkaz na /pages/' + m[1] + ' — cieľový útržok v téme nie je');
  }
}

for (const subor of vsetky.filter((p) => p.endsWith('.json'))) {
  const text = fs.readFileSync(subor, 'utf8');
  const cisty = text.replace(/^\/\*[\s\S]*?\*\/\s*/, '');
  try { JSON.parse(cisty); }
  catch (e) { nalez(subor, 'nie je platný JSON: ' + e.message); }
}

const DOPYT_FORM = new RegExp('<form\\b[^>]*data-k-dopyt[^>]*>[\\s\\S]*?</form>', 'g');
const POVINNE_POLIA = ['contact[name]', 'contact[phone]', 'contact[email]', 'contact[Čo rieši]', 'contact[Súhlas]'];
let pocetDopytov = 0;
for (const subor of formularove) {
  const text = fs.readFileSync(subor, 'utf8');
  const formy = text.match(DOPYT_FORM) || [];
  pocetDopytov += formy.length;
  formy.forEach((form) => {
    if (!/<form\b[^>]*\bmethod="post"/i.test(form)) nalez(subor, 'dopyt nemá method="post"');
    for (const meno of POVINNE_POLIA) {
      if (!form.includes('name="' + meno + '"')) nalez(subor, 'dopytu chýba pole ' + meno);
    }
    if (!/type="submit"/i.test(form)) nalez(subor, 'dopytu chýba odosielacie tlačidlo');
  });
}
if (!pocetDopytov) nalezy.push('shopify-tema/snippets: nenašiel sa žiadny celý dopytový formulár');

/* ------------------------------------------------------------------------- */

if (!nalezy.length) {
  console.log('Téma je celá: ' + vAssets.size + ' súborov v assets, ' +
    vSnippets.size + ' útržkov, každý odkaz niekam vedie.');
  process.exit(0);
}

console.error('V téme sú odkazy, ktoré nikam nevedú. Na obchode z toho býva');
console.error('spadnuté písmo alebo prázdne miesto — a prevod na to nepovie nič.\n');
for (const n of nalezy.slice(0, 20)) console.error('  ' + n);
if (nalezy.length > 20) console.error('  … a ďalších ' + (nalezy.length - 20));
console.error('\nSpravte to príkazom: node tools/shopify-tema.js');
process.exit(1);
