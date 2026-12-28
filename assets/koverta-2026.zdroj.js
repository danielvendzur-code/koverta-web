/* ==========================================================================
   KOVERTA 2026 — správanie
     · odhaľovanie pri scrollovaní
     · posuvná lišta recenzií (šípky, ťahanie, klávesnica)
     · nástup referencií — najprv dôkaz, potom hlasy
     · filter realizácií
     · FAQ — naraz otvorená len jedna odpoveď
     · hlavička — prilepenie, mega menu, mobilná zásuvka
   Všetko sa inicializuje idempotentne, aby to prežilo shopify:section:load.
   ========================================================================== */

/* Kde leží súbor alebo stránka, ktorú skript spomína v texte.

   Na statickom webe platia cesty, ktoré sú napísané rovno v kóde. Na Shopify
   neplatia ani jedny: obrázky sú na CDN obchodu a stránky sú v `/pages/`.
   Stránka preto smie adresy oznámiť cez `window.KV_ADRESY` a tie majú
   prednosť. Keď ich neoznámi nikto, nemení sa nič.

   Stojí to tu, mimo oboch uzáverov, lebo ju volajú obaja. Kým bola vnútri
   toho druhého, prvý ju nevidel: výber značky na úvode si ňou skladá obrázky
   značiek, spadol na `ReferenceError` a `spusti` tú výnimku spapal, takže
   sa nikde neozvala — výber sa len ticho neposkladal a ponuka ostala prázdna.
   Na statickom webe aj na Shopify. */
/* Server prijme najviac 4 fotky. Kto ich vyberie viac, dozvie sa to hneď
   pri výbere a v poli ostanú prvé štyri — nič sa neodreže potichu až pri
   odoslaní. */
const KV_MAX_PRILOH = 4;
function kvObmedzPrilohy(input) {
  const n = input.files ? input.files.length : 0;
  if (n <= KV_MAX_PRILOH) return '';
  let orezane = false;
  try {
    const dt = new DataTransfer();
    [].slice.call(input.files, 0, KV_MAX_PRILOH).forEach((f) => dt.items.add(f));
    input.files = dt.files;
    orezane = input.files.length <= KV_MAX_PRILOH;
  } catch (e) { /* starší prehliadač: upozornenie ostane, odošlú sa prvé štyri */ }
  return 'Poslať sa dajú najviac 4 fotky, ' + (orezane ? 'priložili sme prvé štyri.' : 'vyberte ich prosím znova.');
}

function kvAdresa(kluc, zaloha) {
  var a = (typeof window !== 'undefined' && window.KV_ADRESY) || null;
  return (a && a[kluc]) || zaloha;
}

/* To isté pre cesty, ktoré skript skladá až za behu a sú napísané rovno
   v jeho texte: fotografie a odkazy vo výbere riešenia. Na Shopify by
   `./assets/x.jpg` ukázalo na `/pages/assets/x.jpg` a `./carport-soltec/`
   na `/carport-soltec/` — ani jedno tam nie je. Prevodník preto vypíše do
   `window.KV_CESTY` tabuľku „cesta zo skriptu → adresa v obchode" a tu sa
   len prehľadá. Keď tabuľka nie je, vráti sa cesta, ako bola. */
function kvCesta(cesta) {
  var t = (typeof window !== 'undefined' && window.KV_CESTY) || null;
  if (!t || !cesta) return cesta;
  return Object.prototype.hasOwnProperty.call(t, cesta) ? t[cesta] : cesta;
}

/* Meranie pre Tag Manager. Do dataLayer ide len názov udalosti a údaje
   o stránke — nikdy meno, telefón, e-mail ani text správy. Značky (GA4,
   Ads) aj súhlas rieši kontajner GTM-5KVNNWW5, tu sa nič nenačítava. */
function kvMeraj(udalost, data) {
  var w = window;
  w.dataLayer = w.dataLayer || [];
  var zaznam = { event: udalost, page_path: w.location.pathname, page_title: document.title };
  if (data) for (var k in data) if (Object.prototype.hasOwnProperty.call(data, k)) zaznam[k] = data[k];
  w.dataLayer.push(zaznam);
}

/* Odkiaľ návštevník prišiel – aby obchod v e-maile s dopytom videl, či ho
   priniesla reklama Google, Facebook alebo vyhľadávanie. Určí sa pri prvej
   stránke návštevy (vstupe na web) a drží sa v sessionStorage len do
   zatvorenia karty. Ukladá sa iba kategória, kampaň (utm) a vstupná
   stránka; samotné ID kliknutia (gclid…) len pri súhlase s marketingom,
   aby sa dal neskôr dopyt spárovať s reklamou. Nič z toho nejde do
   dataLayer. */
var KV_ZDROJ_KLUC = 'kvZdrojNavstevy';
function kvSuhlasMarketing() {
  try {
    var m = document.cookie.match(/(?:^|;\s*)cookiesNotification=([^;]*)/);
    if (!m) return false;
    var z = JSON.parse(decodeURIComponent(m[1]));
    return Boolean(z && z[0] && (z[0].categoriesSelected || []).indexOf('marketing') !== -1);
  } catch (_) { return false; }
}
function kvUrciZdroj(loc, referrer) {
  var q = new URLSearchParams(loc.search || '');
  var p = function (k) { return (q.get(k) || '').slice(0, 120); };
  var ref = '';
  try { ref = referrer ? new URL(referrer).hostname.replace(/^www\./, '') : ''; } catch (_) { ref = ''; }
  var nas = /(^|\.)koverta\.sk$|myshopify\.com$|\.github\.io$/;
  var utmS = p('utm_source').toLowerCase(), utmM = p('utm_medium').toLowerCase();
  var zdroj;
  if (p('gclid') || p('gbraid') || p('wbraid') || (/google/.test(utmS) && /cpc|ppc|paid/.test(utmM))) zdroj = 'Google Ads';
  else if (p('fbclid') || /facebook|instagram|^fb$|^ig$|meta/.test(utmS)) zdroj = /instagram|^ig$/.test(utmS) ? 'Instagram' : 'Facebook / Instagram';
  else if (utmS) zdroj = 'Kampaň: ' + utmS + (utmM ? ' / ' + utmM : '');
  else if (p('srsltid')) zdroj = 'Google (neplatené, Nákupy alebo vyhľadávanie)';
  else if (/(^|\.)google\./.test(ref)) zdroj = 'Google vyhľadávanie (neplatené)';
  else if (/(^|\.)(bing\.com|seznam\.cz|duckduckgo\.com|yahoo\.com|zoznam\.sk)$/.test(ref)) zdroj = 'Vyhľadávač: ' + ref;
  else if (/(^|\.)(facebook\.com|instagram\.com|fb\.com|messenger\.com)$/.test(ref)) zdroj = 'Facebook / Instagram (neplatené)';
  else if (ref && !nas.test(ref)) zdroj = 'Odkaz z webu: ' + ref;
  else if (ref) return null; /* prechod medzi našimi stránkami – nie je to vstup */
  else zdroj = 'Priamo (napísaná adresa, záložka alebo neznámy)';
  var vysledok = { zdroj: zdroj, kampan: p('utm_campaign'), vstup: (loc.pathname || '/').slice(0, 300), cas: new Date().toISOString() };
  var klik = p('gclid') ? 'gclid:' + p('gclid') : p('gbraid') ? 'gbraid:' + p('gbraid') : p('wbraid') ? 'wbraid:' + p('wbraid') : p('fbclid') ? 'fbclid:' + p('fbclid') : '';
  if (klik) vysledok.klik = klik;
  return vysledok;
}
function kvZapamatajZdroj() {
  try {
    if (sessionStorage.getItem(KV_ZDROJ_KLUC)) return;
    var z = kvUrciZdroj(location, document.referrer);
    if (z) sessionStorage.setItem(KV_ZDROJ_KLUC, JSON.stringify(z));
  } catch (_) { /* súkromný režim: dopyt odíde bez zdroja */ }
}
function kvZdrojNavstevy() {
  var z = null;
  try { z = JSON.parse(sessionStorage.getItem(KV_ZDROJ_KLUC) || 'null'); } catch (_) { z = null; }
  if (!z) z = kvUrciZdroj(location, document.referrer);
  if (!z) return null;
  if (!kvSuhlasMarketing()) delete z.klik;
  return z;
}
kvZapamatajZdroj();

/* Odosielanie dopytu z formulára na webe: tá istá animácia ako v okne
   konfigurátora (kv-ui.js) — prístrešok sa poskladá, príde auto, fajka
   a poďakovanie; po „Hotovo“ alebo chvíľke ďakovná stránka (spolu asi
   6,5 s). Meranie sa nemení: udalosť ide rovnako, okno len pozdrží
   presmerovanie. Pri chybe okno zmizne a ukáže sa chybový panel. */
var KV_SF_SCENA = "<svg class=\"b-scene\" viewBox=\"24 28 245 212\" aria-hidden=\"true\" stroke-linejoin=\"round\">\n<polygon class=\"b-shadow cf\" style=\"--f:rgba(18,23,26,.09)\" points=\"175.1,102.5 260,151.5 117.9,233.5 33.1,184.5\" fill=\"rgba(18,23,26,0)\" stroke=\"rgba(18,23,26,.18)\" stroke-width=\"1\" stroke-dasharray=\"3 4\"></polygon>\n<g class=\"b-plate\" style=\"--d:0.05s\" stroke=\"#12171A\" stroke-width=\".8\"><polygon class=\"cf\" style=\"--f:#7B848A\" points=\"175.1,103.5 183.1,108.1 175.1,112.7 167.1,108.1\" fill=\"#FFFFFF\"></polygon></g><g class=\"b-stlp\" style=\"--d:0.05s\" stroke=\"#12171A\" stroke-width=\".9\"><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"177.9,108.1 175.1,109.7 175.1,44.2 177.9,42.6\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3D444A\" points=\"172.3,108.1 175.1,109.7 175.1,44.2 172.3,42.6\" fill=\"#FFFFFF\"></polygon></g>\n<g class=\"b-plate\" style=\"--d:0.25s\" stroke=\"#12171A\" stroke-width=\".8\"><polygon class=\"cf\" style=\"--f:#7B848A\" points=\"66,166.5 73.9,171.1 66,175.7 58,171.1\" fill=\"#FFFFFF\"></polygon></g><g class=\"b-stlp\" style=\"--d:0.25s\" stroke=\"#12171A\" stroke-width=\".9\"><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"68.8,171.1 66,172.7 66,107.2 68.8,105.6\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3D444A\" points=\"63.2,171.1 66,172.7 66,107.2 63.2,105.6\" fill=\"#FFFFFF\"></polygon></g>\n<g class=\"b-car\" stroke=\"#33271E\" stroke-width=\"1.05\"><path class=\"b-tien\" d=\"M98.3 217.2L99.5 217.7L100.9 218.1L102.4 218.3L104.1 218.4L105.8 218.3L107.6 218L109.3 217.6L110.9 217L112.3 216.2L221.4 153.2L223.7 151.8L225.5 150.1L226.9 148.4L227.7 146.6L228.1 144.8L227.9 143.1L227.2 141.5L225.9 140.1L224.2 138.8L197.9 123.7L195.7 122.7L193.2 121.9L190.5 121.5L187.5 121.4L184.4 121.6L181.3 122.1L178.3 122.9L175.5 124L172.9 125.2L63.8 188.2L62.6 189.1L61.5 190L60.8 191L60.3 192L60.1 193L60.2 193.9L60.6 194.8L61.3 195.7L62.3 196.3Z\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#23282B\" d=\"M111.4 198.8L224.9 133.2L224.9 136.2L111.4 202.8Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><g class=\"b-kar\"><path class=\"cf\" style=\"--f:#765D49\" d=\"M60.9 160.1L60.9 175.1L61.7 178L62.5 179.8L63.5 181.2L102.2 203.6L103.2 204.1L104.6 204.3L106 204.2L107.5 203.9L109.2 203.2L226.5 135.3L227.7 134.1L229.1 131.4L230 128.7L230.3 126.6L230.4 121.2L228.9 112.3L228 110.5L226.8 109.4L190.4 88.4L188.1 87.6L186.2 87.4L183.9 87.5L181.7 88L179 89.1L63.6 155.8L62.6 156.5L61.7 157.5L61.2 158.5L60.9 160.1Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#8F755D\" d=\"M63.4 159.4L61.8 158.8L61.2 159L61 159.3L60.9 160.1L60.8 173.7L61 175.6L61.5 177.5L62.2 179.3L63.5 181.2L102.2 203.6L104.1 204.2L107 204L107.4 203.2L107.1 200.4L107.5 199.2L107.5 186L107.6 185.5L108.8 184.1L226.7 116L227.8 115.7L228.7 114.5L229 113.3L228.6 112.7L227.8 112.6L226.6 113.1L225.3 114.4L223.6 114.5L107.9 181.3L107.1 182.5L106.1 182.9L105.1 183.7L103 183.7L100.4 180.7L63.4 159.4Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#B2977B\" d=\"M62 159.3L62.5 159.6L63.7 159.8L100.1 180.8L102.6 183.8L103.8 184.1L105.8 183.9L106.7 183L107.7 182.5L108.6 181.2L223.6 114.9L225.2 114.7L226.5 113.7L227.5 113.4L228.1 112.2L228.1 110.9L226.5 109.3L225.7 108.7L189.9 88.1L188.1 87.6L185.5 87.4L181.7 88L179 89.1L63.2 156L61.7 157.5L61.6 158.5L62 159.3Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path d=\"M60.9 160.1L60.9 175.1L61.7 178L62.5 179.8L63.5 181.2L102.2 203.6L103.2 204.1L104.6 204.3L106 204.2L107.5 203.9L109.2 203.2L226.5 135.3L227.7 134.1L229.1 131.4L230 128.7L230.3 126.6L230.4 121.2L228.9 112.3L228 110.5L226.8 109.4L190.4 88.4L188.1 87.6L186.2 87.4L183.9 87.5L181.7 88L179 89.1L63.6 155.8L62.6 156.5L61.7 157.5L61.2 158.5L60.9 160.1Z\" fill=\"none\"></path><path class=\"cf\" style=\"--f:#765D49\" d=\"M63.9 159L100.8 180.4L101.9 180.9L103.2 181.1L105.6 180.8L107.8 180L191.2 131.8L192.8 130.7L193.5 129.8L194.1 128.5L194.1 127.6L193.6 126.4L192.4 125.5L159 106.2L157.2 105.7L156.1 105.7L150.4 104.9L139.8 102.6L136.7 102.7L134 103.1L131.4 104L129.6 105L70 139.5L68.5 141L67.5 142.7L63.3 157.5L63.4 158.3L63.9 159Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#8F755D\" d=\"M192.6 130.8L192.7 130.2L192.4 129.7L191.1 129.2L190.3 128.6L174.5 124.3L173.4 124.6L172.7 125.1L171.5 125.5L168 126.1L108.5 160.5L106.1 163.5L105 164.2L103.6 164.6L102.7 164.4L101.4 163.3L67.9 144L67 144.4L63.3 158L63.7 158.8L64.4 159.4L100.8 180.4L102.7 181L105.6 180.8L107.8 180L191.2 131.8L192.6 130.8Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#8F755D\" d=\"M147.7 104.4L147 105.1L147 105.7L147.4 106.1L172.2 120.4L175.2 121.5L185.4 124.3L186.1 124.2L186.6 123.7L186.6 123L186.2 122.5L157.5 105.9L147.7 104.4Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#B2977B\" d=\"M67.6 143.2L67.8 143.9L68.6 144.7L100.8 163.3L102.5 165.1L103.3 165.3L104.7 164.6L105.5 164.4L106.5 163.7L109 160.5L167.9 126.4L171.6 125.8L172.7 125.5L173.4 125L174.9 124.7L189.4 128.7L190.4 129.4L192.9 129.9L193.5 129.8L193.8 129.4L194.1 128.5L194.1 127.6L193.8 126.8L192.9 125.8L184.9 121.1L184 121.5L183.4 123L182.5 123.3L173.4 120.7L172.1 120.1L142.8 103.2L139.8 102.6L136 102.7L132.1 103.8L129.9 104.8L70.9 138.9L68.5 141L68 141.7L67.6 143.2Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path d=\"M63.9 159L100.8 180.4L101.9 180.9L103.2 181.1L105.6 180.8L107.8 180L191.2 131.8L192.8 130.7L193.5 129.8L194.1 128.5L194.1 127.6L193.6 126.4L192.4 125.5L159 106.2L157.2 105.7L156.1 105.7L150.4 104.9L139.8 102.6L136.7 102.7L134 103.1L131.4 104L129.6 105L70 139.5L68.5 141L67.5 142.7L63.3 157.5L63.4 158.3L63.9 159Z\" fill=\"none\"></path><path class=\"cf\" style=\"--f:#20272C\" d=\"M108.7 173.8L108.7 174.4L108.8 174.9L109 175.2L109.3 175.4L109.8 175.3L110.3 175.1L113.8 173.1L117.2 171.1L120.7 169.1L124.2 167.1L127.7 165L131.1 163L134.6 161L138.1 159L138.4 158.8L138.7 158.5L138.9 158.1L139.1 157.7L139.1 157.3L139.1 156.8L138.2 148.9L138.1 148.4L137.9 148.1L137.7 147.9L137.5 147.8L137.1 147.9L136.8 148.1L133.2 150.1L129.7 152.2L126.2 154.2L122.6 156.2L119.1 158.3L115.5 160.3L112 162.4L111.2 162.9L110.5 163.6L110 164.4L109.6 165.3L109.3 166.2L109.2 167.4Z\" fill=\"#FFFFFF\"></path><path class=\"cf\" style=\"--f:#20272C\" d=\"M143.9 154.1L144 154.5L144.1 154.8L144.3 155L144.6 155.1L144.9 155L145.3 154.9L148.9 152.8L152.6 150.7L156.2 148.6L159.9 146.4L163.5 144.3L167.2 142.2L170.8 140.1L174.5 138L178.1 135.9L181.8 133.8L185.4 131.7L188.7 129.4L188.9 129L189 128.7L189 128.5L188.8 128.2L188.6 128.1L188.2 127.9L184.6 127L181 126L179.2 125.7L177.7 125.8L176.1 126.2L174.4 126.8L172.5 127.6L170.5 128.6L166.7 130.8L162.9 133L159.1 135.2L155.3 137.4L151.5 139.5L147.7 141.7L144 143.9L143.6 144.2L143.3 144.5L143.1 144.8L143 145.2L142.9 145.6L142.9 146.1Z\" fill=\"#FFFFFF\"></path><path class=\"cf\" style=\"--f:#765D49\" d=\"M163.5 145L165.8 143.7L164.3 131.5L162.1 132.8Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#20272C\" d=\"M66.8 154.9L66.6 155.5L66.6 156.1L66.8 156.6L67 157.1L67.4 157.5L67.9 157.9L71.7 160.1L75.5 162.3L79.3 164.4L83.1 166.6L86.9 168.8L90.7 171L94.5 173.2L98.2 175.4L98.8 175.6L99.2 175.7L99.6 175.5L99.8 175.2L100 174.7L100 174.1L100.2 167.7L100.1 166.8L100 165.9L99.7 165.1L99.2 164.5L98.7 163.9L98 163.4L94.2 161.2L90.4 159L86.6 156.8L82.8 154.6L79 152.4L75.1 150.2L71.3 148L70.6 147.7L70 147.6L69.5 147.7L69 148L68.6 148.6L68.3 149.3Z\" fill=\"#FFFFFF\"></path><path d=\"M142.1 159.7L141.6 155.9L141.1 151.6L140.6 147.3L140.2 144.4\" fill=\"none\" stroke-width=\".9\"></path><path class=\"cf\" style=\"--f:#634C3B\" d=\"M107.4 196.7L116.3 191.7L125.1 186.7L133.8 181.6L142.6 176.6L151.3 171.5L160.1 166.5L168.8 161.4L177.6 156.4L186.3 151.3L195.1 146.3L203.8 141.2L212.6 136.2L221.3 131.1L229.6 125.8L228.4 132.7L220.7 138.3L211.9 143.4L203.2 148.4L194.4 153.5L185.7 158.5L176.9 163.6L168.2 168.6L159.4 173.7L150.7 178.8L141.9 183.8L133.2 188.9L124.4 193.9L115.7 199L106.3 203.7Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#9A8067\" d=\"M107.4 195.5L116.3 190.5L125.1 185.5L133.8 180.4L142.6 175.4L151.3 170.3L160.1 165.3L168.8 160.2L177.6 155.2L186.3 150.1L195.1 145.1L203.8 140L212.6 135L221.3 129.9L229.6 124.6L229.6 125.8L221.3 131.1L212.6 136.2L203.8 141.2L195.1 146.3L186.3 151.3L177.6 156.4L168.8 161.4L160.1 166.5L151.3 171.5L142.6 176.6L133.8 181.6L125.1 186.7L116.3 191.7L107.4 196.7Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><g stroke-opacity=\".75\"><path d=\"M144.4 160.2L145.2 170.2L148.2 175.5L147.9 179.3\" fill=\"none\" stroke-width=\"0.7\"></path><path d=\"M165.8 147.8L166.6 152.9\" fill=\"none\" stroke-width=\"0.7\"></path><path d=\"M166.6 161.3L166.2 168.7\" fill=\"none\" stroke-width=\"0.7\"></path><path d=\"M190.7 133.4L192.9 140.8L191.6 154\" fill=\"none\" stroke-width=\"0.7\"></path></g><path class=\"cf\" style=\"--f:#D5D9DC\" d=\"M148.9 161.6L149 161.9L149.2 162.1L149.6 162L153.5 159.7L153.9 159.4L154.1 159L154.1 158.6L154.1 158.4L154 158L153.8 157.9L153.4 158L149.4 160.3L149.1 160.6L148.9 160.9L148.9 161.4Z\" fill=\"#FFFFFF\" stroke-width=\".5\"></path><path class=\"cf\" style=\"--f:#D5D9DC\" d=\"M169.3 149.8L169.4 150.2L169.6 150.3L169.9 150.2L173.9 147.9L174.2 147.6L174.4 147.3L174.5 146.8L174.5 146.6L174.4 146.3L174.1 146.1L173.8 146.2L169.8 148.5L169.5 148.8L169.3 149.2L169.3 149.6Z\" fill=\"#FFFFFF\" stroke-width=\".5\"></path><path class=\"cf\" style=\"--f:#E3E7E9\" d=\"M228.8 119.4L228.8 119.8L228.9 119.9L229 120L229.2 119.8L229.9 118.4L229.9 118.3L229.9 118.2L229.9 118L229.9 117.9L229.5 115.1L229.4 115L229.4 115L229.4 115L229.4 115.1L229.2 115.5L229 115.9L228.9 116.2L228.8 116.7L228.8 117.2Z\" fill=\"#FFFFFF\" stroke-width=\".6\"></path><g stroke-opacity=\".75\"><path d=\"M65.7 162.8L65.6 176.7L97.7 195.2L97.7 181.3\" fill=\"none\" stroke-width=\"0.7\"></path></g><path class=\"cf\" style=\"--f:#4B3A2E\" d=\"M78.7 173.8L78.8 174.3L79 174.6L79.3 174.9L84 177.6L84.3 177.7L84.5 177.6L84.6 177.2L84.6 177L84.5 176.5L84.3 176.2L84 175.9L79.3 173.2L79 173.1L78.8 173.2L78.7 173.6Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#3B454B\" d=\"M114.5 171.9L118.4 169.7L123.8 156.3L119.9 158.5Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#3B454B\" d=\"M170.8 139.4L174.3 137.4L177.9 127L175.3 126.6Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#3B454B\" d=\"M71.9 159.5L78 163L86.3 157.4L80.2 153.9Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#23282B\" d=\"M143.3 183L143 181.3L142.5 179.7L141.7 178.4L140.8 177.3L139.6 176.6L138.3 176.1L136.8 176L135.2 176.2L133.6 176.7L131.9 177.6L130.2 178.7L128.5 180.1L127 181.7L125.5 183.5L124.2 185.5L123 187.6L122 189.7L121.3 191.9L120.8 194.1L120.5 196.2Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#23282B\" d=\"M219.5 139L219.2 137.3L218.7 135.7L217.9 134.4L217 133.3L215.8 132.6L214.5 132.1L213 132L211.4 132.2L209.8 132.7L208.1 133.6L206.4 134.7L204.8 136.1L203.2 137.7L201.7 139.5L200.4 141.5L199.2 143.6L198.2 145.7L197.5 147.9L197 150.1L196.7 152.2Z\" fill=\"#FFFFFF\" stroke=\"none\"></path><path class=\"cf\" style=\"--f:#E0392D\" d=\"M102.2 195.1L102.9 195.3L103.7 195.4L104.5 195.5L105.4 195.4L106.2 195.3L107.1 195.1L107.9 194.8L107.9 185.3L107.1 185.6L106.2 185.8L105.4 185.9L104.5 186L103.7 185.9L102.9 185.8L102.2 185.6Z\" fill=\"#FFFFFF\" stroke-width=\".8\"></path><path class=\"cf\" style=\"--f:#E0392D\" d=\"M60.8 170.3L60.9 170.7L61.1 171.2L61.4 171.6L61.9 171.9L61.9 162.5L61.4 162.1L61.1 161.7L60.9 161.2L60.8 160.8Z\" fill=\"#FFFFFF\" stroke-width=\".8\"></path><path class=\"cf\" style=\"--f:#BFC5CA\" d=\"M61.5 177.6L61 177.5L60.4 177.6L60.1 177.8L59.8 178.3L59.9 182.5L60.1 183.1L60.6 183.6L100.3 206.6L101.7 207.1L103.2 207.3L104.2 207.2L105.9 206.8L107.5 206.1L111.7 203.7L112.1 203.3L112.2 202.8L112.2 198.6L112 198.1L111.6 197.7L111.2 197.6L110.7 197.7L106.7 199.9L105.1 200.4L103.2 200.7L101.7 200.5L100.9 200.3L100.3 200L61.5 177.6Z\" fill=\"#FFFFFF\" stroke-width=\".9\"></path><g class=\"b-brzda\" stroke=\"none\"><path d=\"M102.2 195.1L102.9 195.3L103.7 195.4L104.5 195.5L105.4 195.4L106.2 195.3L107.1 195.1L107.9 194.8L107.9 185.3L107.1 185.6L106.2 185.8L105.4 185.9L104.5 186L103.7 185.9L102.9 185.8L102.2 185.6Z\"></path><path d=\"M60.8 170.3L60.9 170.7L61.1 171.2L61.4 171.6L61.9 171.9L61.9 162.5L61.4 162.1L61.1 161.7L60.9 161.2L60.8 160.8Z\"></path></g><path class=\"cf\" style=\"--f:#4A5258\" d=\"M144.3 182.6L195.4 153.1L198.9 155.1L147.8 184.6Z\" fill=\"#FFFFFF\" stroke-width=\".7\"></path><path class=\"cf\" style=\"--f:#23282B\" d=\"M147.8 184.6L198.9 155.1L197.9 157.8L148.5 186.2Z\" fill=\"#FFFFFF\" stroke-width=\".7\"></path><path class=\"cf\" style=\"--f:#F4F5F6\" d=\"M75.2 187.2L85.6 193.2L85.6 196.8L75.2 190.8Z\" fill=\"#FFFFFF\" stroke-width=\".5\"></path><ellipse class=\"cf\" style=\"--f:#765D49\" cx=\"188.4\" cy=\"133.2\" rx=\"2.6\" ry=\"2.9\" fill=\"#FFFFFF\" stroke-width=\".9\"></ellipse><g class=\"b-znacka\" transform=\"matrix(0.0645,-0.0372,0,0.0744,170.3,155.1) translate(-458 -448.5)\" stroke=\"none\"><path class=\"cf\" style=\"--f:#FFFFFF\" d=\"m 280.57,422.54 h 10.86 v 20.5 h 3.09 l 32.58,-32.6 h 15.3 l -38,38 38,38 h -15.3 l -32.58,-32.57 h -3.09 v 20.67 h -10.86 z M380.55,432.11q21.7,0,21.71,21.72v10.85q0,21.72-21.71,21.72h-5.43q-21.72,0-21.72-21.72V453.83q0-21.72,21.72-21.72Zm10.85,21.72q0-10.86-10.85-10.86h-5.43q-10.86,0-10.86,10.86v10.85q0,10.86,10.86,10.86h5.43q10.86,0,10.85-10.86Z M429.45,432.11l10.21,38q1.57,5.43,6.46,5.43c3.25,0,5.41-1.81,6.46-5.43l10.2-38H474l-10.21,38q-4.12,16.29-17.69,16.29t-17.7-16.29l-10.21-38Z M516.68,432.11q21.72,0,21.71,16.29t-21.71,16.28H500.39q0,10.86,10.86,10.86H533V486.4H511.25q-21.72,0-21.71-21.72V453.83q0-21.72,21.71-21.72Zm10.86,16.29q0-5.43-10.86-5.43h-5.43q-10.86,0-10.86,10.86h16.29Q527.54,453.83,527.54,448.4Z M567.75,453.83V486.4H556.89V453.83q0-21.72,21.72-21.72H594.9V443H578.61Q567.75,443,567.75,453.83Z M639.83,475.54h10.86V486.4H639.83q-21.71,0-21.71-21.72V443h-5.43V432.11h5.43V410.4H629v21.71h21.71V443H629v21.71Q629,475.54,639.83,475.54Z M688.25,486.4q-21.72,0-21.72-16.29t21.72-16.28h16.29q0-10.86-10.86-10.86H672V432.11h21.72q21.71,0,21.71,21.72v10.85q0,21.72-21.71,21.72Zm-10.86-16.29q0,5.43,10.86,5.43h5.43q10.86,0,10.86-10.86H688.25Q677.39,464.68,677.39,470.11Z\" fill=\"#455A64\"></path><path d=\"M 327.1,410.44 315.02835,422.53609 211.54302,422.44 v 52 L 315.19743,474.41 327.1,486.44 200.84,486.57 V 410.44 H 327.1\" fill=\"#FFCC00\"></path></g></g><g transform=\"matrix(.866,-.5,0,1,131.4,190.4)\" stroke-width=\".9\"><circle class=\"cf\" style=\"--f:#22272A\" r=\"10.8\" fill=\"#FFFFFF\"></circle><circle class=\"cf\" style=\"--f:#C3C9CD\" r=\"6.9\" fill=\"#FFFFFF\"></circle><g class=\"b-kol\" stroke=\"#5B6166\" stroke-width=\"1.5\" stroke-linecap=\"round\"><circle r=\"6.9\" fill=\"none\" stroke=\"none\"></circle><path d=\"M0 -2V-5.6\" transform=\"rotate(0)\"></path><path d=\"M0 -2V-5.6\" transform=\"rotate(72)\"></path><path d=\"M0 -2V-5.6\" transform=\"rotate(144)\"></path><path d=\"M0 -2V-5.6\" transform=\"rotate(216)\"></path><path d=\"M0 -2V-5.6\" transform=\"rotate(288)\"></path></g></g><g transform=\"matrix(.866,-.5,0,1,207.6,146.4)\" stroke-width=\".9\"><circle class=\"cf\" style=\"--f:#22272A\" r=\"10.8\" fill=\"#FFFFFF\"></circle><circle class=\"cf\" style=\"--f:#C3C9CD\" r=\"6.9\" fill=\"#FFFFFF\"></circle><g class=\"b-kol\" stroke=\"#5B6166\" stroke-width=\"1.5\" stroke-linecap=\"round\"><circle r=\"6.9\" fill=\"none\" stroke=\"none\"></circle><path d=\"M0 -2V-5.6\" transform=\"rotate(0)\"></path><path d=\"M0 -2V-5.6\" transform=\"rotate(72)\"></path><path d=\"M0 -2V-5.6\" transform=\"rotate(144)\"></path><path d=\"M0 -2V-5.6\" transform=\"rotate(216)\"></path><path d=\"M0 -2V-5.6\" transform=\"rotate(288)\"></path></g></g></g>\n<g class=\"b-plate\" style=\"--d:0.15s\" stroke=\"#12171A\" stroke-width=\".8\"><polygon class=\"cf\" style=\"--f:#7B848A\" points=\"250.3,146.9 258.2,151.5 250.3,156.1 242.3,151.5\" fill=\"#FFFFFF\"></polygon></g><g class=\"b-stlp\" style=\"--d:0.15s\" stroke=\"#12171A\" stroke-width=\".9\"><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"253,151.5 250.3,153.1 250.3,87.6 253,86\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3D444A\" points=\"247.5,151.5 250.3,153.1 250.3,87.6 247.5,86\" fill=\"#FFFFFF\"></polygon></g>\n<g class=\"b-plate\" style=\"--d:0.35s\" stroke=\"#12171A\" stroke-width=\".8\"><polygon class=\"cf\" style=\"--f:#7B848A\" points=\"141.2,209.9 149.1,214.5 141.2,219.1 133.2,214.5\" fill=\"#FFFFFF\"></polygon></g><g class=\"b-stlp\" style=\"--d:0.35s\" stroke=\"#12171A\" stroke-width=\".9\"><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"143.9,214.5 141.2,216.1 141.2,150.6 143.9,149\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3D444A\" points=\"138.4,214.5 141.2,216.1 141.2,150.6 138.4,149\" fill=\"#FFFFFF\"></polygon></g>\n<g class=\"b-roof\" stroke=\"#12171A\" stroke-width=\"1.1\"><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"253,79.5 117.9,157.5 117.9,165 253,87\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3D444A\" points=\"40,112.5 117.9,157.5 117.9,165 40,120\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#4A5258\" points=\"175.1,34.5 253,79.5 117.9,157.5 40,112.5\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#F4F4F2\" points=\"175.1,38.7 245.8,79.5 117.9,153.3 47.3,112.5\" fill=\"#FFFFFF\" stroke-width=\".8\"></polygon><g class=\"b-slats\"><g class=\"b-reb\" style=\"--d:0.855s\"><line x1=\"183.4\" y1=\"44.1\" x2=\"56.6\" y2=\"117.3\"></line></g><g class=\"b-reb\" style=\"--d:0.885s\"><line x1=\"192.2\" y1=\"49.2\" x2=\"65.5\" y2=\"122.4\"></line></g><g class=\"b-reb\" style=\"--d:0.915s\"><line x1=\"201.1\" y1=\"54.3\" x2=\"74.3\" y2=\"127.5\"></line></g><g class=\"b-reb\" style=\"--d:0.945s\"><line x1=\"209.9\" y1=\"59.4\" x2=\"83.1\" y2=\"132.6\"></line></g><g class=\"b-reb\" style=\"--d:0.975s\"><line x1=\"218.7\" y1=\"64.5\" x2=\"92\" y2=\"137.7\"></line></g><g class=\"b-reb\" style=\"--d:1.005s\"><line x1=\"227.6\" y1=\"69.6\" x2=\"100.8\" y2=\"142.8\"></line></g><g class=\"b-reb\" style=\"--d:1.035s\"><line x1=\"236.4\" y1=\"74.7\" x2=\"109.6\" y2=\"147.9\"></line></g></g></g></svg>";
var KV_SF_ZNAK = "<svg class=\"sf-mark\" width=\"96\" height=\"96\" viewBox=\"0 0 104 104\" aria-hidden=\"true\"><circle class=\"sf-disc\" cx=\"52\" cy=\"52\" r=\"48\" fill=\"#12171A\"></circle><circle class=\"sf-ring\" cx=\"52\" cy=\"52\" r=\"48\" fill=\"none\" stroke=\"#FFCC00\" stroke-width=\"3\"></circle><path class=\"sf-mpath\" d=\"M34 54 L46 66 L72 39 L72 39\" fill=\"none\" stroke=\"#FFCC00\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>";
/* Zátvorka z loga sa nakreslí na značke, chvíľu postojí a premení sa na
   fajku. Tvar počíta skript: Safari na iPhone zmenu tvaru cesty v CSS
   nevie a ukázal by len hotovú fajku. */
function kvSfZnacka(cesta) {
  var Z = [[70, 30], [34, 30], [34, 74], [70, 74]], F = [[34, 54], [46, 66], [72, 39], [72, 39]];
  var tvar = function (k) {
    return Z.map(function (b, i) { return (i ? 'L' : 'M') + (b[0] + (F[i][0] - b[0]) * k).toFixed(2) + ' ' + (b[1] + (F[i][1] - b[1]) * k).toFixed(2); }).join(' ');
  };
  var mekko = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var start = 0, beh = cesta.__beh = (cesta.__beh || 0) + 1;
  cesta.setAttribute('d', tvar(0));
  cesta.style.strokeDasharray = '120';
  cesta.style.strokeDashoffset = '120';
  window.requestAnimationFrame(function krok(cas) {
    if (cesta.__beh !== beh) return;
    if (!start) start = cas;
    var t = cas - start;
    var kresli = Math.min(1, Math.max(0, (t - 480) / 460)), zmena = Math.min(1, Math.max(0, (t - 1340) / 620));
    cesta.style.strokeDashoffset = (120 * (1 - mekko(kresli))).toFixed(1);
    if (kresli === 1) { cesta.style.strokeDasharray = 'none'; cesta.setAttribute('d', tvar(mekko(zmena))); }
    if (zmena < 1) window.requestAnimationFrame(krok);
  });
}
function kvOdosielanie() {
  var tiche = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KRESBA = tiche ? 0 : 2250, DOCITANIE = tiche ? 3000 : 4900, FOKUS = tiche ? 0 : 1500;
  var o = document.createElement('div');
  o.className = 'kh-sf';
  o.innerHTML = '<div class="kh-sf__card is-stage" role="dialog" aria-modal="true" aria-label="Odosielanie dopytu">'
    + '<div class="kh-sf__stage"><div class="kh-sf__scena">' + KV_SF_SCENA + '<span class="kh-sf__znak">' + KV_SF_ZNAK + '</span></div>'
    + '<p class="kh-sf__cap" role="status">Odosielame váš dopyt</p><span class="kh-sf__pruh" aria-hidden="true"><i></i></span>'
    + '<div class="kh-sf__grow"><div class="kh-sf__growin">'
    + '<p class="kh-sf__dik" tabindex="-1">Ďakujeme, dopyt je u nás.</p>'
    + '<p class="kh-sf__dik2">Ozveme sa do jedného pracovného dňa.</p>'
    + '<div class="kh-sf__dik3"><a class="kh-sf__tel" href="tel:+421948482266"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>+421 948 482 266</a>'
    + '<button type="button" class="kh-sf__btn">Hotovo</button></div>'
    + '</div></div></div></div>';
  document.body.appendChild(o);
  document.documentElement.classList.add('kh-sf-open');
  void o.offsetWidth;
  o.classList.add('is-open');
  var stage = o.querySelector('.kh-sf__stage');
  var zaciatok = Date.now();
  var zrus = function () {
    o.classList.remove('is-open');
    document.documentElement.classList.remove('kh-sf-open');
    window.setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); }, 300);
  };
  window.addEventListener('pageshow', function (e) { if (e.persisted) zrus(); }, { once: true });
  return {
    hotovo: function () {
      return new Promise(function (res) {
        var raz = false;
        var dalej = function () { if (!raz) { raz = true; res(); } };
        o.querySelector('.kh-sf__btn').addEventListener('click', dalej);
        window.setTimeout(function () {
          o.querySelector('.kh-sf__card').classList.add('is-done');
          stage.classList.add('done');
          if (!tiche) kvSfZnacka(o.querySelector('.sf-mpath'));
          var dik = o.querySelector('.kh-sf__dik');
          window.setTimeout(function () { dik.focus({ preventScroll: true }); }, FOKUS);
          window.setTimeout(dalej, DOCITANIE);
        }, Math.max(0, KRESBA - (Date.now() - zaciatok)));
      });
    },
    zrus: zrus
  };
}

/* Klik na telefónne číslo. Jeden delegovaný poslucháč na dokumente, takže
   pokrýva aj odkazy pridané neskôr; značka na dokumente zabráni druhej
   registrácii pri opätovnom načítaní sekcie v Shopify. Číslo sa neposiela. */
if (typeof document !== 'undefined' && !document.kvTelefonMeranie) {
  document.kvTelefonMeranie = true;
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="tel:"]') : null;
    if (a) kvMeraj('telefon_klik');
  });
}

/* Pridanie do košíka meria Google & YouTube po úspechu Shopify.
   Samostatný submit nie je potvrdením pridania; neposielame druhú udalosť.
   Prechod k objednávke zatiaľ ponechávame do overenia hlavnej cesty. */
if (typeof document !== 'undefined' && !document.kvKosikMeranie) {
  document.kvKosikMeranie = true;
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || !f.getAttribute) return;
    var akcia = f.getAttribute('action') || '';
    if (/\/cart\b/.test(akcia) && !/\/cart\/add/.test(akcia) && e.submitter && e.submitter.name === 'checkout') {
      kvMeraj('begin_checkout', { currency: 'EUR' });
    }
  });
}

/* Chat poradcu (repo koverta-chatbot-backend). Skript nemá čo robiť pri
   prvom vykreslení, preto sa stiahne až po prvom pohybe, dotyku, klávese
   alebo scrollovaní; tlačidlo chatu v lište ho stiahne a hneď otvorí.
   V 3D konfigurátore chat nie je. Keď sa skript nenačíta, tlačidlo vedie
   na WhatsApp, aby nezostalo mŕtve. */
if (typeof window !== 'undefined' && !window.kvChat
  && !/(^|\/)(pages\/(nove-)?)?konfigurator(\/|$)/.test(window.location.pathname)) {
  window.kvChat = (function () {
    var SRC = window.KV_CHAT_SRC || 'https://koverta-chatbot-backend.vercel.app/chatbot.js';
    var nacitanie = null;
    var UDALOSTI = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart', 'wheel'];
    function nacitaj() {
      if (!nacitanie) {
        UDALOSTI.forEach(function (u) { window.removeEventListener(u, neskor, { passive: true }); });
        window.clearTimeout(casovac);
        nacitanie = new Promise(function (ok, zle) {
          var s = document.createElement('script');
          s.src = SRC;
          s.async = true;
          s.onload = ok;
          s.onerror = zle;
          document.head.appendChild(s);
        });
        /* Automatické prednačítanie po scrollovaní nemá neobslúženú
           chybu; po výpadku CDN dovolíme ďalšiemu kliknutiu nový pokus. */
        nacitanie.catch(function () { nacitanie = null; });
      }
      return nacitanie;
    }
    /* Spustenie skriptu uprostred prvého scrollovania bolo cítiť ako
       zaseknutie. Automatické načítanie preto počká, kým sa stránka upokojí
       (najviac osem sekúnd); klik na chat ho stiahne hneď. */
    var casovac = 0, prvy = 0;
    function neskor() {
      var teraz = Date.now();
      if (!prvy) prvy = teraz;
      window.clearTimeout(casovac);
      casovac = window.setTimeout(function () {
        if (nacitanie) return;
        if (window.requestIdleCallback) window.requestIdleCallback(nacitaj, { timeout: 1500 });
        else nacitaj();
      }, Math.max(0, Math.min(700, prvy + 8000 - teraz)));
    }
    UDALOSTI.forEach(function (u) { window.addEventListener(u, neskor, { passive: true }); });
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-koverta-chat]') : null;
      // Po načítaní kliky vybavuje chat sám.
      if (!b || window.__kovertaChat2) return;
      e.preventDefault();
      b.setAttribute('aria-busy', 'true');
      nacitaj().then(function () {
        b.removeAttribute('aria-busy');
        if (window.KovertaChat && window.KovertaChat.open) window.KovertaChat.open(b.getAttribute('data-koverta-chat') || '');
      }, function () {
        b.removeAttribute('aria-busy');
        window.location.href = 'https://wa.me/421948482266';
      });
    });
    return { nacitaj: nacitaj };
  })();
}

(() => {
  /* Skryté východisko odhaľovania platí len vtedy, keď skript naozaj beží.
     Keby sa nenačítal alebo spadol, ostal by celý web prázdny — a to sa už
     raz stalo. Trieda sa pridáva ako prvá vec, ešte pred čímkoľvek iným. */
  document.documentElement.classList.add('k-js');

  /* Smer scrollovania si stránka pamätá na koreni. Pri ceste nahor je
     odkrývanie tichšie — vraciate sa k tomu, čo ste už videli. */
  (() => {
    let posledny = window.scrollY;
    const koren = document.documentElement;
    let caka = false;
    const zmer = () => {
      caka = false;
      const teraz = window.scrollY;
      if (Math.abs(teraz - posledny) > 4) {
        koren.classList.toggle('k-hore', teraz < posledny);
        posledny = teraz;
      }
    };
    window.addEventListener('scroll', () => {
      if (caka) return;
      caka = true;
      if (window.requestAnimationFrame) window.requestAnimationFrame(zmer);
      else window.setTimeout(zmer, 60);
    }, { passive: true });
  })();

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
  const smooth = () => (REDUCED.matches ? 'auto' : 'smooth');

  /* --- 1 · odhaľovanie ---------------------------------------------------- */

  /* --- 1a · nábeh pri scrolle ------------------------------------------------
     Prvok sa pri vstupe do okna raz rozbehne a sám dobehne. Predtým jeho stav
     určovala poloha stránky: koliesko ju posúva po skokoch, takže aj pohyb šiel
     po kúskoch a po zastavení rýchlo doskočil na miesto (pokyn majiteľa,
     22. 12. 2026). Mení sa len priehľadnosť a posun, takže to prehliadač
     kreslí mimo hlavného vlákna. Karty a fotografie sa neposúvajú, iba sa
     vynoria; hýbe sa text. */
  function initPohyb(root) {
    if (REDUCED.matches || !('IntersectionObserver' in window) || !Element.prototype.animate) return;
    const prvky = new Map();
    const daj = (el, druh) => {
      if (prvky.has(el) || el.closest('.kh-hero, dialog, [role="dialog"], [aria-hidden="true"], [hidden]')) return;
      prvky.set(el, druh);
    };
    const sprav = (sel, fn) => root.querySelectorAll(sel).forEach(fn);
    const fotka = (el) => el.matches('.kh-mapa__plocha') || el.querySelector('img:not([src$=".svg"]), video, iframe, canvas');

    sprav('.k-h2', (h) => { if (!h.classList.contains('k-visually-hidden') && h.textContent.trim()) daj(h, 'nadpis'); });
    sprav('.kh-kfg, .kh-ponuka__kus, .kh-kfg__typ, .kh-work__item, .kh-mat__card, .kh-cat__item, .kh-size, .kh-cta__card, .kh-cta__aside', (el) => {
      /* Blok s vlastným nadpisom stojí, nabehne len jeho obsah. */
      if (![].slice.call(el.querySelectorAll('.k-h2')).some((h) => prvky.has(h))) daj(el, 'karta');
    });
    sprav('.k-rise, .k-reveal', (el) => {
      if (prvky.has(el) || el.closest('.kh-fakty') || (el.parentElement && el.parentElement.closest('.k-rise, .k-reveal'))) return;
      daj(el, fotka(el) ? 'karta' : 'text');
    });

    /* Prvok vnútri animovaného prvku ide s ním, nie ešte raz sám. */
    Array.from(prvky.keys()).forEach((el) => {
      for (let n = el.parentElement; n; n = n.parentElement) if (prvky.has(n)) { prvky.delete(el); return; }
    });

    /* Čo je pri otvorení v okne alebo nad ním, to sa neanimuje: človek to už
       vidí. Zatvorené okno či záložka nemá výšku — otvoriť sa musí viditeľné. */
    const h0 = window.innerHeight;
    const cakaju = new Set(Array.from(prvky.keys()).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= h0 && r.height >= 2;
    }));
    if (!cakaju.size) return;
    cakaju.forEach((el) => el.classList.add('is-in', 'a2-caka'));

    const ukaz = (el) => { cakaju.delete(el); io.unobserve(el); el.classList.remove('a2-caka'); };
    /* Bez nábehu: aj vlastný prechod prvku (.k-rise) sa preskočí. */
    const hned = (el) => {
      el.style.transition = 'none';
      ukaz(el);
      requestAnimationFrame(() => requestAnimationFrame(() => el.style.removeProperty('transition')));
    };
    const NABEH = {
      nadpis: [[{ opacity: 0, transform: 'translate3d(0,18px,0)' }, { opacity: 1, transform: 'none' }], 420],
      text: [[{ opacity: 0, transform: 'translate3d(0,14px,0)' }, { opacity: 1, transform: 'none' }], 380],
      karta: [[{ opacity: 0 }, { opacity: 1 }], 340]
    };
    const nabeh = (el, i) => {
      const n = NABEH[prvky.get(el)];
      el.animate(n[0], { duration: n[1], delay: Math.min(i, 4) * 40, easing: 'cubic-bezier(.25,.6,.3,1)', fill: 'backwards' });
      ukaz(el);
    };
    /* Rýchlosť scrollu v px/ms, meraná len zo scrollY. */
    let rychlost = 0, predY = window.scrollY, predT = performance.now();
    window.addEventListener('scroll', () => {
      const t = performance.now(), y = window.scrollY;
      if (t - predT < 8) return;
      rychlost = Math.abs(y - predY) / (t - predT);
      predY = y; predT = t;
    }, { passive: true });
    const io = new IntersectionObserver((zaznamy) => {
      const prisli = [];
      zaznamy.forEach((z) => {
        if (!cakaju.has(z.target)) return;
        if (z.isIntersecting) prisli.push(z);
        /* Preskočené odkazom alebo klávesou End: pri návrate hore už stojí. */
        else if (z.boundingClientRect.bottom < 0) ukaz(z.target);
      });
      /* Čo prišlo naraz, nabehne zľava doprava s malým odstupom. */
      prisli.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
      /* Pri rýchlom scrolle sa nenabieha: obsah je hneď čitateľný. */
      const rychlo = rychlost > 1.6;
      prisli.forEach((z, i) => {
        if (rychlo || z.boundingClientRect.top < window.innerHeight * 0.7) hned(z.target);
        else nabeh(z.target, i);
      });
    }, { rootMargin: '0px 0px 6% 0px', threshold: 0 });
    cakaju.forEach((el) => io.observe(el));

    const vsetko = () => Array.from(cakaju).forEach(ukaz);
    window.addEventListener('beforeprint', vsetko);
    /* Úplný spodok stránky: posledný prvok sa cez pásmo nemusí dostať. */
    window.addEventListener('scroll', () => {
      if (cakaju.size && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) {
        Array.from(cakaju).forEach((el) => { if (el.getBoundingClientRect().top < window.innerHeight) nabeh(el, 0); });
      }
    }, { passive: true });
    /* Klávesnica: na čom stojí zameranie, to musí byť vidieť hneď. */
    document.addEventListener('focusin', (e) => Array.from(cakaju).forEach((el) => { if (el.contains(e.target)) ukaz(el); }));
    if (REDUCED.addEventListener) REDUCED.addEventListener('change', () => { if (REDUCED.matches) vsetko(); });
  }

  function initReveal(root) {
    let items = root.querySelectorAll('.k-rise, .k-reveal');
    if (!items.length) return;

    if (REDUCED.matches || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-in'));
      return;
    }
    /* Nadpis v hero odkrýva initHeadline naraz s nábehom písmen. Keď ho
       odkrylo aj toto, nadpis sa najprv ukázal celý, potom ho rozdelenie na
       písmená schovalo a nabehol znova — na podstránkach to bolo vidieť ako
       záblesk (pokyn majiteľa, 20. 12. 2026). */
    items = [].slice.call(items).filter((el) => !el.classList.contains('is-in') && !(el.matches('[data-k-headline]') && el.closest('[data-k-hero-box]')));

    let ozvalSa = false;
    /* Odkrytie je jednosmerné. Predtým mu druhý pozorovateľ triedu pri
       odchode z okna zase odoberal — a to bola presne tá chyba, ktorú
       zadávateľ hlásil na recenziách: pri rýchlom scrollovaní prvok vojde
       a vyjde skôr, než dobehne 780 ms dlhý prechod, takže sekcia sa
       preletí v polovičnej priehľadnosti a nie je ju vidieť. Čo raz
       prišlo, ostáva na mieste. */
    const io = new IntersectionObserver(
      (entries) => {
        ozvalSa = true;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        });
      },
      /* Kladné dolné okrajové pásmo spúšťalo odkrytie ešte predtým, než prvok
         vôbec vošiel do okna — pohyb prebehol mimo obrazovky a na telefóne
         nebolo vidieť vôbec nič. Pásmo je preto záporné: prvok sa musí
         dostať dvanásť percent výšky okna nad jeho spodnú hranu, teda už je
         na obrazovke, a až potom sa rozbehne. */
      { rootMargin: '0px 0px -12% 0px', threshold: 0 }
    );

    items.forEach((el) => io.observe(el));

    /* Čo je pri otvorení stránky v okne, prichádza hneď — nie až keď človek
       scrollne. Pozorovateľ má zámerne záporné dolné pásmo, aby sa obsah
       nerozbiehal mimo obrazovky; úvodný pás však siaha až po spodnú hranu
       okna, takže doň nikdy nespadol a hodnotenie na Google, čipy pod
       tlačidlami ani drobné údaje sa neobjavili, kým človek nescrolloval.
       Dva snímky sú tu naschvál: prvý vykreslí východiskový stav, druhý
       pridá triedu, takže prechod naozaj prebehne a nepreskočí. */
    /* Najprv sa všetko odmeria, až potom sa pridávajú triedy. Keby sa to
       striedalo, každé pridanie triedy by zneplatnilo štýl a nasledujúce
       meranie by si vynútilo nový prepočet rozloženia — pri stovke prvkov
       je to stovka prepočtov v jednom snímku a presne to bolo na stránke
       vidieť ako zaseknutie pri otvorení. */
    const hnedVOkne = () => {
      const h = window.innerHeight;
      const prisli = [];
      items.forEach((el) => {
        if (el.classList.contains('is-in')) return;
        /* Úvodný pás príde vždy, bez ohľadu na to, kde v ňom prvok stojí.
           Údaje pod výzvami sedia pri spodnej hrane pásu a na nízkom okne
           spadli pod ohyb — objavili sa až po scrollnutí, čo je pri prvej
           obrazovke chyba. */
        if (el.closest('.kh-hero')) { prisli.push(el); return; }
        if (el.getBoundingClientRect().top < h) prisli.push(el);
      });
      prisli.forEach((el) => {
        el.classList.add('is-in');
        io.unobserve(el);
      });
    };
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(() => window.requestAnimationFrame(hnedVOkne));
    } else {
      window.setTimeout(hnedVOkne, 60);
    }

    /* Poistka. Predtým po 1,5 s odkryla úplne všetko vrátane sekcií hlboko
       pod ohybom — kým sa k nim návštevník doscrolloval, boli dávno odkryté
       a neanimovalo sa nič. To bola príčina, prečo na webe nebolo vidieť
       žiadny pohyb. Teraz sa odkryje všetko len vtedy, keď observer naozaj
       zlyhal, teda keď po 1,5 s nemá triedu ani jeden prvok. */
    window.setTimeout(() => {
      if (ozvalSa) return;
      items.forEach((el) => el.classList.add('is-in'));
    }, 1500);

    /* Druhá poistka, ktorá nič nepredbieha: pri scrollovaní odkryje to, čo je
       naozaj v okne. Keby observer vypadol až neskôr, obsah aj tak nikdy
       neostane schovaný — a nič sa neodkryje skôr, než to má prísť na rad. */
    /* Tvrdý bod. Pri rýchlom scrollovaní prehliadač hlásenia pozorovateľa
       zlučuje alebo ich stihne až po tom, čo prvok preletí oknom — a sekcia
       sa potom neodkryje vôbec. Toto beží pri každom scrollovaní a odkryje
       čokoľvek, čo je v okne alebo nad ním; pozorovateľ tak rieši pekný
       nábeh, toto rieši istotu, že sa obsah ukáže vždy. */
    /* Zoznam sa cestou skracuje. Predtým sa pri každom snímku scrollovania
       prešlo všetkých tristopätnásť prvkov mapy realizácií a na každom sa
       zisťovala poloha — to je tristo vynútených prepočtov rozloženia
       v jednom snímku a bolo to na tej stránke cítiť. Odkryté prvky zo
       zoznamu vypadnú, takže práce ubúda, až kým neostane nula. */
    let zvysne = [...items];
    let caka = false;
    const tvrdyBod = () => {
      caka = false;
      if (!zvysne.length) return;
      const h = window.innerHeight;
      /* Meranie a zápis oddelene — inak si každý zápis vynúti nový prepočet
         rozloženia a scrollovanie sa začne sekať. */
      const prisli = [];
      const ostava = [];
      zvysne.forEach((el) => {
        if (el.classList.contains('is-in')) return;
        /* Všetko od spodnej hrany okna nahor. Odkrytie je jednosmerné, takže
           prvok, ktorý pri rýchlom scrollovaní preletel oknom skôr, než sa
           pozorovateľ ozval, sa tu dorovná — a pri ceste späť hore je hotový,
           nie v polovici prechodu. */
        if (el.getBoundingClientRect().top < h * 0.9) prisli.push(el);
        else ostava.push(el);
      });
      zvysne = ostava;
      prisli.forEach((el) => el.classList.add('is-in'));
    };
    /* Poistka nemusí bežať pri každom snímku — pozorovateľ rieši pekný
       nábeh, toto je len istota. Stopäťdesiat milisekúnd je pod hranicou,
       kde by si toho niekto všimol, a scrollovaniu to nechá pokoj. */
    let kedy = 0;
    const naplanuj = () => {
      if (caka || !zvysne.length) return;
      const teraz = performance.now();
      const odklad = Math.max(0, 150 - (teraz - kedy));
      caka = true;
      kedy = teraz + odklad;
      window.setTimeout(() => {
        if (window.requestAnimationFrame) window.requestAnimationFrame(tvrdyBod);
        else tvrdyBod();
      }, odklad);
    };
    window.addEventListener('scroll', naplanuj, { passive: true });
    window.addEventListener('resize', naplanuj);
  }

  /* --- 2 · posuvná lišta -------------------------------------------------- */

  function initRail(root) {
    const prveStavy = [];
    root.querySelectorAll('[data-k-rail]').forEach((wrap) => {
      const rail = wrap.querySelector('[data-k-rail-track]');
      const prev = wrap.querySelector('[data-k-rail-prev]');
      const next = wrap.querySelector('[data-k-rail-next]');
      if (!rail || !prev || !next) return;

      // Posun o presne toľko kariet, koľko je práve vidieť.
      const step = () => {
        const card = rail.firstElementChild;
        if (!card) return rail.clientWidth;
        const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
        const unit = card.offsetWidth + gap;
        return Math.max(1, Math.round(rail.clientWidth / unit)) * unit;
      };

      const zmerStav = () => {
        const max = rail.scrollWidth - rail.clientWidth - 2;
        const left = rail.scrollLeft;
        return { pred: left <= 2, dalsi: left >= max };
      };
      const zapisStav = (stav) => {
        if (prev.disabled !== stav.pred) prev.disabled = stav.pred;
        if (next.disabled !== stav.dalsi) next.disabled = stav.dalsi;
      };
      const sync = () => zapisStav(zmerStav());

      // Stav šípok nedorovnávame len zo scroll udalosti — tá je asynchrónna
      // a počas plynulého posunu sa škrtí.
      const move = (dir) => {
        rail.scrollBy({ left: dir * step(), behavior: smooth() });
        requestAnimationFrame(sync);
        setTimeout(sync, 450);
      };

      prev.addEventListener('click', () => move(-1));
      next.addEventListener('click', () => move(1));
      rail.addEventListener('scroll', sync, { passive: true });
      window.addEventListener('resize', sync);
      prveStavy.push({ zmerStav, zapisStav });

      rail.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); move(1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
      });

      // Ťahanie myšou na desktope; dotyk rieši natívny scroll sám.
      let down = false;
      let startX = 0;
      let startLeft = 0;
      let moved = false;

      rail.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse') return;
        down = true;
        moved = false;
        startX = e.clientX;
        startLeft = rail.scrollLeft;
      });
      rail.addEventListener('pointermove', (e) => {
        if (!down) return;
        const dx = e.clientX - startX;
        if (Math.abs(dx) > 4) {
          moved = true;
          rail.style.cursor = 'grabbing';
          rail.style.scrollSnapType = 'none';
        }
        rail.scrollLeft = startLeft - dx;
      });
      const release = () => {
        if (!down) return;
        down = false;
        rail.style.cursor = '';
        rail.style.scrollSnapType = '';
        if (moved) rail.addEventListener('click', (e) => e.preventDefault(), { capture: true, once: true });
      };
      rail.addEventListener('pointerup', release);
      rail.addEventListener('pointerleave', release);
    });
    /* Najprv zmeriame všetky lišty, až potom meníme tlačidlá. Striedanie
       čítania rozmerov a zápisu disabled nútilo prehliadač pri každej
       ďalšej galérii znovu prepočítať štýl celej stránky. */
    const stavy = prveStavy.map((s) => s.zmerStav());
    prveStavy.forEach((s, i) => s.zapisStav(stavy[i]));
  }

  /* --- 2b · pohyb viazaný na polohu scrollu -------------------------------

     Jedno pravidlo pre celý web: čo sa hýbe, hýbe sa podľa toho, kde je
     stránka odscrollovaná, nie podľa časovača. Každý animovaný prvok dostane
     vlastnú premennú `--k-p` — číslo 0 až 1, teda „ako ďaleko som". CSS z nej
     robí výplň, posun alebo priehľadnosť; skript nerobí nič iné, než že ju
     počíta.

     Prečo takto. Predchádzajúce prevedenie spúšťalo časované animácie vo
     chvíli, keď sekcia vošla do okna, a malo strážcu, ktorý ich pri rýchlom
     scrolle dorovnal na koniec. Pri bežnom kolieskovom scrolle (okolo
     2 px/ms, teda nad hranicou strážcu) sa animácia začala, kým bola sekcia
     ešte pod spodnou hranou okna, a hneď ďalšia otočka kolieska ju zavrela —
     zadávateľ z nej nevidel ani snímku. Meranie to potvrdilo: sekcia prešla
     z ničoho rovno do koncového stavu v jednom kroku.

     Poloha scrollu tento problém nemá. Stav je funkciou polohy, takže
     rýchly scroll na koncovom stave len pristane, pomalý ho vykreslí celý a
     cesta späť hore ho ukáže znova. Neexistuje poloha, v ktorej by obsah
     chýbal: dráha je nastavená tak, že kým je sekcia v strede okna, je
     dávno hotová. */

  /* Choreografia. Pre každý blok: `draha` je podiel výšky okna, počas ktorého
     prebehne celý pohyb (0,6 = kým sekcia vystúpi o 60 % výšky okna). Každá
     stopa hovorí, ktoré prvky sa hýbu a v ktorom úseku dráhy — `krok` posunie
     úsek pre každý ďalší prvok v poradí, `max` zastaví stupňovanie. */
  const CHOREO = {
    hodnotenie: {
      draha: 0.60,
      stopy: [
        { sel: '.kh-rev__figures b',        od: 0.04, do: 0.52 },
        { sel: '.kh-rev__big .k-stars svg', od: 0.24, do: 0.42, krok: 0.05 },
        { sel: '.kh-rev__big small',        od: 0.48, do: 0.66 },
        { sel: '.kh-rev__source',           od: 0.42, do: 0.60 },
        { sel: '.kh-rev__social',           od: 0.48, do: 0.66 },
        { sel: '.kh-rev__award',            od: 0.54, do: 0.72 }
      ]
    },
    recenzie: {
      draha: 0.58,
      stopy: [
        { sel: '.kh-rev__nav',   od: 0.46, do: 0.68 }
      ]
    },
    /* Kroky sa vypĺňajú po jednom. Pri prekrytých úsekoch boli naraz dve
       čísla do polovice a nedalo sa prečítať, na ktorom kroku človek je —
       úseky sú preto kratšie než ich odstup, takže sa nikdy neprekrývajú. */
    kroky: {
      draha: 0.52,
      stopy: [ { sel: '.kh-kfg__cislo', od: 0.08, do: 0.26, krok: 0.22 } ]
    }
  };

  function initScrub(root) {
    const bloky = [];

    const pridaj = (blok, plan) => {
      const ciele = [];
      (plan.stopy || []).forEach((stopa) => {
        [].slice.call(blok.querySelectorAll(stopa.sel)).forEach((el, i) => {
          const n = stopa.max == null ? i : Math.min(i, stopa.max);
          const posun = (stopa.krok || 0) * n;
          ciele.push({ el: el, od: stopa.od + posun, do: stopa.do + posun });
        });
      });
      if (!ciele.length) return;
      bloky.push({ blok: blok, plan: plan, ciele: ciele, posledne: -1 });
    };

    root.querySelectorAll('[data-k-scrub]').forEach((blok) => {
      const plan = CHOREO[blok.getAttribute('data-k-scrub')];
      if (plan) pridaj(blok, plan);
    });
    if (!bloky.length) return;

    /* Koncový stav bez pohybu: pri prefers-reduced-motion aj vtedy, keď by
       meranie z akéhokoľvek dôvodu zlyhalo. Trieda `je-scrub` je jediné, čo
       v CSS zapína skryté východisko — bez nej je sekcia normálne vidieť. */
    const dokonca = () => {
      bloky.forEach((b) => {
        b.blok.classList.remove('je-scrub');
        b.blok.style.setProperty('--k-p', '1');
        b.ciele.forEach((c) => c.el.style.setProperty('--k-p', '1'));
      });
    };
    /* Pri prefers-reduced-motion sa engine NEvypína. Merať polohu nie je
       pohyb — pohybom je až to, čo z čísla urobí CSS. Vypĺňanie číslic a
       zosvetlenie hviezd sú zmeny farby, tie sa nechávajú vždy; posuny,
       odkrývanie fotky a putovanie obrazu v ráme sú v CSS zavreté v bloku
       `no-preference` a pri obmedzenom pohybe sa nekreslia.

       Prečo to takto: Windows majú prepínač „Animačné efekty", ktorý toto
       hlásenie zapína, a zapnutý býva aj u ľudí, ktorí o ňom nevedia —
       zadávateľ nevidel ani jednu z animácií práve preto. Vestibulárny
       problém robí pohyb, nie farba; toto rozdelenie dá zmysel obom
       stranám. */

    const orez = (n) => (n < 0 ? 0 : n > 1 ? 1 : n);

    const zmer = () => {
      const vh = window.innerHeight;
      /* Na konci stránky sa už nedá scrollovať ďalej. Prvok, ktorý by svoju
         dráhu dokončil až za koncom dokumentu, by tam ostal v polovici — a
         teda polopriehľadný. Posledná obrazovka je preto vždy hotová. */
      const dno = (document.documentElement.scrollHeight - window.scrollY - vh) < 4;
      // Najprv všetky rozmery, potom zápisy: jeden prepočet na snímok.
      const rozmery = bloky.map((b) => b.blok.getBoundingClientRect());
      bloky.forEach((b, i) => {
        const r = rozmery[i];
        /* Prvky ďaleko mimo okna sa nepočítajú — držia si poslednú hodnotu,
           takže to, čo už prešlo hore, ostáva hotové. */
        if (r.bottom < -240 || r.top > vh + 240) return;
        /* Dráha sa meria od chvíle, keď vrch prvku vojde spodnou hranou do
           okna, po chvíľu, keď vystúpi k hornej pätine. Je to takmer celá
           výška okna — pri kolieskovej myši osem až deväť otočiek —, takže
           pohyb beží celý čas, čo je prvok v strede obrazovky.

           Predtým to bolo 0,58 výšky okna a dráha končila, keď mal prvok
           vrch ešte v spodnej tretine: animácia dobehla, kým boli karty pri
           spodnej hrane, a v strede obrazovky už len stáli. Zadávateľ ju
           preto nevidel ani raz — a meranie premenných to neodhalilo, lebo
           tie sa menili správne, len na nesprávnom mieste obrazovky. */
        const p = orez((vh * 0.95 - r.top) / (vh * 0.80));
        const pk = dno ? 1 : p;
        if (Math.abs(pk - b.posledne) < 0.004) return;
        b.posledne = pk;
        b.blok.style.setProperty('--k-p', pk.toFixed(4));
        b.ciele.forEach((c) => {
          c.el.style.setProperty('--k-p', orez((pk - c.od) / (c.do - c.od)).toFixed(4));
        });
      });
    };

    /* Prvé meranie ide pred zapnutím skrytého východiska, takže sa nič
       nemihne: prvky, ktoré sú už v okne, dostanú svoju hodnotu ešte predtým,
       než ich CSS začne skrývať. */
    try { zmer(); } catch (e) { dokonca(); return; }
    bloky.forEach((b) => b.blok.classList.add('je-scrub'));

    let caka = false;
    const naplanuj = () => {
      if (caka) return;
      caka = true;
      const beh = () => {
        caka = false;
        try { zmer(); }
        catch (e) { dokonca(); window.removeEventListener('scroll', naplanuj); }
      };
      if (window.requestAnimationFrame) window.requestAnimationFrame(beh);
      else window.setTimeout(beh, 32);
    };
    window.addEventListener('scroll', naplanuj, { passive: true });
    window.addEventListener('resize', naplanuj);
    /* Fotografie sa načítavajú lenivo; keď dorazia, rám má inú výšku. */
    root.querySelectorAll('.kh-rev__foto').forEach((ram) => {
      const img = ram.querySelector('img');
      if (img && !img.complete) img.addEventListener('load', naplanuj, { once: true });
    });
    /* Fotografia v karte sa kreslí, až keď je naozaj načítaná — nenačítaná by
       bola biela plocha nad textom recenzie. */
    root.querySelectorAll('.kh-rev__foto img').forEach((img) => {
      const hotovo = () => {
        const karta = img.closest('.kh-rev__card');
        if (karta && img.naturalWidth) karta.classList.add('is-foto');
      };
      if (img.complete) hotovo();
      else img.addEventListener('load', hotovo, { once: true });
    });
  }

  /* --- 3 · filter realizácií ---------------------------------------------- */

  function initFilters(root) {
    root.querySelectorAll('[data-k-filter-set]').forEach((set) => {
      const gridId = set.getAttribute('data-k-filter-target');
      const grid = gridId ? root.querySelector(`#${CSS.escape(gridId)}`) : null;
      if (!grid) return;

      const groups = [...set.querySelectorAll('[data-k-filter-group]')];
      const items = [...grid.querySelectorAll('[data-k-type], [data-k-brand]')];
      /* Položka smie patriť do viacerých skupín naraz — pergola je aj
         „Záhrada“, aj „Pergoly“ (data-k-type="zahrada pergoly"). */
      const znaky = (item, dimension) => (item.getAttribute(`data-k-${dimension}`) || '').split(/\s+/);
      const dim = (group) => group.getAttribute('data-k-filter-group');
      const state = {};

      groups.forEach((group) => {
        const dimension = dim(group);
        if (!dimension) return;
        state[dimension] = group.getAttribute('data-k-filter-default') || 'all';
      });

      /* Podvýber (galéria: Záhradné prístrešky → Bioklimatické / Pevné).
         Skupina s data-k-filter-parent ukáže len tlačidlá, ktorých
         data-k-filter-for obsahuje zvolenú hodnotu nadradenej skupiny;
         keď nadradená nemá žiadne podvoľby, celý riadok sa skryje. */
      const rodic = (group) => group.getAttribute('data-k-filter-parent');
      const pre = (button) => (button.getAttribute('data-k-filter-for') || '').split(/\s+/).filter(Boolean);
      const patri = (group, button) => {
        const nad = rodic(group);
        if (!nad) return true;
        const zoznam = pre(button);
        return !zoznam.length || zoznam.includes(state[nad] || 'all');
      };

      /* Každý druh má vlastnú adresu (?druh=bioklimaticke-pergoly,
         ?znacka=soltec), aby sa dal poslať odkaz rovno na jednu kategóriu.
         Adresa sa pri kliknutí prepíše bez nového záznamu v histórii.
         Nadradená skupina aj podvýber smú zdieľať jeden parameter: odkaz
         na podvoľbu nastaví aj jej nadradenú skupinu. */
      const parametre = new URLSearchParams(window.location.search);
      groups.forEach((group) => {
        const param = group.getAttribute('data-k-filter-param');
        const hodnota = param && parametre.get(param);
        if (!hodnota) return;
        const button = [...group.querySelectorAll('button[data-k-filter]')]
          .find((b) => (b.getAttribute('data-k-filter-url') || b.dataset.kFilter) === hodnota);
        if (!button) return;
        state[dim(group)] = button.dataset.kFilter;
        const nad = rodic(group);
        if (nad && pre(button).length) state[nad] = pre(button)[0];
      });
      const zapisAdresu = () => {
        if (!window.history || !window.history.replaceState) return;
        const url = new URL(window.location.href);
        const hodnoty = {};
        groups.forEach((group) => {
          const param = group.getAttribute('data-k-filter-param');
          if (!param) return;
          const value = state[dim(group)] || 'all';
          const button = group.querySelector(`button[data-k-filter="${CSS.escape(value)}"]`);
          const slug = button && button.getAttribute('data-k-filter-url');
          if (value !== 'all' && slug) hodnoty[param] = slug;
          else if (!(param in hodnoty)) hodnoty[param] = null;
        });
        Object.keys(hodnoty).forEach((param) => {
          if (hodnoty[param]) url.searchParams.set(param, hodnoty[param]);
          else url.searchParams.delete(param);
        });
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      };

      const vyhovuje = (item, stav) => groups.every((group) => {
        const value = stav[dim(group)] || 'all';
        return value === 'all' || znaky(item, dim(group)).includes(value);
      });

      /* Čo by ukázal klik: zvolená hodnota a pod ňou každá ďalšia skupina,
         ktorá by s ňou nemala žiadnu fotku (napr. Koverta pri zvolených
         bioklimatických pergolách), sa vráti na „Všetko“. Tlačidlo je tak
         sivé len vtedy, keď by naozaj nič neukázalo. */
      const pocet = (stav) => items.filter((item) => vyhovuje(item, stav)).length;
      const poKliku = (dimension, value) => {
        const stav = { ...state, [dimension]: value };
        const poradie = groups.map(dim);
        const za = poradie.slice(poradie.indexOf(dimension) + 1);
        za.forEach((d) => { if (rodic(groups[poradie.indexOf(d)]) === dimension) stav[d] = 'all'; });
        /* Uvoľňuje sa od najhlbšej voľby: Koverta pri bioklimatických
           pergolách zruší len podvýber a ostane v záhradných prístreškoch. */
        for (let i = za.length - 1; i >= 0 && !pocet(stav); i -= 1) stav[za[i]] = 'all';
        return stav;
      };

      const apply = () => {
        items.forEach((item) => { item.hidden = !vyhovuje(item, state); });

        groups.forEach((group) => {
          const dimension = dim(group);
          let viditelne = 0;
          group.querySelectorAll('button[data-k-filter]').forEach((button) => {
            const ukaz = patri(group, button);
            button.hidden = !ukaz;
            if (ukaz && button.dataset.kFilter !== 'all') viditelne += 1;
            button.setAttribute('aria-pressed', String(button.dataset.kFilter === state[dimension]));
            const kolko = pocet(poKliku(dimension, button.dataset.kFilter));
            button.disabled = !kolko;
            const miesto = button.querySelector('[data-k-filter-count]');
            if (miesto) miesto.textContent = String(kolko);
          });
          if (rodic(group)) {
            const blok = group.closest('[data-k-filter-block]') || group;
            blok.hidden = !viditelne;
          }
          /* Na telefóne je rad posúvaný do strany — zvolená voľba má byť
             v zábere (len vodorovný posun, stránka sa nehýbe). */
          const zvoleny = group.querySelector('button[aria-pressed="true"]');
          if (zvoleny && group.scrollWidth > group.clientWidth + 1) {
            const r = group.getBoundingClientRect();
            const z = zvoleny.getBoundingClientRect();
            if (z.left < r.left || z.right > r.right) group.scrollLeft += z.left - r.left - 20;
          }
        });
      };

      groups.forEach((group) => {
        const dimension = dim(group);
        group.querySelectorAll('button[data-k-filter]').forEach((button) => {
          button.addEventListener('click', () => {
            Object.assign(state, poKliku(dimension, button.dataset.kFilter));
            apply();
            zapisAdresu();
          });
        });
      });

      apply();
    });

    /* Spätná kompatibilita pre jednoduché filtre v starších sekciách. */
    root.querySelectorAll('[data-k-filters]').forEach((group) => {
      const grid = root.querySelector(`#${CSS.escape(group.getAttribute('data-k-filters'))}`);
      if (!grid) return;

      const buttons = [...group.querySelectorAll('button[data-k-filter]')];
      const items = [...grid.querySelectorAll('[data-k-tags]')];

      const apply = (value) => {
        items.forEach((item) => {
          const tags = (item.getAttribute('data-k-tags') || '').split(/\s+/);
          item.hidden = value !== 'all' && !tags.includes(value);
        });
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kFilter === value)));
      };

      buttons.forEach((b) => b.addEventListener('click', () => apply(b.dataset.kFilter)));
      apply(group.getAttribute('data-k-filters-default') || 'all');
    });
  }

  /* --- 3b · plynulý posun na kotvu v rámci stránky ------------------------ */

  function initAnchors(root) {
    root.querySelectorAll('[data-k-scroll]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const target = document.querySelector(el.getAttribute('data-k-scroll'));
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: smooth(), block: 'start' });
      });
    });
  }

  /* --- 3c · proces: linka a kroky sa aktivujú podľa scrollu --------------- */

  function initProcess(root) {
    root.querySelectorAll('[data-k-process]').forEach((scope) => {
      const panels = [...scope.querySelectorAll('[data-k-step]')];
      const rows = [...scope.querySelectorAll('[data-k-step-row]')];
      if (!panels.length) return;

      // Kroky sú záložky, nie päť panelov pod sebou. Sekcia bola inak vyše
      // 1700 px vysoká a používateľ musel odscrollovať celý postup, aj keď ho
      // zaujímal len jeden krok.
      let index = 0;
      const setActive = (idx) => {
        index = Math.max(0, Math.min(panels.length - 1, idx));
        // Panely sú naskladané v jednej bunke mriežky, takže fotka ostáva
        // presne na mieste a kroky sa len prelínajú. `hidden` sa nepoužíva —
        // vyradil by panel z mriežky a obsah by poskočil.
        panels.forEach((p, i) => {
          const on = i === index;
          p.classList.toggle('is-active', on);
          p.setAttribute('aria-hidden', on ? 'false' : 'true');
        });
        rows.forEach((r, i) => {
          const on = i === index;
          r.classList.toggle('is-active', on);
          r.setAttribute('aria-selected', on ? 'true' : 'false');
          r.tabIndex = on ? 0 : -1;
        });
      };

      rows.forEach((row, i) => {
        row.setAttribute('role', 'tab');
        row.addEventListener('click', (e) => {
          e.preventDefault();
          setActive(i);
        });
        row.addEventListener('keydown', (e) => {
          const map = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
          if (!map[e.key]) return;
          e.preventDefault();
          setActive(index + map[e.key]);
          rows[index].focus();
        });
      });

      /* Dráha, po ktorej sa scrolluje, kým obsah stojí prilepený. Bez nej
         pripadalo na jeden krok ~120 px a fotky sa menili tak rýchlo, že
         ich nebolo vidieť. */
      const bezScrollu = scope.getAttribute('data-k-process') === 'bez-scrollu';
      const obal = scope.parentElement;
      if (!bezScrollu && obal && !obal.querySelector('.kh-proc__draha')) {
        const draha = document.createElement('div');
        draha.className = 'kh-proc__draha';
        draha.setAttribute('aria-hidden', 'true');
        /* Dráha musí ležať hneď za prilepenou mriežkou, nie na konci obalu.
           Pri ročných obdobiach nasleduje po mriežke ešte pás vlastností —
           keď dráha visela až za ním, mriežka sa prilepila a ten pás sa jej
           podscrolloval rovno pod text. Takto sa najprv odscrolluje dráha
           a až potom prichádza zvyšok sekcie. */
        obal.insertBefore(draha, scope.nextSibling);
      }

      const stack = panels[0] && panels[0].parentElement;
      if (stack) stack.classList.add('is-stacked');

      const list = rows[0] && rows[0].parentElement;
      if (list) list.setAttribute('role', 'tablist');

      setActive(0);

      // Krok sa mení aj pri scrollovaní — sekcia sa prejde sama, aj keď
      // návštevník na nič neklikne. Klik má prednosť: po ňom sa scrollové
      // prepínanie na chvíľu utlmí, aby mu nepreberalo voľbu pod rukami.
      //
      // `data-k-process="bez-scrollu"` scrollové prepínanie vypne. Používa
      // ho pás ročných období: tam sa má obraz meniť len na kliknutie.
      if (bezScrollu) return;
      if (REDUCED.matches) return;
      let lockedUntil = 0;
      rows.forEach((row) => row.addEventListener('click', () => { lockedUntil = Date.now() + 4000; }));

      let ticking = false;
      const onScroll = () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(() => {
          ticking = false;
          if (Date.now() < lockedUntil) return;
          // Sekcia je nižšia než okno, takže postup nemeriame v jej výške,
          // ale tým, ako prechádza oknom. Inak by sa krok nestihol prepnúť.
          // Krok sa má prepnúť, kým je panel na obrazovke. Pôvodné meranie
          // rozložilo päť krokov cez celý prechod sekcie oknom, takže na
          // posledný krok sa dalo dostať až vtedy, keď bol takmer preč —
          // päťku nebolo vidieť bez toho, aby človek odscrolloval nadol.
          // Teraz sa postup meria od chvíle, keď sekcia vojde do okna, po
          // chvíľu, keď sa ho chystá opustiť.
          /* Postup je to, ako ďaleko sme prešli dráhou, kým obsah stojí
             prilepený. Na jeden krok tak pripadá pol obrazovky scrollu
             namiesto 120 px a fotku je vidieť. */
          const w = scope.parentElement.getBoundingClientRect();
          const vyskaObsahu = scope.getBoundingClientRect().height;
          const pripnuteHore = parseFloat(getComputedStyle(scope).top) || 0;
          const drahaCelkom = Math.max(1, w.height - vyskaObsahu);
          const t = (pripnuteHore - w.top) / drahaCelkom;
          if (t < 0) return;
          /* Nad hornou hranicou sa krok nevracia na začiatok, ale ostáva na
             poslednom. Bez toho zostal postup stáť tam, kde ho scroll opustil
             — a keď sa doň človek vrátil zhora, ukazoval prvý krok, hoci
             posledný bol práve ten, z ktorého fotografie odchádzali. */
          const tt = Math.min(t, 0.999);
          const idx = Math.min(panels.length - 1, Math.max(0, Math.floor(tt * panels.length)));
          /* Scroll už zlučuje requestAnimationFrame vyššie. Ďalšia časová
             brzda tu nesmie byť: pri rýchlom dojazde vedela zahodiť posledný
             index a Zima potom zostala nahradená Jesenou až do ďalšieho
             pohybu stránky. */
          if (idx !== index) setActive(idx);
        });
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll);
    });
  }

  /* --- 3b · Hero: nábeh nadpisu ---------------------------------------- */

  // Nadpis nabieha po celých riadkoch: každý riadok je okno s orezaním a text
  // v ňom vyjde zdola ako jeden kus. Predtým sa hýbalo každé slovo zvlášť a
  // ešte sa doostrovalo z rozostrenia — pri siedmich slovách to bolo sedem
  // drobných pohybov za sebou a nadpis sa „skladal". Jedno gesto na riadok
  // má váhu a nadpis je čitateľný od prvej chvíle.
  //
  // Text ostáva v DOM celý, delíme len na spany — vyhľadávače aj čítačky ho
  // vidia nezmenený. Základný stav je VIDITEĽNÉ; animácia s fill-mode:
  // backwards skrýva len počas oneskorenia.
  function initHeadline(root) {
    root.querySelectorAll('.kh-hero [data-k-headline]').forEach((title) => {
      /* Nadpis sekcie nemá hero box; maska slov mu patrí rovnako, len po ňom
         niet čo ďalej odkrývať. */
      const box = title.closest('[data-k-hero-box]');
      const after = box ? [].slice.call(box.querySelectorAll('.k-rise')).filter((el) => el !== title) : [];

      if (REDUCED.matches) {
        after.forEach((el) => el.classList.add('is-in'));
        title.classList.add('is-in');
        return;
      }
      /* Nadpis v hero je obsah prvej obrazovky a je vidieť hneď od prvého
         vykreslenia (kvôli rýchlosti stránky). Nábeh po písmenách ho preto
         najprv ukázal, potom schoval a nechal nabehnúť znova — majiteľ to
         videl ako záblesk na vrchu každej podstránky (20. 12. 2026). Nadpis
         ostáva pevný; ostatné prvky pod ním len dosadnú. */
      if (box) {
        title.classList.add('is-in');
        const krok = 120;
        after.forEach((el, i) => window.setTimeout(() => el.classList.add('is-in'), 200 + i * krok));
        return;
      }

      // Riadky rozdelí <br>; prvky (napr. jantárové slovo) ostávajú vcelku.
      const lines = [];
      let current = [];
      [].slice.call(title.childNodes).forEach((node) => {
        if (node.nodeName === 'BR') { lines.push(current); current = []; return; }
        current.push(node);
      });
      lines.push(current);

      const frag = document.createDocumentFragment();

      lines.forEach((nodes, li) => {
        const line = document.createElement('span');
        line.className = 'k-line';
        const inner = document.createElement('span');
        inner.className = 'k-line__in';

        /* Písmená sa počítajú v rámci riadku — každý riadok má vlastné
           oneskorenie a vlastný rozbeh, takže nadpis nabieha zľava doprava
           a druhý riadok nečaká, kým dobehne celý prvý. */
        let poradie = 0;
        const naPismena = (ciel, text) => {
          [].slice.call(text).forEach((znak) => {
            if (znak === ' ') { ciel.appendChild(document.createTextNode(' ')); return; }
            const l = document.createElement('span');
            l.className = 'k-pismeno';
            l.style.setProperty('--k-i', String(poradie++));
            l.textContent = znak;
            ciel.appendChild(l);
          });
        };

        nodes.forEach((node) => {
          if (node.nodeType === 3) {
            node.textContent.split(/(\s+)/).forEach((part) => {
              if (!part) return;
              if (/^\s+$/.test(part)) { inner.appendChild(document.createTextNode(" ")); return; }
              const w = document.createElement('span');
              w.className = 'k-word';
              naPismena(w, part);
              inner.appendChild(w);
            });
          } else {
            /* Prvok v nadpise (jantárom podčiarknuté slovo) si ponechá svoj
               obal aj triedy — rozdelia sa len písmená v ňom, aby sa
               podčiarknutie kreslilo pod celým slovom, nie pod každým
               písmenom zvlášť. */
            const w = document.createElement('span');
            w.className = 'k-word';
            const kopia = node.cloneNode(false);
            naPismena(kopia, node.textContent);
            w.appendChild(kopia);
            inner.appendChild(w);
          }
        });

        // Oneskorenie nesie riadok, nie slovo — druhý riadok vychádza, keď je
        // prvý v polovici dráhy, takže nadpis príde ako jeden pohyb.
        inner.style.setProperty('--k-line-delay', li * 140 + 'ms');
        line.appendChild(inner);
        frag.appendChild(line);
      });

      /* Rozdelený nadpis by čítačka obrazovky mohla prečítať po písmenách.
         Celý text preto ostáva ako prístupný názov a rozdelený obsah sa
         z prístupnostného stromu vynechá. Pre vyhľadávače je text v DOM-e
         naďalej celý. */
      const cely = title.textContent.replace(/\s+/g, ' ').trim();
      if (cely && !title.hasAttribute('aria-label')) title.setAttribute('aria-label', cely);
      title.innerHTML = '';
      frag.querySelectorAll('.k-line').forEach((l) => l.setAttribute('aria-hidden', 'true'));
      title.appendChild(frag);
      /* Hero beží hneď; nadpis v sekcii čaká, kým sa k nemu doscrolluje —
         inak by dobehol dávno predtým, než ho niekto uvidí. */
      if (box) { title.classList.add('is-headline', 'is-in'); return; }
      if (!('IntersectionObserver' in window)) { title.classList.add('is-headline'); return; }
      const io2 = new IntersectionObserver((e) => {
        e.forEach((x) => { if (!x.isIntersecting) return; title.classList.add('is-headline'); io2.unobserve(x.target); });
      }, { rootMargin: '0px 0px -12% 0px', threshold: 0.15 });
      io2.observe(title);
      /* Poistka rovnaká ako inde: obsah nesmie ostať schovaný nikdy. */
      window.setTimeout(() => title.classList.add('is-headline'), 2500);

      const total = lines.length * 140 + 720;
      after.forEach((el, i) => {
        window.setTimeout(() => el.classList.add('is-in'), total + i * 120);
      });
    });
  }

  /* --- 3d · Fotky v karte kategórie ------------------------------------- */

  // Fotky sa prepínajú šípkami priamo na okrajoch fotografie — je to zrejmé
  // na prvý pohľad a funguje aj na dotyku. Zoznam zdrojov drží skrytý pás
  // [data-k-shots]; slúži už len ako dáta, nie ako ovládanie.
  //
  // Karta je odkaz, takže klik na šípku musíme zastaviť, inak by prehliadač
  // odišiel na kolekciu namiesto výmeny fotky.
  function initShots(root) {
    root.querySelectorAll('.kh-cat__card').forEach((card) => {
      const strip = card.querySelector('[data-k-shots]');
      const media = card.querySelector('.kh-cat__media');
      const img = media && media.querySelector('img');
      if (!strip || !img) return;

      const srcs = [].slice.call(strip.querySelectorAll('[data-k-shot]'))
        .map((b) => b.getAttribute('data-k-shot'))
        .filter(Boolean);
      if (srcs.length < 2) return;

      const prev = media.querySelector('[data-k-shot-prev]');
      const next = media.querySelector('[data-k-shot-next]');
      const count = media.querySelector('[data-k-shot-count]');
      let i = 0;

      const show = (idx) => {
        i = (idx + srcs.length) % srcs.length;
        const src = srcs[i];
        media.classList.add('is-swapping');
        const pre = new Image();
        pre.onload = () => {
          img.src = src;
          img.removeAttribute('srcset');
          media.classList.remove('is-swapping');
        };
        pre.onerror = () => media.classList.remove('is-swapping');
        pre.src = src;
        if (count) count.textContent = i + 1 + ' / ' + srcs.length;
      };

      const step = (e, dir) => {
        e.preventDefault();
        e.stopPropagation();
        show(i + dir);
      };

      if (prev) prev.addEventListener('click', (e) => step(e, -1));
      if (next) next.addEventListener('click', (e) => step(e, 1));
      if (count) count.textContent = '1 / ' + srcs.length;

      /* Karta má vždy jednu stabilnú fotografiu. Predchádzajúce automatické
         striedanie pri hoveri menilo obsah pod kurzorom a pôsobilo ako pohyb
         obrázka; po odstránení šípok preto nie je dôvod spúšťať slideshow. */
      if (prev) prev.remove();
      if (next) next.remove();
    });
  }

  /* --- 3e · Materiál: prepínač značky ------------------------------------ */

  // Koverta a Soltec nie sú z tých istých komponentov, takže sekcia má dve
  // sady kariet a prepínač medzi nimi. Bez JS ostanú viditeľné obe — sekcia
  // teda funguje aj vtedy, keď skript nenabehne.
  function initMatTabs(root) {
    root.querySelectorAll('[data-k-mat-grid]').forEach((grid) => {
      const tabs = [].slice.call(
        (grid.parentElement || document).querySelectorAll('[data-k-mat-tab]')
      );
      const cards = [].slice.call(grid.querySelectorAll('[data-k-mat-brand]'));
      if (!tabs.length || !cards.length) return;

      const show = (brand) => {
        tabs.forEach((t) => {
          const on = t.getAttribute('data-k-mat-tab') === brand;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        cards.forEach((c) => {
          c.hidden = c.getAttribute('data-k-mat-brand') !== brand;
        });
      };

      tabs.forEach((t) =>
        t.addEventListener('click', () => show(t.getAttribute('data-k-mat-tab')))
      );
      show('koverta');
    });
  }

  /* --- 3f · Prílohy v dopyte --------------------------------------------- */

  // Natívne pole na súbory ukáže po výbere len „3 files" v jazyku prehliadača.
  // Toto pod ním vypíše, čo je naozaj vybraté — človek tak vidí, že sa fotky
  // pripli, ešte pred odoslaním. Keď skript nenabehne, pole funguje ako predtým.
  function initSubory(root) {
    root.querySelectorAll('[data-k-subory]').forEach((input) => {
      const pole = input.closest('.kh-field');
      const hint = pole && pole.querySelector('.kh-field__hint');
      if (!hint) return;
      const povodny = hint.textContent;

      // Natívne pole píše „Choose Files / No file chosen" v jazyku prehliadača,
      // teda po anglicky aj na slovenskom webe. Postavíme nad ním vlastnú
      // plochu so slovenským popisom; pole samo ostáva v labeli, takže klik
      // kdekoľvek na plochu otvorí výber súborov. Keď skript nenabehne,
      // zobrazí sa pôvodné natívne pole a formulár funguje ako predtým.
      let stav = null;
      if (pole && !pole.querySelector('.kh-field__vyber')) {
        const box = document.createElement('span');
        box.className = 'kh-field__vyber';
        const btn = document.createElement('span');
        btn.className = 'kh-field__tlacidlo';
        btn.textContent = 'Vybrať fotky';
        stav = document.createElement('span');
        stav.className = 'kh-field__stav';
        stav.textContent = 'Zatiaľ nič nevybraté';
        box.appendChild(btn);
        box.appendChild(stav);
        input.parentNode.insertBefore(box, input);
        pole.classList.add('ma-vyber');
      }

      input.addEventListener('change', () => {
        const limit = kvObmedzPrilohy(input);
        const n = input.files ? input.files.length : 0;
        if (!n) {
          hint.textContent = povodny;
          if (stav) stav.textContent = 'Zatiaľ nič nevybraté';
          pole.classList.remove('je-vybrate');
          return;
        }
        const mena = [].slice.call(input.files).map((f) => f.name);
        hint.textContent = n === 1
          ? 'Pripojené: ' + mena[0]
          : 'Pripojené ' + n + ' súbory: ' + mena.join(', ');
        if (stav) {
          stav.textContent = n === 1
            ? mena[0]
            : n + (n < 5 ? ' súbory' : ' súborov');
        }
        if (limit) hint.textContent = limit + ' ' + hint.textContent;
        pole.classList.add('je-vybrate');
      });
    });
  }

  /* --- 3c · Vyhľadávanie ------------------------------------------------ */

  // Ikona lupy predtým len odkazovala na /search. Teraz otvára panel, ktorý
  // hľadá naživo v obsahu stránky: v položkách menu, v dlaždiciach ponuky,
  // v realizáciách aj v otázkach. Index sa stavia z DOM, takže sa nemôže
  // rozísť s tým, čo je na stránke; navyše nesie ručné synonymá, aby si
  // návštevník našiel napríklad „lamely" bez znalosti názvu produktu.
  const SYNONYMS = {
    'pristresky pre auta': 'carport auto garaz parkovanie pristresok pre auto dve auta',
    'carport soltec': 'carport hlinik premium auto',
    'zahradne pristresky': 'terasa vstup posedenie zahrada pristresok',
    tienenie: 'lamely zaluzie clona slnko roleta zip screen tien',
    'bioklimaticke pergoly': 'otocne lamely pergola bio zip rolety osvetlenie led',
    'pevne prestresenia': 'iso panel sklo sklenena strecha multiport prestresenie',
    'vonkajsie kuchyne': 'outdoor kuchyna grill gril nerez varenie'
  };

  /* Čo človek napíše verzus ako sa to na webe volá. Kľúč je to, čo príde do
     poľa; hodnoty sú slová, ktoré sa majú hľadať popri ňom. Bez tohto nenájde
     „garáž" prístrešok, „žalúzie" tienenie ani „cenník" stránku s cenami — a
     to sú tri najčastejšie veci, ktoré ľudia do poľa naozaj píšu. */
  const SLOVNIK = {
    carport: ['pristresok', 'auto'],
    garaz: ['pristresok', 'auto', 'carport'],
    parkovanie: ['pristresok', 'auto', 'carport'],
    vozidlo: ['auto'],
    pristresok: ['carport', 'prestresenie'],
    pristresky: ['carport', 'prestresenie'],
    prestresenie: ['pristresok', 'strecha'],
    zastresenie: ['pristresok', 'prestresenie', 'strecha'],
    altanok: ['pergola', 'zahradny'],
    altan: ['pergola'],
    pergola: ['bioklimaticka', 'lamely'],
    zaluzie: ['lamely', 'tienenie'],
    zaluzia: ['lamely', 'tienenie'],
    markiza: ['tienenie', 'roleta'],
    roleta: ['zip', 'tienenie'],
    rolety: ['zip', 'tienenie'],
    screen: ['zip', 'roleta', 'tienenie'],
    clona: ['tienenie', 'lamely'],
    brisolej: ['tienenie', 'lamely'],
    terasa: ['zahradne', 'pergola'],
    balkon: ['prestresenie', 'pristresok'],
    vchod: ['prestresenie', 'pristresok'],
    kuchyna: ['kuchyne', 'gril'],
    gril: ['kuchyne'],
    grill: ['kuchyne'],
    cennik: ['cena', 'ponuka'],
    cena: ['ponuka', 'cennik'],
    stoji: ['cena'],
    zameranie: ['obhliadka', 'ponuka'],
    montaz: ['realizacia', 'dodanie'],
    povolenie: ['ohlasenie', 'urad'],
    ohlasenie: ['povolenie', 'urad'],
    patky: ['zaklad', 'kotvenie'],
    patka: ['zaklad', 'kotvenie'],
    zaklady: ['patky', 'kotvenie'],
    kotvenie: ['patky', 'zaklad'],
    hlinik: ['soltec', 'alu'],
    alu: ['hlinik'],
    ocel: ['koverta', 'konstrukcia'],
    farba: ['ral', 'lak', 'odtien'],
    farby: ['ral', 'lak', 'odtien'],
    ral: ['farba', 'lak'],
    fotovoltika: ['solar', 'panely'],
    solar: ['fotovoltika'],
    led: ['osvetlenie', 'svetlo'],
    svetlo: ['led', 'osvetlenie'],
    box: ['sklad', 'uzamykatelny'],
    sklad: ['box'],
    sneh: ['zatazenie', 'nosnost'],
    vietor: ['odolnost', 'snimac'],
    zaruka: ['norma', 'reklamacia'],
    kontakt: ['telefon', 'email'],
    mapa: ['realizacie', 'obce'],
    referencie: ['realizacie'],
    galeria: ['realizacie', 'fotografie'],
    /* Značka sa píše aj foneticky a aj s veľkými písmenami — veľké písmená
       zrovná normalizácia, „soltek" nie. */
    soltek: ['soltec'],
    soltech: ['soltec'],
    /* Fotovoltika verzus fotovoltaika: obidva tvary sú v obehu, na webe je
       jeden. FVE je skratka z faktúr a z rečí okolo dotácií. */
    fotovoltaika: ['fotovoltika', 'solar', 'panely'],
    fotovoltaicky: ['fotovoltika', 'solar', 'panely'],
    fve: ['fotovoltika', 'solar', 'panely'],
    panel: ['fotovoltika', 'solar'],
    panely: ['fotovoltika', 'solar'],
    /* Rozmer sa pýta aj slovom. */
    rozmer: ['rozmery', 'sirka', 'dlzka'],
    velkost: ['rozmery'],
    m2: ['rozmery', 'plocha'],
    /* Bežné vstupy do poľa, ktoré na webe nemajú svoje slovo. */
    dvojgaraz: ['dve', 'auta', 'carport'],
    jednogaraz: ['jedno', 'auto', 'carport'],
    obytny: ['pergola', 'terasa'],
    prislusenstvo: ['vybava', 'doplnky'],
    doplnky: ['vybava', 'prislusenstvo'],
    vybava: ['doplnky', 'prislusenstvo']
  };

  /* Vyhľadávacie pole a pripravený index musia zrovnávať text rovnako, inak
     sa nestretnú. Platí jedno pravidlo pre obidve strany: dole, bez dĺžňov,
     násobenie ako „x" s medzerami okolo čísel, horný index ako číslica
     (m² = m2) a všetko ostatné, čo nie je písmeno ani číslica — spojovník,
     lomka, bodka, úvodzovka — sa mení na medzeru.

     Vďaka tomu nájde „6x6" aj „6 × 6", „m2" aj „m²", „bio-klimaticka" aj
     „bioklimaticka" a „6,5" aj „6.5". */
  const norm = (s) =>
    (s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[×✕✖]/g, 'x')
      .replace(/²/g, '2')
      .replace(/³/g, '3')
      .replace(/(\d)\s*x\s*(\d)/g, '$1 x $2')
      .replace(/(\d)\s*x\s*(\d)/g, '$1 x $2')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  function buildIndex(root) {
    const seen = new Set();
    const items = [];
    const add = (title, note, href, img, extra) => {
      if (!title || !href) return;
      const key = norm(title) + '|' + href;
      if (seen.has(key)) return;
      seen.add(key);
      items.push({
        title: String(title).trim(),
        note: String(note || '').trim(),
        href: href,
        img: img || '',
        hay: norm([title, note, extra, SYNONYMS[norm(title)]].filter(Boolean).join(' '))
      });
    };
    const txt = (el, sel) => {
      const n = el.querySelector(sel);
      return n ? n.textContent : '';
    };

    root.querySelectorAll('.kv-mega__col a').forEach((a) => {
      const img = a.querySelector('img');
      add(txt(a, 'strong'), txt(a, '.kv-mega__text span'), a.getAttribute('href'), img && img.getAttribute('src'));
    });

    root.querySelectorAll('.kh-cat__card').forEach((a) => {
      const img = a.querySelector('img');
      add(txt(a, '.k-h3'), txt(a, '.kh-cat__specs'), a.getAttribute('href'), img && img.getAttribute('src'), txt(a, '.k-copy'));
    });

    root.querySelectorAll('.kh-work__item').forEach((el) => {
      const link = el.querySelector('a') || el.closest('a');
      const img = el.querySelector('img');
      add(txt(el, '.kh-work__cap strong'), 'Realizácia', (link && link.getAttribute('href')) || '#realizacie', img && img.getAttribute('src'));
    });

    root.querySelectorAll('.kh-faq__item').forEach((d) => {
      const q = d.querySelector('summary');
      if (!q) return;
      add(q.textContent.replace(/\s+/g, ' '), 'Častá otázka', '#otazky', '', txt(d, '.kh-faq__answer'));
    });

    [
      ['3D konfigurátor', 'Vyskladajte si riešenie', '#konfigurator'],
      ['Realizácie', 'Hotové prístrešky u zákazníkov', '#realizacie'],
      ['Ako to prebieha', 'Od prvého kontaktu po montáž', '#proces'],
      ['Referencie', 'Hodnotenie 5,0 na Google', '#recenzie'],
      ['Materiál a výbava', 'Z čoho je prístrešok postavený', '#material'],
      ['Kontakt', 'Nezáväzná cenová ponuka', '#ponuka']
    ].forEach((r) => add(r[0], r[1], r[2], ''));

    return items;
  }

  function initSearch(root) {
    const scope = root.querySelector ? root : document;
    const trigger = scope.querySelector('[data-k-search-open]');
    const panel = scope.querySelector('[data-k-search]');
    if (!trigger || !panel) return;

    const input = panel.querySelector('input');
    const list = panel.querySelector('[data-k-search-results]');
    const empty = panel.querySelector('[data-k-search-empty]');
    const shopLink = panel.querySelector('[data-k-search-shop]');
    let index = null;
    let active = -1;

    /* Odčítač obrazovky nemal z čoho poznať, že písanie do poľa mení zoznam
       pod ním: pole bolo obyčajný input a výsledky obyčajné odkazy. Pole je
       preto combobox, ktorý ovláda zoznam volieb, a počet nájdeného sa
       ohlási zvlášť — inak by čítalo desať odkazov bez toho, aby povedalo,
       koľko ich je. */
    if (!list.id) list.id = 'kv-search-vysledky';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Výsledky hľadania');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    const hlas = document.createElement('p');
    hlas.className = 'k-visually-hidden';
    hlas.setAttribute('role', 'status');
    hlas.setAttribute('aria-live', 'polite');
    list.parentNode.insertBefore(hlas, list);

    const close = () => {
      panel.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      input.setAttribute('aria-expanded', 'false');
    };

    /* Index celého webu. Doteraz sa hľadalo len v tom, čo práve bolo na
       stránke — slovo z inej podstránky sa preto nedalo nájsť vôbec. Teraz sa
       pri prvom otvorení stiahne pripravený zoznam (názvy sekcií, otázky,
       produkty, riadky tabuliek, výbava) zo všetkých pätnástich stránok.
       Kým sa stiahne — a keby sa nestiahol vôbec — platí pôvodný index
       z otvorenej stránky, takže vyhľadávanie funguje vždy. */
    const cestaIndexu = () => {
      const css = document.querySelector('link[rel="stylesheet"][href*="koverta-2026"][href*=".css"]');
      const href = css ? css.getAttribute('href') : '';
      const zaklad = href ? href.replace(/koverta-2026(?:-[a-z-]+)?\.css.*$/, '') : './assets/';
      /* Index sa berie s tou istou značkou verzie ako štýl. Bez nej ostával
         v prehliadači starý zoznam aj po tom, čo na webe pribudla stránka —
         hľadalo sa v tom, čo tam bolo minule. */
      const verzia = (href.match(/\?v=[^&#]*/) || [''])[0];
      return zaklad + 'hladanie.json' + verzia;
    };

    /* Odkazy v indexe sú od koreňa webu, lebo ten istý index slúži všetkým
       podstránkam. Na podstránke sa preto pred ne dá „../“. */
    const koren = () => {
      const css = document.querySelector('link[rel="stylesheet"][href*="koverta-2026"][href*=".css"]');
      const zaklad = css ? css.getAttribute('href').replace(/assets\/koverta-2026(?:-[a-z-]+)?\.css.*$/, '') : './';
      return zaklad || './';
    };

    let cely = null;
    let stahujem = false;
    const dotiahni = () => {
      if (cely || stahujem || !window.fetch) return;
      stahujem = true;
      window.fetch(cestaIndexu(), { credentials: 'omit', cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d || !d.polozky || !d.polozky.length) return;
          cely = d.polozky.map(function (it) {
            return {
              title: it.t,
              note: it.p,
              /* V obchode nesie index hotové adresy (/pages/…, /products/…). */
              href: /^(https?:|mailto:|tel:|\/)/.test(it.u) ? it.u : koren() + it.u,
              img: it.o,
              kind: it.k,
              hlavne: it.z ? ' ' + it.z + ' ' : '',
              hay: it.h + ' ' + norm(it.t + ' ' + it.p)
            };
          });
          if (!panel.hidden) render(input.value);
        })
        .catch(function () {});
    };

    const zdroj = function () { return cely || index || []; };

    /* Vzdialenosť na jednu-dve opravy — preklep typu „pergla" alebo
       „pristesok". Počíta sa len po prekročenie limitu, takže je to lacné aj
       pri stovkách položiek. */
    const blizko = function (a, b, limit) {
      const rozdiel = a.length - b.length;
      if (rozdiel > limit || rozdiel < -limit) return false;
      let i = 0, j = 0, chyby = 0;
      while (i < a.length && j < b.length) {
        if (a.charCodeAt(i) === b.charCodeAt(j)) { i++; j++; continue; }
        if (++chyby > limit) return false;
        if (a.length > b.length) i++;
        else if (a.length < b.length) j++;
        else { i++; j++; }
      }
      return chyby + (a.length - i) + (b.length - j) <= limit;
    };

    /* Slovenčina ohýba: „ohlásenie" verzus „ohlásením", „pätka" verzus
       „pätky". Kmeň je prvých päť až sedem znakov — dosť na to, aby sa tvary
       stretli, a dosť dlhý na to, aby nespájal nesúvisiace slová. */
    const kmen = function (w) {
      return w.length > 5 ? w.slice(0, w.length - Math.min(3, w.length - 5)) : w;
    };

    /* Ako blízko je jedno slovo k jednej položke. Nula znamená „vôbec".
       Poradie váh je poradie istoty: názov pred popisom, začiatok pred
       stredom, presné slovo pred kmeňom a kmeň pred preklepom. */
    const slovoSkore = function (it, w) {
      const t = it.nt || (it.nt = norm(it.title));
      const np = it.np || (it.np = norm(it.note));
      if (t === w) return 14;
      if (t.indexOf(w + ' ') === 0) return 11;
      if ((' ' + t).indexOf(' ' + w) > -1) return 9;
      if (t.indexOf(w) === 0) return 8;
      if (t.indexOf(w) > -1) return 6;
      if ((' ' + np).indexOf(' ' + w) > -1) return 4;
      if (np.indexOf(w) > -1) return 3;
      if ((' ' + it.hay).indexOf(' ' + w) > -1) return 2.5;
      if (it.hay.indexOf(w) > -1) return 1.6;
      const k = kmen(w);
      if (k.length >= 5 && (t.indexOf(k) > -1 || it.hay.indexOf(k) > -1)) return 1.2;
      /* Preklep skúšame až celkom na koniec a len proti slovám v názve —
         inde by to bolo drahé aj nepresné. */
      if (w.length >= 5) {
        const limit = w.length >= 8 ? 2 : 1;
        const casti = t.split(' ');
        for (let i = 0; i < casti.length; i++) {
          if (casti[i].length >= 4 && blizko(casti[i], w, limit)) return 1.8;
        }
      }
      return 0;
    };

    /* Hľadá sa po slovách: nájsť treba všetky, nie len celý reťazec. Vďaka
       tomu prejde aj „pergola zip" alebo „carport 6 m". Každé slovo si so
       sebou nesie svoje synonymá — stačí, aby sadlo ktorékoľvek z nich, len
       sa počíta slabšie než to, čo človek naozaj napísal. */
    const skore = function (it, skupiny, dopyt) {
      let sk = 0;
      let sedi = 0;
      let dlhe = true;
      let silne = false;
      for (let i = 0; i < skupiny.length; i++) {
        const varianty = skupiny[i];
        let najlepsie = 0;
        for (let j = 0; j < varianty.length; j++) {
          const v = slovoSkore(it, varianty[j]) * (j === 0 ? 1 : 0.62);
          if (v > najlepsie) najlepsie = v;
        }
        if (najlepsie) { sedi++; sk += najlepsie; if (najlepsie >= 6) silne = true; }
        else if (varianty.hlavne) dlhe = false;
      }
      /* Keď človek napíše vetu — „box na náradie" —, nemusí byť na webe každé
         slovo. Stačí, aby sadla väčšina a medzi nimi to najdlhšie; za každé
         nenájdené sa strhne. Pri jedinom slove sa neodpúšťa nič. */
      const chyba = skupiny.length - sedi;
      if (!sedi) return 0;
      /* Pri jedinom slove sa neodpúšťa nič. Pri vete stačí, aby sadla
         polovica slov alebo aspoň jedno priamo v názve — „box na náradie"
         nájde box aj vtedy, keď slovo náradie na webe nie je. */
      if (skupiny.length === 1) { if (chyba) return 0; }
      else if (!dlhe && !silne && sedi * 2 < skupiny.length) return 0;
      sk -= chyba * 3;
      if (sk <= 0) return 0;
      /* Slová, na ktoré je táto stránka odpoveďou („pergola“, „cena“). */
      if (it.hlavne) for (let i = 0; i < skupiny.length; i++) if (it.hlavne.indexOf(' ' + skupiny[i][0] + ' ') > -1) sk += i ? 6 : 24;
      if (it.nt === dopyt) sk += 20;
      else if (it.nt.indexOf(dopyt) === 0) sk += 8;
      else if (it.nt.indexOf(dopyt) > -1) sk += 4;
      /* Stránka a produkt sú cieľ, sekcia a parameter len cesta k nemu. */
      if (it.kind === 'Stránka') sk += 5;
      else if (it.kind === 'Produkt' || it.kind === 'Katalóg') sk += 3;
      else if (it.kind === 'Obec') sk += 2;
      else if (it.kind === 'Otázka') sk += 1;
      /* Pri rovnakej zhode vyhráva kratší názov — býva konkrétnejší. */
      sk += Math.max(0, 3 - it.nt.length / 22);
      return sk;
    };

    /* Rozmer v texte („9 x 6“, „9x6 m“, „5,2 × 6“, „5000x6000“) v mm.
       Slová „9“ a „6“ samy osebe sadli aj na iné rozmery a ceny, preto
       pri hľadaní rozmeru rozhoduje celý rozmer. */
    const naMm = function (v) { v = parseFloat(v); return v < 30 ? Math.round(v * 1000) : (v < 1000 ? Math.round(v * 10) : Math.round(v)); };
    const rozmerZ = function (text) {
      const m = String(text || '').toLowerCase().replace(/[×✕✖]/g, 'x').replace(/(\d),(\d)/g, '$1.$2')
        .match(/(\d+(?:\.\d+)?)\s*(?:m|cm|mm)?\s*x\s*(\d+(?:\.\d+)?)/);
      return m ? [naMm(m[1]), naMm(m[2])] : null;
    };

    const render = (q) => {
      const nq = norm(q);
      const hladanyRozmer = rozmerZ(q);
      /* Čísla nechávame aj jednoznakové („9 × 6 m“), písmená až od dvoch. */
      /* Predložky a spojky nič nehľadajú, len rozostrujú — „pergola na
         terasu" má hľadať pergolu a terasu. */
      const VYPLN = ' a aj do i k na nad o od pod po pre pri s so u v vo z za je su sa ktory ktora ';
      const slova = nq.split(' ').filter(function (w) {
        if (VYPLN.indexOf(' ' + w + ' ') > -1) return false;
        return w.length > 1 || /[0-9]/.test(w);
      });
      list.innerHTML = '';
      active = -1;

      if (!slova.length) {
        empty.hidden = false;
        empty.textContent = 'Napíšte, čo hľadáte, napríklad „pergola“, „ZIP roleta“ alebo „prístrešok pre dve autá“.';
        hlas.textContent = '';
        return;
      }

      /* Každé napísané slovo dostane svoju skupinu: prvé je to, čo človek
         naozaj napísal, za ním jeho synonymá. */
      let najdlhsie = '';
      slova.forEach(function (w) { if (w.length > najdlhsie.length) najdlhsie = w; });
      const skupiny = slova.map(function (w) {
        const rad = [w];
        const syn = SLOVNIK[w] || SLOVNIK[kmen(w)];
        if (syn) for (let i = 0; i < syn.length; i++) rad.push(syn[i]);
        rad.hlavne = w === najdlhsie;
        return rad;
      });

      /* „9x6“ bez ďalšieho slova hľadá rozmer. Obchodné podmienky ani kontakt
         doň nepatria len preto, že je v nich číslica; konfigurátor áno, tam
         sa dá vyskladať aj rozmer mimo ponuky. */
      const ibaRozmer = !!hladanyRozmer && !slova.some(function (w) { return w.length > 2 && /[a-z]/.test(w); });
      const vsetky = zdroj()
        .map(function (it) {
          let sc = skore(it, skupiny, nq);
          if (hladanyRozmer) {
            if (it.rz === undefined) it.rz = rozmerZ(it.title);
            if (it.rz) {
              const a = hladanyRozmer, b = it.rz;
              if (a[0] === b[0] && a[1] === b[1]) sc = Math.max(sc, 1) + 40;
              else if (a[0] === b[1] && a[1] === b[0]) sc = Math.max(sc, 1) + 30;
              else sc *= 0.25;
            } else if (ibaRozmer) sc = it.kind === 'Stránka' && /konfigurator\/?$/.test(it.href) ? 12 : 0;
          }
          return { it: it, score: sc };
        })
        .filter(function (r) { return r.score > 0; })
        .sort(function (a, b) { return b.score - a.score; });

      /* Desať výsledkov z jednej podstránky je zoznam kotiev, nie odpoveď.
         Na „pergola" boli osem z desiatich riadky z bioklimatických pergol
         a stránka o záhradných prístreškoch sa nezmestila.

         Z každej podstránky preto najprv prejdú najviac dva najsilnejšie
         výsledky. Až keď ich je dokopy menej ako desať, dopĺňajú sa ostatné
         v pôvodnom poradí — takže sa nikdy nestratí nič, čo by inak bolo
         vidieť. */
      const strana = function (r) { return String(r.it.href || '').split('#')[0]; };
      const kolko = {};
      const prve = [];
      const zvysok = [];
      const nazvy = {};
      vsetky.forEach(function (r) {
        /* Tá istá otázka je na viacerých stránkach; stačí raz. */
        const nazov = norm(r.it.title);
        if (nazvy[nazov]) return;
        nazvy[nazov] = 1;
        const s = strana(r);
        kolko[s] = (kolko[s] || 0) + 1;
        (kolko[s] <= 2 ? prve : zvysok).push(r);
      });
      const hits = prve.concat(zvysok).slice(0, 10);

      empty.hidden = hits.length > 0;
      if (!hits.length) empty.textContent = 'Nič sme nenašli. Skúste iné slovo alebo nám napíšte, poradíme.';

      /* Kým bol web na Shopify, viedol tento riadok do e-shopového hľadania.
         E-shop končí, takže by odkaz po spustení viedol na neexistujúcu
         adresu. Teraz sa ukáže len vtedy, keď hľadanie nič nenašlo, a vedie
         tam, kde človek naozaj dostane odpoveď — na kontakt s hľadaným
         výrazom v predvyplnenej správe. */
      if (shopLink) {
        shopLink.hidden = !(nq && !hits.length);
        if (!shopLink.hidden) {
          const zaklad = shopLink.getAttribute('data-k-zaklad')
            || (shopLink.setAttribute('data-k-zaklad', shopLink.getAttribute('href')), shopLink.getAttribute('href'));
          shopLink.href = zaklad + '?hladane=' + encodeURIComponent(q);
          const label = shopLink.querySelector('span');
          if (label) label.textContent = 'Napíšte nám, čo hľadáte';
        }
      }
      hlas.textContent = hits.length
        ? (hits.length === 1 ? '1 výsledok' : (hits.length < 5 ? hits.length + ' výsledky' : hits.length + ' výsledkov'))
        : 'Žiadny výsledok';

      hits.forEach(function (r) {
        const a = document.createElement('a');
        a.className = 'kv-search__hit';
        a.setAttribute('role', 'option');
        a.setAttribute('aria-selected', 'false');
        a.href = r.it.href;
        const thumb = document.createElement('span');
        thumb.className = 'kv-search__thumb' + (r.it.img ? '' : ' kv-search__thumb--blank');
        if (r.it.img) {
          const im = document.createElement('img');
          im.src = r.it.img;
          im.alt = '';
          im.loading = 'lazy';
          thumb.appendChild(im);
        }
        const text = document.createElement('span');
        text.className = 'kv-search__text';
        const st = document.createElement('strong');
        st.textContent = r.it.title;
        const sn = document.createElement('span');
        sn.textContent = r.it.note;
        text.appendChild(st);
        text.appendChild(sn);
        a.appendChild(thumb);
        a.appendChild(text);
        if (r.it.kind) {
          const kd = document.createElement('span');
          kd.className = 'kv-search__druh';
          kd.textContent = r.it.kind;
          a.appendChild(kd);
        }
        a.addEventListener('click', close);
        list.appendChild(a);
      });
    };

    const open = (predvolba) => {
      if (!index) index = buildIndex(document);
      dotiahni();
      panel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      input.setAttribute('aria-expanded', 'true');
      input.value = predvolba || '';
      render(input.value);
      input.focus();
    };

    const move = (dir) => {
      const hits = [].slice.call(list.querySelectorAll('.kv-search__hit'));
      if (!hits.length) return;
      active = active < 0 ? (dir < 0 ? hits.length - 1 : 0) : (active + dir + hits.length) % hits.length;
      hits.forEach((h, i) => {
        h.classList.toggle('is-active', i === active);
        h.setAttribute('aria-selected', i === active ? 'true' : 'false');
      });
      hits[active].focus();
    };

    /* Pod otvoreným hľadaním stránka stojí: posúvajú sa len výsledky. */
    let dotykY = 0;
    const drz = (e, dy) => {
      const kam = list.scrollHeight - list.clientHeight;
      const moze = list.contains(e.target) && (dy > 0 ? list.scrollTop < kam - 1 : list.scrollTop > 0);
      if (!moze && e.cancelable) e.preventDefault();
    };
    panel.addEventListener('wheel', (e) => { if (!e.ctrlKey) drz(e, e.deltaY); }, { passive: false });
    panel.addEventListener('touchstart', (e) => { dotykY = e.touches[0].clientY; }, { passive: true });
    panel.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) return;
      const y = e.touches[0].clientY;
      drz(e, dotykY - y);
      dotykY = y;
    }, { passive: false });

    trigger.addEventListener('click', () => (panel.hidden ? open() : close()));
    input.addEventListener('input', () => render(input.value));
    panel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { close(); trigger.focus(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      if (e.key === 'Enter' && document.activeElement === input) {
        const first = list.querySelector('.kv-search__hit');
        if (first) { e.preventDefault(); window.location.href = first.getAttribute('href'); }
      }
    });
    panel.querySelectorAll('[data-k-search-close]').forEach((b) => b.addEventListener('click', () => { close(); trigger.focus(); }));
    document.addEventListener('click', (e) => {
      if (panel.hidden) return;
      if (!panel.contains(e.target) && !trigger.contains(e.target)) close();
    });

    /* Index má 161 kB. Sťahoval sa na každej stránke po načítaní, aj keď
       návštevník vyhľadávanie nikdy neotvoril — PageSpeed to rátal do váhy
       každej stránky. Teraz sa stiahne až pri úmysle: prejdenie myšou nad
       lupou, dotyk alebo fokus. To je stále skôr než samotné kliknutie,
       takže prvé napísané slovo už hľadá v celom webe. */
    ['pointerenter', 'touchstart', 'focus'].forEach((udalost) =>
      trigger.addEventListener(udalost, dotiahni, { once: true, passive: true }));
    input.addEventListener('focus', dotiahni, { once: true });

    /* Odkaz s `?q=` otvorí vyhľadávanie rovno s hľadaným výrazom. Vďaka tomu
       je `SearchAction` v štruktúrovaných dátach pravdivá — Google aj ktokoľvek
       iný sa vie odkázať priamo na výsledok hľadania. */
    try {
      const hladane = new URLSearchParams(window.location.search).get('q');
      if (hladane) open(hladane);
    } catch (e) {}
  }

  /* --- 3f · Rozbaľovací selektor vo formulári ---------------------------- */

  // Päť čipov vedľa seba zaberalo dva riadky a v úzkom stĺpci sa lámalo.
  // Selektor ukáže jednu voľbu a zvyšok odkryje až po kliknutí. Hodnota ide
  // do skrytého inputu, takže formulár odosiela to isté ako predtým.
  function initSelect(root) {
    root.querySelectorAll('[data-k-select]').forEach((wrap) => {
      const btn = wrap.querySelector('[data-k-select-btn]');
      const list = wrap.querySelector('[data-k-select-list]');
      const label = wrap.querySelector('[data-k-select-label]');
      const input = wrap.querySelector('[data-k-select-input]');
      const options = [].slice.call(wrap.querySelectorAll('[data-k-select-option]'));
      if (!btn || !list || !options.length) return;

      const close = () => {
        list.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
      };
      const open = () => {
        list.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        const active = options.find((o) => o.getAttribute('aria-selected') === 'true') || options[0];
        active.focus();
      };
      const pick = (opt) => {
        options.forEach((o) => o.setAttribute('aria-selected', String(o === opt)));
        const v = opt.getAttribute('data-k-select-option');
        if (label) label.textContent = v;
        if (input) input.value = v;
        close();
        btn.focus();
      };

      btn.addEventListener('click', () => (list.hidden ? open() : close()));
      options.forEach((opt, i) => {
        opt.addEventListener('click', () => pick(opt));
        opt.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(opt); }
          if (e.key === 'Escape') { e.preventDefault(); close(); btn.focus(); }
          if (e.key === 'ArrowDown') { e.preventDefault(); options[(i + 1) % options.length].focus(); }
          if (e.key === 'ArrowUp') { e.preventDefault(); options[(i - 1 + options.length) % options.length].focus(); }
        });
      });
      document.addEventListener('click', (e) => {
        if (!list.hidden && !wrap.contains(e.target)) close();
      });
    });
  }

  /* --- 4 · FAQ ------------------------------------------------------------ */

  /* Otázky sa otvárajú a zatvárajú plynulo ---------------------------------
     `<details>` prepína obsah okamžite. Odpoveď skočila von, riadky pod ňou
     odleteli nadol a keď sa pritom zatvárala otázka nad tou, na ktorú človek
     klikol, ušla mu spod kurzora aj tá — preklikávanie zoznamu poskakovalo.
     Skript animuje celú výšku karty. Zatvorenie predošlej otázky beží
     súčasne s otvorením novej, bez vynúteného scrollovania stránky.

     Bez skriptu aj pri obmedzenom pohybe ostáva pôvodné správanie `<details>`:
     klik otvorí, klik zatvorí, len bez prechodu. */

  const FAQ_CAS = 420;
  const FAQ_KRIVKA = 'cubic-bezier(.22,.61,.36,1)';

  function faqTelo(d) {
    const s = d.querySelector(':scope > summary');
    return s ? s.nextElementSibling : null;
  }

  /* Beh, ktorý práve prebieha, sa zruší — inak by sa dva prechody na tom
     istom prvku pobili o výšku. */
  function faqStop(t) {
    if (t && t.__kBeh) {
      t.__kBeh.onfinish = null;
      t.__kBeh.cancel();
      t.__kBeh = null;
    }
  }

  /* Animuje sa celý details vrátane paddingu odpovede. Samotná odpoveď
     ani pri height:0 nestratila padding, ktorý pri zatvorení náhle zmizol.
     Pri ďalšom kliknutí nadviažeme na práve vykreslenú výšku. */
  function faqPrepni(d, otvorit, hybat) {
    const od = d.getBoundingClientRect().height;
    faqStop(d);
    d.style.removeProperty('overflow');
    d.__kFaqCiel = otvorit;
    /* Vzhľad zatvorenej otázky hneď, nie až po dobehnutí výšky (CSS). */
    d.classList.toggle('is-zatvara', !otvorit);
    d.open = otvorit;
    const ciel = d.getBoundingClientRect().height;
    if (!hybat || typeof d.animate !== 'function') { d.classList.remove('is-zatvara'); return; }
    d.open = true;
    d.style.overflow = 'hidden';
    const beh = d.animate([{ height: od + 'px' }, { height: ciel + 'px' }],
      { duration: FAQ_CAS, easing: FAQ_KRIVKA, fill: 'both' });
    d.__kBeh = beh;
    beh.onfinish = () => {
      d.open = otvorit;
      d.classList.remove('is-zatvara');
      d.__kBeh = null;
      d.style.removeProperty('overflow');
      beh.cancel();
    };
  }

  /* Kliknutá otázka ostáva pod prstom: keď sa nad ňou zatvára iná
     odpoveď, stránka sa v každom snímku posunie o rovnaký kus. Dovtedy
     otázka vyskočila nad okraj okna. Vlastný posun návštevníka má prednosť. */
  function faqDrz(prvok, kde, cas) {
    const koniec = performance.now() + cas;
    let stop = false;
    const zrus = () => { stop = true; };
    const udalosti = ['wheel', 'touchmove', 'keydown'];
    udalosti.forEach((u) => window.addEventListener(u, zrus, { passive: true, once: true }));
    const krok = () => {
      if (!stop) {
        const o = prvok.getBoundingClientRect().top - kde;
        if (Math.abs(o) > 0.5) window.scrollBy({ top: o, behavior: 'instant' });
      }
      if (!stop && performance.now() < koniec) requestAnimationFrame(krok);
      else udalosti.forEach((u) => window.removeEventListener(u, zrus));
    };
    krok();
  }

  function faqOtvor(d, hybat) { faqPrepni(d, true, hybat); }
  function faqZavri(d, hybat) { faqPrepni(d, false, hybat); }

  function initFaq(root) {
    const tichy = window.matchMedia('(prefers-reduced-motion: reduce)');
    root.querySelectorAll('[data-k-faq]').forEach((list) => {
      const items = [...list.querySelectorAll('details')];
      items.forEach((d) => {
        const sum = d.querySelector(':scope > summary');
        if (!sum || !faqTelo(d)) return;
        sum.addEventListener('click', (e) => {
          e.preventDefault();
          const hybat = !tichy.matches;
          const bolo = d.__kFaqCiel === undefined ? d.open : d.__kFaqCiel;
          if (bolo) {
            faqZavri(d, hybat);
          } else {
            const kde = sum.getBoundingClientRect().top;
            items.forEach((x) => { if (x !== d && x.open && x.__kFaqCiel !== false) faqZavri(x, hybat); });
            faqOtvor(d, hybat);
            faqDrz(sum, kde, hybat ? FAQ_CAS + 60 : 0);
          }
        });
      });
    });
  }

  /* --- 4b · Typorady: čo sa do riadku nezmestí ---------------------------
     Riadok povie model, profil a rozmer. Na rozhodnutie to nestačí — chýba
     nosnosť strechy, koľko je motorov a kadiaľ ide voda. Tie údaje sú
     rovnaké pre celý typorad a v riadku by ho roztiahli na dve obrazovky,
     tak sú pod ním a otvoria sa kliknutím. Výšku vedie ten istý postup ako
     pri otázkach, takže sa obsah vysunie a nevyskočí. */
  function initTyp(root) {
    const tichy = window.matchMedia('(prefers-reduced-motion: reduce)');
    root.querySelectorAll('[data-k-typ] .kh-typ__viac').forEach((tlacidlo) => {
      const telo = document.getElementById(tlacidlo.getAttribute('aria-controls'));
      if (!telo) return;
      tlacidlo.addEventListener('click', () => {
        const hybat = !tichy.matches && typeof telo.animate === 'function';
        const otvorene = tlacidlo.getAttribute('aria-expanded') === 'true';
        tlacidlo.setAttribute('aria-expanded', otvorene ? 'false' : 'true');
        faqStop(telo);
        if (otvorene) {
          if (!hybat) { telo.hidden = true; return; }
          const od = telo.getBoundingClientRect().height;
          const beh = telo.animate(
            [{ height: od + 'px', opacity: 1 }, { height: '0px', opacity: 0 }],
            { duration: FAQ_CAS, easing: FAQ_KRIVKA }
          );
          telo.__kBeh = beh;
          beh.onfinish = () => { telo.__kBeh = null; telo.hidden = true; };
        } else {
          telo.hidden = false;
          if (!hybat) return;
          const ciel = telo.scrollHeight;
          const beh = telo.animate(
            [{ height: '0px', opacity: 0 }, { height: ciel + 'px', opacity: 1 }],
            { duration: FAQ_CAS, easing: FAQ_KRIVKA }
          );
          telo.__kBeh = beh;
          beh.onfinish = () => { telo.__kBeh = null; };
        }
      });
    });
  }


  /* --- 4d · Výber riešenia -------------------------------------------------
     Dlaždica „Neviete, čo z toho?" viedla rovno na formulár. Kto nevie, čo
     chce, ale nevie ani, čo do formulára napísať. Štyri otázky ho preto
     najprv dovedú ku kategórii: kde to bude stáť, čo to má prekryť, čo od
     strechy čaká a v akej cenovej hladine sa pohybuje.

     Odpovede sa nikam neodosielajú — je to rozcestník, nie zber údajov.
     Bez skriptu sa panel neotvorí a dlaždica vedie na formulár, takže sa
     nikto nedostane do slepej uličky. */
  function initKviz(root) {
    const panel = root.querySelector('[data-k-kviz]');
    if (!panel) return;
    const spustac = root.querySelector('[data-k-kviz-otvor]');
    if (!spustac) return;

    /* Prvá otázka je, čo človek rieši — nie kde to stojí. Podľa nej sa
       vetví zvyšok: kto rieši tienenie, nedostane otázku na počet áut a kto
       rieši kuchyňu, nedostane otázku na typ strechy. Otázka sa zobrazí len
       vtedy, keď dáva zmysel (`ked`). */
    const OTAZKY = [
      { id: 'ciel', text: 'Čo riešite?', volby: [
        { v: 'auto', t: 'Zastrešiť auto', p: 'prístrešok alebo carport' },
        { v: 'terasa', t: 'Zastrešiť terasu alebo sedenie', p: 'pevná strecha alebo lamely' },
        { v: 'tienenie', t: 'Tieniť pred slnkom a pohľadmi', p: 'ZIP rolety, panely, brisoleje' },
        { v: 'kuchyna', t: 'Vonkajšiu kuchyňu alebo gril', p: 'hliníková linka do exteriéru' },
        { v: 'vstup', t: 'Prestrešiť vstup alebo menšiu plochu', p: 'dvere, schody, technika' }
      ] },
      { id: 'auta', ked: (o) => o.ciel === 'auto', text: 'Koľko áut má byť pod strechou?', volby: [
        { v: '1', t: 'Jedno auto' },
        { v: '2', t: 'Dve autá' },
        { v: '3', t: 'Tri a viac' },
        { v: 'box', t: 'Auto a k tomu uzamykateľný sklad' }
      ] },
      { id: 'plocha', ked: (o) => o.ciel === 'terasa', text: 'Aká veľká je plocha?', volby: [
        { v: 'mala', t: 'Do 20 m²', p: 'stôl pre štyroch' },
        { v: 'stredna', t: '20 až 40 m²', p: 'sedenie aj jedálenský stôl' },
        { v: 'velka', t: 'Nad 40 m²', p: 'skladá sa z modulov' }
      ] },
      { id: 'kde', ked: (o) => o.ciel === 'tienenie', text: 'Kam sa má tienenie osadiť?', volby: [
        { v: 'hotove', t: 'Na hotovú konštrukciu', p: 'prístrešok alebo pergola už stojí' },
        { v: 'nove', t: 'Spolu s novým zastrešením', p: 'rieši sa naraz, jedna montáž' },
        { v: 'fasada', t: 'Na fasádu alebo okno', p: 'bez konštrukcie nad hlavou' }
      ] },
      { id: 'tien', ked: (o) => o.ciel === 'tienenie', text: 'Odkiaľ vám prekáža slnko?', volby: [
        { v: 'bok', t: 'Zboku, nízke slnko a vietor', p: 'ZIP roleta alebo panel' },
        { v: 'hore', t: 'Zhora, spálená terasa', p: 'lamely alebo pevná strecha' },
        { v: 'pohlady', t: 'Skôr mi prekážajú pohľady', p: 'brisoleje alebo lamelová stena' }
      ] },
      { id: 'vybava', ked: (o) => o.ciel === 'kuchyna', text: 'Čo v nej chcete mať?', volby: [
        { v: 'gril', t: 'Gril alebo varnú dosku', p: 'jeden modul stačí' },
        { v: 'drez', t: 'Aj drez a odkladaciu plochu', p: 'voda a odpad do podlahy' },
        { v: 'linka', t: 'Celú linku aj s chladničkou', p: 'zásuvky, elektrina, viac modulov' }
      ] },
      { id: 'kuchyna', ked: (o) => o.ciel === 'kuchyna', text: 'Kde má kuchyňa stáť?', volby: [
        { v: 'pod', t: 'Pod hotovým prístreškom', p: 'zastrešenie už stojí' },
        { v: 'spolu', t: 'Spolu s novým zastrešením', p: 'rieši sa naraz' },
        { v: 'volne', t: 'Voľne na terase', p: 'zatiaľ bez strechy' }
      ] },
      /* Strecha sa pýta inak nad autom a inak nad terasou. Otvárateľné
         lamely nad parkovaním nedávajú zmysel — pri snehu sa majú otvoriť —,
         takže sa tam ani neponúkajú. */
      { id: 'strechaAuto', ked: (o) => o.ciel === 'auto', text: 'Aká má byť strecha?', volby: [
        { v: 'pevna', t: 'Pevná a nepriehľadná', p: 'oceľ alebo hliník, plný tieň' },
        { v: 'svetlo', t: 'Presvetlená', p: 'sklo alebo svetlopriepustná výplň' },
        { v: 'bok', t: 'Aj bočné krytie', p: 'vietor, sneh zboku, pohľady susedov' }
      ] },
      { id: 'strecha', ked: (o) => o.ciel === 'terasa',
        text: 'Čo od strechy čakáte?', volby: [
        { v: 'pevna', t: 'Pevnú strechu po celý rok', p: 'dážď, sneh, krupobitie' },
        { v: 'lamely', t: 'Otvárateľné lamely', p: 'tieň, keď treba, obloha, keď netreba' },
        { v: 'svetlo', t: 'Čo najviac svetla', p: 'sklo alebo priehľadná výplň' }
      ] },
      { id: 'coVstup', ked: (o) => o.ciel === 'vstup', text: 'Čo má prestrešenie kryť?', volby: [
        { v: 'dvere', t: 'Vstupné dvere', p: 'aby sa dalo odomykať v suchu' },
        { v: 'schody', t: 'Schody a chodník', p: 'v zime menej šmyku a snehu' },
        { v: 'technika', t: 'Techniku pri dome', p: 'tepelné čerpadlo, klíma, sklad' }
      ] },
      { id: 'strechaVstup', ked: (o) => o.ciel === 'vstup', text: 'Aká má byť strecha?', volby: [
        { v: 'pevna', t: 'Pevná a nepriehľadná', p: 'plný tieň aj v lete' },
        { v: 'svetlo', t: 'Presvetlená', p: 'sklo, aby pod ňou nebola tma' },
        { v: 'neviem', t: 'Poraďte mi', p: 'rozhodne sa pri zameraní' }
      ] },
      { id: 'hladina', text: 'V akej hladine sa pohybujete?', volby: [
        { v: 'nizsi', t: 'Skôr úsporne', p: 'vlastná oceľová výroba' },
        { v: 'vyssi', t: 'Skôr prémiovo', p: 'celohliníkový systém bez údržby' },
        { v: 'neviem', t: 'Zatiaľ neviem', p: 'poradíme pri zameraní' }
      ] }
    ];

    const RIESENIA = {
      auta: { nazov: 'Prístrešok pre autá', znacka: 'koverta', odkaz: './pristresky-pre-auta/',
        foto: './assets/koverta-pristresok-pre-auto-lucenec.jpg',
        preco: 'Oceľová konštrukcia z vlastnej výroby. Pultová strecha z trapézového profilu má lemovanie, odkvap a izoláciu proti prehrievaniu a hluku dažďa; voda odchádza odkvapom a zvodom.' },
      carport: { nazov: 'Carport Soltec', znacka: 'soltec', odkaz: './carport-soltec/',
        foto: './assets/soltec-carport-nitra-hero.jpg',
        preco: 'Štyri celohliníkové modely F170, F240, SL170 a SL240. Rad F má vodorovný rám a širšiu kompatibilitu doplnkov; cenovo dostupnejší rad SL má viditeľný spád a užší výber kompatibilnej výbavy.' },
      zahradne: { nazov: 'Záhradný prístrešok', znacka: 'koverta', odkaz: './zahradne-pristresky/',
        foto: './assets/koverta-zahradny-pristresok-antracit-lamelova-stena.jpg',
        preco: 'Pevné zastrešenie terasy z vlastnej výroby, rozpon 3 až 8 m. Rozmer sa robí na mieru miesta.' },
      bio: { nazov: 'Bioklimatická pergola', znacka: 'soltec', odkaz: './bioklimaticke-pergoly/',
        foto: './assets/soltec-pergola-pri-bazene-antracit.jpg',
        preco: 'Otočné lamely: tieň, prevetranie alebo zavretá strecha podľa počasia. Jeden modul až 6 m široký alebo 9,3 m dlhý.' },
      pevne: { nazov: 'Pevné prestrešenie', znacka: 'soltec', odkaz: './pevne-prestresenia/',
        foto: './assets/soltec-prestresenie-vajnory-karta.jpg',
        preco: 'Hliníková konštrukcia s ISO panelom 30 mm alebo so sklom. Zastrešenie, ktoré drží po celý rok.' },
      tienenie: { nazov: 'Tienenie', znacka: 'soltec', odkaz: './tienenie/',
        foto: './assets/soltec-pergola-zip-rolety-a-pevne-vyplne.jpg',
        preco: 'ZIP rolety, lamelové panely a brisoleje. Objednávajú sa spolu s konštrukciou, jedna dodávka zo Slovinska a jedna montáž.' },
      kuchyna: { nazov: 'Vonkajšia kuchyňa', znacka: 'soltec', odkaz: './outdoor-kuchyne/',
        foto: './assets/soltec-outdoor-kuchyna-graz.jpg',
        preco: 'Hliníková konštrukcia s exteriérovým kompozitným obkladom a pracovnou doskou z technického kameňa. Zostava sa skladá z modulov.' }
    };

    const ZNACKY = {
      koverta: '<img src="' + kvAdresa('znackaKoverta', './assets/koverta-mark.svg') + '" alt="Koverta" width="516" height="77" loading="lazy" decoding="async">',
      soltec: '<img src="' + kvAdresa('znackaSoltec', './assets/soltec-mark.png') + '" alt="Soltec" width="971" height="268" loading="lazy" decoding="async">'
    };

    /* Rozhodovanie. Vetví sa podľa toho, čo človek rieši; hladina ceny
       rozhoduje až medzi vlastnou výrobou a hliníkovým systémom. */
    const vyhodnot = function (o) {
      if (o.ciel === 'tienenie') {
        if (o.tien === 'hore' && o.kde !== 'fasada') {
          return { hlavne: 'bio', doplnok: 'Tieň zhora drží strecha, nie roleta. Lamely sa navyše dajú zavrieť do vodotesnej plochy, keď začne pršať.' };
        }
        return { hlavne: 'tienenie', doplnok: o.kde === 'hotove'
          ? 'Do hotovej konštrukcie sa ZIP roleta dá osadiť, ak má profil na to miesto, pošlite nám fotografiu, povieme to hneď.'
          : (o.kde === 'nove' ? 'Objednajte tienenie spolu s konštrukciou: jedna dodávka zo Slovinska a jedna montáž namiesto dvoch.' : null) };
      }
      if (o.ciel === 'kuchyna') {
        var pozn2 = 'Elektrinu, vodu a odpad treba vyriešiť ešte pred betónovaním podlahy.';
        if (o.kuchyna === 'volne') pozn2 = 'Kuchyňu vieme zavesiť na konštrukciu prístrešku alebo pergoly, vyjde to lacnejšie, než ju zastrešovať dodatočne.';
        else if (o.vybava === 'gril') pozn2 = 'Na samotný gril stačí jeden modul, elektrina do stĺpa a hotovo.';
        else if (o.vybava === 'linka') pozn2 = 'Pri celej linke treba vodu, odpad aj zásuvky pod podlahou, rozvody rieši projekt pred betónovaním.';
        return { hlavne: 'kuchyna', doplnok: pozn2 };
      }
      if (o.ciel === 'vstup') {
        return { hlavne: 'pevne', doplnok: o.strechaVstup === 'svetlo'
          ? 'Presvetlenú strechu nesie rad G so sklom, pod vstupom tak neostane tma.'
          : (o.coVstup === 'technika' ? 'Nad technikou sa oplatí doplniť aj bočnú stenu: kryje pred vetrom a schová jednotku z pohľadu.' : null) };
      }
      if (o.ciel === 'auto') {
        /* Uzamykateľný box aj presvetlená strecha sú výbava hliníkového
           systému, preto vedú na carport; inak rozhoduje cenová hladina. */
        var premium = o.hladina === 'vyssi' || o.auta === 'box' || o.strechaAuto === 'svetlo';
        var pozn = null;
        if (o.auta === 'box') pozn = 'Uzamykateľný box je samostatný doplnok. Jeho kompatibilitu, rozmery a cenu treba potvrdiť spolu s konkrétnym modelom carportu.';
        else if (o.strechaAuto === 'bok') pozn = 'Rad F umožňuje širší výber bočných panelov a ZIP tienenia. Pri rade SL treba kompatibilitu potvrdiť podľa konkrétnej zostavy a jej spádu.';
        else if (o.strechaAuto === 'svetlo') pozn = 'Presvetlenú strechu rieši hliníkový systém so sklom alebo so svetlopriepustnou výplňou.';
        return { hlavne: premium ? 'carport' : 'auta', doplnok: pozn };
      }
      /* terasa */
      if (o.strecha === 'lamely') return { hlavne: 'bio', doplnok: null };
      if (o.strecha === 'svetlo') return { hlavne: 'pevne', doplnok: 'Sklenená výplň je v rade G; ISO panel je tmavší, ale lepšie tieni.' };
      return { hlavne: o.hladina === 'vyssi' || o.plocha === 'velka' ? 'pevne' : 'zahradne',
        doplnok: 'Proti vetru a nízkemu slnku pomôže bočná ZIP roleta. Oplatí sa objednať ju spolu s konštrukciou, nie dodatočne.' };
    };

    const telo = panel.querySelector('[data-k-kviz-telo]');
    const vysledok = panel.querySelector('[data-k-kviz-vysledok]');
    const volby = panel.querySelector('[data-k-kviz-volby]');
    const otazka = panel.querySelector('[data-k-kviz-otazka]');
    const cislo = panel.querySelector('[data-k-kviz-cislo]');
    const spolu = panel.querySelector('[data-k-kviz-spolu]');
    const pas = panel.querySelector('[data-k-kviz-pas]');
    const spat = panel.querySelector('[data-k-kviz-spat]');
    const znova = panel.querySelector('[data-k-kviz-znova]');
    const zavri = panel.querySelector('[data-k-kviz-zavri]');
    if (!telo || !volby || !otazka) return;

    let krok = 0;
    const odpovede = {};

    /* Zoznam otázok, ktoré pri doterajších odpovediach dávajú zmysel.
       Prepočítava sa po každej odpovedi — vetvenie tým nemá vlastný stav. */
    const platne = () => OTAZKY.filter((o) => !o.ked || o.ked(odpovede));

    /* Kým nie je zodpovedaná prvá otázka, `platne()` vráti len ju a cenovú
       hladinu — počítadlo by ukázalo „1 / 2" a po prvom kliknutí by skočilo
       na „2 / 4". Dĺžka sa preto berie z najdlhšej vetvy; každá vetva má
       rovnaký počet krokov, takže číslo cestou neposkočí. */
    const KROKOV = OTAZKY[0].volby.reduce(function (m, v) {
      return Math.max(m, OTAZKY.filter(function (o) { return !o.ked || o.ked({ ciel: v.v }); }).length);
    }, 1);

    /* Panel pri prepnutí otázky menil výšku skokom. Pred prekreslením si
       výšku zapamätá, po ňom na ňu dosadne a odtiaľ doplynie na novú. */
    const prepni = (fn) => {
      const pred = panel.getBoundingClientRect().height;
      fn();
      if (REDUCED.matches) return;
      const po = panel.getBoundingClientRect().height;
      telo.classList.remove('je-nova');
      void telo.offsetWidth;
      telo.classList.add('je-nova');
      if (Math.abs(po - pred) < 2) return;
      panel.style.height = pred + 'px';
      requestAnimationFrame(() => {
        panel.style.transition = 'height 320ms cubic-bezier(0.2, 0.8, 0.2, 1)';
        panel.style.height = po + 'px';
      });
      window.setTimeout(() => { panel.style.transition = ''; panel.style.height = ''; }, 380);
    };

    const vykresli = () => {
      const zoz = platne();
      if (krok >= zoz.length) { ukazVysledok(); return; }
      const o = zoz[krok];
      const dlzka = odpovede.ciel ? zoz.length : KROKOV;
      telo.hidden = false;
      vysledok.hidden = true;
      znova.hidden = true;
      spat.hidden = krok === 0;
      cislo.textContent = krok + 1;
      spolu.textContent = dlzka;
      pas.style.width = ((krok / dlzka) * 100).toFixed(1) + '%';
      otazka.textContent = o.text;
      volby.textContent = '';
      o.volby.forEach((v) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kh-kviz__volba';
        b.innerHTML = '<strong></strong>' + (v.p ? '<span></span>' : '');
        b.querySelector('strong').textContent = v.t;
        if (v.p) b.querySelector('span').textContent = v.p;
        if (odpovede[o.id] === v.v) b.setAttribute('aria-pressed', 'true');
        b.addEventListener('click', () => {
          /* Zmena prvej odpovede zahodí tie, ktoré k nej patrili — inak by
             sa do výsledku dostal počet áut pri kuchyni. */
          if (o.id === 'ciel' && odpovede.ciel && odpovede.ciel !== v.v) {
            Object.keys(odpovede).forEach((k) => { if (k !== 'ciel') delete odpovede[k]; });
          }
          prepni(() => {
            odpovede[o.id] = v.v;
            krok += 1;
            vykresli();
          });
        });
        volby.appendChild(b);
      });
      const prvy = volby.querySelector('button');
      if (prvy && panel.dataset.kOtvorene === 'true') prvy.focus();
    };

    const ukazVysledok = () => {
      const r = vyhodnot(odpovede);
      const d = RIESENIA[r.hlavne];
      /* Tlačidlá poslednej otázky sa zahodia — nemá zmysel držať ich
         v skrytom kontajneri. */
      volby.textContent = '';
      telo.hidden = true;
      vysledok.hidden = false;
      spat.hidden = true;
      znova.hidden = false;
      pas.style.width = '100%';
      cislo.textContent = spolu.textContent;
      const obr = panel.querySelector('[data-k-kviz-foto] img');
      if (obr) {
        /* Pôvodný srcset by prebil src a ukazoval by stále tú istú fotku. */
        obr.removeAttribute('srcset');
        obr.removeAttribute('sizes');
        obr.src = kvCesta(d.foto);
        obr.alt = d.nazov;
      }
      panel.querySelector('[data-k-kviz-znacka]').innerHTML = ZNACKY[d.znacka];
      panel.querySelector('[data-k-kviz-nazov]').textContent = d.nazov;
      panel.querySelector('[data-k-kviz-preco]').textContent = d.preco;
      const dop = panel.querySelector('[data-k-kviz-doplnok]');
      dop.hidden = !r.doplnok;
      dop.textContent = r.doplnok || '';
      const odkaz = panel.querySelector('[data-k-kviz-odkaz]');
      odkaz.setAttribute('href', kvCesta(d.odkaz));
      odkaz.focus();
    };

    const otvor = () => {
      panel.hidden = false;
      panel.dataset.kOtvorene = 'true';
      krok = 0;
      Object.keys(odpovede).forEach((k) => delete odpovede[k]);
      vykresli();
      panel.scrollIntoView({ block: 'nearest', behavior: REDUCED.matches ? 'auto' : 'smooth' });
    };

    spustac.addEventListener('click', (e) => { e.preventDefault(); otvor(); });
    spat.addEventListener('click', () => { if (krok > 0) prepni(() => { krok--; vykresli(); }); });
    znova.addEventListener('click', () => prepni(() => { krok = 0; Object.keys(odpovede).forEach((k) => delete odpovede[k]); vykresli(); }));
    zavri.addEventListener('click', () => {
      panel.hidden = true;
      panel.dataset.kOtvorene = 'false';
      spustac.focus();
    });
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') zavri.click(); });
  }

  /* Otvorené okno drží kurzor, aj keď fokus medzičasom prešiel do pozadia. */
  function obsluzKlavesyDialogu(e, dialog, zavri) {
    if (e.defaultPrevented) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      zavri();
      return;
    }
    if (e.key !== 'Tab') return;
    const prvky = [...dialog.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')]
      .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled, input[type="hidden"]') &&
        !el.closest('[inert]') && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    if (!prvky.length) return;
    const prvy = prvky[0];
    const posledny = prvky[prvky.length - 1];
    const aktivny = document.activeElement;
    if (!dialog.contains(aktivny) || (e.shiftKey ? aktivny === prvy : aktivny === posledny)) {
      e.preventDefault();
      (e.shiftKey ? posledny : prvy).focus();
    }
  }

  /* --- 4f · Značka nie je produkt ---------------------------------------
     Odkaz „Zobraziť ponuku“ pri značke nesmie poslať návštevníka na jednu
     náhodnú podstránku. Otvorí preto krátky rozcestník riešení danej značky.
     Bez skriptu odkazy stále smerujú na sekciu Naša ponuka. */
  function initBrandDialog(root) {
    const dialog = root.querySelector('[data-k-brand-dialog]');
    const triggers = [].slice.call(root.querySelectorAll('[data-k-brand-jump]'));
    if (!dialog || !triggers.length) return;
    const title = dialog.querySelector('[data-k-brand-title]');
    const label = dialog.querySelector('[data-k-brand-label]');
    const intro = dialog.querySelector('[data-k-brand-intro]');
    const links = dialog.querySelector('[data-k-brand-links]');
    const closeButton = dialog.querySelector('.kh-brand-dialog__close');
    let returnTo = null;

    const choices = {
      koverta: {
        label: 'Vlastná výroba Koverta',
        title: 'Čo chcete zastrešiť?',
        intro: 'Vyberte prístrešok pre auto alebo riešenie pre terasu a záhradu.',
        links: [
          ['./pristresky-pre-auta/', 'Prístrešky pre autá', 'Katalógové aj atypické oceľové konštrukcie, do 8 m bez stredového stĺpa.'],
          ['./zahradne-pristresky/', 'Záhradné prístrešky', 'Prestrešenie terasy, vstupu alebo záhradného posedenia.']
        ]
      },
      soltec: {
        label: 'Hliníkový systém Soltec',
        title: 'Vyberte riešenie Soltec',
        intro: 'Carport, strecha terasy, regulovateľný tieň, bočné uzavretie alebo kuchyňa do exteriéru.',
        links: [
          ['./carport-soltec/', 'Carporty pre autá', 'Štyri modely F170, F240, SL170 a SL240.'],
          ['./bioklimaticke-pergoly/', 'Bioklimatické pergoly', 'Otočné lamely pre tieň, vetranie a ochranu pred dažďom.'],
          ['./pevne-prestresenia/', 'Pevné prestrešenia', 'ISO panel, sklo alebo zelená strecha podľa typového radu.'],
          ['./tienenie/', 'Tienenie a bočné uzavretie', 'ZIP rolety, pevné a posuvné panely alebo sklo.'],
          ['./outdoor-kuchyne/', 'Vonkajšie kuchyne', 'Modulové kuchyne a grilovacie stanice do exteriéru.']
        ]
      }
    };

    const close = () => {
      dialog.hidden = true;
      document.documentElement.classList.remove('k-dialog-open');
      if (returnTo) returnTo.focus();
    };
    const open = (key, trigger) => {
      const data = choices[key];
      if (!data) return;
      returnTo = trigger;
      label.textContent = data.label;
      title.textContent = data.title;
      intro.textContent = data.intro;
      links.textContent = '';
      data.links.forEach((item) => {
        const a = document.createElement('a');
        a.href = kvCesta(item[0]);
        const strong = document.createElement('strong');
        strong.textContent = item[1];
        const span = document.createElement('span');
        span.textContent = item[2];
        a.appendChild(strong);
        a.appendChild(span);
        links.appendChild(a);
      });
      dialog.hidden = false;
      document.documentElement.classList.add('k-dialog-open');
      closeButton.focus();
    };

    triggers.forEach((trigger) => trigger.addEventListener('click', (event) => {
      event.preventDefault();
      open(trigger.dataset.kBrandJump, trigger);
    }));
    dialog.querySelectorAll('[data-k-brand-close]').forEach((node) => node.addEventListener('click', close));
    document.addEventListener('keydown', (event) => {
      if (!dialog.hidden && !document.body.classList.contains('ma-kh-modal')) {
        obsluzKlavesyDialogu(event, dialog, close);
      }
    });
  }


  /* --- 4e · Typorady: najprv rad, potom čísla -----------------------------
     Tabuľka so šiestimi stĺpcami bola prvé, čo zákazník uvidel, a rozdiel
     medzi radmi z nej nevyčítal. Rady sú dve karty s fotografiou; parametre
     pod nimi patria len vybranému radu. Bez skriptu sú vidieť oba panely
     pod sebou a nič sa nestratí. */
  function initTyp2(root) {
    root.querySelectorAll('[data-k-typ2]').forEach((scope) => {
      const rady = [].slice.call(scope.querySelectorAll('[data-k-typ2-rad]'));
      const panely = [].slice.call(scope.querySelectorAll('[data-k-typ2-panel]'));
      if (rady.length !== panely.length || !rady.length) return;

      const zvol = (i) => {
        rady.forEach((r, j) => {
          const on = j === i;
          r.classList.toggle('is-active', on);
          r.setAttribute('aria-selected', on ? 'true' : 'false');
          r.tabIndex = on ? 0 : -1;
        });
        panely.forEach((p, j) => { p.hidden = j !== i; });
      };

      rady.forEach((r, i) => {
        r.setAttribute('role', 'tab');
        r.addEventListener('click', () => zvol(i));
        r.addEventListener('keydown', (e) => {
          const mapa = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
          if (!mapa[e.key]) return;
          e.preventDefault();
          const dalsi = (i + mapa[e.key] + rady.length) % rady.length;
          zvol(dalsi);
          rady[dalsi].focus();
        });
      });
      zvol(0);
    });
  }

  /* --- 5 · hlavička ------------------------------------------------------- */

  /* --- Tri realizácie sa cestou zmenia na tri recenzie --------------------
     V piatom kroku postupu stoja tri fotografie realizácií. Ako sekcia
     recenzií prichádza zdola, presne tie tri fotografie sa zmenšia a dosadnú
     do troch kariet s recenziami. Je to jeden plynulý presun, nie výmena
     obrázkov: to, čo ste videli ako hotovú prácu, sa pred očami stane tým,
     čo o nej zákazník napísal.

     Predchádzajúca podoba sa triasla a bolo to na nej vidieť po celý čas.
     Mala dve príčiny a obe sú preč:

     1. Prelet prepisoval každý snímok `left`, `top`, `width` a `height`.
        To sú rozmery, teda prepočet rozloženia a zaokrúhľovanie na celé
        pixely v každom snímku — obraz sa jemne chvel. Teraz sa píše jedine
        `transform`, ktorý ide mimo rozloženia; rozmery sa nastavia raz a
        menia sa len pri zmene veľkosti okna.

     2. Mriežku recenzií držal skript posunom, aby bol na prelet priestor.
        Taký posun ide vždy o snímok za skutočným scrollom, takže sa celá
        sekcia s recenziami voči zvyšku stránky knísala. Nič sa už nedrží —
        prelet sa zmestí do bežného príchodu sekcie a stránka sa scrolluje
        normálne.

     Zdroj aj cieľ majú rovnaký pomer strán, takže je to čistá zmena mierky
     bez deformácie. */
  function initPrelet(root) {
    const zoznam = root.querySelector('.kh-rev__list[data-k-scrub]');
    const trio = root.querySelector('[data-k-trio]');
    if (!zoznam || !trio) return;

    /* Tri prvé recenzie používajú presne tie isté realizácie ako krok 05.
       Je to aj statický mobilný/reduced-motion fallback, nielen zdroj pre
       desktopový prelet. Obsah fotografie sa počas pohybu nikdy nevymení. */
    const trioImgs = [...trio.querySelectorAll('.kh-proc__trio-kus img')];
    /* Fotografie v kroku sú lenivé, takže `currentSrc` je pri spustení ešte
       prázdny. Záloha `src` bol originál JPG (300–400 kB) — berie sa preto
       najväčší WebP zo `srcset`, ktorý na kartu recenzie stačí. */
    const zdrojFotky = (img) => img.currentSrc
      || (img.getAttribute('srcset') || '').split(',').map((c) => c.trim().split(/\s+/)[0]).filter(Boolean).pop()
      || img.src;
    const reviewImgs = [...zoznam.querySelectorAll('.kh-rev__card .kh-rev__foto img')].slice(0, trioImgs.length);
    reviewImgs.forEach((img, i) => {
      const source = trioImgs[i];
      if (!source) return;
      img.src = zdrojFotky(source);
      img.removeAttribute('srcset');
    });

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(min-width: 1000px)').matches) return;

    const zdroje = [...trio.querySelectorAll('.kh-proc__trio-kus')];
    const karty = [...zoznam.querySelectorAll('.kh-rev__card')]
      .filter((k) => k.querySelector('.kh-rev__foto'))
      .slice(0, zdroje.length);
    if (!zdroje.length || zdroje.length !== karty.length) return;

    const kusy = karty.map((karta, i) => {
      const slot = karta.querySelector('.kh-rev__foto');
      const obr = slot.querySelector('img');
      const scena = document.createElement('div');
      scena.className = 'kh-rev__scena';
      scena.setAttribute('aria-hidden', 'true');
      const kopia = new Image();
      kopia.src = obr.currentSrc || obr.getAttribute('src');
      kopia.alt = '';
      kopia.decoding = 'async';
      scena.appendChild(kopia);
      document.body.appendChild(scena);
      /* Zaoblenie kreslí orez (clip-path), nie border-radius — ten by sa
         s mierkou zväčšoval a zmenšoval spolu s fotografiou. */
      scena.style.borderRadius = '0';
      const kus = { karta: karta, slot: slot, zdroj: zdroje[i], scena: scena, kopia: kopia, w: 0, h: 0, letí: null,
        r: parseFloat(getComputedStyle(slot).borderTopLeftRadius) || 14 };
      /* Po obnovení stránky priamo v tejto časti webu ešte fotografie nie sú
         načítané. Kým nie sú, nesmie sa prelet spustiť — inak by leteli tri
         prázdne rámčeky a fotografie v piatom kroku by boli medzitým skryté.
         Do tej chvíle teda stoja na svojom mieste v kroku a prelet čaká. */
      /* `naplan` je deklarovaný nižšie; šípka odloží jeho vyhľadanie až na
         chvíľu, keď fotografia doletí — vtedy už dávno existuje. */
      if (!kopia.complete) kopia.addEventListener('load', () => naplan(), { once: true });
      return kus;
    });

    const panelKroku = trio.closest('.kh-proc__panel');
    const orez = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
    const medzi = (a, b, t) => a + (b - a) * t;
    const kolaj = zoznam.querySelector('[data-k-rail-track]') || zoznam;
    let ceka = false;
    /* Vykresľovaná hodnota preletu a príznak, že sa má dobiehať ďalej. */
    let mojP = null;
    let medzP = null;
    let hlad = null;
    let casY = 0;
    let bezi = false;
    let posledny = 0;
    const hladko = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* Prelet mieri do prvých troch kariet. Keď si niekto v recenziách posunie
       lištu na ďalšie, tie tri karty odídu nabok — a fotografie by leteli za
       nimi mimo obrazovku. Vtedy sa prelet nespúšťa vôbec: fotografie stoja
       v piatom kroku aj v kartách tak, ako majú. */
    /* Prah je vyšší než jedna medzera medzi kartami: prehliadač si lištu
       so `scroll-snap` sám dorovnáva o pár desiatok pixelov a to ešte
       neznamená, že si niekto listuje ďalšie recenzie. */
    const vedla = () => kolaj.scrollLeft > 40;

    const vratKartu = () => {
      if (panelKroku && panelKroku.dataset.kOdlet !== '0') {
        panelKroku.dataset.kOdlet = '0';
        panelKroku.style.removeProperty('--k-odlet');
      }
    };

    const vypni = () => {
      vratKartu();
      mojP = null;
      hlad = null;
      kusy.forEach((k) => {
        if (k.letí !== 'vyp') {
          k.scena.style.display = 'none';
          k.slot.style.visibility = '';
          k.zdroj.style.visibility = '';
          k.kp = '1'; k.karta.style.setProperty('--k-p', '1');
          k.letí = 'vyp';
        }
      });
    };

    const zmer = () => {
      ceka = false;
      const vh = window.innerHeight || 1;
      if (vedla()) { vypni(); return; }
      if (window.innerWidth < 1000) {
        vratKartu();
        mojP = null;
        kusy.forEach((k) => {
          if (k.letí !== false) {
            k.scena.style.display = 'none';
            k.slot.style.visibility = '';
            k.zdroj.style.visibility = '';
            k.kp = null; k.karta.style.removeProperty('--k-p');
            k.letí = false;
          }
        });
        return;
      }

      /* Dráha je bežný príchod sekcie oknom — nič sa nedrží, nič nepribúda.
         Pri nule je sekcia recenzií ešte obrazovku pod okrajom a fotografie
         ležia presne na svojich miestach v piatom kroku; pri jednotke sú
         karty v hornej tretine okna a fotografie v nich.

         Začiatok je presne tam, kde sa postup prestáva držať pod hlavičkou
         a začne odchádzať hore — dovtedy fotografie stoja na mieste v piatom
         kroku. Dráha je dlhšia než vzdialenosť, ktorú majú fotografie na
         stránke prekonať, takže na obrazovke celý čas mierne stúpajú a nikdy
         sa neotočia späť. */
      const r = zoznam.getBoundingClientRect();
      /* Odmerané na úvode pri okne 900 px: piaty krok je prilepený pod
         hlavičkou (fotografie na 108 px) dovtedy, kým je zoznam recenzií
         zhruba 1,15 obrazovky pod okrajom. Až vtedy sa odlepí a začne
         odchádzať hore. Presne tam musí prelet začať — pri pôvodnom začiatku
         na jednej obrazovke boli fotografie v tej chvíli už 20 px nad horným
         okrajom okna a prelet sa rozbiehal mimo obrazovky. Koniec je tam, kde
         karty recenzií dosadnú do hornej tretiny okna. Pri týchto hraniciach
         idú fotografie po obrazovke 120 → 200 px, teda stále mierne nadol,
         nikdy nie za hlavičku a nikdy sa neotočia. */
      const zaciatok = vh * 1.15;
      const koniec = vh * 0.18;
      let p = orez((zaciatok - r.top) / (zaciatok - koniec));
      /* Koliesko myši posúva stránku po skokoch — surová hodnota z polohy
         scrollu preto fotografie posúvala tiež skokom. Vykresľovaná hodnota
         teraz beží za cieľovou vlastným tempom, takže prelet plynie aj vtedy,
         keď scroll prichádza po stovkách pixelov. Pri obmedzenom pohybe sa
         nedohaňa nič — tam má byť pohyb čo najkratší. */
      if (hladko) {
        /* Doťahovanie podľa uplynulého času (časová konštanta 110 ms), nie
           podľa počtu snímok. Pevný podiel na snímok bežal na rýchlom
           monitore inak než na pomalom a keď prehliadač snímok vynechal,
           fotografia poskočila o celý zameškaný kus naraz. */
        const teraz = performance.now();
        const dt = posledny ? Math.min(64, teraz - posledny) : 16;
        posledny = teraz;
        if (mojP === null) { mojP = p; medzP = p; }
        medzP += (p - medzP) * (1 - Math.exp(-dt / 85));
        const rozdiel = medzP - mojP;
        if (Math.abs(p - mojP) < 0.0006) { mojP = p; medzP = p; }
        else { mojP += rozdiel * (1 - Math.exp(-dt / 85)); bezi = true; }
        p = mojP;
      }
      /* Kým nie je načítaná každá z troch kópií, prelet nebeží: fotografie
         ostávajú v piatom kroku a v kartách recenzií tam, kde majú byť. */
      const pripravene = kusy.every((k) => k.kopia.complete && k.kopia.naturalWidth > 0);
      if (!pripravene) p = 0;
      /* Postup je rovnomerný, zámerne bez zrýchlenia v strede. Fotografie
         majú na stránke prekonať menšiu vzdialenosť, než akú medzitým
         odscrolluje okno — pri rovnomernom postupe preto na obrazovke stále
         mierne stúpajú a nikdy sa neotočia späť. Akékoľvek zrýchlenie v
         strede by ich na chvíľu poslalo nadol a to je presne to knísanie,
         ktoré na predchádzajúcej podobe rušilo. */
      const A = 0.16;
      const e = p < A ? p * p / (2 * A * (1 - A)) : p > 1 - A ? 1 - (1 - p) * (1 - p) / (2 * A * (1 - A)) : (p - A / 2) / (1 - A);

      const letí = p > 0.001 && p < 0.999;
      /* Najprv sa všetko odmeria a až potom sa všetko zapíše. Keď sa čítanie
         a zápis striedali v jednom cykle, prehliadač musel po každom zápise
         prepočítať rozloženie znova, aby vedel odpovedať na ďalšie meranie —
         tri také prepočty v každom snímku boli hlavný dôvod, prečo scroll
         v tejto časti stránky poskakoval. */
      const merania = letí ? kusy.map((k) => ({
        d: k.slot.getBoundingClientRect(),
        z: k.zdroj.getBoundingClientRect()
      })) : null;

      /* Koliesko posunie stránku skokom a s ňou obe miesta, medzi ktorými
         fotografie letia. Ich poloha na obrazovke sa preto vyhladí zvlášť:
         krok stojí prilepený, takže sa fotografia z neho odlepí zľahka
         a neposkočí so stránkou. Na oboch koncoch sedí presne. */
      const tt = performance.now(), dts = Math.min(64, Math.max(0, tt - (casY || tt)));
      casY = tt;
      let sklz = 0;
      if (!letí) hlad = null;
      else {
        const zt = merania[0].z.top, dt0 = merania[0].d.top;
        if (!hlad) hlad = { z1: zt, z2: zt, d1: dt0, d2: dt0 };
        const f = 1 - Math.exp(-dts / 70);
        hlad.z1 += (zt - hlad.z1) * f; hlad.z2 += (hlad.z1 - hlad.z2) * f;
        hlad.d1 += (dt0 - hlad.d1) * f; hlad.d2 += (hlad.d1 - hlad.d2) * f;
        const oz = hlad.z2 - zt, od = hlad.d2 - dt0;
        if (Math.abs(oz) > 0.3 || Math.abs(od) > 0.3) bezi = true;
        sklz = Math.max(-140, Math.min(140, oz * (1 - e) + od * e)) * Math.min(1, 25 * p, 6 * (1 - p));
      }

      /* Fotografie odlietajú z piateho kroku, ale samotná karta kroku ostáva
         ešte dlho na obrazovke — a s prázdnymi rámčekmi po fotografiách
         vyzerá pokazene. Karta sa preto počas preletu vytráca. */
      const odlet = orez(p / 0.26).toFixed(3);
      if (panelKroku && panelKroku.dataset.kOdlet !== odlet) {
        panelKroku.dataset.kOdlet = odlet;
        panelKroku.style.setProperty('--k-odlet', odlet);
      }

      kusy.forEach((k, i) => {
        /* Karta sa objavuje pod fotografiou v poslednej tretine presunu,
           takže fotografia dosadá na hotovú recenziu, nie do prázdna.
           Zapisuje sa len pri zmene — každý zápis do karty je prepočet
           štýlu vnútri posuvnej lišty a tá si po ňom dorovnáva polohu. */
        const kp = orez((p - 0.55) / 0.4).toFixed(3);
        if (k.kp !== kp) { k.kp = kp; k.karta.style.setProperty('--k-p', kp); }

        if (!letí) {
          posledny = 0;
          if (k.letí !== p) {
            k.scena.style.display = 'none';
            k.slot.style.visibility = p >= 0.999 ? '' : 'hidden';
            k.zdroj.style.visibility = p >= 0.999 ? 'hidden' : '';
            k.letí = p;
          }
          return;
        }
        k.letí = p;

        const d = merania[i].d;
        const z = merania[i].z;
        if (!d.width || !z.width) return;

        /* Rozmer sa nastaví len vtedy, keď sa naozaj zmenil — inak by sa
           rozloženie prepočítavalo v každom snímku a obraz by sa chvel. */
        if (Math.abs(d.width - k.w) > 0.5 || Math.abs(d.height - k.h) > 0.5) {
          k.w = d.width;
          k.h = d.height;
          k.scena.style.width = d.width.toFixed(1) + 'px';
          k.scena.style.height = d.height.toFixed(1) + 'px';
        }
        k.scena.style.display = 'block';
        k.slot.style.visibility = 'hidden';
        k.zdroj.style.visibility = 'hidden';

        /* Prvá fotografia v piatom kroku je vysoká (cez dva riadky), karta
           recenzie má pomer 4 : 3. Rovnomerná mierka podľa šírky jej preto
           hneď na začiatku letu zmenila tvar — skrátila sa o tretinu a bočné
           fotografie sa cez seba prekryli. Teraz sa šírka aj výška
           prelínajú zvlášť: scéna sa zmenší tak, aby obdĺžnik pokryla
           (ako `object-fit: cover`), a orez (clip-path) z nej nechá presne
           ten obdĺžnik, ktorý má byť v tej chvíli vidieť. Na začiatku je to
           tvar fotografie v kroku, na konci tvar karty — bez skoku. */
        /* Fotografie vyrážajú s odstupom. Dve z pravého stĺpca kroku stoja
           pod sebou a v recenziách majú stáť vedľa seba; keď leteli naraz,
           spodná prešla cez hornú. Spodná preto počká, kým horná odíde. */
        /* Najprv sa fotografie rozídu do strán a zmenia veľkosť, zvislo idú
           rovnomerne. Tretia sa drží pod druhou, kým jej neuvoľní miesto,
           a až potom sa s ňou zarovná: nikdy sa neprekryjú. */
        const q = orez(e / 0.6), ex = q * q * (3 - 2 * q);
        const x = medzi(z.left, d.left, ex);
        const sir = medzi(z.width, d.width, ex);
        const vys = medzi(z.height, d.height, ex);
        let y = medzi(z.top, d.top, e);
        if (i === 2) {
          const zz = merania[1].z, dd = merania[1].d;
          const q2 = orez((e - 0.56) / 0.44), s2 = q2 * q2 * (3 - 2 * q2);
          const medzera = z.top - zz.top - zz.height;
          y = medzi(zz.top, dd.top, e) + (medzi(zz.height, dd.height, ex) + medzera) * (1 - s2) + (d.top - dd.top) * s2;
        }
        y += sklz;
        const m = Math.max(sir / k.w, vys / k.h);
        const ox = (k.w - sir / m) / 2;
        const oy = (k.h - vys / m) / 2;
        const zaobl = (k.r / m).toFixed(2);
        k.scena.style.clipPath = 'inset(' + oy.toFixed(2) + 'px ' + ox.toFixed(2) + 'px round ' + zaobl + 'px)';
        k.scena.style.transform =
          'translate3d(' + (x - ox * m).toFixed(2) + 'px,' + (y - oy * m).toFixed(2) + 'px,0) scale(' + m.toFixed(4) + ')';
      });
    };

    const naplan = () => { if (!ceka) { ceka = true; requestAnimationFrame(krok); } };
    function krok() {
      bezi = false;
      zmer();
      if (bezi) { ceka = true; requestAnimationFrame(krok); }
    }
    window.addEventListener('scroll', naplan, { passive: true });
    window.addEventListener('resize', naplan, { passive: true });
    kolaj.addEventListener('scroll', naplan, { passive: true });
    zmer();
  }

  /* --- Popis otázok ide s vami, ale úmerne --------------------------------
     Ľavý panel s nadpisom a telefónom stál v strede a pri dlhom zozname
     otázok ostal na mieste, kým človek čítal dvanásť odpovedí pod sebou.

     Text v paneli sa teraz posúva presne o toľko, o koľko odscrolluje zoznam
     — teda úmerne, nie skokom — a zastaví, keď dosiahne spodok panela. Hore
     pri prvej otázke je hore, pri poslednej dole.

     Robí to skript posunom, nie `position: sticky`: posun je jeden údaj,
     ktorý sa dá presne ohraničiť, takže panel nikdy nevyjde zo svojej plochy.
     Panel má vlastnú farebnú plochu, preto sa hýbe jeho obsah, nie on sám. */

  /* --- Súhlas s meraním ---------------------------------------------------
     Vlastnú lištu tu nemáme. Cookie lištu rieši platené rozšírenie na strane
     obchodu; dve lišty vedľa seba by si odporovali a návštevník by nevedel,
     ktorá platí. Google Consent Mode v hlavičke ostáva a kým ho niekto
     nepovolí, sú všetky kategórie zamietnuté: Tag Manager sa načíta, ale
     žiadna značka nesmie zapisovať do prehliadača. */
  /* --- Video v úvode ------------------------------------------------------
     Fotografia ostáva v značke aj naďalej: nesie alternatívny text, načíta sa
     prvá a je to ona, čo prehliadač meria ako najväčší prvok. Video sa na ňu
     položí až keď sa naozaj rozbehne, takže úvod nikdy nebliká na prázdno.
     Nepustí sa pri obmedzenom pohybe, pri zapnutom šetrení dát ani na pomalom
     pripojení — dve megabajty nemá zmysel ťahať cez EDGE. Keď úvod odscrolluje
     z obrazovky, video sa zastaví, aby zbytočne nekreslilo. */
  /* --- Dopyt: poďakovanie namiesto odchodu na e-shop -----------------------
     Formulár posiela dáta do Shopify na koverta.sk. Doteraz to znamenalo, že
     prehliadač odišiel preč a zákazník skončil na cudzej stránke bez toho,
     aby vedel, čo bude ďalej. Odoslanie teraz ide cez skrytý rám — je to ten
     istý skutočný POST vrátane príloh —, stránka ostáva a na mieste formulára
     sa objaví poďakovanie s postupom.

     Keby skript nebežal, formulár sa odošle tak ako predtým. Nič sa nestratí. */
  /* --- Dopyt: nikdy nesľúbiť to, čo sa nedá overiť -----------------------
     Formulár posiela na koverta.sk, teda na iný pôvod, než z ktorého beží
     stránka. Stav odpovede sa preto prečítať nedá.

     Predtým tu bol skrytý rám a šesťsekundová poistka, ktorá po uplynutí
     ukázala poďakovanie aj vtedy, keď odoslanie zlyhalo. Rám je na to
     nepoužiteľný: pri výpadku siete doň prehliadač vloží vlastnú chybovú
     stránku a ohlási `load` presne tak, ako pri úspechu. Overené meraním —
     oba prípady sa správali rovnako, takže zákazník videl poďakovanie aj
     vtedy, keď dopyt nikam nedošiel.

     Namiesto rámu ide odoslanie cez `fetch` v režime `no-cors`. Stav
     odpovede je aj tak neviditeľný, ale rozdiel, na ktorom záleží, sa
     zachytiť dá: keď požiadavka k serveru nedôjde, sľub sa odmietne. Typ
     `multipart/form-data` je v tomto režime povolený, takže prílohy idú
     s dopytom ako predtým.

     Poďakovanie preto netvrdí, že dopyt máme u seba — len že sme ho odoslali
     a čo má nasledovať. Keď odoslanie zlyhá alebo trvá dlhšie než dvadsať
     sekúnd, ukáže sa stav chyby s telefónom, nie poďakovanie.

     Bez skriptu ostáva formulár obyčajným POSTom na koverta.sk a odpoveď
     vykreslí server sám. */
  /* Hľadanie, ktoré nič nenašlo, vedie na kontakt s `?hladane=`. Výraz sa
     dopíše do správy, aby ho človek nemusel písať druhýkrát a aby sme vedeli,
     čo na webe hľadal a nenašiel. */
  function predvyplnHladane(root) {
    let vyraz = '';
    try { vyraz = new URLSearchParams(window.location.search).get('hladane') || ''; } catch (e) { return; }
    vyraz = vyraz.trim().slice(0, 120);
    if (!vyraz) return;
    root.querySelectorAll('form[data-k-dopyt] [name="contact[body]"]').forEach((pole) => {
      if (pole.value.trim()) return;
      pole.value = 'Hľadal som na webe „' + vyraz + '" a nenašiel som to. Viete mi poradiť?';
    });
  }

  function initDopyt(root) {
    /* ─────────────────────────────────────────────────────────────────────
       Kam sa posielajú dopyty.

       Prázdna hodnota znamená, že web nemá server, ktorý by POST prijal —
       stránky bežia ako statické súbory a statický hosting formulár spracovať
       nevie. V tom stave formulár nič nepredstiera: po kliknutí otvorí poštu
       s hotovým dopytom a povie to na rovinu.

       Keď pribudne adresa, ktorá POST prijíma (vlastný endpoint alebo služba
       na formuláre), stačí ju vpísať sem. Podmienka je jediná: musí byť na
       koverta.sk alebo posielať hlavičky CORS, inak sa nedá prečítať, či
       odoslanie prešlo, a formulár by opäť len hádal.
       ───────────────────────────────────────────────────────────────────── */
    const SERVER = window.KV_DOPYT_ENDPOINT || 'https://koverta-formular.vercel.app/api/dopyt';

    const nacitajBase64 = (subor) => new Promise((resolve, reject) => {
      const citac = new FileReader();
      citac.onload = () => resolve(String(citac.result || '').split(',')[1] || '');
      citac.onerror = () => reject(new Error('Súbor sa nepodarilo načítať.'));
      citac.readAsDataURL(subor);
    });

    /* Fotky z telefónu mávajú 5–12 MB. Pred odoslaním ich zmenšíme na
       rozumných 1600 px; návrh z nich zostane čitateľný a požiadavka sa
       zmestí do limitu serverovej funkcie. Server prijme len JPG, PNG, WebP,
       HEIC a PDF, preto sa iný obrázok (GIF, AVIF, BMP…) prevedie na JPG
       vždy. PDF nemeníme. */
    const zmensiFotku = async (subor) => {
      if (!/^image\//i.test(subor.type) || !('createImageBitmap' in window)) return subor;
      const beznyTyp = /^image\/(jpeg|png|webp|hei[cf])$/i.test(subor.type);
      if (beznyTyp && subor.size < 650000) return subor;
      let obrazok;
      try { obrazok = await createImageBitmap(subor); } catch (e) { return subor; }
      const pomer = Math.min(1, 1400 / Math.max(obrazok.width, obrazok.height));
      const platno = document.createElement('canvas');
      platno.width = Math.max(1, Math.round(obrazok.width * pomer));
      platno.height = Math.max(1, Math.round(obrazok.height * pomer));
      platno.getContext('2d').drawImage(obrazok, 0, 0, platno.width, platno.height);
      if (obrazok.close) obrazok.close();
      const blob = await new Promise((resolve) => platno.toBlob(resolve, 'image/jpeg', .78));
      if (!blob) return subor;
      const meno = subor.name.replace(/\.[^.]+$/, '') + '.jpg';
      return new File([blob], meno, { type: 'image/jpeg', lastModified: subor.lastModified });
    };

    const LIMIT_PRILOH = 4;
    const suboryDopytu = (f) => [...f.querySelectorAll('input[type="file"]')]
      .flatMap((i) => [...(i.files || [])]);
    const pripravPrilohy = async (f) => {
      const subory = suboryDopytu(f);
      if (subory.length > LIMIT_PRILOH) throw new Error('Najviac 4 prílohy.');
      const vysledok = [];
      let spolu = 0;
      for (const povodny of subory) {
        const subor = await zmensiFotku(povodny);
        spolu += subor.size;
        if (subor.size > 2500000 || spolu > 2800000) {
          throw new Error('Fotky boli príliš veľké na odoslanie cez formulár.');
        }
        vysledok.push({ filename: subor.name, contentType: subor.type || 'application/octet-stream', content: await nacitajBase64(subor) });
      }
      return vysledok;
    };

    const formulare = root.querySelectorAll('form[data-k-dopyt]');
    if (!formulare.length) return;
    if (typeof window.fetch !== 'function' || typeof window.FormData !== 'function') return;

    formulare.forEach((f) => {
      if (f.dataset.kReady === 'true') return;
      f.dataset.kReady = 'true';
      const poliaPriloh = [...f.querySelectorAll('input[type="file"]')];
      const spravaPriloh = document.createElement('p');
      spravaPriloh.className = 'kh-field__hint';
      spravaPriloh.setAttribute('role', 'status');
      spravaPriloh.hidden = true;
      spravaPriloh.dataset.kPrilohyStav = '';
      if (poliaPriloh.length) {
        const kotva = poliaPriloh[0].closest('.kh-field') || poliaPriloh[0];
        kotva.insertAdjacentElement('afterend', spravaPriloh);
      }
      const skontrolujPrilohy = () => {
        const pocet = suboryDopytu(f).length;
        spravaPriloh.hidden = pocet <= LIMIT_PRILOH;
        spravaPriloh.textContent = spravaPriloh.hidden ? '' : 'Vybrali ste ' + pocet
          + ' príloh. Formulár prijíma najviac ' + LIMIT_PRILOH + '. Vyberte ich znova.';
        return spravaPriloh.hidden;
      };
      /* Až po orezaní na 4 fotky (kvObmedzPrilohy v inom poslucháčovi). */
      poliaPriloh.forEach((pole) => pole.addEventListener('change', () => window.setTimeout(skontrolujPrilohy, 0)));
      f.addEventListener('reset', () => window.setTimeout(skontrolujPrilohy, 0));
      if (!f.querySelector('[name="website"]')) {
        const pasca = document.createElement('label');
        pasca.className = 'kh-form__pasca';
        pasca.setAttribute('aria-hidden', 'true');
        pasca.innerHTML = '<span>Webová stránka</span><input name="website" type="text" tabindex="-1" autocomplete="off">';
        f.appendChild(pasca);
      }
      if (!f.querySelector('[name="startedAt"]')) {
        const zaciatok = document.createElement('input');
        zaciatok.type = 'hidden'; zaciatok.name = 'startedAt'; zaciatok.value = String(Date.now());
        f.appendChild(zaciatok);
      }
      const dakujem = f.parentElement.querySelector('[data-k-dakujem]');
      if (!dakujem) return;
      const chyba = f.parentElement.querySelector('[data-k-chyba]');

      /* Nadpis sekcie („Napíšte nám…“) aj jeho výzva by nad poďakovaním
         pôsobili, akoby sa nič neodoslalo — na ten čas odchádzajú tiež. */
      const hlava = f.parentElement.querySelector('.kh-cta__head');
      const tlacidlo = () => f.querySelector('[type="submit"]');
      let bezi = false;

      const zameraj = (panel) => {
        const nadpis = panel.querySelector('.kh-dakujem__nadpis');
        if (nadpis) {
          nadpis.setAttribute('tabindex', '-1');
          nadpis.focus({ preventScroll: true });
        }
        const r = panel.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) {
          panel.scrollIntoView({ behavior: REDUCED.matches ? 'auto' : 'smooth', block: 'center' });
        }
      };

      const uvolni = () => {
        bezi = false;
        const b = tlacidlo();
        if (b) { b.disabled = false; b.classList.remove('je-odosielane'); }
      };

      /* Shopify prijíma z kontaktného formulára len textové polia — vlastný
         formulár na koverta.sk nemá ani `enctype="multipart/form-data"`, ani
         pole na súbor. Prílohy teda odídu z prehliadača, ale k firme nedôjdu.
         Pole na fotky ostáva (majiteľ ho chce), ale zákazníkovi po odoslaní
         povieme pravdu a dáme mu odkaz, ktorým fotky doručí. Riadok sa ukáže
         len vtedy, keď naozaj nejaký súbor vybral. */
      const fotky = dakujem.querySelector('[data-k-fotky]');
      const maSubory = () => [...f.querySelectorAll('input[type="file"]')]
        .some((i) => i.files && i.files.length);

      /* Dopyt prepísaný do e-mailu. Stavia sa z tých istých polí, aké by šli
         na server, takže obe cesty doručia to isté. */
      const doMailu = () => {
        const fd = new FormData(f);
        const hod = (k) => String(fd.get(k) || '').trim();
        const riadky = [];
        const pole = [['contact[Čo rieši]','Čo rieši'],['contact[name]','Meno'],
                      ['contact[phone]','Telefón'],['contact[email]','E-mail'],
                      ['contact[Miesto realizácie]','Miesto realizácie'],
                      ['contact[body]','Správa']];
        pole.forEach(([k, nazov]) => { const v = hod(k); if (v) riadky.push(nazov + ': ' + v); });
        riadky.push('', 'Odoslané zo stránky ' + location.href);
        return 'mailto:obchod@koverta.sk?subject='
          + encodeURIComponent('Dopyt z webu' + (hod('contact[name]') ? ', ' + hod('contact[name]') : ''))
          + '&body=' + encodeURIComponent(riadky.join('\n'));
      };

      const ukaz = (boliSubory) => {
        f.hidden = true;
        if (hlava) hlava.hidden = true;
        if (chyba) chyba.hidden = true;
        if (fotky) fotky.hidden = !boliSubory;
        dakujem.hidden = false;
        zameraj(dakujem);
      };

      /* Stav chyby. Formulár ostáva na stránke aj s vyplnenými poľami, aby
         sa dal odoslať znova bez prepisovania. */
      const zlyhalo = (adresaMailu) => {
        uvolni();
        if (!chyba) return;
        const odkaz = chyba.querySelector('[data-k-mailto]');
        if (odkaz && adresaMailu) odkaz.setAttribute('href', adresaMailu);
        chyba.hidden = false;
        zameraj(chyba);
      };

      /* Panel po odoslaní hovorí presne to, čo sa stalo. Pri e-mailovej ceste
         má iný nadpis aj prvú vetu než pri potvrdenom odoslaní na server. */
      const nadpis = dakujem.querySelector('.kh-dakujem__nadpis');
      const uvod = dakujem.querySelector('.kh-dakujem__text');
      const zalohaOdkaz = dakujem.querySelector('[data-k-mailto]');
      const zalohaBlok = dakujem.querySelector('.kh-dakujem__zaloha');
      const zalohaPopis = zalohaBlok && zalohaBlok.querySelector('span');
      const PRVOTNE = {
        nadpis: nadpis ? nadpis.textContent : '',
        uvod: uvod ? uvod.textContent : '',
        odkaz: zalohaOdkaz ? zalohaOdkaz.textContent : '',
        popis: zalohaPopis ? zalohaPopis.textContent : ''
      };

      const textyPreMail = () => {
        if (nadpis) nadpis.textContent = 'Dopyt máte pripravený v e-maile';
        if (uvod) uvod.textContent = 'Otvorili sme vám poštu s vyplneným dopytom. Stačí e-mail odoslať a máme ho. '
          + 'Ak sa okno neotvorilo, použite odkaz nižšie alebo nám zavolajte. Potom to bude pokračovať takto:';
        if (zalohaOdkaz) zalohaOdkaz.textContent = 'Otvoriť e-mail s dopytom';
        if (zalohaPopis) zalohaPopis.textContent = 'Ide na obchod@koverta.sk. Nič viac dopĺňať netreba.';
      };
      const textySpat = () => {
        if (nadpis) nadpis.textContent = PRVOTNE.nadpis;
        if (uvod) uvod.textContent = PRVOTNE.uvod;
        if (zalohaOdkaz) zalohaOdkaz.textContent = PRVOTNE.odkaz;
        if (zalohaPopis) zalohaPopis.textContent = PRVOTNE.popis;
      };

      f.addEventListener('submit', async (e) => {
        if (bezi) { e.preventDefault(); return; }
        e.preventDefault();
        if (!skontrolujPrilohy()) {
          const priloha = f.querySelector('.kh-priloha') || poliaPriloh[0];
          if (priloha) priloha.focus();
          return;
        }
        bezi = true;
        if (chyba) chyba.hidden = true;
        /* Okno v konfigurátore (kv-ui.js) má vlastnú animáciu a nastaví
           __kvPredDakujem skôr, než formulár odošle. Inak ide okno webu. */
        const anim = typeof window.__kvPredDakujem === 'function' ? null : kvOdosielanie();
        if (anim) window.__kvPredDakujem = () => anim.hotovo();
        const zrusAnim = () => { if (anim) { anim.zrus(); window.__kvPredDakujem = undefined; } };
        const b = tlacidlo();
        if (b) { b.disabled = true; b.classList.add('je-odosielane'); }

        const adresaMailu = doMailu();
        if (zalohaOdkaz) zalohaOdkaz.setAttribute('href', adresaMailu);

        const stop = ('AbortController' in window) ? new AbortController() : null;
        const cakac = window.setTimeout(() => { if (stop) stop.abort(); }, 20000);

        try {
          const fd = new FormData(f);
          const hod = (k) => String(fd.get(k) || '').trim();
          /* Fotky nikdy nezastavia dopyt: keď sa nedajú pripojiť (priveľké,
             nečitateľný formát), dopyt odíde bez nich a zákazník dostane
             pokyn poslať ich e-mailom. */
          let prilohy = [], prilohyChyba = '';
          try { prilohy = await pripravPrilohy(f); } catch (e) { prilohyChyba = (e && e.message) || 'Fotky sa nepodarilo pripojiť.'; }
          const telo = {
            typ: hod('contact[Čo rieši]'), meno: hod('contact[name]'),
            telefon: hod('contact[phone]'), email: hod('contact[email]'),
            miesto: hod('contact[Miesto realizácie]'), sprava: hod('contact[body]'),
            suhlas: hod('contact[Súhlas]'), website: hod('website'),
            startedAt: Number(hod('startedAt')) || 0, stranka: location.href,
            zdrojNavstevy: kvZdrojNavstevy(),
            prilohy,
            /* Prehliadač riadený programom (testy, roboty) — server taký
               dopyt neposiela e-mailom, aby nevyčerpal denný limit. */
            automat: navigator.webdriver === true
          };
          /* Na lokálnom serveri (testy, agenti, vývoj) sa dopyt nikdy
             neodošle do ostrého servera — každý beh testu inak poslal obchodu
             skutočný e-mail a vyčerpal denný limit Resendu. Odoslanie sa len
             zapíše do window.__kvDopytSkusobny a pokračuje sa ako po úspechu.
             Kto chce lokálne skúšať skutočný server, nastaví
             window.KV_DOPYT_ENDPOINT. */
          const skusobne = !window.KV_DOPYT_ENDPOINT
            && /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\])$/.test(location.hostname);
          if (skusobne) (window.__kvDopytSkusobny = window.__kvDopytSkusobny || []).push(telo);
          const odpoved = skusobne ? { ok: true, status: 200 } : await fetch(SERVER, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(telo),
            signal: stop ? stop.signal : undefined
          });
          window.clearTimeout(cakac);
          if (!odpoved.ok) throw new Error('HTTP ' + odpoved.status);
          /* Len potvrdený dopyt: server odpovedal 2xx. Chyba, výpadok siete
             ani náhradná e-mailová cesta sa nerátajú. */
          const ciastocnyDopyt = Boolean(prilohyChyba && fotky);
          /* Ďakovná stránka: konverziu podľa adresy vie merať aj ten, kto
             nečíta dataLayer. `contact_posted=true` je ten istý znak, aký
             posiela kontaktný formulár Shopify. Odchádza sa, až keď GTM
             udalosť spracuje, najneskôr po 1,5 s. */
          let odisiel = false;
          const nadakujem = () => {
            if (odisiel) return;
            odisiel = true;
            const cesta = kvCesta('./dakujeme/');
            const koren = ((document.querySelector('link[rel="stylesheet"][href*="koverta-2026"][href*=".css"]') || {}).getAttribute
              ? document.querySelector('link[rel="stylesheet"][href*="koverta-2026"][href*=".css"]').getAttribute('href') : '')
              .replace(/assets\/koverta-2026(?:-[a-z-]+)?\.css.*$/, '') || './';
            const chod = () => window.location.assign((cesta.charAt(0) === '/' ? cesta : koren + 'dakujeme/') + '?contact_posted=true');
            /* Okno dopytu v konfigurátore (kv-ui.js) dohrá animáciu odoslania
               a až potom sa ide na ďakovnú stránku — najneskôr po 9 s. Meranie
               sa tým nemení: udalosť už prebehla, adresa ďakovnej stránky tiež
               ostáva rovnaká. */
            const pockaj = typeof window.__kvPredDakujem === 'function' ? window.__kvPredDakujem(f) : null;
            if (pockaj && typeof pockaj.then === 'function') {
              let raz = false;
              const dalej = () => { if (raz) return; raz = true; chod(); };
              pockaj.then(dalej, dalej);
              window.setTimeout(dalej, 9000);
            } else chod();
          };
          /* Poďakovanie je len jedno — na ďakovnej stránke. Panel vo formulári
             sa pred odchodom neukazuje (predtým blikli dve poďakovania za
             sebou); tlačidlo ostane „odosiela sa“, kým stránka neodíde. Keď
             sa návštevník vráti späť, uvidí panel, že dopyt prišiel. */
          if (!ciastocnyDopyt) window.addEventListener('pageshow', (ev) => { if (ev.persisted) { uvolni(); textySpat(); ukaz(false); } }, { once: true });
          // Jedno miesto merania po potvrdení serverom. Pri chybe príloh
          // sa návštevník nepresmeruje; potvrdený dopyt sa stále započíta.
          kvMeraj('dopyt_odoslany', { dopyt_typ: telo.typ || 'neuvedené',
            ...(ciastocnyDopyt ? {} : { eventCallback: nadakujem, eventTimeout: 1500 }) });
          if (ciastocnyDopyt) {
            zrusAnim();
            uvolni();
            textySpat();
            ukaz(true);
            /* Dopyt prišiel, fotky nie: zostaneme na stránke a povieme to. */
            const veta = fotky.firstChild && fotky.firstChild.nodeType === 3 ? fotky.firstChild : null;
            const text = prilohyChyba + ' Dopyt sme prijali, fotky nám prosím pošlite e-mailom. ';
            if (veta) veta.textContent = text; else fotky.insertBefore(document.createTextNode(text), fotky.firstChild);
            return;
          }
          window.setTimeout(nadakujem, 1600);
        } catch (err) {
          window.clearTimeout(cakac);
          zrusAnim();
          /* Aj neúspech sa zmeria (bez osobných údajov), aby sa výpadok
             servera dal v GA4 spočítať — predtým bol vidieť len úspech. */
          try { kvMeraj('dopyt_zlyhal', { dopyt_typ: String(new FormData(f).get('contact[Čo rieši]') || 'neuvedené'), dopyt_chyba: String((err && err.message) || 'neznáma').slice(0, 60) }); } catch (_) {}
          zlyhalo(adresaMailu);
          const popis = chyba && chyba.querySelector('.kh-dakujem__text');
          if (popis && err && /Priložiť|Prílohy/.test(err.message || '')) popis.textContent = err.message;
        }
      });

      const spat = chyba && chyba.querySelector('[data-k-spat]');
      if (spat) spat.addEventListener('click', () => {
        chyba.hidden = true;
        f.scrollIntoView({ behavior: REDUCED.matches ? 'auto' : 'smooth', block: 'start' });
        const prve = f.querySelector('input:not([type="hidden"]), textarea, select');
        if (prve) prve.focus({ preventScroll: true });
      });

      const znova = dakujem.querySelector('[data-k-znova]');
      if (znova) znova.addEventListener('click', () => {
        dakujem.hidden = true;
        if (hlava) hlava.hidden = false;
        f.hidden = false;
        f.reset();
        uvolni();
        f.scrollIntoView({ behavior: REDUCED.matches ? 'auto' : 'smooth', block: 'start' });
      });
    });
  }

  /* --- Vlastný popup dopytu ---------------------------------------------
     Používa presne ten istý formulár, ktorý je súčasťou stránky. Neexistuje
     teda druhá kópia polí ani cudzí app launcher. Pri vypnutom JavaScripte
     ostane formulár normálne v kontaktnej sekcii. */
  /* Formulár dopytu je malý, ako pri veľkých značkách: meno, telefón,
     e-mail a nepovinná správa. Záujem sa nepýta, keď ho stránka pozná,
     obec patrí do správy a fotky sú len nenápadný odkaz. Markup na stránkach
     ostáva kvôli fungovaniu bez JavaScriptu, zjednoduší sa až tu. */
  function zjednodusFormular(form) {
    if (!form || form.dataset.kJednoduchy === 'true') return;
    form.dataset.kJednoduchy = 'true';
    form.classList.add('kh-form--jednoduchy');
    const zaujem = form.querySelector('select[name="contact[Čo rieši]"]');
    const zaujemPole = zaujem && zaujem.closest('.kh-field');
    if (zaujemPole && zaujem.querySelector('option[selected]')) zaujemPole.hidden = true;
    /* Miesto realizácie a e-mail sú nepovinné doplnkové údaje. */
    const nepovinne = (pole, text) => {
      const nazov = pole && pole.closest('.kh-field') && pole.closest('.kh-field').querySelector(':scope > span');
      if (nazov) nazov.innerHTML = text + ' <small class="kh-nepovinne">nepovinné</small>';
    };
    const miesto = form.querySelector('input[name="contact[Miesto realizácie]"]');
    if (miesto) { miesto.required = false; miesto.placeholder = 'Obec'; nepovinne(miesto, 'Miesto realizácie'); }
    const sprava = form.querySelector('textarea[name="contact[body]"]');
    if (sprava) {
      sprava.rows = 2;
      sprava.placeholder = 'Rozmer alebo čo chcete zastrešiť';
      const nazov = sprava.closest('.kh-field') && sprava.closest('.kh-field').querySelector(':scope > span');
      if (nazov) nazov.textContent = 'Správa';
    }
    const subor = form.querySelector('input[type="file"]');
    const suborPole = subor && subor.closest('.kh-field');
    if (suborPole) {
      suborPole.classList.add('kh-field--priloha');
      const tlac = document.createElement('button');
      tlac.type = 'button';
      tlac.className = 'kh-priloha';
      tlac.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m20 11.5-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4L15 7.1" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Priložiť fotky miesta</span>';
      tlac.addEventListener('click', () => subor.click());
      subor.addEventListener('change', () => {
        const limit = kvObmedzPrilohy(subor);
        const n = subor.files ? subor.files.length : 0;
        tlac.querySelector('span').textContent = n ? 'Priložené fotky: ' + n + (limit ? ' (najviac 4)' : '') : 'Priložiť fotky miesta';
      });
      form.addEventListener('reset', () => window.setTimeout(() => { tlac.querySelector('span').textContent = 'Priložiť fotky miesta'; }, 0));
      suborPole.parentNode.insertBefore(tlac, suborPole);
    }
    /* Povinné sú len meno a telefón. E-mail je nepovinný a súhlas netreba
       odklikávať: odoslanie je súhlas, text pod tlačidlom to hovorí. */
    const email = form.querySelector('input[name="contact[email]"]');
    if (email) {
      email.required = false;
      nepovinne(email, 'E-mail');
    }
    /* Povinné polia majú hviezdičku. Čítačka povinnosť ohlási z `required`,
       hviezdička je len pre oko. */
    form.querySelectorAll('.kh-field input[required], .kh-field textarea[required]').forEach((pole) => {
      const nazov = pole.closest('.kh-field').querySelector(':scope > span');
      if (!nazov || nazov.querySelector('.kh-povinne')) return;
      const hviezda = document.createElement('span');
      hviezda.className = 'kh-povinne';
      hviezda.setAttribute('aria-hidden', 'true');
      hviezda.textContent = ' *';
      nazov.appendChild(hviezda);
    });
    const suhlasPole = form.querySelector('.kh-form__suhlas');
    const suhlas = suhlasPole && suhlasPole.querySelector('span');
    const suhlasBox = suhlasPole && suhlasPole.querySelector('input[type="checkbox"]');
    if (suhlasBox) { suhlasBox.required = false; suhlasBox.defaultChecked = true; suhlasBox.checked = true; suhlasBox.hidden = true; }
    if (suhlas) {
      /* Modal kopíruje už zjednodušený formulár. Poradie odkazov je v ňom
         opačné než v pôvodnom HTML, preto sa vyberajú podľa významu. */
      const odkazy = [...suhlas.querySelectorAll('a')];
      const najdiOdkaz = (vyznam) => {
        const a = odkazy.find((x) => vyznam.test(x.textContent + ' ' + x.getAttribute('href')));
        return a ? a.getAttribute('href') : '#';
      };
      suhlas.innerHTML = 'Odoslaním súhlasíte so <a href="' + najdiOdkaz(/spracovan|ochran|sukrom|údaj|udaj|privacy/i) + '">spracovaním údajov</a> a <a href="' + najdiOdkaz(/podmien|terms/i) + '">podmienkami</a>.';
      suhlasPole.classList.add('kh-form__suhlas--text');
      const odoslat = form.querySelector('.kh-form__submit');
      if (odoslat) odoslat.after(suhlasPole);
    }
    const tlacidlo = form.querySelector('[type="submit"]');
    if (tlacidlo && !tlacidlo.dataset.kText) {
      tlacidlo.dataset.kText = 'true';
      tlacidlo.firstChild.textContent = 'Získať cenovú ponuku ';
    }
  }

  /* --- Dopyt: na stránke aj v okne ------------------------------------
     Na stránke ostáva formulár priamo v sekcii (malý, dá sa vyplniť hneď).
     Tlačidlá „cenová ponuka“ otvárajú okno s jeho kópiou, aby človek
     nemusel scrollovať na koniec stránky. */
  function initDopytModal(root) {
    const form = root.querySelector('form[data-k-dopyt]');
    const karta = form && form.closest('.kh-cta__card');
    const sekcia = karta && karta.closest('.kh-cta');
    if (!form || !karta || !sekcia || document.querySelector('[data-k-dopyt-modal]')) return;
    zjednodusFormular(form);

    const modal = document.createElement('div');
    modal.className = 'kh-modal';
    modal.hidden = true;
    modal.setAttribute('data-k-dopyt-modal', '');
    modal.innerHTML = '<div class="kh-modal__pozadie" data-k-modal-close></div>' +
      '<section class="kh-modal__okno" role="dialog" aria-modal="true" aria-labelledby="kModalTitle">' +
      '<header class="kh-modal__hlava"><div><h2 id="kModalTitle">Získajte ponuku šitú na mieru</h2>' +
      '<p>Stačí meno a telefón.</p></div>' +
      '<button class="kh-modal__zavriet" type="button" data-k-modal-close aria-label="Zavrieť">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke-linecap="round"/></svg></button></header>' +
      '<p class="kh-modal__kontext" hidden></p><div class="kh-modal__telo"></div>' +
      '<p class="kh-modal__tel">Radšej zavoláte? <a href="tel:+421948482266">+421 948 482 266</a></p></section>';
    const kopia = karta.cloneNode(true);
    /* Karta na stránke môže byť práve pred nábehom; kópia v okne musí byť
       viditeľná hneď. */
    [kopia].concat([].slice.call(kopia.querySelectorAll('*'))).forEach((x) => {
      x.classList.remove('a2-caka');
    });
    kopia.querySelectorAll('[id]').forEach((x) => { x.id = x.id + '-okno'; });
    const hlavaKopie = kopia.querySelector('.kh-cta__head');
    if (hlavaKopie) hlavaKopie.remove();
    const formOkno = kopia.querySelector('form[data-k-dopyt]');
    delete formOkno.dataset.kReady;
    delete formOkno.dataset.kJednoduchy;
    formOkno.querySelectorAll('.kh-priloha, [data-k-prilohy-stav]').forEach((x) => x.remove());
    formOkno.querySelectorAll('[name="startedAt"]').forEach((x) => x.remove());
    modal.querySelector('.kh-modal__telo').appendChild(kopia);
    document.body.appendChild(modal);
    zjednodusFormular(formOkno);
    initDopyt(modal);
    /* Rozbaľovací zoznam „Čo riešite?“ je vlastný prvok. Kópia v okne
       nemá jeho obsluhu (cloneNode ju neprenáša), takže bez tohto sa v okne
       nedal otvoriť ani zmeniť. */
    initSelect(modal);
    const vlastnyVyber = formOkno.querySelector('[data-k-select]');
    const nastavVyber = (hodnota) => {
      if (!vlastnyVyber || !hodnota) return;
      const moznosti = [...vlastnyVyber.querySelectorAll('[data-k-select-option]')];
      const h = hodnota.toLowerCase();
      const zhoda = moznosti.find((o) => o.dataset.kSelectOption.toLowerCase() === h)
        || moznosti.find((o) => h.indexOf(o.dataset.kSelectOption.toLowerCase()) === 0 || o.dataset.kSelectOption.toLowerCase().indexOf(h) === 0);
      const vstup = vlastnyVyber.querySelector('[data-k-select-input]');
      const popis = vlastnyVyber.querySelector('[data-k-select-label]');
      if (zhoda) moznosti.forEach((o) => o.setAttribute('aria-selected', String(o === zhoda)));
      const text = zhoda ? zhoda.dataset.kSelectOption : hodnota;
      if (vstup) vstup.value = text;
      if (popis) popis.textContent = text;
    };

    const kontext = modal.querySelector('.kh-modal__kontext');
    const zaujem = formOkno.querySelector('select[name="contact[Čo rieši]"]');
    const zaujemPole = zaujem && zaujem.closest('.kh-field');
    const zaujemSkryty = zaujemPole && zaujemPole.hidden;
    const sprava = formOkno.querySelector('textarea[name="contact[body]"]');

    /* Kto prišiel z produktu, nemusí vyberať záujem ani písať rozmer. */
    const nastavKontext = (spustac) => {
      const k = spustac && spustac.dataset ? spustac.dataset : {};
      /* Produkt ako malá karta: obrázok, názov a pod ním farba s cenou. */
      kontext.textContent = '';
      if (k.kDopytKontext) {
        const casti = k.kDopytKontext.split(' · ');
        if (k.kDopytObrazok) {
          const img = document.createElement('img');
          img.src = k.kDopytObrazok; img.alt = ''; img.width = 64; img.height = 48;
          kontext.appendChild(img);
        }
        const text = document.createElement('span');
        const nazov = document.createElement('strong');
        nazov.textContent = casti[0];
        const detail = document.createElement('small');
        detail.textContent = casti.slice(1).join(' · ');
        text.append(nazov, detail);
        kontext.appendChild(text);
      }
      kontext.hidden = !k.kDopytKontext;
      if (zaujem && k.kDopytZaujem) {
        const moznost = [...zaujem.options].find((o) => o.value === k.kDopytZaujem || o.text === k.kDopytZaujem);
        if (moznost) zaujem.value = moznost.value;
      }
      if (zaujemPole) zaujemPole.hidden = Boolean(k.kDopytZaujem) || zaujemSkryty;
      if (k.kDopytZaujem) nastavVyber(k.kDopytZaujem);
      if (sprava && k.kDopyt && (!sprava.value.trim() || sprava.value === sprava.dataset.kAuto)) {
        sprava.value = k.kDopyt;
        sprava.dataset.kAuto = k.kDopyt;
      }
    };

    const tlacidloZavriet = modal.querySelector('.kh-modal__zavriet');
    let navrat = null;
    let otvorene = false;
    let skrytie = 0;
    let animacia = 0;
    let fokusPola = 0;
    const zavri = () => {
      if (!otvorene) return;
      otvorene = false;
      cancelAnimationFrame(animacia);
      window.clearTimeout(fokusPola);
      modal.classList.remove('is-open');
      document.body.classList.remove('ma-kh-modal');
      skrytie = window.setTimeout(() => { modal.hidden = true; }, REDUCED.matches ? 0 : 220);
      if (navrat && navrat.isConnected) navrat.focus({ preventScroll: true });
    };
    const otvor = (spustac) => {
      nastavKontext(spustac);
      if (otvorene) return;
      otvorene = true;
      window.clearTimeout(skrytie);
      navrat = spustac || document.activeElement;
      modal.hidden = false;
      document.body.classList.add('ma-kh-modal');
      animacia = requestAnimationFrame(() => {
        modal.classList.add('is-open');
        /* Na dotyku zaostríme tlačidlo, aby formulár neotvoril klávesnicu. */
        tlacidloZavriet.focus({ preventScroll: true });
        if (window.matchMedia('(hover: none)').matches) return;
        const prve = formOkno.querySelector('input:not([type="hidden"]):not([type="file"])');
        fokusPola = window.setTimeout(() => {
          if (prve && document.activeElement === tlacidloZavriet) prve.focus({ preventScroll: true });
        }, REDUCED.matches ? 0 : 240);
      });
    };

    modal.querySelectorAll('[data-k-modal-close]').forEach((b) => b.addEventListener('click', zavri));
    /* Formulár priamo na stránke (sekcia #ponuka). Keď ho človek už vidí,
       okno s tým istým formulárom nad ním je zbytočné — stačí doň skočiť. */
    const vstavany = () => {
      const s = document.getElementById('ponuka');
      if (!s || modal.contains(s)) return null;
      const f = s.querySelector('form[data-k-dopyt]');
      return f && f.offsetParent !== null ? f : null;
    };
    const naVstavany = (f, plynulo) => {
      const sekcia = document.getElementById('ponuka');
      const r = sekcia.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight * 0.6) {
        sekcia.scrollIntoView({ behavior: plynulo && !REDUCED.matches ? 'smooth' : 'auto', block: 'start' });
      }
      const prve = f.querySelector('input:not([type="hidden"]):not([type="file"])');
      if (prve && !window.matchMedia('(hover: none)').matches) window.setTimeout(() => prve.focus({ preventScroll: true }), plynulo ? 400 : 0);
    };
    const vidnoVstavany = (f) => {
      const r = f.getBoundingClientRect();
      return r.top < window.innerHeight * 0.85 && r.bottom > window.innerHeight * 0.25;
    };
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href*="#ponuka"], button[data-k-dopyt-open], [data-k-modal-open]');
      if (!a || modal.contains(a) || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const f = vstavany();
      if (f && f.contains(a)) return;
      if (a.matches('.kf__lead a[href]')) {
        const ciel = new URL(a.href, location.href);
        if (ciel.origin !== location.origin || ciel.pathname !== location.pathname || ciel.search !== location.search) return;
        if (f && ciel.hash === '#ponuka') { e.preventDefault(); naVstavany(f, true); return; }
      }
      /* Na kontakte vedie odkaz na #ponuka (napr. z pätičky) na formulár
         na stránke, nie do okna nad ním. */
      const naTutoStranku = /kontakt/.test(location.pathname) && a.tagName === 'A' && a.hash === '#ponuka';
      if (f && (naTutoStranku || vidnoVstavany(f))) { e.preventDefault(); naVstavany(f, true); return; }
      e.preventDefault(); otvor(a);
    });
    document.addEventListener('keydown', (e) => {
      if (otvorene) obsluzKlavesyDialogu(e, modal, zavri);
    });
    if (location.hash === '#ponuka') {
      /* Odkaz z pätičky (…/kontakt#ponuka): prehliadač už zroloval na
         formulár na stránke, okno s rovnakým formulárom by ho prekrylo. */
      const f = vstavany();
      if (f) naVstavany(f, false); else otvor(null);
    }

    /* Okno s dopytom sa samo otvorí najviac raz za návštevu: po 50 s na
       stránke alebo na počítači vtedy, keď myš odchádza z okna. Nie
       v konfigurátore, na kontakte, v košíku, na právnych stránkach, ani
       keď návštevník práve píše do iného formulára alebo je otvorená lišta
       cookies, menu či hľadanie — vtedy to skúsi o chvíľu znova. */
    const KLUC_OKNA = 'kv-okno-dopyt';
    const bezOkna = /konfigurator|kontakt|dakujeme|podmienky|sukromia|reklamac|\/cart|\/checkout/.test(location.pathname)
      || document.querySelector('[data-sp-cfg]');
    let uzBolo = true;
    try { uzBolo = Boolean(sessionStorage.getItem(KLUC_OKNA)); } catch (_) { uzBolo = true; }
    if (bezOkna || uzBolo) return;
    const zacaty = Date.now();
    const prekaza = () => {
      if (!modal.hidden || document.hidden || document.body.classList.contains('ma-kh-modal')) return true;
      // Fokus v chate je vo vnorenom shadow DOM; formuláre dokumentu ho nevidia.
      if (document.documentElement.getAttribute('data-koverta-chat-open') === 'true') return true;
      const akt = document.activeElement;
      if (akt && akt !== document.body && akt.closest && akt.closest('form, [role="dialog"], [aria-modal="true"]')) return true;
      const pise = [...document.querySelectorAll('form input:not([type="hidden"]):not([type="checkbox"]):not([type="file"]), form textarea')]
        .some((x) => !modal.contains(x) && x.value.trim() && x.value !== x.dataset.kAuto);
      if (pise) return true;
      if ([...document.querySelectorAll('.kh-dakujem')].some((x) => !x.hidden && x.offsetParent !== null)) return true;
      const cookies = document.getElementById('cookies-wrapper');
      if (cookies && cookies.offsetParent !== null && getComputedStyle(cookies).display !== 'none') return true;
      return Boolean(document.querySelector('.kv-drawer.is-open, .kv-search.is-open, [data-k-search].is-open'));
    };
    const skus = () => {
      try { if (sessionStorage.getItem(KLUC_OKNA)) return; } catch (_) { return; }
      if (prekaza()) { window.setTimeout(skus, 15000); return; }
      try { sessionStorage.setItem(KLUC_OKNA, '1'); } catch (_) { return; }
      otvor(null);
    };
    window.setTimeout(skus, 50000);
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      document.addEventListener('mouseout', (e) => {
        if (e.relatedTarget || e.clientY > 0 || Date.now() - zacaty < 10000) return;
        skus();
      });
    }
  }

  /* --- Krátka slučka vnútri obsahu ---------------------------------------
     Pohyb lamiel sa fotografiou vysvetliť nedá — otočná strecha je pohyb.
     Klip je pôvodný, tri sekundy, bez zvuku a v slučke. Sťahuje sa až vtedy,
     keď sa karta priblíži k oknu, a zastaví sa, len čo z neho odíde; kým
     nebeží, drží miesto plagát, takže sa nič neposúva. Pri obmedzenom pohybe
     alebo pri šetrení dát ostáva plagát a video sa nesťahuje vôbec. */
  function initSlucka(root) {
    const klipy = root.querySelectorAll('[data-k-slucka]');
    if (!klipy.length) return;
    const setri = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const spojenie = navigator.connection || null;
    const skromne = spojenie && (spojenie.saveData || /2g/.test(spojenie.effectiveType || ''));
    if (setri || skromne || !('IntersectionObserver' in window)) return;

    const pozor = new IntersectionObserver((zaznamy) => {
      zaznamy.forEach((z) => {
        const v = z.target;
        if (z.isIntersecting) {
          if (v.preload !== 'auto') { v.preload = 'auto'; v.load(); }
          const beh = v.play();
          if (beh && beh.catch) beh.catch(() => {});
        } else if (!v.paused) {
          v.pause();
        }
      });
    }, { rootMargin: '160px 0px', threshold: 0.2 });

    klipy.forEach((v) => { v.muted = true; pozor.observe(v); });
  }

  /* --- Skladba konštrukcie: rez a zoznam si rozumejú ----------------------
     Kresba má svoje vrstvy očíslované a zoznam vedľa nej ich vysvetľuje.
     Doteraz to boli dva samostatné objekty. Teraz prejdenie po riadku
     rozsvieti bod na kresbe a prejdenie po bode zvýrazní riadok — vzťah
     medzi číslom na reze a vetou v zozname netreba hľadať očami.
     Bez skriptu ostáva kresba kresbou a zoznam zoznamom. */
  function initVrstvy(root) {
    root.querySelectorAll('[data-k-vrstvy]').forEach((blok) => {
      if (blok.dataset.kReadyVrstvy === 'true') return;
      blok.dataset.kReadyVrstvy = 'true';
      const spinace = [].slice.call(blok.querySelectorAll('[data-k-vrstva]'));
      if (!spinace.length) return;

      const uprac = () => {
        spinace.forEach((s) => s.classList.remove('je-vybrany'));
        blok.removeAttribute('data-k-aktivna');
      };
      const vyber = (cislo) => {
        blok.setAttribute('data-k-aktivna', cislo);
        spinace.forEach((s) => s.classList.toggle('je-vybrany', s.dataset.kVrstva === cislo));
      };

      spinace.forEach((s) => {
        const cislo = s.dataset.kVrstva;
        s.addEventListener('mouseenter', () => vyber(cislo));
        s.addEventListener('focus', () => vyber(cislo));
        s.addEventListener('mouseleave', uprac);
        s.addEventListener('blur', uprac);
        s.addEventListener('click', (e) => {
          e.preventDefault();
          vyber(cislo);
          /* Klik na bod v kresbe odvedie pozornosť k riadku, ktorý ho
             vysvetľuje — na telefóne je to jediný spôsob, ako sa k nemu
             dostať, lebo prejdenie myšou tam neexistuje. */
          if (s.classList.contains('kh-vrstvy__bod')) {
            const riadok = blok.querySelector('.kh-vrstvy__riadok[data-k-vrstva="' + cislo + '"]');
            if (riadok) riadok.scrollIntoView({ block: 'nearest', behavior: REDUCED.matches ? 'auto' : 'smooth' });
          }
        });
      });
    });
  }

  /* --- Zväčšenie fotografie -------------------------------------------------
     Náhľad v karte je malý zámerne — karta má ostať prehľadná. Kto si chce
     stavbu pozrieť poriadne, klikne a fotka sa otvorí cez celú obrazovku.
     Prekrytie sa stavia až pri prvom kliknutí a je v dokumente jediné, takže
     deväťdesiat kariet nenesie deväťdesiat skrytých vrstiev. Bez skriptu je
     náhľad obyčajné tlačidlo, ktoré nič nerozbije. */
  function initLupa(root) {
    const explicitne = [].slice.call(root.querySelectorAll('[data-k-lupa]'));
    const galerie = [].slice.call(root.querySelectorAll('.kh-work__item')).filter((item) => item.querySelector('img'));
    const spinace = explicitne.concat(galerie.filter((item) => explicitne.indexOf(item) < 0));
    if (!spinace.length) return;

    let vrstva = null;
    let popis = null;
    let pocitadlo = null;
    let pred = null;
    let dalsi = null;
    let odkial = null;
    let poradie = [];
    let pozicia = 0;
    let dotykX = null;
    let plocha = null;
    let ziadost = 0;
    const vopred = new Map();

    const udaje = (tl) => {
      const nahlad = tl.querySelector('img');
      /* Na celú obrazovku patrí pôvodný súbor z `src`, nie ten, ktorý si
         prehliadač vybral pre náhľad. Náhľad má `sizes` 130 až 461 px, takže
         `currentSrc` ukazuje na najmenšiu kópiu; lupa ju kreslí až do 1180 px
         a z ostrej fotografie ostane rozmazaná. `currentSrc` zostáva ako
         záloha pre značkovanie, ktoré `src` nemá. */
      const zdroj = tl.getAttribute('data-k-lupa')
        || (nahlad && (nahlad.getAttribute('src') || nahlad.currentSrc));
      const caption = tl.querySelector('.kh-work__cap');
      const captionParts = caption
        ? [].slice.call(caption.children).map((part) => part.textContent.trim()).filter(Boolean)
        : [];
      const titulok = tl.getAttribute('data-k-lupa-popis')
        || captionParts.join(' · ')
        || (nahlad && nahlad.alt) || '';
      return { zdroj, titulok, alt: nahlad ? nahlad.alt : '' };
    };

    const viditelnePoradie = (tl) => {
      /* Fotka z karty na mape: šípky prechádzajú všetky realizácie na mape
         v poradí zoznamu. Predtým mala lupa v poradí len túto jednu fotku
         a šípky nerobili nič. */
      const plocha = tl.classList.contains('kh-mapa__nahlad') && tl.closest('[data-k-mapa]');
      if (plocha) return [].slice.call(plocha.querySelectorAll('.kh-mapa__nahlad[data-k-lupa]'));
      if (!tl.classList.contains('kh-work__item')) return [tl];
      return galerie.filter((item) => !item.hidden
        && (item.classList.contains('je-neskor') || item.getClientRects().length));
    };

    /* Pri listovaní v lupe sa na mape vyberie tá istá realizácia, takže po
       zatvorení ostane otvorená karta, ktorú človek videl naposledy. */
    const zosynchronizujMapu = (tl) => {
      const karta = tl.closest('[data-k-mapa-karta]');
      const plocha = karta && karta.closest('[data-k-mapa]');
      if (!karta || !plocha || !karta.hidden) return;
      const spinac = plocha.querySelector('.kh-mapa__polozka[data-k-mapa-bod="' + karta.dataset.kMapaKarta + '"]')
        || plocha.querySelector('[data-k-mapa-bod="' + karta.dataset.kMapaKarta + '"]');
      if (spinac) spinac.click();
    };

    /* Do lupy ide najmenšia kópia zo `srcset` náhľadu, ktorá pokryje
       plochu lupy na tejto obrazovke — WebP má tretinu váhy pôvodného JPG,
       takže ďalšia fotka príde rýchlejšie a nie je rozmazaná. Explicitný
       `data-k-lupa` a značkovanie bez `srcset` ostávajú pri pôvodnom súbore. */
    const zdrojPreLupu = (tl, zaloha) => {
      const nahlad = tl.querySelector('img');
      if (tl.getAttribute('data-k-lupa') || !nahlad) return zaloha;
      const kandidati = (nahlad.getAttribute('srcset') || '').split(',')
        .map((c) => c.trim().split(/\s+/))
        .filter((c) => c[0] && /^\d+w$/.test(c[1] || ''))
        .map((c) => ({ url: c[0], w: parseInt(c[1], 10) }));
      /* Pôvodný súbor je tiež kandidát: niekde je väčší než najväčšia
         kópia v `srcset`. Pri rovnakej šírke vyhrá kópia (je ľahšia). */
      const sirkaSrc = parseInt(nahlad.getAttribute('width'), 10);
      if (zaloha && sirkaSrc > 0) kandidati.push({ url: zaloha, w: sirkaSrc });
      kandidati.sort((a, b) => a.w - b.w);
      if (!kandidati.length) return zaloha;
      const treba = Math.min(1180, window.innerWidth) * Math.min(2, window.devicePixelRatio || 1);
      return (kandidati.find((c) => c.w >= treba) || kandidati[kandidati.length - 1]).url;
    };
    const zdrojPozicie = (i) => {
      const tl = poradie[(i + poradie.length) % poradie.length];
      const data = tl && udaje(tl);
      return data && data.zdroj ? zdrojPreLupu(tl, data.zdroj) : '';
    };
    /* Susedné fotky sa stiahnu vopred, aby šípka prepla hneď. */
    const nacitajVopred = (url) => {
      if (!url || vopred.has(url)) return;
      const im = new Image();
      im.decoding = 'async';
      im.src = url;
      vopred.set(url, im);
      if (vopred.size > 8) vopred.delete(vopred.keys().next().value);
    };

    /* Prepnutie fotky: nová sa najprv celá stiahne a dekóduje, až potom sa
       ukáže — prelnutím cez starú, spolu s popisom a počítadlom. Doteraz sa
       len prepísal `src`: popis a číslo sa zmenili hneď, stará fotka ostala
       stáť a nová potom naraz naskočila (pri pomalšom pripojení aj po
       pruhoch). Plocha lupy má stálu veľkosť, takže šípky ani popis pri
       fotke na výšku či širokej neposkočia. */
    const ukaz = (index) => {
      if (!poradie.length) return;
      pozicia = (index + poradie.length) % poradie.length;
      const tl = poradie[pozicia];
      const data = udaje(tl);
      if (!data.zdroj) return;
      if (odkial && odkial !== tl && odkial.classList.contains('kh-mapa__nahlad')) {
        zosynchronizujMapu(tl);
        odkial = tl;
      }
      const moja = ++ziadost;
      const nova = document.createElement('img');
      nova.className = 'kv-lupa__foto';
      nova.alt = data.alt;
      nova.decoding = 'async';
      nova.src = zdrojPreLupu(tl, data.zdroj);
      nova.addEventListener('error', () => { nova.style.visibility = 'hidden'; }, { once: true });
      /* Spinner len vtedy, keď fotka nepríde hneď — inak by pri každej
         šípke preblikol. */
      const caka = window.setTimeout(() => { if (moja === ziadost) plocha.classList.add('je-nacitava'); }, 220);
      let hotovo = false;
      const vymen = () => {
        if (hotovo) return;
        hotovo = true;
        window.clearTimeout(caka);
        if (moja !== ziadost) return;
        plocha.classList.remove('je-nacitava');
        const stare = [].slice.call(plocha.querySelectorAll('.kv-lupa__foto'));
        plocha.insertBefore(nova, pred);
        popis.textContent = data.titulok;
        const maSuseda = poradie.length > 1;
        pred.hidden = dalsi.hidden = !maSuseda;
        pocitadlo.hidden = !maSuseda;
        pocitadlo.textContent = maSuseda ? `${pozicia + 1} / ${poradie.length}` : '';
        void nova.offsetWidth;
        nova.classList.add('je-aktualna');
        stare.forEach((s) => {
          s.classList.remove('je-aktualna');
          s.classList.add('odchadza');
          window.setTimeout(() => s.remove(), 340);
        });
        if (maSuseda) {
          nacitajVopred(zdrojPozicie(pozicia + 1));
          nacitajVopred(zdrojPozicie(pozicia - 1));
        }
      };
      const poNacitani = () => {
        if (nova.complete) vymen();
        else {
          nova.addEventListener('load', vymen, { once: true });
          nova.addEventListener('error', vymen, { once: true });
        }
      };
      if (nova.decode) nova.decode().then(vymen, poNacitani);
      else poNacitani();
    };

    const zavri = () => {
      if (!vrstva || vrstva.hidden) return;
      vrstva.classList.remove('je-vidno');
      document.documentElement.style.overflow = '';
      document.documentElement.classList.remove('je-lupa');
      ziadost += 1;
      const koniec = () => {
        /* Medzitým otvorená znova: nič nezatvárať ani nemazať. */
        if (vrstva.classList.contains('je-vidno')) return;
        vrstva.hidden = true;
        plocha.classList.remove('je-nacitava');
        plocha.querySelectorAll('.kv-lupa__foto').forEach((f) => f.remove());
      };
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) koniec();
      else window.setTimeout(koniec, 210);
      if (odkial && document.contains(odkial)) (odkial.querySelector('[role="button"]') || odkial).focus();
      odkial = null;
    };

    const postav = () => {
      vrstva = document.createElement('div');
      vrstva.className = 'kv-lupa';
      vrstva.hidden = true;
      vrstva.setAttribute('role', 'dialog');
      vrstva.setAttribute('aria-modal', 'true');
      vrstva.setAttribute('aria-label', 'Fotografia realizácie');
      const ram = document.createElement('div');
      ram.className = 'kv-lupa__ram';
      plocha = document.createElement('div');
      plocha.className = 'kv-lupa__plocha';
      popis = document.createElement('p');
      popis.className = 'kv-lupa__popis';
      pocitadlo = document.createElement('span');
      pocitadlo.className = 'kv-lupa__pocitadlo';
      const sipka = (trieda, nazov, smer) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kv-lupa__sipka ' + trieda;
        b.setAttribute('aria-label', nazov);
        b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M${smer < 0 ? '15 5l-7 7 7 7' : '9 5l7 7-7 7'}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        b.addEventListener('click', () => ukaz(pozicia + smer));
        return b;
      };
      pred = sipka('kv-lupa__sipka--pred', 'Predchádzajúca fotografia', -1);
      dalsi = sipka('kv-lupa__sipka--dalsi', 'Nasledujúca fotografia', 1);
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'kv-lupa__zavri';
      x.setAttribute('aria-label', 'Zavrieť');
      x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round"/></svg>';
      x.addEventListener('click', zavri);
      plocha.appendChild(pred);
      plocha.appendChild(dalsi);
      plocha.appendChild(x);
      ram.appendChild(plocha);
      ram.appendChild(popis);
      ram.appendChild(pocitadlo);
      /* Z fotky rovno k ponuke: okno dopytu otvorí spoločný obslužný kód
         (data-k-dopyt-open), do správy sa dopíše, o ktorú realizáciu ide. */
      if (document.querySelector('.kh-modal')) {
        const chcem = document.createElement('button');
        chcem.type = 'button';
        chcem.className = 'kv-lupa__chcem';
        chcem.textContent = 'Chcem podobný';
        chcem.setAttribute('data-k-dopyt-open', '');
        chcem.addEventListener('click', () => {
          const fotka = plocha.querySelector('.kv-lupa__foto.je-aktualna');
          const nazov = popis.textContent.trim();
          chcem.dataset.kDopyt = `Páči sa mi realizácia na fotke: ${nazov}. Chcem podobnú.`;
          const druh = [[/^Bioklim/i, 'Pergola'], [/^Prístrešky pre aut|^Boxy/i, 'Prístrešok pre auto'],
            [/^Záhradn/i, 'Záhradný prístrešok'], [/^Pevné/i, 'Pevné prestrešenie'],
            [/^Tienenie/i, 'Tienenie'], [/^Vonkajšie/i, 'Vonkajšia kuchyňa']].find((d) => d[0].test(nazov));
          chcem.dataset.kDopytZaujem = druh ? druh[1] : 'Neviem, poraďte';
          chcem.dataset.kDopytKontext = `Chcem podobný · ${nazov.replace(/ · /g, ', ')}`;
          if (fotka) chcem.dataset.kDopytObrazok = fotka.src;
          zavri();
        });
        ram.appendChild(chcem);
      }
      vrstva.appendChild(ram);
      vrstva.addEventListener('click', (e) => { if (e.target === vrstva) zavri(); });
      vrstva.addEventListener('touchstart', (e) => {
        dotykX = e.touches.length === 1 ? e.touches[0].clientX : null;
      }, { passive: true });
      vrstva.addEventListener('touchend', (e) => {
        if (dotykX == null || !e.changedTouches.length || poradie.length < 2) return;
        const rozdiel = e.changedTouches[0].clientX - dotykX;
        dotykX = null;
        if (Math.abs(rozdiel) > 44) ukaz(pozicia + (rozdiel < 0 ? 1 : -1));
      }, { passive: true });
      document.addEventListener('keydown', (e) => {
        if (!vrstva || vrstva.hidden) return;
        if (e.key === 'Escape') zavri();
        else if (e.key === 'ArrowLeft') ukaz(pozicia - 1);
        else if (e.key === 'ArrowRight') ukaz(pozicia + 1);
      });
      document.body.appendChild(vrstva);
      return x;
    };

    spinace.forEach((tl) => {
      if (tl.classList.contains('kh-work__item')) {
        /* Tlačidlom je fotografia, nie <figure>: rola button na figure nie
           je povolená (aria-allowed-role) a čítačka by prišla o popis. Klik
           aj klávesy ďalej chytá celá karta — udalosti z fotky k nej doputujú. */
        const img = tl.querySelector('img');
        const ovladac = img || tl;
        ovladac.tabIndex = 0;
        ovladac.setAttribute('role', 'button');
        ovladac.setAttribute('aria-label', `Zväčšiť fotografiu: ${(img && img.alt) || 'realizácia'}`);
      }
      const otvor = () => {
        if (!udaje(tl).zdroj) return;
        const x = vrstva ? vrstva.querySelector('.kv-lupa__zavri') : postav();
        odkial = tl;
        poradie = viditelnePoradie(tl);
        ukaz(Math.max(0, poradie.indexOf(tl)));
        vrstva.hidden = false;
        document.documentElement.style.overflow = 'hidden';
        document.documentElement.classList.add('je-lupa');
        window.requestAnimationFrame(() => {
          vrstva.classList.add('je-vidno');
          x.focus();
        });
      };
      tl.addEventListener('click', otvor);
      if (tl.classList.contains('kh-work__item')) tl.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        otvor();
      });
    });
  }

  /* --- Mapa realizácií ------------------------------------------------------
     Klik na značku prepne kartu s fotografiou. Bez skriptu ostane viditeľná
     prvá karta a značky sú obyčajné tlačidlá — mapa teda funguje ako obrázok
     so zoznamom obcí, nie ako prázdne miesto. */
  function initMapa(root) {
    const plochy = root.querySelectorAll('[data-k-mapa]');
    if (!plochy.length) return;

    plochy.forEach((plocha) => {
      if (plocha.dataset.kReady === 'true') return;
      plocha.dataset.kReady = 'true';
      const body = [].slice.call(plocha.querySelectorAll('[data-k-mapa-bod]'));
      const karty = [].slice.call(plocha.querySelectorAll('[data-k-mapa-karta]'));
      if (!body.length || !karty.length) return;

      /* Značka na mape a položka v zozname sú dve tlačidlá k tomu istému
         miestu — obe nesú rovnaké `data-k-mapa-bod`, takže stačí jedno
         prepnutie pre všetky. */
      const spinace = [].slice.call(plocha.querySelectorAll('[data-k-mapa-bod]'));

      const ukaz = (id) => {
        spinace.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kMapaBod === id)));
        karty.forEach((k) => { k.hidden = k.dataset.kMapaKarta !== id; });
      };

      spinace.forEach((b) => {
        b.addEventListener('click', () => ukaz(b.dataset.kMapaBod));
        b.addEventListener('focus', () => ukaz(b.dataset.kMapaBod));
        if (b.classList.contains('kh-mapa__bod')) {
          b.addEventListener('mouseenter', () => ukaz(b.dataset.kMapaBod));
        }
      });

      /* Panel nesmie po načítaní vyzerať prázdny. Predvolená je Bratislava,
         ak je v dátach; inak prvá realizácia, ktorá má kartu. Výber používa
         tú istú cestu ako klik, takže aria-pressed, mapa aj detail ostanú
         synchronizované. */
      const predvoleny = karty.some((k) => k.dataset.kMapaKarta === 'bratislava')
        ? 'bratislava'
        : karty[0].dataset.kMapaKarta;
      ukaz(predvoleny);

      /* Zoznam má vyše sto obcí a v okienku zachytil posúvanie stránky.
         Najprv je krátky a celý viditeľný, zvyšok otvorí tlačidlo. */
      const zoznam = plocha.querySelector('.kh-mapa__zoznam');
      const pocet = zoznam ? zoznam.children.length : 0;
      if (pocet > 8) {
        const riadok = document.createElement('li');
        riadok.className = 'kh-mapa__viac';
        const viac = document.createElement('button');
        viac.type = 'button';
        viac.textContent = 'Zobraziť všetky (' + pocet + ')';
        viac.addEventListener('click', () => {
          zoznam.classList.remove('je-kratky');
          const prvy = zoznam.children[window.matchMedia('(max-width: 899px)').matches ? 5 : 7];
          riadok.remove();
          const tl = prvy && prvy.querySelector('button');
          if (tl) tl.focus({ preventScroll: true });
        });
        riadok.appendChild(viac);
        zoznam.appendChild(riadok);
        zoznam.classList.add('je-kratky');
      }
    });
  }

  /* --- Katalóg: konfigurátor pre vybraný počet áut --------------------------
     Kto si v katalógu vyberie „Pre 2 autá“, tomu sa konfigurátor otvorí na
     najmenšom rozmere pre dve autá a nie na prístrešku pre jedno. */
  function initKatalogAut(root) {
    const vyber = root.querySelector('#kat-a'), hlbka = root.querySelector('#kat-l');
    if (!vyber) return;
    const odkazy = [...document.querySelectorAll('a[href*="konfigurator"][href*="page=koverta"]')]
      .filter((a) => !/[?&]w=/.test(a.getAttribute('href')) && !a.closest('.kh-karta'))
      .map((a) => [a, a.getAttribute('href')]);
    const nastav = () => {
      const auta = vyber.value, l = hlbka && hlbka.value !== '0' && auta !== '3' ? hlbka.value : '';
      const karta = auta === '0' ? null
        : root.querySelector('.kh-karta[data-a="' + auta + '"]' + (l ? '[data-l="' + l + '"]' : '') + ' a[href*="w="]');
      const q = karta && /[?&](w=\d+&l=\d+)/.exec(karta.getAttribute('href'));
      odkazy.forEach(([a, povodny]) => a.setAttribute('href', q ? povodny + '&' + q[1] : povodny));
    };
    vyber.addEventListener('change', nastav);
    if (hlbka) hlbka.addEventListener('change', nastav);
    nastav();
  }

  /* --- Výber rozmeru ako v e-shope ----------------------------------------
     Z tabuľky rozmerov sa poskladá výber: vľavo vizualizácia zvoleného
     rozmeru, vpravo šírka a dĺžka ako prepínače, cena a dve tlačidlá.
     Tabuľka ostáva v stránke (odkazy na všetky rozmery pre vyhľadávače
     aj bez JavaScriptu) a dá sa rozbaliť odkazom „Všetky rozmery a ceny“. */
  function initVyberRozmeru(root) {
    root.querySelectorAll('.kh-size--decision[data-k-rozmer-foto]').forEach((blok) => {
      if (blok.dataset.kVyber === 'true') return;
      const body = blok.querySelector('.kh-size__body');
      const grid = blok.querySelector('.kh-size__grid');
      if (!body || !grid) return;
      const rozmery = [];
      grid.querySelectorAll('.kh-size__rad').forEach((rad) => {
        const sirka = (rad.querySelector('.kh-size__sirka strong') || {}).textContent || '';
        rad.querySelectorAll('.kh-size__chip').forEach((chip) => {
          const m = (chip.getAttribute('aria-label') || '').match(/(\d[\d,]*) m × (\d[\d,]*) m/);
          const cena = ((chip.querySelector('small') || {}).textContent || '').replace(/^od\s*/, '');
          const kus = chip.closest('.kh-size__kus');
          const cfg = kus && kus.querySelector('.kh-size__cfg');
          if (!m) return;
          /* Rozmer v milimetroch z popisu (2,5 m → 2500), nie z odkazu —
             na Shopify môže odkaz viesť aj na starý produkt s iným menom. */
          const mm = (t) => Math.round(parseFloat(t.replace(',', '.')) * 1000);
          const kluc = mm(m[1]) + 'x' + mm(m[2]);
          rozmery.push({ sirka: sirka.trim(), dlzka: m[2] + ' m', cena, odkaz: chip.getAttribute('href'),
            cfg: cfg ? cfg.getAttribute('href') : '', kluc });
        });
      });
      if (rozmery.length < 2) return;
      blok.dataset.kVyber = 'true';
      const sirky = [...new Set(rozmery.map((r) => r.sirka))];
      const dlzky = [...new Set(rozmery.map((r) => r.dlzka))];
      const vzorFotky = blok.getAttribute('data-k-rozmer-foto');
      const nazov = body.querySelector('.kh-size__label');
      const prvyText = nazov ? nazov.firstChild.textContent.trim() : '';
      let vyber = rozmery[Math.min(sirky.length - 1, 2) * dlzky.length] || rozmery[0];

      const el = document.createElement('div');
      el.className = 'kh-vyber';
      const skupina = (nadpis, hodnoty, typ) => '<fieldset class="kh-vyber__skupina"><legend>' + nadpis + '</legend><div class="kh-vyber__volby">' +
        hodnoty.map((h) => '<button type="button" class="kh-vyber__volba" data-k-' + typ + '="' + h + '" aria-pressed="false">' + h.replace(/ m$/, '') + '<small> m</small></button>').join('') + '</div></fieldset>';
      el.innerHTML = '<figure class="kh-vyber__foto"><img alt="" width="1600" height="1200" decoding="async"><figcaption data-k-vyber-rozmer></figcaption></figure>' +
        '<div class="kh-vyber__panel">' +
        '<p class="kh-vyber__nadpis">' + prvyText + ' <span>' + rozmery.length + ' rozmerov</span></p>' +
        skupina('Šírka', sirky, 'sirka') + skupina('Dĺžka', dlzky, 'dlzka') +
        '<div class="kh-vyber__cena"><strong data-k-vyber-cena></strong><span>s DPH · doprava a montáž v cene</span></div>' +
        '<div class="kh-vyber__akcie"><a class="k-btn k-btn--primary" data-k-vyber-odkaz href="#">Zobraziť prístrešok <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg></a>' +
        '<a class="k-btn k-btn--line" data-k-vyber-cfg href="#">Konfigurovať</a></div>' +
        '<button type="button" class="kh-vyber__vsetky" aria-expanded="false">Všetky rozmery a ceny</button></div>';
      const img = el.querySelector('img');
      const najdi = (s, d) => rozmery.find((r) => r.sirka === s && r.dlzka === d);
      const ukaz = () => {
        el.querySelectorAll('[data-k-sirka]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kSirka === vyber.sirka)));
        el.querySelectorAll('[data-k-dlzka]').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.kDlzka === vyber.dlzka));
          b.disabled = !najdi(vyber.sirka, b.dataset.kDlzka);
        });
        el.querySelector('[data-k-vyber-cena]').innerHTML = '<small>od</small> ' + vyber.cena;
        el.querySelector('[data-k-vyber-rozmer]').textContent = vyber.sirka + ' × ' + vyber.dlzka;
        el.querySelector('[data-k-vyber-odkaz]').setAttribute('href', vyber.odkaz);
        const cfg = el.querySelector('[data-k-vyber-cfg]');
        cfg.hidden = !vyber.cfg;
        if (vyber.cfg) cfg.setAttribute('href', vyber.cfg);
        if (vzorFotky && vyber.kluc) {
          const nova = vzorFotky.replace(/\d{4}x\d{4}/, vyber.kluc);
          if (img.getAttribute('src') !== nova) {
            img.classList.add('je-zmena');
            const nacitany = new Image();
            nacitany.onload = nacitany.onerror = () => { img.src = nova; img.classList.remove('je-zmena'); };
            nacitany.src = nova;
          }
        }
        img.alt = prvyText + ', ' + vyber.sirka + ' × ' + vyber.dlzka;
      };
      el.addEventListener('click', (e) => {
        const b = e.target.closest('.kh-vyber__volba');
        if (!b || b.disabled) return;
        const s = b.dataset.kSirka || vyber.sirka;
        const d = b.dataset.kDlzka || vyber.dlzka;
        vyber = najdi(s, d) || rozmery.find((r) => r.sirka === s) || vyber;
        ukaz();
      });
      const vsetky = el.querySelector('.kh-vyber__vsetky');
      vsetky.addEventListener('click', () => {
        const otvor = blok.classList.toggle('ukaz-tabulku');
        vsetky.setAttribute('aria-expanded', String(otvor));
        vsetky.textContent = otvor ? 'Skryť tabuľku rozmerov' : 'Všetky rozmery a ceny';
        const viac = grid.querySelector('details.kh-size__viac');
        if (otvor && viac) viac.open = true;
      });
      blok.classList.add('ma-vyber');
      blok.insertBefore(el, blok.firstChild);
      img.src = vzorFotky ? vzorFotky.replace(/\d{4}x\d{4}/, vyber.kluc || '') : '';
      ukaz();
    });
  }

  function initVideo(root) {
    const vsetky = root.querySelectorAll('video[data-k-video]');
    if (!vsetky.length) return;
    if (REDUCED.matches) return;
    const siet = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (siet && (siet.saveData === true || /(^|-)[23]g$/.test(siet.effectiveType || ''))) return;
    /* Telefón dostáva samostatné komprimované MP4. Značka bez mobilného
       zdroja na úzkej obrazovke ostáva na fotografii. */
    const uzky = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;

    vsetky.forEach((v) => {
      if (v.dataset.kReady === 'true') return;
      v.dataset.kReady = 'true';
      /* Video je len pozadie: prehliadač (napr. Opera) nad ním nemá ponúkať
         vlastné tlačidlá na vyskakovacie okno, zmenšenie ani preskočenie. */
      v.disablePictureInPicture = true;
      v.disableRemotePlayback = true;
      v.setAttribute('disablepictureinpicture', '');
      v.setAttribute('disableremoteplayback', '');
      v.setAttribute('controlslist', 'nodownload nofullscreen noremoteplayback noplaybackrate');

      const mobil = v.getAttribute('data-k-video-mobil');
      if (uzky && !mobil) return;

      let pustene = v.dataset.kVideoSpustene === 'true';
      const pusti = () => {
        if (!pustene) {
          pustene = true;
          /* MP4 stojí prvé — je menšie a vie ho každý bežný prehliadač.
             WebM je poistka pre zostavenia bez H.264 (napríklad Chromium
             na Linuxe), kde by inak úvod ostal na fotografii. */
          /* Vyberá sa práve jeden súbor. Dva <source> za sebou viedli
             v niektorých prehliadačoch k stiahnutiu MP4 aj WebM naraz —
             15,6 MB na jedno načítanie úvodu. Rozhodne canPlayType a
             prehrávač dostane jednu adresu. */
          /* Mobilný zostrih patrí telefónu (do 759 px), kde je video na celú
             šírku nad textom. Tablet má úvod cez celú výšku a dostane
             pôvodné video s vyšším rozlíšením. */
          const naMobil = v.getAttribute('data-k-video-mobil')
            && window.matchMedia && window.matchMedia('(max-width: 759px)').matches;
          const zdroje = naMobil
            ? [['data-k-video-mobil', 'video/mp4']]
            : [['data-k-video', 'video/mp4; codecs="avc1.4d401f"'], ['data-k-video-webm', 'video/webm']];
          const vybrany = zdroje.find((par) => v.getAttribute(par[0]) && v.canPlayType(par[1]) !== '');
          if (!vybrany) { vzdaj(); return; }
          v.preload = 'auto';
          v.src = v.getAttribute(vybrany[0]);
        }
        /* Safari na iPhone spustí video len vtedy, keď je stíšené a značka
           to hovorí ešte pred prvým prehraním. V úspornom režime batérie
           prehrávanie odmietne úplne — vtedy ostáva úvodná fotografia, ktorá
           je pod videom, a video sa už nepokúša presadiť. */
        v.muted = true;
        v.defaultMuted = true;
        const p = v.play();
        if (p && p.catch) p.catch(vzdaj);
        /* Úsporný režim vie sľub prehrávania aj potvrdiť a video potom ostane
           stáť na nule. Treba sa preto pozrieť, či sa naozaj pohlo — ale
           nie podľa hodiniek. Dve a pol sekundy je na osem megabajtov málo:
           pri studenej pamäti alebo pomalšej linke sa video dovtedy
           nerozbehne ani keď je úplne v poriadku, a úvod sa ho potom vzdal
           natrvalo. Odtiaľ to, že raz hralo a raz nie.

           Rozhoduje teraz stav prehrávača, nie čas: kým ešte sťahuje alebo
           má málo dát, čaká sa ďalej, najviac však dvanásť sekúnd. Vzdá sa
           len vtedy, keď prehrávač hlási chybu, alebo keď má dosť dát a aj
           tak stojí — to je ten úsporný režim, na ktorý je poistka určená. */
        let cakanie = 0;
        const dohliadni = () => {
          if (v.hidden || v.currentTime > 0) return;
          if (v.error) return vzdaj();
          cakanie += 1;
          const staleNacitava = v.readyState < 3 || v.networkState === 2;
          if (staleNacitava && cakanie < 8) return window.setTimeout(dohliadni, 1500);
          vzdaj();
        };
        window.setTimeout(dohliadni, 2500);
      };
      /* Vzdať sa videa znamená vrátiť úvod fotografii, ktorá je pod ním —
         nikdy nenechať prázdne miesto. */
      const vzdaj = () => {
        if (v.hidden) return;
        v.classList.remove('je-vidno');
        v.hidden = true;
        try { v.pause(); } catch (e) {}
      };
      const vlastnyKoniec = Number.parseFloat(v.dataset.kVideoEnd || '');
      if (Number.isFinite(vlastnyKoniec) && vlastnyKoniec > 0) {
        v.addEventListener('timeupdate', () => {
          if (v.currentTime >= vlastnyKoniec) v.currentTime = 0;
        });
      }
      v.addEventListener('playing', () => { v.classList.add('je-vidno'); v.style.opacity = '1'; }, { once: true });
      v.addEventListener('error', vzdaj);

      /* Prenos a play začínajú hneď. Úvodný bootstrap už vybral rovnaký
         responsive poster ako preload fotografie. Video je s ním viditeľné
         ešte pred prvým snímkom; jeho príchod preto neposúva LCP. */
      v.style.opacity = v.poster || !v.paused && v.readyState >= 2 ? '1' : '0';
      v.style.transition = 'none';
      let vidno = v.getBoundingClientRect().top < window.innerHeight;
      const skusPustit = () => { if (vidno && !v.hidden) pusti(); };
      skusPustit();

      if (!('IntersectionObserver' in window)) { vidno = true; skusPustit(); return; }
      if (v.getBoundingClientRect().top < window.innerHeight) vidno = true;
      const sled = new IntersectionObserver((zaznamy) => {
        zaznamy.forEach((z) => {
          vidno = z.isIntersecting;
          if (z.isIntersecting) skusPustit();
          else if (pustene) v.pause();
        });
      }, { rootMargin: '120px' });
      sled.observe(v);
    });
  }

  /* --- Výška lepivého pásu s ponukou ---------------------------------------
     Pás je pripnutý na spodok okna a prekrýval spodok úvodnej obrazovky —
     hodnotenie z Google aj riadok s údajmi končili pod ním. Jeho výška ide
     do premennej, aby si úvod vedel odrátať presne toľko, koľko pás zaberá. */
  function initDok(scope) {
    const doc = scope.ownerDocument || scope;
    const dok = doc.querySelector('.kh-dock');
    if (!dok || dok.dataset.kReady === 'true') return;
    dok.dataset.kReady = 'true';
    /* Zápis premennej na koreň dokumentu prepočíta štýl celej stránky. Robí
       sa preto len vtedy, keď sa hodnota naozaj zmenila, a najviac raz za
       snímok — inak si pozorovateľ rozmeru vypýtal prepočet aj vtedy, keď
       sa nezmenilo nič. */
    let posledna = null;
    let caka = false;
    const mer = () => {
      caka = false;
      const v = Math.round(dok.getBoundingClientRect().height);
      if (v === posledna) return;
      posledna = v;
      if (v > 0) doc.documentElement.style.setProperty('--kv-dok', v + 'px');
    };
    const naplan = () => { if (!caka) { caka = true; requestAnimationFrame(mer); } };
    mer();
    window.addEventListener('resize', naplan, { passive: true });
    window.addEventListener('load', naplan, { once: true });
    if (window.ResizeObserver) new ResizeObserver(naplan).observe(dok);

    /* Na telefóne nemá sticky výzva prekrývať prvú obrazovku, keď je rovnaká
       cenová ponuka už priamo v hero. Po odchode z hero sa pás vráti a ostáva
       po ruke na zvyšku stránky. IntersectionObserver nemení layout; iba
       prepína triedu, takže pri scrollovaní nič neposkočí. */
    const hero = doc.querySelector('.kh-hero');
    const nastavHeroDok = (skryt) => {
      dok.classList.toggle('je-hero-skryty', skryt);
      // Posun mimo obrazovku sám osebe nevyradí odkazy z tabulátora.
      dok.toggleAttribute('inert', skryt);
    };
    const jeMobil = () => window.matchMedia('(max-width: 759px)').matches;
    /* Na telefóne sa pás ukáže až po odscrollovaní: hore na úvode by len
       zdvojoval žlté tlačidlo z hero a pri formulári dopytu tlačidlo
       Odoslať. Hranica sa ráta zo skutočného spodku hero (alebo z polovice
       okna, keď stránka hero nemá) a pri scrollovaní sa číta iba scrollY —
       žiadne meranie rozloženia, takže sa nič netrasie. Dve hranice (skryť
       pod 60 %, ukázať nad 100 %) zabránia poskakovaniu okolo jednej. */
    let hranica = 0;
    /* Hranica: výzvy úvodu práve odišli pod hlavičku (pás by ich inak
       zdvojoval). Bez úvodu stačí polovica okna. */
    const prepocitaj = () => {
      const vyzvy = hero ? hero.querySelector('.kh-hero__actions') : null;
      const r = vyzvy ? vyzvy.getBoundingClientRect() : null;
      const hlava = doc.querySelector('.kh-hlavicka, header');
      const hv = hlava ? hlava.getBoundingClientRect().height : 64;
      hranica = r && r.height > 0 ? Math.max(120, r.bottom + window.scrollY - hv) : window.innerHeight * 0.5;
    };
    let skryty = true;
    /* Majiteľ (19. 12. 2026): navrchu stránky (na úvode) pás nie je — hore
       sú rovnaké výzvy priamo v úvode. Ukáže sa, až keď človek odscrolluje
       pod výzvy úvodu, a potom ostáva aj pri scrollovaní späť hore. Zmizne
       až úplne navrchu. Na kontakte a ďakovnej stránke nie je vôbec
       (telefón aj formulár sú tam priamo na stránke), v konfigurátore
       ho stránka vôbec nemá. Skrytie len posúva vlastnú vrstvu pásu, takže
       pod ním nič neposkočí. */
    const bezPasu = /kontakt|dakujeme/.test(window.location.pathname);
    /* Kde pás nie je, nesmie po ňom ostať prázdny pruh pod pätičkou. */
    if (bezPasu) doc.documentElement.classList.add('kv-bez-pasu');
    const vyhodnot = () => {
      if (!jeMobil()) { skryty = false; nastavHeroDok(false); return; }
      if (bezPasu) { skryty = true; nastavHeroDok(true); return; }
      const y = window.scrollY;
      if (skryty && y > hranica) skryty = false;
      else if (!skryty && y < 24) skryty = true;
      nastavHeroDok(skryty);
    };
    let cakaS = false;
    const naScroll = () => { if (!cakaS) { cakaS = true; requestAnimationFrame(() => { cakaS = false; vyhodnot(); }); } };
    prepocitaj();
    vyhodnot();
    window.addEventListener('scroll', naScroll, { passive: true });
    window.addEventListener('resize', () => { prepocitaj(); naScroll(); }, { passive: true });
    window.addEventListener('load', () => { prepocitaj(); naScroll(); }, { once: true });
    dok.classList.add('je-pripraveny');

    /* Pás je `position: fixed` k spodku okna. Klávesnica na telefóne okno
       nezmenší — zmenší len viditeľnú časť, takže pás ostal sedieť pod ňou
       a pri vypĺňaní dopytu prekrýval práve to políčko, do ktorého sa písalo.
       Kým je klávesnica hore, pás odchádza; keď sa zavrie, vráti sa.

       Rozdiel merajú dve výšky: `visualViewport` je to, čo je vidieť,
       `innerHeight` celé okno. Sto pixelov je viac než adresný riadok
       prehliadača a menej než ktorákoľvek klávesnica. */
    const vv = window.visualViewport;
    if (vv) {
      let malo = null;
      const klavesnica = () => {
        const pole = doc.activeElement;
        const pise = pole && (pole.matches('input, textarea, select') || pole.isContentEditable);
        const je = !!pise && vv.scale < 1.05 && (window.innerHeight - vv.height) > 150;
        if (je === malo) return;
        malo = je;
        doc.documentElement.classList.toggle('ma-klavesnicu', je);
      };
      vv.addEventListener('resize', klavesnica, { passive: true });
      doc.addEventListener('focusin', klavesnica);
      doc.addEventListener('focusout', () => requestAnimationFrame(klavesnica));
      klavesnica();
    }
  }

  function initHeader(header) {
    if (header.dataset.kReady === 'true') return;
    header.dataset.kReady = 'true';

    /* Výška hlavičky ide do premennej, aby si prvá obrazovka vedela odrátať
       presne toľko, koľko hlavička zaberá. Bez toho fotografia v úvode
       nedosiahla na spodný okraj okna a pod ňou ostával svetlý pruh. */
    /* Lišta sa po odscrollovaní zmenší o dvanásť pixelov. Kým sa tá zmenšená
       výška dostávala do premennej, úvodná fotografia pri prvom posunutí
       o toľko povyrástla a viditeľne poskočila — a s ňou aj údaje pod ňou.
       Meriame preto len vtedy, keď je stránka na vrchu a lišta je vo svojom
       pokojnom rozmere; inak si necháme poslednú platnú hodnotu. */
    const bar = header.querySelector('[data-k-bar]');
    const pas = header.querySelector('.kv-topbar');
    const uvodnaVyska = header.getBoundingClientRect().height;
    const uvodnaLista = bar ? bar.getBoundingClientRect().height : 76;
    let vyskaPasu = pas ? pas.getBoundingClientRect().height : 0;
    let poslednaV = null;
    let cakaV = false;
    const mer = () => {
      cakaV = false;
      if (window.scrollY > 8) return;
      const v = Math.round(header.getBoundingClientRect().height);
      /* Zápis na koreň dokumentu prepočíta štýl celej stránky, preto sa robí
         len pri skutočnej zmene a najviac raz za snímok. */
      if (v <= 0 || v === poslednaV) return;
      poslednaV = v;
      document.documentElement.style.setProperty('--kv-hlava', v + 'px');
    };
    const naplanV = () => { if (!cakaV) { cakaV = true; requestAnimationFrame(mer); } };
    if (window.scrollY <= 8 && uvodnaVyska > 0) {
      poslednaV = Math.round(uvodnaVyska);
      document.documentElement.style.setProperty('--kv-hlava', poslednaV + 'px');
    }
    window.addEventListener('resize', naplanV, { passive: true });
    window.addEventListener('load', naplanV, { once: true });
    window.addEventListener('scroll', () => { if (window.scrollY <= 8) naplanV(); }, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(naplanV).observe(header);

    /* --- Menu je pri ceste nahor vždy po ruke ----------------------------
       Hlavička doteraz odscrollovala preč a späť sa dala dostať len návratom
       na úplný vrch stránky — na dlhej podstránke to znamená pol minúty
       scrollovania. Teraz platí jednoduché pravidlo: idete dole, lišta ide
       preč a nezavadzia; otočíte sa nahor, lišta je okamžite späť.

       Prilepí sa až potom, čo úplne odscrollovala, takže obsah nikam
       neposkočí a nič sa nemusí dopĺňať rozperou. */
    if (bar) {
      let posledneY = window.scrollY;
      let ceka = false;
      const prah = 8;

      /* Výšky sa merajú pri štarte a pri zmene veľkosti okna, nie v každom
         snímku scrollu. Meranie prvku núti prehliadač dokončiť rozloženie —
         dve také merania na snímok boli pri scrollovaní zbytočná práca
         a bolo to cítiť. */
      let vyskaListy = uvodnaLista || 76;
      let vyskaHlavicky = uvodnaVyska || 117;
      const premeraj = () => {
        const v = bar.getBoundingClientRect().height;
        if (v > 0) vyskaListy = v;
        const h = header.offsetHeight;
        if (h > 0) vyskaHlavicky = h;
        vyskaPasu = pas ? pas.getBoundingClientRect().height : 0;
      };
      window.addEventListener('resize', premeraj, { passive: true });
      window.addEventListener('load', premeraj, { once: true });

      const prekresli = () => {
        ceka = false;
        const y = window.scrollY;
        const vyska = vyskaListy;
        const hranica = vyskaHlavicky + 40;
        bar.classList.toggle('is-stuck', y > 12);
        /* Telefón v lište má zmysel až vtedy, keď servisný pás s tým istým
           číslom odscrolluje preč. Kým je pás vidieť, číslo v lište by bolo
           to isté číslo dvakrát pod sebou. */
        bar.classList.toggle('ma-schovany-pas', !pas || y >= vyskaPasu - 2);

        if (y <= hranica) {
          /* pri vrchu stránky je lišta na svojom mieste v toku */
          bar.classList.remove('je-plava', 'je-schovana');
          header.classList.remove('ma-rozperu');
          posledneY = y;
          return;
        }
        /* Keď lišta vypadne z toku, obsah pod hlavičkou by sa posunul nahor
           o jej výšku — a to je posun rozloženia, ktorý sa počíta do CLS aj
           keď sa deje mimo obrazovky. Hlavička si preto na jej mieste drží
           rozperu presne takej výšky, akú lišta mala. */
        header.style.setProperty('--kv-lista', Math.round(vyska) + 'px');
        header.classList.add('ma-rozperu');
        bar.classList.add('je-plava');
        const rozdiel = y - posledneY;
        bar.classList.remove('je-schovana');
        if (Math.abs(rozdiel) > prah) posledneY = y;
        void vyska;
      };

      const naplan = () => { if (!ceka) { ceka = true; requestAnimationFrame(prekresli); } };
      window.addEventListener('scroll', naplan, { passive: true });
      window.addEventListener('resize', naplan, { passive: true });
      prekresli();
    }

    /* BATCH 5 · HEADER MENU INFORMATION ARCHITECTURE */
    /*
       HTML zostáva funkčný aj bez skriptu. Tu sa iba preskupí už existujúci
       obsah do značiek Koverta / Soltec, doplnia sa orientačné vety a
       obrazové položky realizácií. Odkazy sa nemenia.
    */
    const menuAsset = (name) => {
      const link = document.querySelector('link[rel="stylesheet"][href*="koverta-2026"][href*=".css"]');
      const href = link ? (link.getAttribute('href') || '') : '';
      /* Na Shopify je štýl na CDN obchodu, kde tieto fotky nie sú —
         berú sa z GitHub Pages ako ostatné obrázky témy. */
      const base = /cdn\.shopify\.com|\/cdn\/shop\//.test(href)
        ? 'https://danielvendzur-code.github.io/koverta-web/assets/'
        : href ? href.replace(/koverta-2026(?:-[a-z-]+)?\.css.*$/, '') : './assets/';
      /* Náhľad v ponuke je najviac 230 px široký. Sťahovať naň celú
         fotografiu znamená 300 až 400 kB na jeden obrázok a sedem obrázkov
         v jednej ponuke — a na obrazovke z toho vidno dvestotridsať pixelov.
         Tisícpixelová verzia vo WebP existuje ku každej z nich a na hustom
         displeji je stále ostrá. */
      const subor = name.replace(/\.(jpe?g|png)$/i, '-w1000.webp');
      /* Na Shopify téma oznámi presnú adresu každej fotky v menu — fotka,
         ktorá ešte nie je na GitHub Pages, ide z jsDelivr. */
      const presne = kvAdresa('menuFoto', null);
      if (presne && presne[subor]) return presne[subor];
      return base + (base.indexOf('/cdn/shop/files/') > -1 ? subor.replace(/\//g, '-') : subor);
    };

    const menuLabel = (item) => {
      const t = item && item.querySelector('[data-k-mega-trigger]');
      return t ? t.textContent.replace(/\s+/g, ' ').trim() : '';
    };

    const setMenuPhoto = (li, filename) => {
      const img = li && li.querySelector('.kv-mega__foto img');
      if (!img || !filename) return;
      img.removeAttribute('src');
      img.removeAttribute('srcset');
      img.setAttribute('data-k-menu-src', menuAsset(filename));
    };

    /* Zásuvka je mobilné menu a pri načítaní stránky je zavretá, no jej
       fotky sa sťahovali hneď — na konfigurátore to bolo sedem záberov a
       2,65 MB, ktoré návštevník na telefóne nikdy neuvidí, kým na menu
       neťukne. Držia sa preto rovnako ako v mega menu a `src` dostanú až pri
       otvorení. */
    /* Posledná časť adresy sa porovnáva celá: na Shopify má Carport Soltec
       adresu /collections/pristresky-pre-auta-soltec a pri porovnaní „obsahuje
       pristresky-pre-auta“ dostal fotku prístreškov Koverta. Kolekcie na
       Shopify majú iné mená ako stránky webu, preto aj ich aliasy. */
    const ALIAS_MENU = {
      'carport-soltec': ['carport-soltec', 'pristresky-pre-auta-soltec', 'pristresky-pre-auta-agava'],
      'pevne-prestresenia': ['pevne-prestresenia', 'pergoly-soltec', 'pergoly-s-pevnou-strechou-multiport']
    };
    const zhodaMenu = (href, part) => {
      const koniec = String(href || '').split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop();
      return (ALIAS_MENU[part] || [part]).indexOf(koniec) > -1;
    };
    const setDrawerPhoto = (hrefPart, filename) => {
      header.querySelectorAll('.kv-drawer__rad a').forEach((a) => {
        if (!zhodaMenu(a.getAttribute('href'), hrefPart)) return;
        const img = a.querySelector('.kv-drawer__foto img');
        if (!img) return;
        img.removeAttribute('src');
        img.removeAttribute('srcset');
        img.setAttribute('data-k-menu-src', menuAsset(filename));
      });
    };

    const addDesc = (li, text) => {
      if (!li || !text) return;
      const a = li.querySelector(':scope > a');
      const strong = a && a.querySelector(':scope > strong');
      if (!a || !strong || a.querySelector('.kv-mega__desc')) return;
      const d = document.createElement('span');
      d.className = 'kv-mega__desc';
      d.textContent = text;
      strong.insertAdjacentElement('afterend', d);
    };

    const makeBrand = (name, lis) => {
      if (!lis.length) return null;
      const section = document.createElement('section');
      section.className = 'kv-mega__brand kv-mega__brand--' + name.toLowerCase();
      section.setAttribute('aria-label', name);

      const head = document.createElement('div');
      head.className = 'kv-mega__brand-head';
      const sourceLogo = lis[0].querySelector('.kv-mega__znacka img');
      if (sourceLogo) {
        const logoWrap = document.createElement('span');
        logoWrap.className = 'kv-mega__brand-logo';
        const logo = sourceLogo.cloneNode(true);
        logo.alt = name;
        logoWrap.appendChild(logo);
        head.appendChild(logoWrap);
      } else {
        const label = document.createElement('strong');
        label.textContent = name;
        head.appendChild(label);
      }
      section.appendChild(head);

      const list = document.createElement('ul');
      list.className = 'kv-mega__brand-grid';
      lis.forEach((li) => list.appendChild(li));
      section.appendChild(list);
      return section;
    };

    const enhanceProducts = (item, kind) => {
      if (!item || item.dataset.kBatch5 === 'true') return;
      const panel = item.querySelector('.kv-mega');
      const oldList = panel && panel.querySelector(':scope > .kv-mega__rad');
      if (!panel || !oldList) return;
      const lis = [].slice.call(oldList.children).filter((n) => n.tagName === 'LI');
      if (!lis.length) return;

      const groups = { Koverta: [], Soltec: [] };
      lis.forEach((li) => {
        const logo = li.querySelector('.kv-mega__znacka img');
        const brand = logo && /soltec/i.test(logo.alt || '') ? 'Soltec' : 'Koverta';
        groups[brand].push(li);
      });

      const wrap = document.createElement('div');
      wrap.className = 'kv-mega__brands';
      const k = makeBrand('Koverta', groups.Koverta);
      const s = makeBrand('Soltec', groups.Soltec);
      if (k) wrap.appendChild(k);
      if (s) wrap.appendChild(s);
      panel.insertBefore(wrap, oldList);
      oldList.remove();
      panel.classList.add('kv-mega--batch5', 'kv-mega--' + kind);
      item.dataset.kBatch5 = 'true';
    };

    const megaItemsBatch5 = [].slice.call(header.querySelectorAll('[data-k-mega-item]'));
    const autaItem = megaItemsBatch5.find((item) => /^Pre autá$/.test(menuLabel(item)));
    const domItem = megaItemsBatch5.find((item) => /^Pre dom a záhradu$/.test(menuLabel(item)));
    const realItem = megaItemsBatch5.find((item) => /^Realizácie$/.test(menuLabel(item)));

    if (autaItem) {
      const lis = autaItem.querySelectorAll('.kv-mega__rad > li');
      if (lis[0]) {
        setMenuPhoto(lis[0], 'koverta-pristresok-pre-auto-lucenec.jpg');
        addDesc(lis[0], 'Pre 1, 2, 3 a viac áut. Vlastný dizajn a výroba.');
      }
      if (lis[1]) {
        setMenuPhoto(lis[1], 'soltec-carport-nitra-hero.jpg');
        addDesc(lis[1], 'Prémiový hliníkový systém s čistou architektúrou.');
      }
      /* Ponechať pôvodný kompaktný rad malých navigačných kariet. Veľká
         brandová prestavba z Batch 5 zaberala priveľa plochy a z menu robila
         obsahovú sekciu. Fotografia každého odkazu sa nastaví vyššie presne
         raz a pri ďalšom otvorení sa už nemení. */
    }

    if (domItem) {
      const lis = [].slice.call(domItem.querySelectorAll('.kv-mega__rad > li'));
      const byHref = (part) => lis.find((li) => zhodaMenu((li.querySelector('a') || {}).getAttribute ? li.querySelector('a').getAttribute('href') : '', part));
      setMenuPhoto(byHref('zahradne-pristresky'), 'koverta-zahradny-pristresok-hvozdnica.jpg');
      setMenuPhoto(byHref('pevne-prestresenia'), 'soltec-prestresenie-vajnory-menu-w1000.webp');
      setMenuPhoto(byHref('bioklimaticke-pergoly'), 'soltec-pergola-pri-bazene-antracit.jpg');
      setMenuPhoto(byHref('tienenie'), 'soltec-tienenie-lamely-velka-luka.jpg');
      setMenuPhoto(byHref('outdoor-kuchyne'), 'soltec-outdoor-kuchyna-graz.jpg');
      addDesc(byHref('zahradne-pristresky'), 'Oceľové prestrešenie terasy, vstupu alebo posedenia.');
      addDesc(byHref('pevne-prestresenia'), 'Pevná strecha s čistou hliníkovou konštrukciou.');
      addDesc(byHref('bioklimaticke-pergoly'), 'Otočné lamely pre tienenie aj ochranu pred dažďom.');
      addDesc(byHref('tienenie'), 'ZIP rolety, panely a brisoleje.');
      addDesc(byHref('outdoor-kuchyne'), 'Modulové zostavy z nerezu a hliníka.');
      /* Pôvodný kompaktný rad je zámerný; pozri poznámku pri menu Pre autá. */
    }

    if (realItem && realItem.dataset.kBatch5 !== 'true') {
      const panel = realItem.querySelector('.kv-mega');
      const list = panel && panel.querySelector('.kv-pod');
      if (panel && list) {
        const photos = ['soltec-carport-plavecky-03.jpg', 'soltec-bioklimaticka-pergola-lucenec.jpg'];
        [].slice.call(list.querySelectorAll(':scope > li')).forEach((li, i) => {
          const a = li.querySelector(':scope > a');
          if (!a) return;
          const photo = document.createElement('span');
          photo.className = 'kv-mega__foto';
          const img = document.createElement('img');
          img.setAttribute('data-k-menu-src', menuAsset(photos[i] || photos[0]));
          img.loading = 'lazy';
          img.decoding = 'async';
          img.alt = i === 0 ? 'Hliníkový carport Soltec pre tri autá' : 'Bioklimatická pergola Soltec pri bazéne';
          photo.appendChild(img);
          a.insertBefore(photo, a.firstChild);

          const text = document.createElement('span');
          text.className = 'kv-mega__real-text';
          while (photo.nextSibling) text.appendChild(photo.nextSibling);
          a.appendChild(text);
        });
        list.classList.remove('kv-pod');
        list.classList.add('kv-mega__real-grid');
        panel.classList.remove('kv-mega--uzke');
        panel.classList.add('kv-mega--batch5', 'kv-mega--real');
        realItem.dataset.kBatch5 = 'true';
      }
    }

    /* Rovnaké overené fotografie aj v mobilnej zásuvke. */
    setDrawerPhoto('pristresky-pre-auta', 'koverta-pristresok-pre-auto-lucenec.jpg');
    setDrawerPhoto('carport-soltec', 'soltec-carport-nitra-hero.jpg');
    setDrawerPhoto('zahradne-pristresky', 'koverta-zahradny-pristresok-hvozdnica.jpg');
    setDrawerPhoto('pevne-prestresenia', 'soltec-prestresenie-vajnory-menu-w1000.webp');
    setDrawerPhoto('bioklimaticke-pergoly', 'soltec-pergola-pri-bazene-antracit.jpg');
    setDrawerPhoto('tienenie', 'soltec-tienenie-lamely-velka-luka.jpg');
    setDrawerPhoto('outdoor-kuchyne', 'soltec-outdoor-kuchyna-graz.jpg');

    const drawerReal = [].slice.call(header.querySelectorAll('.kv-drawer__sk')).find((d) => {
      const s = d.querySelector(':scope > summary');
      return s && /^Realizácie/.test(s.textContent.trim());
    });
    if (drawerReal && drawerReal.dataset.kBatch5 !== 'true') {
      const list = drawerReal.querySelector('.kv-drawer__rad');
      const photos = ['soltec-carport-plavecky-03.jpg', 'soltec-bioklimaticka-pergola-lucenec.jpg'];
      if (list) {
        list.classList.remove('kv-drawer__rad--text');
        list.classList.add('kv-drawer__rad--real');
        [].slice.call(list.querySelectorAll(':scope > li')).forEach((li, i) => {
          const a = li.querySelector(':scope > a');
          if (!a || a.querySelector('.kv-drawer__foto')) return;
          const photo = document.createElement('span');
          photo.className = 'kv-drawer__foto';
          const img = document.createElement('img');
          img.setAttribute('data-k-menu-src', menuAsset(photos[i] || photos[0]));
          img.loading = 'lazy';
          img.decoding = 'async';
          img.alt = i === 0 ? 'Hliníkový carport Soltec pre tri autá' : 'Bioklimatická pergola Soltec pri bazéne';
          photo.appendChild(img);
          const body = document.createElement('span');
          body.className = 'kv-drawer__telo';
          while (a.firstChild) body.appendChild(a.firstChild);
          a.appendChild(photo);
          a.appendChild(body);
        });
      }
      drawerReal.dataset.kBatch5 = 'true';
    }

    /* mega menu — otvára sa hoverom aj klávesnicou, zatvára Escapom */
    const items = [...header.querySelectorAll('[data-k-mega-item]')];
    let hoverTimer;

    /* Fotografie v desktopovom mega menu nemajú dôvod sťahovať sa pri prvom
       vykreslení stránky. HTML si ich URL drží v data atribútoch a src sa
       doplní až v okamihu, keď návštevník konkrétne menu naozaj otvorí. */
    const nacitajMenuFotky = (item, vyber) => {
      item.querySelectorAll(vyber || '.kv-mega img[data-k-menu-src]').forEach((img) => {
        const src = img.getAttribute('data-k-menu-src');
        const srcset = img.getAttribute('data-k-menu-srcset');
        if (src) {
          /* Fotka sa po stiahnutí prelnie, nenaskočí naraz. */
          img.classList.add('je-nacitava');
          const hotovo = () => img.classList.remove('je-nacitava');
          img.addEventListener('load', hotovo, { once: true });
          /* Keď sa fotka nenačíta, ostane len sivé pole karty — nie ikona
             rozbitého obrázka s otáznikom (tak to vyzeralo na iPhone). */
          img.addEventListener('error', () => { hotovo(); img.style.visibility = 'hidden'; }, { once: true });
          img.setAttribute('src', src);
          img.removeAttribute('data-k-menu-src');
          if (img.complete) hotovo();
        }
        if (srcset) {
          img.setAttribute('srcset', srcset);
          img.removeAttribute('data-k-menu-srcset');
        }
      });
    };

    const closeAll = (except) => {
      items.forEach((item) => {
        if (item === except) return;
        item.classList.remove('is-open');
        const trigger = item.querySelector('[data-k-mega-trigger]');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
      });
    };

    items.forEach((item) => {
      const trigger = item.querySelector('[data-k-mega-trigger]');
      if (!trigger) return;

      const open = () => {
        clearTimeout(hoverTimer);
        closeAll(item);
        nacitajMenuFotky(item);
        item.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
      };
      const close = () => {
        item.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
      };

      item.addEventListener('mouseenter', open);
      item.addEventListener('mouseleave', () => {
        hoverTimer = setTimeout(close, 260);
      });
      trigger.addEventListener('click', (e) => {
        e.preventDefault();
        /* Fokus aj hover môžu menu otvoriť ešte pred udalosťou click.
           Click ho preto vždy nechá otvorené; inak sa po kliknutí okamžite
           zavrelo. Zatvorenie rieši Escape, klik mimo alebo odchod myšou. */
        open();
      });
      item.addEventListener('focusin', open);
      item.addEventListener('focusout', (e) => {
        if (!item.contains(e.relatedTarget)) close();
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAll(null);
    });
    document.addEventListener('click', (e) => {
      if (!header.contains(e.target)) closeAll(null);
    });

    /* mobilná zásuvka */
    const drawer = header.querySelector('[data-k-drawer]');
    const scrim = header.querySelector('[data-k-scrim]');
    const openBtn = header.querySelector('[data-k-drawer-open]');
    const closeBtn = header.querySelector('[data-k-drawer-close]');

    if (drawer && scrim && openBtn) {
      /* Na telefóne sme košík vyčistili z úzkej hlavičky, preto ostáva
         dostupný v zásuvke. Pridáva sa skriptom, aby sa nemusel kopírovať
         rovnaký odkaz do každej statickej podstránky. */
      /* Košík na tomto webe nie je. Nič sa nikam nepridáva, cena je
         orientačná a objednávka ide cez cenovú ponuku. Odkaz mieril na
         /cart starého e-shopu, takže by po prepnutí domény skončil na 404
         a pritom stál v hlavičke na každej stránke. */

      /* Zásuvka je zavretá posunutím mimo obrazovku, nie skrytím. Odkazy v nej
         teda ostávali na tabulátore: po hlavičke skočil kurzor do zavretého
         menu a človek písal do niečoho, čo nevidel. `inert` ju vyradí celú —
         z tabulátora, z myši aj z odčítača obrazovky. */
      const uspi = (spi) => {
        if ('inert' in HTMLElement.prototype) drawer.inert = spi;
        drawer.setAttribute('aria-hidden', String(spi));
      };

      /* Kým je zásuvka otvorená, tabulátor sa v nej točí dokola. Bez toho
         prešiel za posledný odkaz do stránky pod prekrytím — kurzor zmizol
         za tmavým sklom a Escape už nemal čo zavrieť. */
      const OSTRE = 'a[href], button:not([disabled]), summary, input, select, textarea, [tabindex]:not([tabindex="-1"])';
      const drz = (e) => {
        if (e.key !== 'Tab' || !drawer.classList.contains('is-open')) return;
        const body = [].slice.call(drawer.querySelectorAll(OSTRE))
          .filter((el) => el.offsetWidth || el.offsetHeight || el.getClientRects().length);
        if (!body.length) return;
        const prvy = body[0];
        const posledny = body[body.length - 1];
        if (e.shiftKey && document.activeElement === prvy) { e.preventDefault(); posledny.focus(); }
        else if (!e.shiftKey && document.activeElement === posledny) { e.preventDefault(); prvy.focus(); }
      };

      const mobilneMenu = window.matchMedia('(max-width: 1023px)');
      let predosleOverflow = '';
      const setDrawer = (open, vratFokus = true) => {
        if (open === drawer.classList.contains('is-open')) return;
        drawer.classList.toggle('is-open', open);
        scrim.classList.toggle('is-open', open);
        openBtn.setAttribute('aria-expanded', String(open));
        uspi(!open);
        if (open) {
          predosleOverflow = document.documentElement.style.overflow;
          document.documentElement.style.overflow = 'hidden';
        } else {
          document.documentElement.style.overflow = predosleOverflow;
        }
        /* Lepivý pás s ponukou prekrýval spodok otvoreného menu — posledná
           položka aj telefónne číslo boli spolovice pod ním. Kým je menu
           otvorené, pás odchádza; po zavretí sa vráti. */
        document.documentElement.classList.toggle('ma-otvorene-menu', open);
        if (open) nacitajMenuFotky(drawer, 'img[data-k-menu-src]');
        if (open) {
          const first = drawer.querySelector('a, button');
          if (first) first.focus();
        } else if (vratFokus && mobilneMenu.matches) {
          openBtn.focus();
        }
      };

      const priZmeneMenu = (stav) => { if (!stav.matches) setDrawer(false, false); };
      if (mobilneMenu.addEventListener) mobilneMenu.addEventListener('change', priZmeneMenu);
      else if (mobilneMenu.addListener) mobilneMenu.addListener(priZmeneMenu);
      openBtn.addEventListener('click', () => setDrawer(true));
      if (closeBtn) closeBtn.addEventListener('click', () => setDrawer(false));
      scrim.addEventListener('click', () => setDrawer(false));
      drawer.addEventListener('keydown', drz);
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && drawer.classList.contains('is-open')) setDrawer(false);
      });
      /* Odkaz v menu vedie na kotvu na tej istej stránke — menu sa má zavrieť,
         inak ostane prekrytie nad cieľom, na ktorý človek práve klikol. */
      drawer.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('a[href]');
        if (a && drawer.classList.contains('is-open')) setDrawer(false);
      });
      uspi(true);
    }
  }

  /* --- štart -------------------------------------------------------------- */

  /* Každá sekcia sa spúšťa samostatne. Keď na stránke nejaká chýba — a na
     podstránkach chýba väčšina — nesmie jej chyba zhodiť zvyšok: predtým
     padlo odkrývanie obsahu a stránka ostala prázdna biela. */
  const spusti = (fn, ciel) => {
    try { fn(ciel); }
    catch (e) { if (window.console) console.warn('koverta: ' + fn.name + ': ' + e.message); }
  };

  /* Naštartovanie stránky trvalo šesťdesiat milisekúnd v jedinom snímku —
     to je štyri snímky, počas ktorých prehliadač nestihol nič vykresliť a
     stránka na začiatku sekla. Hneď preto beží len to, čo je vidieť alebo
     čo musí odpovedať na prvý dotyk: odkrytie obsahu, nadpis, hlavička
     a video v úvode. Zvyšok sa rozdelí do snímkov po ôsmich
     milisekundách, takže žiadny z nich nezmešká svoj termín. */
  /* Pri výpadku menšej CDN verzie skúsi galéria pôvodnú fotografiu raz.
     Funkčné obrázky ani lazy loading tým nevytvárajú ďalšie požiadavky. */
  function initFotoNahrada(root) {
    root.querySelectorAll('#realGrid img[srcset]').forEach((img) => {
      if (img.dataset.kFotoReady) return;
      img.dataset.kFotoReady = 'true';
      const nahrad = () => {
        if (!img.hasAttribute('srcset') || !img.getAttribute('src')) return;
        img.removeAttribute('srcset');
        img.removeAttribute('sizes');
      };
      img.addEventListener('error', nahrad, { once: true });
      if (img.complete && !img.naturalWidth) nahrad();
    });
  }
  /* --- Galéria po riadkoch ---------------------------------------------------
     Tristo kariet naraz prehliadač obsluhuje v každom snímku scrollovania,
     aj keď ich vidno deväť, a na slabšom počítači sa stránka sekala. Karty
     hlboko pod oknom sa preto vynechajú a riadok sa pridá dve obrazovky
     vopred. Výška galérie ostáva po celý čas presne rovnaká (odmeria sa
     s úplným zoznamom), takže posuvník ani odkaz na mapu neposkočia.
     Karty nad oknom sa už neskrývajú. Na telefóne je galéria rad do strany
     a ostáva celá. */
  function initGaleriaPoRiadkoch(root) {
    const grid = root.querySelector('#realGrid');
    if (!grid || !window.MutationObserver) return;
    const karty = [].slice.call(grid.querySelectorAll('.kh-work__item'));
    if (karty.length < 60) return;
    let zvysne = [];
    let caka = false;
    let sirka = 0;

    const uvolni = () => {
      zvysne.forEach((z) => z.el.classList.remove('je-neskor'));
      zvysne = [];
      grid.style.minHeight = '';
      grid.style.alignContent = '';
    };
    const hranica = () => window.innerHeight + Math.max(2000, window.innerHeight * 2);
    const pridaj = () => {
      caka = false;
      if (!zvysne.length) return;
      const po = hranica() - grid.getBoundingClientRect().top;
      let n = 0;
      while (n < zvysne.length && zvysne[n].hore < po) n += 1;
      if (!n) return;
      if (n === zvysne.length) { uvolni(); return; }
      zvysne.splice(0, n).forEach((z) => z.el.classList.remove('je-neskor'));
    };
    const rozloz = () => {
      uvolni();
      sirka = window.innerWidth;
      if (getComputedStyle(grid).display !== 'grid') return;
      /* Najprv všetko odmerať, až potom skrývať. */
      const g = grid.getBoundingClientRect();
      if (!g.height) return;
      const po = hranica() - g.top;
      zvysne = karty.filter((el) => !el.hidden)
        .map((el) => ({ el, hore: el.getBoundingClientRect().top - g.top }))
        .filter((z) => z.hore >= po);
      if (!zvysne.length) return;
      grid.style.minHeight = g.height + 'px';
      grid.style.alignContent = 'start';
      zvysne.forEach((z) => z.el.classList.add('je-neskor'));
    };
    const naplan = () => {
      if (caka || !zvysne.length) return;
      caka = true;
      window.requestAnimationFrame(pridaj);
    };
    rozloz();
    window.addEventListener('scroll', naplan, { passive: true });
    window.addEventListener('resize', () => { if (window.innerWidth !== sirka) rozloz(); else naplan(); });
    window.addEventListener('beforeprint', uvolni);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(rozloz);
    new MutationObserver(rozloz).observe(grid, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  }
  const HNED = [initFotoNahrada, initPohyb, initReveal, initHeadline, initAnchors, initVideo];
  const POTOM = [initRail, initFilters, initGaleriaPoRiadkoch, initFaq, initTyp, initProcess, initShots,
                 initMatTabs, initVyberRozmeru, initSelect, initSubory, initScrub, initPrelet,
                 initDopyt, initDopytModal, predvyplnHladane, initMapa, initKatalogAut, initLupa, initVrstvy, initSlucka, initKviz, initBrandDialog, initTyp2];

  const davkuj = (ulohy) => {
    let i = 0;
    const krok = () => {
      const zaciatok = performance.now();
      while (i < ulohy.length && performance.now() - zaciatok < 8) ulohy[i++]();
      if (i < ulohy.length) requestAnimationFrame(krok);
    };
    requestAnimationFrame(krok);
  };

  function init(scope) {
    const ulohy = [];
    scope.querySelectorAll('[data-k-header]').forEach((h) => spusti(initHeader, h));
    scope.querySelectorAll('[data-k-root]').forEach((root) => {
      if (root.dataset.kReady === 'true') return;
      root.dataset.kReady = 'true';
      HNED.forEach((fn) => spusti(fn, root));
      POTOM.forEach((fn) => ulohy.push(() => spusti(fn, root)));
    });
    const dok = scope === document ? document : scope;
    // Vyhľadávanie je v hlavičke, teda mimo [data-k-root] — inicializuje sa
    // na úrovni dokumentu, aby videlo aj obsah stránky, v ktorom hľadá.
    ulohy.push(() => spusti(initSearch, dok));
    ulohy.push(() => spusti(initDok, dok));
    /* Výzvy sú aj v hlavičke a v lepivom pruhu, teda mimo [data-k-root] —
       výmena nápisu sa preto zapína na úrovni dokumentu. */
    if (ulohy.length) davkuj(ulohy);
  }

  const boot = () => init(document);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(boot), { once: true });
  } else {
    /* Skript beží na konci tela, takže dokument je už rozobraný. Keby sa
       štart spustil rovno tu, pripočítal by sa k snímku, v ktorom sa skript
       vyhodnocuje — a to je práve ten dlhý snímok. */
    requestAnimationFrame(boot);
  }

  document.addEventListener('shopify:section:load', (e) => init(e.target));
})();

/* Predvyplnenie dopytu.
   Majiteľ vytkol, že kto klikne na „chcem rozmer na mieru", musí rozmer
   napísať znova, hoci ho web už pozná. Odkaz na dopyt preto môže niesť
   data-k-dopyt s textom, ktorý sa vloží do poľa správy. Vlastný text
   návštevníka sa neprepisuje — vyplní sa len prázdne pole. */
(function () {
  'use strict';

  const POLE = 'textarea[name="contact[body]"]';

  function vloz(text) {
    const pole = document.querySelector(POLE);
    if (!pole || !text) return;
    /* Človek už písal — nesiahame na to. Text, ktorý sme vložili sami
       (napríklad s inou farbou), sa ale smie vymeniť. */
    if (pole.value.trim() && pole.value !== pole.dataset.kAuto) return;
    pole.value = text;
    pole.dataset.kAuto = text;
    pole.dispatchEvent(new Event('input', { bubbles: true }));
    /* Kurzor na koniec, nech sa dá rovno dopisovať. Fokus až po doskrolovaní
       na kotvu, inak prehliadač skok na formulár prepíše. */
    if (window.matchMedia('(hover: none)').matches) return;   // klávesnica by zakryla formulár
    window.setTimeout(() => {
      try { pole.focus({ preventScroll: true }); pole.setSelectionRange(pole.value.length, pole.value.length); }
      catch (e) {}
    }, 420);
  }

  document.addEventListener('click', (e) => {
    const odkaz = e.target.closest('a[data-k-dopyt]');
    /* Keď je na stránke okno dopytu, predvyplní sa ono samo. */
    if (odkaz && !document.querySelector('[data-k-dopyt-modal]')) vloz(odkaz.dataset.kDopyt);
  });

  /* Rozmer v adrese vyplní dopyt aj bez kliknutia na odkaz — človek sa sem
     mohol dostať odkazom z konfigurátora, kde si rozmer nastavil sám. */
  document.addEventListener('DOMContentLoaded', () => {
    const q = new URLSearchParams(window.location.search);
    const w = Number(q.get('w')), l = Number(q.get('l'));
    /* Konfigurátor si dopyt píše sám a rozmer v ňom je — veta navrch by
       ho zopakovala. */
    const vKonfiguratore = /konfigurator/.test(window.location.pathname);
    if (w > 0 && l > 0 && !vKonfiguratore) vloz(`Mám záujem o rozmer ${w} × ${l} mm.`);
    if (window.location.hash === '#ponuka') {
      const odkaz = document.querySelector('a[data-k-dopyt][href$="#ponuka"]');
      if (odkaz && !(w > 0)) vloz(odkaz.dataset.kDopyt);
    }
  });
})();
