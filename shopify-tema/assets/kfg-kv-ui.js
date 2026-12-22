/* Vzhľad konfigurátora 2026 (návrh z Claude Design, 12/2026).
   Táto vrstva len preskladá a dokreslí ovládanie: hlavičku panela, kroky,
   cenovú lištu, panel s nástrojmi nad 3D a okno „Ako si ho chcete pozrieť?“.
   Logika, ceny, 3D aj dopyt ostávajú v soltec-premium.js a koverta-2026.js —
   všetko tu iba kliká na ich vlastné tlačidlá a číta ich vlastné výpisy. */
(function () {
  'use strict';

  var REDUCED = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var SVG = 'http://www.w3.org/2000/svg';
  /* Adresa pri načítaní: uložená zostava (z=) alebo rozmer z odkazu (w=, l=)
     znamená, že prístrešok je už vybraný — úvodný krok sa preskočí. */
  /* Adresa, s ktorou zákazník prišiel. Na pomalšom telefóne stihne konfigurátor
     dopísať rozmer do adresy skôr, než sa spustí tento súbor, a úvodný výber
     prístrešku by sa preskočil. Preto sa číta pôvodná adresa načítania. */
  var START_Q = location.search;
  try {
    var nacitanie = performance.getEntriesByType('navigation')[0];
    if (nacitanie && nacitanie.name) START_Q = new URL(nacitanie.name).search;
  } catch (e) {}

  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    if (html != null) e.innerHTML = html;
    return e;
  }

  var IKONA = {
    sipka: '<svg viewBox="0 0 24 24" aria-hidden="true" class="kvx-arr"><path d="M4 12h13M12 6l6 6-6 6"/></svg>',
    spat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H7M12 6l-6 6 6 6"/></svg>',
    fajka: '<svg viewBox="0 0 20 20" aria-hidden="true" class="kvx-fajka"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
    full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    otoc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3v4.3h-4.3M5.5 21v-4.3h4.3"/></svg>',
    scena: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9 12 5l9 4"/><path d="M5 8.5V19M19 8.5V19"/><path d="M8 18v-2l1.4-2.2h5.2L16 16v2"/></svg>',
    pero: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>',
    zavriet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    prazdne: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M3 6h26"/><path d="M6 6v15M26 6v15"/></svg>',
    auto: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M3 6h26"/><path d="M6 6v15M26 6v15"/><path d="M10 20v-2.4l1.8-2.6h8.4l2.6 2.6V20"/><circle cx="12.6" cy="20" r="1.3"/><circle cx="19.6" cy="20" r="1.3"/></svg>',
    posedenie: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M3 6h26"/><path d="M6 6v15M26 6v15"/><path d="M12 15h8M16 15v6M11 21h10"/></svg>',
    studio: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="10" r="5"/><path d="M4 20h16"/></svg>',
    dom: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-5h4v5"/></svg>',
    zahrada: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8" r="4"/><path d="M8 12v8M14 20c0-4 2-7 6-8-1 4-3 7-6 8Z"/></svg>'
  };

  function init(root) {
    if (!root || root.dataset.kvx === '1') return;
    var section = root.querySelector('.sp-cfg');
    var grid = root.querySelector('.sp-cfg__grid');
    var stage = root.querySelector('.sp-stage');
    var panel = root.querySelector('.sp-panel');
    var rail = root.querySelector('.sp-rail');
    var navrow = root.querySelector('.sp-navrow');
    if (!section || !grid || !stage || !panel || !rail || !navrow) return;
    root.dataset.kvx = '1';
    document.documentElement.classList.add('kvx');

    var page = root.getAttribute('data-sp-page') || 'koverta';

    /* ---------------------------------------------------------- výška hlavičky
       Konfigurátor vypĺňa okno pod hlavičkou webu. Pri nízkom okne (≤ 800 px)
       sa čierny pás hlavičky skryje (CSS) a výška sa prepočíta. */
    var header = document.querySelector('[data-k-header]') || document.querySelector('.kv-header');
    function merajHlavicku() {
      var h = header ? Math.round(header.getBoundingClientRect().height) : 0;
      document.documentElement.style.setProperty('--kvx-head', h + 'px');
    }
    merajHlavicku();
    window.addEventListener('resize', merajHlavicku, { passive: true });
    window.addEventListener('load', merajHlavicku);

    /* ---------------------------------------------------- hlavička panela */
    var tab = document.querySelector('[data-kv-tab="' + page + '"]');
    var logo = tab && tab.querySelector('.kv-cfg__logo');
    var nazov = tab && tab.querySelector('strong');
    var head = el('div', { class: 'kvx-head' });
    var znacka = el('div', { class: 'kvx-head__znacka' });
    if (logo) {
      var l = logo.cloneNode(true);
      l.removeAttribute('class');
      l.className = 'kvx-head__logo' + (/soltec/i.test(logo.getAttribute('alt') || '') ? ' kvx-head__logo--soltec' : '');
      znacka.appendChild(l);
    }
    znacka.appendChild(el('span', { class: 'kvx-head__nazov', text: nazov ? nazov.textContent.trim() : '' }));
    head.appendChild(znacka);
    panel.insertBefore(head, panel.firstChild);

    /* Výber prístrešku je prvý krok konfigurátora (rovnaké odkazy ako
       v pôvodnom prepínači nad konfigurátorom). */
    var uvodEl = el('div', { class: 'sp-step kvx-uvod' });
    uvodEl.appendChild(el('div', { class: 'kvx-uvod__head' }, '<h2 class="kvx-uvod__title">Čo chcete prestrešiť?</h2>'));
    document.querySelectorAll('.kv-cfg__skupina').forEach(function (sk) {
      var lab = sk.querySelector('.kv-cfg__label');
      var grp = el('div', { class: 'kvx-uvod__grp', role: 'group' });
      if (lab) { var gl = el('p', { class: 'kvx-uvod__group', text: lab.textContent.trim() }); uvodEl.appendChild(gl); }
      sk.querySelectorAll('[data-kv-tab]').forEach(function (a) {
        var k = a.cloneNode(true);
        k.className = 'kvx-produkt';
        k.removeAttribute('data-kv-tab');
        k.setAttribute('data-kvx-produkt', a.getAttribute('data-kv-tab'));
        /* Krátky názov: skupina nad dlaždicou už hovorí „Pre autá“ /
           „Pre dom a záhradu“, takže to v názve netreba opakovať. */
        var KRATKO = { koverta: 'Oceľový prístrešok', carport: 'Hliníkový prístrešok', canopy: 'Terasa a vstup', zahrada: 'Prístrešok nad terasu', bio: 'Pergola s lamelami' };
        var kn = KRATKO[a.getAttribute('data-kv-tab')], ks = k.querySelector('strong');
        if (kn && ks) { k.setAttribute('aria-label', ks.textContent.trim()); ks.textContent = kn; }
        k.insertAdjacentHTML('beforeend', '<span class="kvx-tick">' + IKONA.fajka + '</span>');
        if (a.getAttribute('data-kv-tab') === page) k.setAttribute('aria-current', 'page');
        else k.removeAttribute('aria-current');
        grp.appendChild(k);
      });
      uvodEl.appendChild(grp);
    });
    var stepsHost = panel.querySelector('.sp-steps');
    if (stepsHost) stepsHost.insertBefore(uvodEl, stepsHost.firstChild);
    var dialogy = [];
    function otvorDlg(d, spat) {
      d.hidden = false;
      d._spat = spat || document.activeElement;
      requestAnimationFrame(function () { d.classList.add('is-open'); });
      var f = d.querySelector('[aria-current="page"], button, a');
      if (f) f.focus({ preventScroll: true });
      dialogy.push(d);
    }
    function zavriDlg(d) {
      if (d.hidden) return;
      d.classList.remove('is-open');
      var hotovo = function () { d.hidden = true; };
      if (REDUCED.matches) hotovo(); else setTimeout(hotovo, 220);
      dialogy = dialogy.filter(function (x) { return x !== d; });
      if (d._spat && d._spat.focus) d._spat.focus({ preventScroll: true });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && dialogy.length) zavriDlg(dialogy[dialogy.length - 1]);
    });

    /* ----------------------------------------------------------- kroky */
    rail.setAttribute('role', 'navigation');
    rail.removeAttribute('aria-label');
    var nav = el('nav', { class: 'kvx-steps', 'aria-label': 'Kroky konfigurátora' });
    rail.parentNode.insertBefore(nav, rail);
    nav.appendChild(rail);
    rail.removeAttribute('role');
    var track = el('span', { class: 'kvx-steps__track', 'aria-hidden': 'true' });
    var prog = el('span', { class: 'kvx-steps__prog', 'aria-hidden': 'true' });
    nav.insertBefore(prog, rail);
    nav.insertBefore(track, prog);
    var railBtns = Array.prototype.slice.call(rail.querySelectorAll('[data-sp-goto]'));
    /* Prvý krok „Prístrešok“ patrí len tejto vrstve; kroky konfigurátora sa
       v ukazovateli posunú o jedno ďalej. */
    var uvodBtn = el('button', { type: 'button', class: 'kvx-uvod-btn', 'data-kvx-uvod': '' }, '<i><span class="kvx-n">1</span>' + IKONA.fajka + '</i><span>Prístrešok</span>');
    rail.insertBefore(uvodBtn, rail.firstChild);
    railBtns.forEach(function (b) {
      var i = b.querySelector('i');
      if (i && !i.querySelector('.kvx-n')) {
        i.innerHTML = '<span class="kvx-n">' + (Number(b.dataset.spGoto) + 1) + '</span>' + IKONA.fajka;
      }
    });
    var vsetky = [uvodBtn].concat(railBtns);
    var uvod = false, eKrok = 1, ePocet = railBtns.length, eMena = [];
    var posledny = 0;
    function krokyStav() {
      var pocet = ePocet + 1, step = uvod ? 1 : eKrok + 1;
      var edge = 50 / pocet, span = 100 - 100 / pocet;
      nav.style.setProperty('--kvx-edge', edge + '%');
      nav.style.setProperty('--kvx-prog', (pocet > 1 ? ((step - 1) / (pocet - 1)) * span : 0) + '%');
      vsetky.forEach(function (b, k) {
        var i = k + 1;
        b.setAttribute('aria-current', i === step ? 'step' : 'false');
        var nm = (b.querySelector(':scope > span') || b).textContent.trim();
        b.setAttribute('aria-label', 'Krok ' + i + ' z ' + pocet + ': ' + nm + (i < step ? ', hotovo' : ''));
        b.classList.toggle('is-done', i < step);
        /* Nový krok „naskočí“ až potom, čo k nemu dobehne čiara. */
        if (i === step && posledny && step !== posledny && !REDUCED.matches) {
          b.classList.remove('is-pop'); void b.offsetWidth; b.classList.add('is-pop');
        }
        if (i === step - 1 && step > posledny && posledny && !REDUCED.matches) {
          b.classList.remove('is-draw'); void b.offsetWidth; b.classList.add('is-draw');
        }
      });
      posledny = step;
    }

    /* --------------------------------------------------------- cenová lišta */
    var back = navrow.querySelector('[data-sp-back]');
    var next = navrow.querySelector('[data-sp-next]');
    var priceBox = navrow.querySelector('.sp-navrow__price');
    var mini = navrow.querySelector('[data-sp-mini-total]');
    if (back) { back.classList.add('kvx-ic', 'kvx-back'); back.setAttribute('aria-label', 'Späť na predchádzajúci krok'); back.innerHTML = IKONA.spat; }
    if (next) next.classList.add('kvx-btn', 'kvx-btn--primary', 'kvx-next');
    /* Popis pod cenou je v pôvodnom výpise textový uzol za číslom. */
    var popis = el('span', { class: 'kvx-price__label' });
    var odo = el('span', { class: 'kvx-odo', 'aria-hidden': 'true' });
    if (priceBox && mini) {
      var texty = [];
      Array.prototype.slice.call(priceBox.childNodes).forEach(function (n) {
        if (n.nodeType === 3 && n.textContent.trim()) { texty.push(n.textContent.trim()); n.textContent = ''; }
      });
      popis.textContent = texty.join(' ') || 'orientačne, s DPH, dopravou aj montážou';
      mini.classList.add('kvx-sr');
      priceBox.insertBefore(odo, mini);
      priceBox.appendChild(popis);
      navrow.insertBefore(priceBox, navrow.firstChild);
    }
    var cifry = [];
    /* Tachometer sa točí len pri zmene ceny. Pri prechode na iný krok
       konfigurátor panel prekresľuje a cena môže na okamih prebliknúť —
       vtedy sa číslo len prepíše, bez otáčania (pokyn majiteľa, 17. 12. 2026). */
    var krokCas = 0;
    root.addEventListener('sp:step', function () { krokCas = Date.now(); });
    function tachometer(text) {
      text = String(text || '').replace(/\s+/g, ' ').trim();
      /* Rozmer na mieru: žiadne číslo, len „Cena na vyžiadanie“. Predtým
         tu ostala posledná katalógová cena (hlásenie majiteľa, 20. 12. 2026). */
      if (/vyžiadanie/i.test(text)) {
        if (odo.dataset.v === text) return;
        odo.dataset.v = text;
        cifry = [];
        odo.innerHTML = '';
        odo.appendChild(el('span', { class: 'kvx-odo__c' }, text));
        return;
      }
      if (!/\d/.test(text)) return;
      if (odo.dataset.v === text) return;
      var ticho = Date.now() - krokCas < 700;
      odo.classList.toggle('kvx-odo--ticho', ticho);
      if (ticho) setTimeout(function () { odo.classList.remove('kvx-odo--ticho'); }, 50);
      var prvy = !odo.dataset.v;
      odo.dataset.v = text;
      var znaky = text.split('');
      /* Pri inom počte znakov (napr. 4 697 € → 12 008 €) sa stĺpce postavia
         nanovo; ostatné sa len pretočia. */
      if (cifry.length !== znaky.length || znaky.some(function (ch, i) { return /\d/.test(ch) !== /\d/.test(cifry[i].ch); })) {
        odo.innerHTML = '';
        cifry = znaky.map(function (ch) {
          var box = el('span', { class: /\d/.test(ch) ? 'kvx-odo__d' : 'kvx-odo__c' });
          var strip = el('span', { class: 'kvx-odo__s' });
          if (/\d/.test(ch)) {
            /* Každá číslica má vlastný riadok s pevnou výškou. Stĺpec z textu
               s koncami riadkov si iPhone vysádzal inak a číslica ostala
               zaseknutá medzi dvoma polohami (hlásenie majiteľa, 17. 12. 2026). */
            for (var c = 0; c < 10; c++) strip.appendChild(el('span', { class: 'kvx-odo__r' }, String(c)));
            strip.style.transform = 'translateY(-' + (prvy ? Number(ch) : 0) * 1.1 + 'em)';
          } else strip.textContent = ch;
          box.appendChild(strip);
          odo.appendChild(box);
          return { ch: ch, strip: strip };
        });
        if (!prvy) void odo.offsetWidth;
      }
      znaky.forEach(function (ch, i) {
        cifry[i].ch = ch;
        if (/\d/.test(ch)) cifry[i].strip.style.transform = 'translateY(-' + Number(ch) * 1.1 + 'em)';
      });
    }
    if (mini) {
      tachometer(mini.textContent);
      new MutationObserver(function () { tachometer(mini.textContent); }).observe(mini, { childList: true, characterData: true, subtree: true });
    }

    function nastavDalej() {
      if (!next) return;
      var posl = !uvod && eKrok >= ePocet;
      navrow.classList.toggle('kvx-final', posl);
      section.dataset.kvxStep = String(uvod ? 0 : eKrok);
      section.dataset.kvxLast = posl ? '1' : '';
      var dalsi = String((uvod ? eMena[0] : eMena[eKrok]) || '').trim();
      /* Dlhý názov kroku („Strecha a farby“) by tlačidlo roztiahol cez cenu. */
      if (dalsi.length > 10) dalsi = dalsi.split(/\s+/)[0];
      var t = posl ? 'Chcem presnú ponuku' : (uvod ? 'Začať: ' : 'Ďalej: ') + dalsi;
      next.innerHTML = '<span>' + t + '</span>' + IKONA.sipka;
      next.setAttribute('aria-label', t);
      /* Späť z prvého kroku konfigurátora vedie na výber prístrešku. */
      if (back) back.disabled = uvod;
    }
    function vykresli() {
      root.classList.toggle('kvx-uvod-on', uvod);
      krokyStav();
      nastavDalej();
    }
    function nastavUvod(zap) {
      if (uvod === zap) return;
      uvod = zap;
      vykresli();
      var st = panel.querySelector('.sp-steps');
      if (st) st.scrollTop = 0;
    }

    root.addEventListener('sp:step', function (e) {
      var d = e.detail || {};
      eKrok = d.step || 1; ePocet = d.steps || ePocet;
      if (d.names && d.names.length) eMena = d.names;
      vykresli();
      if (d.step >= 2) scenaPrvyKrat();
    });

    /* Náznak, že pod okrajom panela sú ďalšie voľby (pokyn majiteľa,
       17. 12. 2026): bez neho zákazník nevedel, že má scrollovať. Tlačidlo
       sa ukáže, len keď je pod okrajom viac než 24 px obsahu, a posunie
       panel o kus nižšie. */
    var scrollBox = panel.querySelector('.sp-steps');
    if (scrollBox) {
      var viac = el('button', { type: 'button', class: 'kvx-viac', 'aria-label': 'Posunúť nižšie, je tu viac', hidden: '' },
        '<span>Viac nižšie</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>');
      scrollBox.parentNode.insertBefore(viac, scrollBox.nextSibling);
      var viacRaf = 0;
      var viacStav = function () {
        viacRaf = 0;
        var zvysok = scrollBox.scrollHeight - scrollBox.clientHeight - scrollBox.scrollTop;
        var ukaz = scrollBox.clientHeight > 0 && zvysok > 24;
        if (viac.hidden === ukaz) viac.hidden = !ukaz;
      };
      var viacPlan = function () { if (!viacRaf) viacRaf = requestAnimationFrame(viacStav); };
      scrollBox.addEventListener('scroll', viacPlan, { passive: true });
      window.addEventListener('resize', viacPlan, { passive: true });
      new MutationObserver(viacPlan).observe(scrollBox, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
      if (window.ResizeObserver) new ResizeObserver(viacPlan).observe(scrollBox);
      viac.addEventListener('click', function () {
        scrollBox.scrollBy({ top: Math.round(scrollBox.clientHeight * 0.7), behavior: REDUCED.matches ? 'auto' : 'smooth' });
      });
      viacPlan();
    }
    /* Zachytenie pred konfigurátorom: Ďalej na úvode, Späť v prvom kroku
       a klik na krok v ukazovateli. */
    navrow.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-sp-next], [data-sp-back]');
      if (!t) return;
      if (t.hasAttribute('data-sp-next') && uvod) {
        e.preventDefault(); e.stopImmediatePropagation();
        nastavUvod(false);
      } else if (t.hasAttribute('data-sp-back') && !uvod && eKrok === 1) {
        e.preventDefault(); e.stopImmediatePropagation();
        nastavUvod(true);
      }
    }, true);
    rail.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('button');
      if (!t) return;
      if (t === uvodBtn) { nastavUvod(true); return; }
      if (uvod) { uvod = false; root.classList.remove('kvx-uvod-on'); }
    }, true);
    /* Iný prístrešok: stránka sa načíta nanovo a pokračuje sa rozmerom. */
    uvodEl.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-kvx-produkt]');
      if (!a) return;
      if (a.getAttribute('data-kvx-produkt') === page) { e.preventDefault(); nastavUvod(false); return; }
      try { sessionStorage.setItem('kvx-zvoleny', '1'); } catch (er) {}
    });

    /* ------------------------------------------------- nástroje nad 3D */
    var bar = stage.querySelector('.sp-stage__bar');
    var views = stage.querySelector('.sp-viewpick');
    var zoomTools = stage.querySelector('.sp-zoom-tools');
    var zoomToggle = stage.querySelector('[data-sp-zoom-toggle]');
    var openFull = stage.querySelector('[data-sp-cfg-open]');
    var tools = el('div', { class: 'kvx-tools', role: 'toolbar', 'aria-label': 'Ovládanie 3D náhľadu' });
    if (views) {
      tools.appendChild(views);
      /* Na telefóne je výber pohľadu rozbaľovací zoznam. */
      var sel = el('select', { class: 'kvx-viewsel', 'aria-label': 'Pohľad na model' });
      views.querySelectorAll('[data-sp-view]').forEach(function (b) {
        var o = el('option', { value: b.dataset.spView, text: b.textContent.trim() });
        if (b.getAttribute('aria-pressed') === 'true') o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', function () {
        var b = views.querySelector('[data-sp-view="' + sel.value + '"]');
        if (b) b.click();
      });
      new MutationObserver(function () {
        var b = views.querySelector('[aria-pressed="true"]');
        if (b) sel.value = b.dataset.spView;
      }).observe(views, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
      var selBox = el('span', { class: 'kvx-viewsel__box' });
      selBox.appendChild(sel);
      selBox.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
      tools.appendChild(selBox);
    }
    if (zoomTools) {
      tools.appendChild(el('span', { class: 'kvx-tools__sep', 'aria-hidden': 'true' }));
      var reset = zoomTools.querySelector('[data-zoom-step="reset"]');
      if (reset) reset.hidden = true;
      zoomTools.hidden = false;
      zoomTools.removeAttribute('hidden');
      var zIn = zoomTools.querySelector('[data-zoom-step="in"]');
      var zOut = zoomTools.querySelector('[data-zoom-step="out"]');
      if (zIn) zIn.innerHTML = IKONA.plus;
      if (zOut) zOut.innerHTML = IKONA.minus;
      tools.appendChild(zoomTools);
      /* Nástroje priblíženia sa pri prepnutí režimu znova skrývajú —
         v novom paneli sú stále. */
      new MutationObserver(function () { if (zoomTools.hidden) zoomTools.hidden = false; })
        .observe(zoomTools, { attributes: true, attributeFilter: ['hidden'] });
    }
    /* Celá obrazovka bola rozbitá (spodná lišta s cenou pod okrajom) — zrušená.
       Na jej miesto patrí pohyb doplnkov: „Zavrieť všetko / Otvoriť všetko“
       stáli v starej lište nad scénou, ktorú nový vzhľad skrýva, takže ZIP
       roletou, posuvnými panelmi ani lamelami sa nedalo pohnúť v žiadnom
       kroku. Tlačidlá ukáže CSS len vtedy, keď je čím hýbať (data-sp-pohyb). */
    if (typeof window.CustomEvent === 'function') {
      var pohyb = el('span', { class: 'kvx-move', role: 'group', 'aria-label': 'Pohyb rolety, panelov a lamiel' });
      [['Zavrieť všetko', 0], ['Otvoriť všetko', 1]].forEach(function (d) {
        var b = el('button', { type: 'button', class: 'kvx-move__btn', text: d[0] });
        b.addEventListener('click', function () {
          var hak = root.querySelector('[data-sp-move-hook]');
          if (hak) hak.dispatchEvent(new CustomEvent('sp:move', { bubbles: true, detail: { channel: 'all', to: d[1] } }));
        });
        pohyb.appendChild(b);
      });
      tools.appendChild(el('span', { class: 'kvx-tools__sep kvx-move__sep', 'aria-hidden': 'true' }));
      tools.appendChild(pohyb);
    }
    stage.appendChild(tools);
    /* Priblíženie je v novom paneli stále zapnuté (koliesko, +/−, dva prsty).
       Pôvodný prepínač ho zapína — bez toho by koliesko ani klávesy nešli. */
    if (zoomToggle) {
      if (zoomToggle.getAttribute('aria-pressed') !== 'true') zoomToggle.click();
      zoomToggle.hidden = true;
    }

    /* Nápoveda k ovládaniu: len raz, po 6 s zmizne. */
    var hint = stage.querySelector('.sp-stage__hint');
    var dotyk = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var hintText = dotyk ? 'Potiahnite prstom · dvoma prstami priblížite' : 'Ťahaním otočíte · kolieskom priblížite';
    var hintBol = false;
    try { hintBol = sessionStorage.getItem('kvx-hint') === '1'; } catch (e) {}
    if (hint) hint.hidden = true;
    if (!hintBol) {
      var h = el('p', { class: 'kvx-hint', role: 'note' }, IKONA.otoc + '<span>' + hintText + '</span>');
      stage.appendChild(h);
      try { sessionStorage.setItem('kvx-hint', '1'); } catch (e) {}
      setTimeout(function () {
        h.classList.add('is-out');
        setTimeout(function () { if (h.parentNode) h.parentNode.removeChild(h); }, 600);
      }, 6000);
    }

    /* ------------------------------------------ otázka scény a jej čip */
    /* Pás scény vytvára scene-life.js a niekedy až po spustení tohto UI.
       Keby sa naň nepočkalo, ostal by na telefóne viditeľný bez štítku
       a prekrýval by nástroje nad 3D. */
    function scenaUI(dock) {
    var scene = dock && dock.querySelector('.sp-scene');
    var modeBtns = scene ? Array.prototype.slice.call(scene.querySelectorAll('[data-scene-mode]')) : [];
    var envBtns = scene ? Array.prototype.slice.call(scene.querySelectorAll('[data-scene-env]')) : [];
    var chip = null, sceneDlg = null;
    function popisScenu() {
      var m = modeBtns.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; })[0];
      var en = envBtns.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; })[0];
      var mt = m ? m.textContent.trim() : '';
      if (/^Prázdn/.test(mt)) mt = 'Prázdne';
      return [mt, en ? en.textContent.trim() : ''].filter(Boolean).join(' · ');
    }
    if (scene && modeBtns.length) {
      if (dock) dock.classList.add('kvx-hidden-dock');
      chip = el('button', { type: 'button', class: 'kvx-scenechip', 'aria-haspopup': 'dialog' });
      chip.innerHTML = IKONA.scena + '<span class="kvx-scenechip__t"></span><span class="kvx-scenechip__e">' + IKONA.pero + 'Zmeniť</span>';
      stage.appendChild(chip);
      var chipT = chip.querySelector('.kvx-scenechip__t');
      var obnovChip = function () { chipT.textContent = popisScenu(); };
      obnovChip();

      sceneDlg = el('div', { class: 'kvx-scenedlg', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'kvx-scenedlg-t', hidden: '' });
      var sBox = el('div', { class: 'kvx-scenedlg__box' });
      sBox.appendChild(el('h2', { id: 'kvx-scenedlg-t', class: 'kvx-scenedlg__title', text: 'Ako si ho chcete pozrieť?' }));
      sBox.appendChild(el('p', { class: 'kvx-scenedlg__copy', text: (page === 'koverta' || page === 'carport')
        ? 'Pridajte auto a okolie — uvidíte, koľko miesta vám zostane. Zmeniť to môžete kedykoľvek.'
        : 'Pridajte posedenie a okolie — uvidíte, koľko miesta vám zostane. Zmeniť to môžete kedykoľvek.' }));
      var skupina = function (titul, btns, ikony) {
        var g = el('div', { class: 'kvx-scenedlg__group' });
        g.appendChild(el('p', { class: 'kvx-scenedlg__label', text: titul }));
        var row = el('div', { class: 'kvx-scenedlg__row', role: 'radiogroup', 'aria-label': titul });
        btns.forEach(function (b) {
          if (b.hidden) return;
          var t = b.textContent.trim();
          if (/^Prázdn/.test(t)) t = 'Prázdne';
          var k = el('button', { type: 'button', class: 'kvx-scard', role: 'radio', 'aria-checked': String(b.getAttribute('aria-pressed') === 'true') });
          var key = b.dataset.sceneMode || b.dataset.sceneEnv;
          var ik = ikony[key] || '';
          k.innerHTML = '<span class="kvx-scard__ic">' + ik + '</span><span>' + t + '</span>';
          k.addEventListener('click', function () { b.click(); });
          new MutationObserver(function () {
            k.setAttribute('aria-checked', String(b.getAttribute('aria-pressed') === 'true'));
            k.hidden = b.hidden;
            obnovChip();
          }).observe(b, { attributes: true, attributeFilter: ['aria-pressed', 'hidden'] });
          row.appendChild(k);
        });
        g.appendChild(row);
        return g;
      };
      sBox.appendChild(skupina('Pod strechou', modeBtns, { none: IKONA.prazdne, car: IKONA.auto, bistro: IKONA.posedenie }));
      sBox.appendChild(skupina('Prostredie', envBtns, { studio: IKONA.studio, dom: IKONA.dom, zahrada: IKONA.zahrada }));
      var akcie = el('div', { class: 'kvx-scenedlg__akcie' });
      var teraz = el('button', { type: 'button', class: 'kvx-link', text: 'Teraz nie' });
      var hotovo = el('button', { type: 'button', class: 'kvx-btn kvx-btn--ink', text: 'Hotovo' });
      akcie.appendChild(teraz);
      akcie.appendChild(hotovo);
      sBox.appendChild(akcie);
      sceneDlg.appendChild(sBox);
      stage.appendChild(sceneDlg);
      var zavriScenu = function () {
        sceneDlg.classList.remove('is-open');
        setTimeout(function () { sceneDlg.hidden = true; }, REDUCED.matches ? 0 : 200);
        chip.hidden = false;
        if (sceneDlg._spat && sceneDlg._spat.focus) sceneDlg._spat.focus({ preventScroll: true });
      };
      var otvorScenu = function (spat) {
        sceneDlg._spat = spat || null;
        sceneDlg.hidden = false;
        requestAnimationFrame(function () { sceneDlg.classList.add('is-open'); });
        var f = sceneDlg.querySelector('[aria-checked="true"]');
        if (f && spat) f.focus({ preventScroll: true });
      };
      teraz.addEventListener('click', zavriScenu);
      hotovo.addEventListener('click', zavriScenu);
      sceneDlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); zavriScenu(); } });
      chip.addEventListener('click', function () { otvorScenu(chip); schovajTip(); });
      root._kvxScena = otvorScenu;
      /* Nápoveda pri štítku namiesto okna, ktoré samo vyskočí (pokyn
         majiteľa, 17. 12. 2026): okno prerušovalo výber. */
      var tip = el('span', { class: 'kvx-scenetip', role: 'status', hidden: '' });
      tip.textContent = (page === 'koverta' || page === 'carport')
        ? 'Tu pridáte auto a okolie' : 'Tu pridáte posedenie a okolie';
      chip.appendChild(tip);
      var tipCas = 0;
      var schovajTip = function () { tip.hidden = true; chip.classList.remove('has-tip'); clearTimeout(tipCas); };
      root._kvxScenaTip = function () {
        tip.hidden = false; chip.classList.add('has-tip');
        tipCas = setTimeout(schovajTip, 7000);
      };
    }
    }
    var dockTeraz = stage.querySelector('.sp-scene-dock');
    if (dockTeraz) scenaUI(dockTeraz);
    else {
      var cakajDock = new MutationObserver(function () {
        var dk = stage.querySelector('.sp-scene-dock');
        if (!dk) return;
        cakajDock.disconnect();
        scenaUI(dk);
      });
      cakajDock.observe(stage, { childList: true, subtree: true });
    }
    /* Pri vstupe do druhého kroku sa raz ukáže nápoveda pri štítku scény. */
    var scenaUz = false;
    function scenaPrvyKrat() {
      if (scenaUz || !root._kvxScenaTip) return;
      /* Na telefóne by sa okno otvorilo ako spodný panel cez tlačidlá
         Späť a Ďalej a prerušilo by klikanie. Tam ostane len štítok. */
      if (window.matchMedia && window.matchMedia('(max-width: 989px)').matches) return;
      scenaUz = true;
      var bolo = false;
      try { bolo = sessionStorage.getItem('kvx-scena-' + page) === '1'; sessionStorage.setItem('kvx-scena-' + page, '1'); } catch (e) {}
      if (!bolo && root._kvxScenaTip) root._kvxScenaTip();
    }

    rozmer(root, page, popis);
    farba(root);
    boky(root, page);
    doplnky(root, page);
    suhrn(root, page);
    odoslanie(root, page);
    velke3d(root);

    /* Prvé vykreslenie: krok, ktorý je práve otvorený. */
    var akt = railBtns.filter(function (b) { return b.getAttribute('aria-current') === 'true' || b.getAttribute('aria-current') === 'step'; })[0];
    eKrok = akt ? Number(akt.dataset.spGoto) : 1;
    eMena = railBtns.map(function (b) { return (b.querySelector(':scope > span') || b).textContent.trim(); });
    var zvoleny = false;
    try { zvoleny = sessionStorage.getItem('kvx-zvoleny') === '1'; sessionStorage.removeItem('kvx-zvoleny'); } catch (er) {}
    uvod = eKrok === 1 && !zvoleny && !/[?&](z|w|l)=/.test(START_Q);
    posledny = 0;
    vykresli();
    document.documentElement.classList.add('kvx-ready');
  }

  /* ------------------------------------------------------------------ ROZMER
     Veľké číslo, ktoré sa dá prepísať, tlačidlá − / + po katalógových
     rozmeroch, pravítko so žltou guličkou a pri Koverte pás „1 auto | 2 autá“.
     Hĺbka má to isté pole ako šírka. Napísaný rozmer mimo
     katalógu sa pošle konfigurátoru ako rozmer na mieru (udalosť sp:namieru). */
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function cislo(t) { var d = String(t || '').replace(/[^\d]/g, ''); return d ? parseInt(d, 10) : null; }

  function rozmer(root, page, cenaPopis) {
    var dataEl = root.querySelector('script[data-sp-bio-data]');
    var BIO = {};
    try { BIO = JSON.parse(dataEl.textContent); } catch (e) {}
    var modely = BIO.models || {};
    /* Koverta pre 3 autá (9 × 6 m): rovnaké doplnenie posuvníka ako
       v soltec-premium.js — mimo obdĺžnikového cenníka, iba hĺbka 6 m. */
    Object.keys(modely).forEach(function (key) {
      var m = modely[key], t = m && m.kvTriAuta;
      if (!t || !Array.isArray(m.widths) || m.widths.indexOf(t.w) > -1) return;
      m.widths.push(t.w);
      (m.prices || []).forEach(function (row, li) { row.push(m.lengths[li] === t.l ? t.cena : null); });
    });
    var aktModel = function () {
      var b = root.querySelector('[data-sp-model][aria-pressed="true"]');
      return modely[b ? b.dataset.spModel : (BIO.order || [])[0]] || {};
    };
    var koverta = page === 'koverta' || page === 'zahrada';
    var step = root.querySelector('.sp-step[data-sp-stepno="1"]') || root.querySelector('.sp-step');
    if (!step) return;
    step.classList.add('kvx-rozmer');
    var POPIS_CENY = cenaPopis ? cenaPopis.textContent : '';

    var naMieru = { w: null, l: null };
    var posliNaMieru = function () {
      root.dispatchEvent(new CustomEvent('sp:namieru', { detail: { w: naMieru.w, l: naMieru.l } }));
    };

    var polia = [];
    ['w', 'l'].forEach(function (k) {
      var slider = root.querySelector('input[data-sp-' + k + ']');
      if (!slider) return;
      var field = slider.closest('.sp-field');
      if (!field || field.hidden) return;
      var out = field.querySelector('[data-sp-' + k + '-out]');
      var labelB = field.querySelector('.sp-field__label b');
      var nazov = labelB ? labelB.textContent.trim() : (k === 'w' ? 'Šírka' : 'Dĺžka');
      var nudgeDn = field.querySelector('[data-sp-nudge-dir="-1"]');
      var nudgeUp = field.querySelector('[data-sp-nudge-dir="1"]');
      var zoznam = function () { var m = aktModel(); return (k === 'w' ? m.widths : m.lengths) || []; };
      var snap = function () { return aktModel().snap === true; };
      field.classList.add('kvx-field');

      /* Hĺbka Koverty mala prepínač troch hodnôt a nedala sa prepísať.
         Teraz má to isté pole ako šírka: číslo na prepísanie a posuvník
         po cenníkových rozmeroch (pokyn majiteľa, 17. 12. 2026). */
      if (false) {
        field.classList.add('kvx-field--seg');
        var seg = el('div', { class: 'kvx-segs', role: 'radiogroup', 'aria-label': nazov });
        var segBtns = zoznam().map(function (v) {
          var b = el('button', { type: 'button', role: 'radio', class: 'kvx-seg', 'aria-checked': 'false', text: fmt(v) + ' mm' });
          b.addEventListener('click', function () {
            naMieru.l = null; posliNaMieru();
            slider.value = String(v);
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            slider.dispatchEvent(new Event('change', { bubbles: true }));
          });
          seg.appendChild(b);
          return { b: b, v: v };
        });
        seg.addEventListener('keydown', function (e) {
          var i = segBtns.findIndex(function (x) { return x.b === document.activeElement; });
          if (i < 0) return;
          var j = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : null;
          if (j == null) return;
          e.preventDefault();
          j = (j + segBtns.length) % segBtns.length;
          segBtns[j].b.click(); segBtns[j].b.focus();
        });
        field.appendChild(el('span', { class: 'kvx-flabel', text: nazov }));
        field.appendChild(seg);
        var obnovSeg = function () {
          var v = cislo(out && out.textContent);
          segBtns.forEach(function (x) {
            x.b.setAttribute('aria-checked', String(x.v === v));
            x.b.tabIndex = x.v === v ? 0 : -1;
          });
        };
        obnovSeg();
        if (out) new MutationObserver(obnovSeg).observe(out, { childList: true, characterData: true, subtree: true });
        return;
      }

      /* Hlava poľa: popis, veľké číslo, − / +. */
      var hl = el('div', { class: 'kvx-fhead' });
      var lavo = el('div', { class: 'kvx-fhead__l' });
      lavo.appendChild(el('span', { class: 'kvx-flabel', text: nazov }));
      var riadok = el('span', { class: 'kvx-big__row' });
      var big = el('input', { type: 'text', class: 'kvx-big', inputmode: 'numeric', autocomplete: 'off', name: 'kvx-' + k, 'aria-label': nazov + ' v mm, dá sa prepísať' });
      riadok.appendChild(big);
      riadok.appendChild(el('span', { class: 'kvx-big__unit', text: 'mm' }));
      lavo.appendChild(riadok);
      hl.appendChild(lavo);
      var tl = el('div', { class: 'kvx-fhead__r' });
      if (nudgeDn) { nudgeDn.className = 'kvx-ic kvx-nudge'; nudgeDn.innerHTML = IKONA.minus; tl.appendChild(nudgeDn); }
      if (nudgeUp) { nudgeUp.className = 'kvx-ic kvx-nudge'; nudgeUp.innerHTML = IKONA.plus; tl.appendChild(nudgeUp); }
      hl.appendChild(tl);

      /* Pravítko: čiarka pre každý katalógový rozmer, posuvník je pôvodný
         input type=range (len prefarbený), takže ovládanie aj prístupnosť
         ostávajú konfigurátora. */
      var rl = el('div', { class: 'kvx-rl' + (koverta && k === 'w' ? ' kvx-rl--zony' : '') });
      var ticks = el('div', { class: 'kvx-rl__ticks', 'aria-hidden': 'true' });
      rl.appendChild(ticks);
      var nudgeBox = slider.parentNode;
      /* Soltec SL má šírku pevnú: konfigurátor vtedy skryje obal posuvníka
         [data-sp-width-slider]. Posuvník je však už presunutý v pravítku,
         takže sa to musí preniesť sem, inak ostane pokazený posuvník 0–1. */
      var pevnyObal = slider.closest('[data-sp-width-slider]');
      rl.appendChild(slider);
      /* Rovnomerné pravítko (pokyn majiteľa, 20. 12. 2026): rozmery z cenníka
         stoja v rovnakých rozostupoch, bez prázdnych miest medzi 4,5 a 5,0 m
         či 7,0 a 9,0 m. Ťahá sa za poradie rozmeru (ix); pôvodný posuvník v
         milimetroch ostáva pod ním ako zdroj hodnoty pre konfigurátor. */
      var ix = el('input', { type: 'range', class: 'kvx-ix', min: '0', max: '1', step: '1', 'aria-label': nazov });
      rl.appendChild(ix);
      var ixBody = [], ixU = [], ixPrev = 0;
      var ixZap = function () { return snap() && ixBody.length > 5; };
      /* Každý rozmer je jeden krok; skok do pásu 3 áut (7,0 → 9,0 m) má štyri,
         aby „3 autá“ nestálo natlačené hneď za „2 autá“ (pokyn majiteľa). */
      var ixKroky = function () {
        ixU = [0];
        for (var i = 1; i < ixBody.length; i++) {
          var do3 = ixBody[i - 1] < HRANICA3 && ixBody[i] >= HRANICA3;
          ixU.push(ixU[i - 1] + (do3 ? 4 : 1));
        }
      };
      var ixPos = function (x) {
        var b = ixBody, n = b.length, spolu = ixU[n - 1] || 1;
        if (n < 2) return 0;
        if (x <= b[0]) return 0;
        if (x >= b[n - 1]) return 1;
        for (var i = 1; i < n; i++) {
          if (x <= b[i]) return (ixU[i - 1] + (ixU[i] - ixU[i - 1]) * (x - b[i - 1]) / (b[i] - b[i - 1])) / spolu;
        }
        return 1;
      };
      ix.addEventListener('input', function () {
        var u = Number(ix.value), j = ixU.indexOf(u);
        if (j < 0) {
          /* Medzi dvoma rozmermi (väčší krok): pokračuje sa smerom pohybu. */
          if (u > ixPrev) { j = 0; while (j < ixU.length - 1 && ixU[j] < u) j++; }
          else { j = ixU.length - 1; while (j > 0 && ixU[j] > u) j--; }
          ix.value = String(ixU[j]);
        }
        ixPrev = ixU[j];
        var n = ixBody[j];
        if (n == null) return;
        naMieru[k] = null;
        slider.value = String(n);
        presne = true;
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        presne = false;
        predosla = n;
      });
      ix.addEventListener('change', function () { slider.dispatchEvent(new Event('change', { bubbles: true })); });
      var zony = null;
      if (page === 'koverta' && k === 'w') {
        zony = el('div', { class: 'kvx-rl__zony', 'aria-hidden': 'true' });
        zony.innerHTML = '<span class="kvx-zona" data-z="1"><span>1 auto</span></span><span class="kvx-zona" data-z="2"><span>2 autá</span></span>'
          + (aktModel().kvTriAuta ? '<span class="kvx-zona" data-z="3"><span>3 autá</span></span>' : '');
        rl.classList.toggle('kvx-rl--zony3', Boolean(aktModel().kvTriAuta));
        rl.appendChild(zony);
      }
      var mieru = el('p', { class: 'kvx-mieru', hidden: '' });
      var vyzva = el('p', { class: 'kvx-vlastny' }, 'Nevyhovuje rozmer z posuvníka? <strong>Napíšte vlastný</strong> do čísla hore — vyrobíme ho na mieru.');

      var scale = field.querySelector('.sp-scale');
      var label = field.querySelector('.sp-field__label');
      if (label) label.classList.add('kvx-hidden');
      if (nudgeBox && nudgeBox !== field && nudgeBox.classList.contains('sp-nudge')) nudgeBox.classList.add('kvx-hidden');
      var kotva = label || field.firstChild;
      field.insertBefore(hl, kotva);
      field.insertBefore(rl, kotva);
      if (scale) { scale.classList.add('kvx-scale'); field.insertBefore(scale, kotva); }
      field.appendChild(mieru);

      /* Pás „1 auto | 2 autá“: hranica ako v katalógu (generuj-rozmery.py,
         auta()) — 1 auto do šírky 5,4 m, 2 autá od 5,6 m. */
      var HRANICA = 5500;
      /* Väčší skok medzi susednými rozmermi z cenníka je medzera v čiarkach
         (bežne 200–300 mm, medzi 4,5 a 5,0 m je 500 mm). */
      var MEDZERA = 350;
      /* 3 autá: posuvník skáče zo 7,0 m rovno na 9,0 m, hranica pásu je
         v polovici toho skoku. */
      var tri = aktModel().kvTriAuta;
      var HRANICA3 = tri ? (tri.od + tri.w) / 2 : Infinity;
      var zamPozn = null;
      if (tri && k === 'l') {
        zamPozn = el('p', { class: 'kvx-zamk', hidden: '' }, 'Prístrešok pre 3 autá (9 m) sa vyrába v hĺbke 6,0 m.');
        field.appendChild(zamPozn);
      }
      var kresli = function () {
        var lo = Number(slider.min), hi = Number(slider.max);
        ticks.innerHTML = '';
        if (!(hi > lo)) return;
        var v = naMieru[k] != null ? naMieru[k] : Number(slider.value);
        var body = zoznam().filter(function (x) { return x >= lo && x <= hi; });
        ixBody = body;
        var rovno = ixZap();
        rl.classList.toggle('kvx-rl--ix', rovno);
        slider.tabIndex = rovno ? -1 : 0;
        if (rovno) slider.setAttribute('aria-hidden', 'true'); else slider.removeAttribute('aria-hidden');
        var poz = function (x) { return rovno ? ixPos(x) : (x - lo) / (hi - lo); };
        if (rovno) {
          ixKroky();
          ix.max = String(ixU[ixU.length - 1]);
          var najb = 0;
          body.forEach(function (x, i) { if (Math.abs(x - v) < Math.abs(body[najb] - v)) najb = i; });
          ix.value = String(ixU[najb]);
          ixPrev = ixU[najb];
        }
        /* Čiarky sú presne body, na ktoré posuvník skáče (cenník). */
        var hlavne = [lo, hi];
        /* Málo bodov (hĺbka Koverty 5,2 / 5,6 / 6,0 m): samé čiarky bez
           osi pôsobili chaoticky (pokyn majiteľa, 17. 12. 2026). Vtedy je to
           čiara s bodmi a pod každým bodom jeho rozmer. */
        var malo = body.length > 1 && body.length <= 5;
        rl.classList.toggle('kvx-rl--body', malo);
        if (zamPozn) {
          var sw = root.querySelector('input[data-sp-w]');
          /* Pri šírke na mieru (napr. 8 m) poznámka o 9 m neplatí. */
          var zam = Boolean(sw) && naMieru.w == null && Number(sw.value) > tri.od;
          rl.classList.toggle('kvx-rl--zamk', zam);
          zamPozn.hidden = !zam;
        }
        body.forEach(function (x) {
          var t = el('span', { class: 'kvx-tk' + (hlavne.indexOf(x) > -1 ? ' kvx-tk--big' : '') + (x <= v ? ' is-on' : '') + (Math.abs(x - v) < 1 ? ' is-at' : '') });
          t.style.setProperty('--p', poz(x).toFixed(4));
          if (malo) t.setAttribute('data-m', (x / 1000).toFixed(1).replace('.', ',') + ' m');
          ticks.appendChild(t);
        });
        var p = Math.max(0, Math.min(1, poz(v)));
        rl.style.setProperty('--kvx-p', p.toFixed(4));
        if (zony) {
          var ph = Math.max(0, Math.min(1, poz(HRANICA)));
          rl.style.setProperty('--kvx-ph', ph.toFixed(4));
          var z3 = zony.querySelector('[data-z="3"]');
          if (z3) rl.style.setProperty('--kvx-ph3', Math.max(0, Math.min(1, poz(HRANICA3))).toFixed(4));
          /* Čiara pásu ide presne od prvého po posledný rozmer, ktorý do
             neho patrí. Dovtedy siahala až po polovicu medzery k ďalšiemu
             pásu (2 autá až po 8 m, hoci posledný rozmer je 7,0 m) a pri
             9 m stála vedľa bodu — nebolo jasné, ktorý rozmer je pre koľko
             áut (pokyn majiteľa, 20. 12. 2026). */
          var pp = poz;
          [[1, -Infinity, HRANICA], [2, HRANICA, z3 ? HRANICA3 : Infinity], [3, HRANICA3, Infinity]].forEach(function (d) {
            var zEl = zony.querySelector('[data-z="' + d[0] + '"]');
            if (!zEl) return;
            var vZone = body.filter(function (x) { return x >= d[1] && x < d[2]; });
            zEl.hidden = !vZone.length;
            if (!vZone.length) return;
            var a = pp(vZone[0]), bK = pp(vZone[vZone.length - 1]);
            zEl.classList.toggle('kvx-zona--bod', vZone.length === 1);
            zEl.style.left = vZone.length === 1 ? 'auto' : 'calc(' + (a * 100).toFixed(3) + '% - 1px)';
            zEl.style.right = 'calc(' + ((1 - bK) * 100).toFixed(3) + '% - 1px)';
            zEl.style.width = vZone.length === 1 ? '' : 'auto';
            /* Čiara pásu sa preruší tam, kde sa prerušia čiarky (medzi 4,5
               a 5,0 m nie je rozmer z cenníka) — súvislá čiara cez medzeru
               vyzerala, akoby tam rozmery boli (pokyn majiteľa, 20. 12.
               2026). Pás s jediným rozmerom má len krátku čiarku pod ním. */
            var useky = [];
            if (vZone.length > 1) {
              var sirka = vZone[vZone.length - 1] - vZone[0];
              var od = vZone[0];
              for (var i = 1; i <= vZone.length; i++) {
                if (i === vZone.length || (!rovno && vZone[i] - vZone[i - 1] > MEDZERA)) {
                  useky.push([(od - vZone[0]) / sirka, (vZone[i - 1] - vZone[0]) / sirka]);
                  if (i < vZone.length) od = vZone[i];
                }
              }
            }
            zEl.style.backgroundImage = useky.length
              ? 'linear-gradient(to right,' + useky.map(function (u) {
                  var a = (u[0] * 100).toFixed(3) + '%', b = (u[1] * 100).toFixed(3) + '%';
                  return 'transparent ' + a + ',var(--kvx-zc) ' + a + ',var(--kvx-zc) ' + b + ',transparent ' + b;
                }).join(',') + ')'
              : '';
          });
          zony.querySelector('[data-z="1"]').classList.toggle('is-on', v < HRANICA);
          zony.querySelector('[data-z="2"]').classList.toggle('is-on', v >= HRANICA && !(z3 && v >= HRANICA3));
          if (z3) z3.classList.toggle('is-on', v >= HRANICA3);
          slider.setAttribute('aria-valuetext', fmt(v) + ' mm, ' + (z3 && v >= HRANICA3 ? 'pre 3 autá' : v >= HRANICA ? 'pre 2 autá' : 'pre 1 auto'));
        } else slider.setAttribute('aria-valuetext', fmt(v) + ' mm');
        ix.setAttribute('aria-valuetext', slider.getAttribute('aria-valuetext') || '');
      };

      var najblizsi = function (n) {
        var z = zoznam(), lo = Number(slider.min), hi = Number(slider.max);
        if (snap() && z.length) return z.reduce(function (a, x) { return Math.abs(x - n) < Math.abs(a - n) ? x : a; }, z[0]);
        return Math.max(lo, Math.min(hi, n));
      };
      var obnov = function () {
        var v = cislo(out && out.textContent);
        if (v != null && document.activeElement !== big) big.value = fmt(v);
        var jeM = naMieru[k] != null;
        field.classList.toggle('is-mieru', jeM);
        mieru.hidden = !jeM;
        if (jeM) {
          var nb = najblizsi(naMieru[k]);
          mieru.innerHTML = '<strong>Rozmer na mieru.</strong> Cenu nacenime a pošleme v ponuke. ';
          var spat = el('button', { type: 'button', class: 'kvx-link', text: 'Späť na ' + fmt(nb) + ' mm' });
          spat.addEventListener('click', function () { nastav(nb); big.focus({ preventScroll: true }); });
          mieru.appendChild(spat);
        }
        kresli();
      };
      var nastav = function (n, uzCakal) {
        var z = zoznam(), lo = Number(slider.min), hi = Number(slider.max);
        /* Soltec: väčší rozmer než má model. koverta-cfg-enhance.js vtedy
           prepne na väčší model (F170 → F240) a ak ho ten pokryje, rozmer je
           v cenníku a nie na mieru. Počká sa na prepnutie. */
        if (!snap() && n > hi && !uzCakal) {
          setTimeout(function () { nastav(n, true); }, 450);
          return;
        }
        var vKatalogu = snap() ? z.indexOf(n) > -1 : (n >= lo && n <= hi);
        if (vKatalogu) {
          var bol = naMieru[k] != null;
          naMieru[k] = null;
          if (bol) posliNaMieru();
          slider.value = String(n);
          /* Napísaný rozmer v rozsahu cenníka platí presne, nezaokrúhľuje sa
             na bod posuvníka. */
          presne = true;
          slider.dispatchEvent(new Event('input', { bubbles: true }));
          slider.dispatchEvent(new Event('change', { bubbles: true }));
          presne = false;
          predosla = n;
        } else {
          naMieru[k] = n;
          posliNaMieru();
        }
        setTimeout(obnov, 30);
      };
      var potvrd = function () {
        var n = cislo(big.value);
        if (n == null || n < 500) { obnov(); big.value = fmt(cislo(out && out.textContent) || Number(slider.value)); return; }
        nastav(n);
        big.value = fmt(n);
      };
      big.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); potvrd(); big.blur(); } });
      big.addEventListener('change', potvrd);
      big.addEventListener('focus', function () { big.select(); });
      /* Posuvník skáče po rozmeroch z cenníka, nie po milimetri (pokyn
         majiteľa, 17. 12. 2026). Presný rozmer sa dá napísať do čísla hore:
         v rozsahu cenníka sa nacení podľa neho, mimo neho ide na mieru.
         Zachytáva sa na koreni vo fáze capture, teda skôr, než hodnotu
         prečíta konfigurátor. Smer pohybu určuje, ktorý bod je ďalší, inak by
         šípka o 1 mm skočila späť na ten istý bod. */
      var predosla = Number(slider.value), presne = false;
      root.addEventListener('input', function (e) {
        if (e.target !== slider || snap() || presne) return;
        var lo = Number(slider.min), hi = Number(slider.max), v = Number(slider.value);
        var body = zoznam().filter(function (x) { return x >= lo && x <= hi; });
        if (body.length < 2 || body.indexOf(v) > -1) { predosla = v; return; }
        var hore = body.filter(function (x) { return x >= v; })[0];
        var dole = body.filter(function (x) { return x <= v; }).pop();
        var ciel;
        if (Math.abs(v - predosla) <= 1) ciel = v > predosla ? (hore != null ? hore : dole) : (dole != null ? dole : hore);
        else ciel = (hore == null) ? dole : (dole == null) ? hore : (hore - v < v - dole ? hore : dole);
        slider.value = String(ciel);
        predosla = ciel;
      }, true);
      /* Posuvník a − / + rozmer na mieru rušia (rovnako ako konfigurátor). */
      slider.addEventListener('input', function () { if (naMieru[k] != null) { naMieru[k] = null; } setTimeout(obnov, 0); });
      [nudgeDn, nudgeUp].forEach(function (b) { if (b) b.addEventListener('click', function () { naMieru[k] = null; setTimeout(obnov, 30); }); });
      if (out) new MutationObserver(obnov).observe(out, { childList: true, characterData: true, subtree: true });
      new MutationObserver(kresli).observe(slider, { attributes: true, attributeFilter: ['min', 'max'] });
      if (pevnyObal) {
        var pevna = el('p', { class: 'kvx-pevna__pozn', text: 'Model SL sa vyrába v jednej šírke. Inú šírku ponúka model F.' });
        field.appendChild(pevna);
        var obnovPevnu = function () {
          var je = pevnyObal.hidden;
          field.classList.toggle('kvx-pevna', je);
          pevna.hidden = !je;
          big.readOnly = je;
          big.setAttribute('aria-label', je ? nazov + ' v mm, pevná pre tento model' : nazov + ' v mm, dá sa prepísať');
          if (je) { naMieru[k] = null; mieru.hidden = true; }
        };
        new MutationObserver(obnovPevnu).observe(pevnyObal, { attributes: true, attributeFilter: ['hidden'] });
        obnovPevnu();
      }
      polia.push({ k: k, field: field, vyzva: vyzva, obnov: obnov, nastav: nastav, big: big, nazov: nazov });
      obnov();
    });

    /* Jedna výzva pod posledným posuvníkom: odkaz „Iný rozmer? Zadajte ho“
       otvorí dve polia v mm (šírka, dĺžka). Písanie do čísla hore ľudia
       nenašli (pokyn majiteľa, 20. 12. 2026). Rozmer z cenníka sa nacení,
       iný ide na mieru — rovnako ako číslo hore. */
    if (polia.length) {
      var vyzvaIny = polia[0].vyzva;
      vyzvaIny.innerHTML = '';
      var odkazIny = el('button', { type: 'button', class: 'kvx-link', 'aria-expanded': 'false', text: 'Iný rozmer? Zadajte ho' });
      var polaIny = el('span', { class: 'kvx-iny', hidden: '' });
      var vstupy = [];
      polia.forEach(function (pl) {
        var lab = el('label', { class: 'kvx-big__row kvx-iny__f' });
        lab.appendChild(el('span', { class: 'kvx-big__unit', text: pl.nazov }));
        var inp = el('input', { type: 'text', class: 'kvx-big', inputmode: 'numeric', autocomplete: 'off', name: 'kvx-iny-' + pl.k, 'aria-label': pl.nazov + ' v mm' });
        lab.appendChild(inp);
        lab.appendChild(el('span', { class: 'kvx-big__unit', text: 'mm' }));
        var potvrdIny = function () {
          var mm = cislo(inp.value);
          if (mm == null || mm < 500) { inp.value = ''; return; }
          if (pl.big.readOnly) return;
          pl.nastav(mm);
        };
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); potvrdIny(); } });
        inp.addEventListener('change', potvrdIny);
        inp.addEventListener('focus', function () { inp.select(); });
        polaIny.appendChild(lab);
        vstupy.push({ pl: pl, inp: inp });
      });
      odkazIny.addEventListener('click', function () {
        var otv = polaIny.hidden;
        polaIny.hidden = !otv;
        odkazIny.setAttribute('aria-expanded', String(otv));
        if (!otv) return;
        vstupy.forEach(function (v) {
          var mm = cislo(v.pl.big.value);
          v.inp.value = mm ? fmt(mm) : '';
          v.inp.closest('label').hidden = v.pl.big.readOnly;
        });
        var prve = vstupy.filter(function (v) { return !v.pl.big.readOnly; })[0];
        if (prve) prve.inp.focus({ preventScroll: true });
      });
      vyzvaIny.appendChild(odkazIny);
      vyzvaIny.appendChild(polaIny);
      var posl = polia[polia.length - 1].field;
      posl.parentNode.insertBefore(polia[0].vyzva, posl.nextSibling);
      if (polia.length > 1 && polia[polia.length - 1].field.classList.contains('kvx-field--seg')) {
        polia[0].field.appendChild(polia[0].vyzva);
      }
    }
    /* Staré poznámky pod rozmerom nahrádza výzva vyššie; formulár „na mieru“
       ostáva v DOM pre spätnú kompatibilitu, len skrytý. */
    Array.prototype.slice.call(step.children).forEach(function (c) {
      if (c.classList.contains('sp-side-note') && !c.hidden) c.classList.add('kvx-hidden');
    });

    /* Popis pod cenou pri rozmere na mieru. */
    if (cenaPopis) {
      new MutationObserver(function () {
        var m = root.hasAttribute('data-sp-na-mieru');
        cenaPopis.textContent = m ? 'rozmer na mieru · cenu pošleme v ponuke' : POPIS_CENY;
      }).observe(root, { attributes: true, attributeFilter: ['data-sp-na-mieru'] });
    }
  }

  /* ------------------------------------------------------------------- FARBA
     Pod vzorkou iba číslo RAL, vpravo v nadpise „RAL 7016“. Pri prejdení
     myšou nad vzorkou nadpis ukáže jej RAL. */
  function farba(root) {
    root.querySelectorAll('[data-sp-frame-colors], [data-sp-louver-colors]').forEach(function (row) {
      var stepEl = row.closest('.sp-step');
      var label = row.previousElementSibling && row.previousElementSibling.classList.contains('sp-step__label')
        ? row.previousElementSibling : (stepEl && stepEl.querySelector('.sp-step__label'));
      if (!label) return;
      row.classList.add('kvx-colors');
      var ral = el('span', { class: 'kvx-ral', 'aria-live': 'polite' });
      label.appendChild(ral);
      var val = label.querySelector('.sp-step__val');
      if (val) val.classList.add('kvx-hidden');
      var ralZ = function (b) { var m = (b && b.getAttribute('title') || '').match(/(?:RAL\s*\d{4}|DB\s*703)/); return m ? m[0].replace(/\s+/, ' ') : ''; };
      var vybrana = function () { return row.querySelector('[aria-pressed="true"]'); };
      var ukaz = function (b) { ral.textContent = ralZ(b || vybrana()); };
      row.addEventListener('mouseover', function (e) { var b = e.target.closest('.sp-colorchip'); if (b) ukaz(b); });
      row.addEventListener('mouseleave', function () { ukaz(); });
      row.addEventListener('focusin', function (e) { var b = e.target.closest('.sp-colorchip'); if (b) ukaz(b); });
      row.addEventListener('focusout', function () { ukaz(); });
      new MutationObserver(function () { ukaz(); }).observe(row, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
      ukaz();
    });
  }

  /* -------------------------------------------------------------------- BOKY
     Pôdorys so stranami (pod názvom strany stojí jej výplň), nadpis
     „Výplň · Pravá strana 5 200 mm“ a výplne ako karty so vzorkou.
     Konfigurátor zoznam výplní pri každom vykreslení stavia nanovo, preto
     sa karty dopĺňajú cez MutationObserver; logika ostáva v ňom. */
  var VZOR = {
    open: 'open', kvdrevo: 'drevo', h50l: 'drevo', fw25: 'drevo',
    kvhlinik: 'hlinik', h50a: 'hlinik', fi30: 'panel', e300: 'brisolej',
    zip: 'zip', g1: 'sklo', g2: 'sklo'
  };
  function kratkyNazov(t) {
    var m = String(t || '').match(/^Lamely,\s*(.+)$/i);
    return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : t;
  }
  function boky(root, page) {
    var host = root.querySelector('[data-sp-side-opts]');
    var sides = root.querySelector('.sp-sides');
    if (!host || !sides) return;
    var stepEl = host.closest('.sp-step');
    if (stepEl) stepEl.classList.add('kvx-boky');
    if (page === 'koverta' || page === 'zahrada') sides.classList.add('kvx-vjazd');
    var note = root.querySelector('[data-sp-side-note]');
    var head = el('p', { class: 'kvx-vyplnhead', 'aria-live': 'polite' });
    host.parentNode.insertBefore(head, host);

    var btns = Array.prototype.slice.call(sides.querySelectorAll('[data-sp-side]'));
    btns.forEach(function (b) {
      var nazov = b.textContent.trim();
      b.dataset.kvxName = nazov;
      b.innerHTML = '<span class="kvx-sname">' + nazov + '</span><span class="kvx-sfill"></span>';
    });
    function podpisy() {
      btns.forEach(function (b) {
        var f = b.querySelector('.kvx-sfill');
        var t = kratkyNazov(b.dataset.spFillLabel || 'Otvorená');
        if (f && f.textContent !== t) f.textContent = t;
        var lbl = b.dataset.kvxName + ' strana: ' + t;
        if (b.getAttribute('aria-label') !== lbl) b.setAttribute('aria-label', lbl);
      });
      var akt = btns.filter(function (b) { return !b.hidden && b.getAttribute('aria-expanded') === 'true'; })[0];
      var dlzka = note && (note.textContent.match(/meria\s+([\d\s\u00a0]+mm)/) || [])[1];
      var html = akt ? 'Výplň · <b>' + akt.dataset.kvxName + ' strana</b>' + (dlzka ? ' <span>' + dlzka.trim() + '</span>' : '') : '';
      if (head.innerHTML !== html) head.innerHTML = html;
      /* Poznámku ukázať len keď hovorí niečo navyše (box, ZIP, štvrtá strana). */
      if (note) note.classList.toggle('kvx-hidden', /^[^.]*meria [^.]*\.$/.test(note.textContent.trim()));
    }
    function karty() {
      host.querySelectorAll('.sp-sideopt').forEach(function (b) {
        if (b.querySelector('.kvx-vzor')) return;
        var id = b.dataset.spSideOpt;
        b.classList.add('kvx-vcard');
        b.insertBefore(el('span', { class: 'kvx-vzor', 'data-v': VZOR[id] || 'ine', 'aria-hidden': 'true' }), b.firstChild);
        var st = b.querySelector('.sp-sideopt__copy strong');
        if (st) {
          var plny = st.textContent;
          var kr = kratkyNazov(plny);
          if (kr !== plny) { st.textContent = kr; b.setAttribute('aria-label', plny); }
        }
      });
    }
    karty(); podpisy();
    new MutationObserver(function () { karty(); podpisy(); }).observe(host, { childList: true });
    new MutationObserver(podpisy).observe(sides, { subtree: true, attributes: true, attributeFilter: ['aria-expanded', 'data-sp-fill-label'] });
    if (note) new MutationObserver(podpisy).observe(note, { childList: true, characterData: true, subtree: true });
  }

  /* ----------------------------------------------------------------- DOPLNKY
     Pri Koverte sú doplnky priamo počítadlá (bez skupiny „Pridať“): skupina
     sa raz otvorí a jej hlavička sa skryje. Položky dostanú ikonu a názov sa
     rozdelí na hlavný text a podpis. Ceny ostávajú „na nacenenie v ponuke“. */
  var IKONA_DOPLNOK = {
    led: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16M7 9l-1 3M12 9v3M17 9l1 3M9 16l-1 3M15 16l1 3M12 16v3"/></svg>',
    elektro: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3L5 14h6l-1 7 8-11h-6l1-7z"/></svg>',
    zelena: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c0-8 6-13 14-14-1 8-6 14-14 14zM5 19l7-7"/></svg>',
    ine: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
  };
  function rozdelNazov(t) {
    t = String(t || '').trim();
    var m = t.match(/^(.+?)\s+(\+\s.+)$/) || t.match(/^(.+?)\s+\/\s+(.+)$/) || t.match(/^(.+?),\s+(.+)$/);
    return m ? [m[1], m[2]] : [t, ''];
  }
  function doplnky(root, page) {
    var host = root.querySelector('[data-sp-addons]');
    if (!host) return;
    var koverta = page === 'koverta' || page === 'zahrada';
    var stepEl = host.closest('.sp-step');
    if (stepEl) stepEl.classList.add('kvx-doplnky');
    if (koverta && stepEl) {
      var label = stepEl.querySelector('.sp-step__label');
      if (label) {
        label.appendChild(el('span', { class: 'kvx-dopl-note', text: 'na nacenenie v ponuke' }));
        var val = label.querySelector('.sp-step__val');
        if (val) val.classList.add('kvx-hidden');
      }
    }
    function uprav() {
      if (koverta) {
        var g = host.querySelector('[data-sp-add-on^="x-"]');
        if (g && !g.checked && !g.disabled && !g.dataset.kvxAuto) {
          g.dataset.kvxAuto = '1';
          g.checked = true;
          g.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
        host.querySelectorAll('.sp-add').forEach(function (a) {
          if (a.querySelector('[data-sp-add-on^="x-"]')) a.classList.add('kvx-flat');
        });
      }
      host.querySelectorAll('.sp-xrow').forEach(function (r) {
        if (r.querySelector('.kvx-xic')) return;
        var plus = r.querySelector('[data-sp-x]');
        var id = plus ? plus.dataset.spX : '';
        var kluc = /led/.test(id) ? 'led' : /elektr/.test(id) ? 'elektro' : /zelen/.test(id) ? 'zelena' : 'ine';
        r.insertBefore(el('span', { class: 'kvx-xic', 'aria-hidden': 'true' }, IKONA_DOPLNOK[kluc]), r.firstChild);
        var b = r.querySelector('.sp-xrow__t b');
        var sm = r.querySelector('.sp-xrow__t small');
        if (koverta && b) {
          var d = rozdelNazov(b.textContent);
          b.textContent = d[0];
          if (sm && d[1]) { sm.textContent = d[1]; }
        }
      });
    }
    uprav();
    new MutationObserver(uprav).observe(host, { childList: true });
  }

  /* ------------------------------------------------------------------- SÚHRN
     „Vaša zostava“: riadky Rozmer / Farba / Boky / Doplnky z cenových
     riadkov konfigurátora ([data-sp-lines]), pri každom „Upraviť“, ktoré
     skočí na krok. Pôvodný blok s cenou ostáva v DOM (dopyt ho používa),
     len je skrytý — ponuku spúšťa tlačidlo v cenovej lište. */
  var STRANY = /^(Predná|Zadná|Ľavá|Pravá)\s*:/;
  function hodnota(t) { var d = String(t || '').replace(/[^\d]/g, ''); return /\d/.test(t) && /€/.test(t) ? parseInt(d, 10) : null; }
  function eur(n) { return fmt(n) + ' €'; }
  function suhrn(root, page) {
    var trojica = null;
    if (page === 'koverta') {
      try {
        var modely = JSON.parse(root.querySelector('script[data-sp-bio-data]').textContent).models;
        trojica = modely.K && modely.K.kvTriAuta;
      } catch (e) {}
    }
    var quote = root.querySelector('.sp-quote');
    var lines = root.querySelector('[data-sp-lines]');
    if (!quote || !lines) return;
    var stepEl = quote.closest('.sp-step');
    if (!stepEl) return;
    stepEl.classList.add('kvx-suhrn');
    var koverta = page === 'koverta' || page === 'zahrada';
    quote.classList.add('kvx-hidden');
    var box = el('div', { class: 'kvx-sum' });
    box.innerHTML = '<div class="kvx-sum__head"><h3 class="kvx-sum__t">Vaša zostava</h3>'
      + '<div class="kvx-sum__act">'
      + '<button type="button" class="kvx-ic kvx-ic--line" data-kv-poslat aria-label="Poslať zostavu do dopytu" title="Poslať zostavu do dopytu"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6 8.5-6"/></svg></button>'
      + '<button type="button" class="kvx-ic kvx-ic--line" data-kv-zdielat aria-label="Zdieľať odkaz na zostavu" title="Zdieľať odkaz na zostavu"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="2.5"/><circle cx="17.5" cy="6" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="M8.2 10.9l7.1-3.8M8.2 13.1l7.1 3.8"/></svg></button>'
      + '</div></div><ul class="kvx-sum__rows"></ul><p class="kvx-sum__incl"></p>';
    stepEl.appendChild(box);
    var rowsEl = box.querySelector('.kvx-sum__rows');
    var incl = box.querySelector('.kvx-sum__incl');
    var noteEl = quote.querySelector('.sp-quote__note');
    /* Začať odznova: čistá adresa produktu bez uloženého rozmeru a výbavy.
       Starý odkaz zo skrytého riadku pod krokmi sa presunie sem. */
    var odznova = root.querySelector('[data-kv-reset]');
    if (!odznova) {
      odznova = el('a', { href: location.pathname + '?page=' + page, 'data-kv-reset': '' });
    }
    odznova.className = 'kvx-sum__reset';
    odznova.textContent = 'Začať odznova';
    odznova.setAttribute('aria-label', 'Začať konfiguráciu odznova');
    box.appendChild(odznova);

    function krokPodla(meno) {
      return Array.prototype.slice.call(root.querySelectorAll('.sp-rail [data-sp-goto]')).filter(function (b) {
        return new RegExp(meno, 'i').test(b.textContent);
      })[0];
    }
    function txt(sel) { var e = root.querySelector(sel); return e ? e.textContent.trim() : ''; }
    function riadok(kat, krok, val, sub, cena) {
      var li = el('li', { class: 'kvx-sum__row' });
      li.appendChild(el('span', { class: 'kvx-sum__cat', text: kat }));
      li.appendChild(el('span', { class: 'kvx-sum__val', text: val }));
      if (sub) li.appendChild(el('span', { class: 'kvx-sum__sub', text: sub }));
      li.appendChild(el('span', { class: 'kvx-sum__price', text: cena || '' }));
      var b = krokPodla(krok);
      if (b) {
        var u = el('button', { type: 'button', class: 'kvx-sum__edit', 'aria-label': 'Upraviť: ' + kat.toLowerCase() }, 'Upraviť');
        u.addEventListener('click', function () { b.click(); });
        li.appendChild(u);
      }
      rowsEl.appendChild(li);
    }
    function cenaSkupiny(items) {
      if (!items.length) return '';
      var sum = 0, otv = 0;
      items.forEach(function (it) { if (it.n == null) otv++; else sum += it.n; });
      if (!sum && otv) return 'na nacenenie';
      return eur(sum) + (otv ? ' + na nacenenie' : '');
    }
    function prepocet() {
      var data = Array.prototype.slice.call(lines.querySelectorAll('li')).map(function (li) {
        var k = li.querySelector('span'), v = li.querySelector('b');
        var kt = k ? k.textContent.trim() : '', vt = v ? v.textContent.trim() : '';
        return { k: kt, v: vt, n: hodnota(vt), vCene: /v cene/i.test(vt) };
      });
      rowsEl.textContent = '';
      if (!data.length) return;
      var base = data[0];
      var rest = data.slice(1);
      var boky = rest.filter(function (d) { return STRANY.test(d.k) || /^Konštrukcia pre steny/i.test(d.k); });
      var farbaL = rest.filter(function (d) { return /RAL|farb|odtie/i.test(d.k) && boky.indexOf(d) < 0; });
      var vcene = rest.filter(function (d) { return d.vCene && boky.indexOf(d) < 0 && farbaL.indexOf(d) < 0; });
      var dopl = rest.filter(function (d) { return boky.indexOf(d) < 0 && farbaL.indexOf(d) < 0 && vcene.indexOf(d) < 0; });

      /* Rozmer */
      var w = cislo(txt('[data-sp-w-out]')), l = cislo(txt('[data-sp-l-out]')), h = cislo(txt('[data-sp-h-out]'));
      var model = (base.k.split('·')[0] || '').trim();
      var sub = [];
      if (page === 'koverta' && w && !root.hasAttribute('data-sp-na-mieru')) {
        sub.push(trojica && w === trojica.w && l === trojica.l ? 'pre 3 autá' : w >= 5600 ? 'pre 2 autá' : 'pre 1 auto');
      }
      else if (model) sub.push(model);
      if (h) sub.push('výška ' + fmt(h) + ' mm');
      if (root.hasAttribute('data-sp-na-mieru')) sub.push('rozmer na mieru');
      riadok('Rozmer', 'Rozmer', (w && l) ? fmt(w) + ' × ' + fmt(l) + ' mm' : base.k, sub.join(' · '), root.hasAttribute('data-sp-na-mieru') ? 'na vyžiadanie' : base.n != null ? eur(base.n) : (base.v || 'na nacenenie'));

      /* Farba */
      var chip = root.querySelector('[data-sp-frame-colors] [aria-pressed="true"]');
      var ral = chip ? ((chip.getAttribute('title') || '').match(/(?:RAL\s*\d{4}|DB\s*703)/) || [''])[0] : '';
      var meno = txt('[data-sp-frame-val]') || (chip && chip.getAttribute('title')) || '';
      riadok('Farba', 'Farba', meno.replace(/\s*RAL\s*\d{4}/, ''), ral, farbaL.length ? cenaSkupiny(farbaL) : 'v cene');

      /* Boky */
      var steny = boky.filter(function (d) { return STRANY.test(d.k); });
      var kon = boky.filter(function (d) { return !STRANY.test(d.k); })[0];
      var vsetky = root.querySelectorAll('.sp-sides [data-sp-side]:not([hidden])').length;
      if (steny.length) {
        var bsub = [];
        if (vsetky > steny.length) bsub.push('ostatné strany otvorené');
        if (kon) bsub.push(kon.k.replace(/^Konštrukcia pre steny:\s*/i, '').toLowerCase());
        riadok('Boky', 'Boky', steny.map(function (d) { return d.k.replace(/:\s*(.)(.?)/, function (m, c, d2) {
          /* Skratka ostáva veľkými (ZIP, ISO): zmenší sa len bežné slovo. */
          var skratka = d2 && d2 !== d2.toLowerCase();
          return ': ' + (skratka ? c : c.toLowerCase()) + d2;
        }); }).join(', '), bsub.join(' · '), cenaSkupiny(boky));
      } else if (krokPodla('Boky')) {
        riadok('Boky', 'Boky', 'Všetky strany otvorené', '', '');
      }

      /* Doplnky (pri Soltecu aj strecha a ostatná výbava) */
      if (dopl.length) {
        var nazvy = dopl.map(function (d) { return d.k; });
        var hl = nazvy.map(function (t) { return rozdelNazov(t)[0]; }).join(', ');
        var ds = nazvy.length === 1 ? rozdelNazov(nazvy[0])[1] : '';
        riadok('Doplnky', 'Doplnky', hl, ds, cenaSkupiny(dopl));
      } else if (krokPodla('Doplnky')) {
        riadok('Doplnky', 'Doplnky', 'Bez doplnkov', '', '');
      }

      if (koverta) {
        var veci = vcene.map(function (d) { return d.k.toLowerCase(); }).concat(['doprava', 'montáž a DPH']);
        incl.innerHTML = '<b>V cene je aj</b> ' + veci.join(', ').replace(/, montáž a DPH$/, ', montáž a DPH') + '.';
      } else {
        incl.textContent = noteEl ? noteEl.textContent.trim() : '';
      }
    }
    prepocet();
    new MutationObserver(prepocet).observe(lines, { childList: true, subtree: true, characterData: true });
  }

  /* -------------------------------------------------------------- ODOSLANIE
     „Chcem presnú ponuku“ otvorí okno s krátkym formulárom (meno, telefón,
     nepovinne e-mail a miesto). Odosiela sa ten istý dopytový formulár pod
     konfigurátorom (#sp-dopyt) — jeho skript, meranie aj ďakovná stránka
     ostávajú; okno len vyplní jeho polia. Počas odosielania beží kresba
     z návrhu a ďakovná stránka počká, kým dobehne (window.__kvPredDakujem). */
  var SF_SCENA = "<svg class=\"b-scene\" viewBox=\"0 0 293 256\" aria-hidden=\"true\" stroke-linejoin=\"round\">\n<polygon class=\"b-shadow cf\" style=\"--f:rgba(18,23,26,.09)\" points=\"175.1,102.5 260,151.5 117.9,233.5 33.1,184.5\" fill=\"rgba(18,23,26,0)\" stroke=\"rgba(18,23,26,.18)\" stroke-width=\"1\" stroke-dasharray=\"3 4\"></polygon>\n<g class=\"b-plate\" style=\"--d:0.05s\"><polygon class=\"cf\" style=\"--f:#8A9298\" points=\"175.1,102.3 183.4,107.1 175.1,111.9 166.8,107.1\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".9\"></polygon><polygon class=\"cf\" style=\"--f:#5E676D\" points=\"183.4,107.1 175.1,111.9 175.1,112.9 183.4,108.1\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".7\"></polygon><polygon class=\"cf\" style=\"--f:#6F787E\" points=\"166.8,107.1 175.1,111.9 175.1,112.9 166.8,108.1\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".7\"></polygon></g><g class=\"b-stlp\" style=\"--d:0.05s\" stroke=\"#12171A\" stroke-width=\".9\"><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"177.9,107.1 175.1,108.7 175.1,44.2 177.9,42.6\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3D444A\" points=\"172.3,107.1 175.1,108.7 175.1,44.2 172.3,42.6\" fill=\"#FFFFFF\"></polygon></g>\n<g class=\"b-plate\" style=\"--d:0.25s\"><polygon class=\"cf\" style=\"--f:#8A9298\" points=\"66,165.3 74.3,170.1 66,174.9 57.7,170.1\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".9\"></polygon><polygon class=\"cf\" style=\"--f:#5E676D\" points=\"74.3,170.1 66,174.9 66,175.9 74.3,171.1\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".7\"></polygon><polygon class=\"cf\" style=\"--f:#6F787E\" points=\"57.7,170.1 66,174.9 66,175.9 57.7,171.1\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".7\"></polygon></g><g class=\"b-stlp\" style=\"--d:0.25s\" stroke=\"#12171A\" stroke-width=\".9\"><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"68.8,170.1 66,171.7 66,107.2 68.8,105.6\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3D444A\" points=\"63.2,170.1 66,171.7 66,107.2 63.2,105.6\" fill=\"#FFFFFF\"></polygon></g>\n<g class=\"b-car\" style=\"--cx:-181.9px;--cy:105.0px\" stroke=\"#12171A\" stroke-width=\"1.3\"><polygon class=\"cf\" style=\"--f:#F4F5F6\" points=\"239.0,130.8 239.0,112.2 236.4,110.1 192.7,132.9 176.1,123.9 148.1,139.5 144.9,142.5 144.4,162.3 101.3,187.8 101.3,208.5 106.5,207.3\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"200.3,153.4 200.5,150.6 201.1,147.6 202.1,144.6 203.4,141.6 205.1,138.7 207.0,136.0 209.2,133.7 211.4,131.6 213.8,130.1 216.1,128.9 218.4,128.3 220.5,128.2 222.5,128.7 224.1,129.6 225.5,131.1 226.5,133.0 227.1,135.3 227.3,137.8\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"115.3,202.5 115.5,199.7 116.1,196.7 117.1,193.7 118.5,190.6 120.2,187.8 122.1,185.1 124.2,182.7 126.5,180.7 128.8,179.1 131.2,178.0 133.5,177.4 135.6,177.3 137.5,177.7 139.2,178.7 140.5,180.1 141.5,182.0 142.1,184.3 142.3,186.9\" fill=\"#FFFFFF\"></polygon><line x1=\"237.7\" y1=\"119.5\" x2=\"228.1\" y2=\"125.1\" stroke=\"#12171A\" stroke-width=\"0.9\"></line><line x1=\"199.0\" y1=\"141.9\" x2=\"143.1\" y2=\"174.2\" stroke=\"#12171A\" stroke-width=\"0.9\"></line><line x1=\"114.0\" y1=\"190.9\" x2=\"101.8\" y2=\"198.0\" stroke=\"#12171A\" stroke-width=\"0.9\"></line><line x1=\"189.6\" y1=\"156.9\" x2=\"189.6\" y2=\"134.1\" stroke=\"#12171A\" stroke-width=\"1.1\"></line><line x1=\"160.5\" y1=\"173.7\" x2=\"160.5\" y2=\"162.9\" stroke=\"#12171A\" stroke-width=\"1.1\"></line><line x1=\"160.5\" y1=\"153.9\" x2=\"160.5\" y2=\"134.1\" stroke=\"#12171A\" stroke-width=\"1.1\"></line><line x1=\"145.5\" y1=\"182.4\" x2=\"145.5\" y2=\"160.8\" stroke=\"#12171A\" stroke-width=\"1.1\"></line><line x1=\"149.6\" y1=\"159.0\" x2=\"146.5\" y2=\"160.8\" stroke=\"#12171A\" stroke-width=\"2\"></line><line x1=\"164.7\" y1=\"150.3\" x2=\"161.6\" y2=\"152.1\" stroke=\"#12171A\" stroke-width=\"2\"></line><polygon class=\"cf\" style=\"--f:#2E3A42\" points=\"189.1,133.5 175.6,126.6 161.6,134.7 161.6,149.4\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#2E3A42\" points=\"159.5,150.6 159.5,135.9 148.6,142.2 147.0,157.8\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"193.3,136.2 188.6,138.9 189.1,133.8 192.7,131.7\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3A4044\" points=\"189.9,160.3 147.0,185.1 147.0,186.9 189.9,162.1\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#ECEEF0\" points=\"52.5,180.3 101.3,208.5 101.3,187.8 52.5,159.6\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#9AA1A6\" points=\"51.7,183.8 101.6,212.6 101.6,208.7 51.7,179.9\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#C83A3A\" points=\"53.5,172.5 58.2,175.2 58.2,165.0 53.5,162.3\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#C83A3A\" points=\"95.6,196.8 100.3,199.5 100.3,189.3 95.6,186.6\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#FFFFFF\" points=\"187.6,81.9 236.4,110.1 192.7,132.9 143.9,104.7\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3A4752\" points=\"143.9,104.7 192.7,132.9 176.1,123.9 127.3,95.7\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#FFFFFF\" points=\"127.3,95.7 176.1,123.9 148.1,139.5 99.2,111.3\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#E6E9EB\" points=\"99.2,111.3 148.1,139.5 144.9,142.5 96.1,114.3\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#E6E9EB\" points=\"96.1,114.3 144.9,142.5 144.4,162.3 95.6,134.1\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#F4F5F6\" points=\"95.6,134.1 144.4,162.3 101.3,187.8 52.5,159.6\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#2A2F33\" points=\"96.4,136.7 140.5,162.2 101.0,185.6 56.9,160.1\" fill=\"#FFFFFF\"></polygon><g transform=\"matrix(0.675,-0.390,0,0.780,150.1,160.8)\" stroke=\"none\"><path d=\"M7 0H0V9H7\" fill=\"none\" stroke=\"#FFCC00\" stroke-width=\"2\"></path><text x=\"9.5\" y=\"8.6\" font-family=\"Archivo, system-ui, sans-serif\" font-size=\"10\" font-weight=\"600\" fill=\"#455A64\" letter-spacing=\"0.4\">Koverta</text></g><polygon class=\"cf\" style=\"--f:#1E2326\" points=\"203.7,151.8 203.9,149.3 204.5,146.8 205.4,144.1 206.7,141.6 208.3,139.2 210.1,137.0 212.0,135.2 214.1,133.8 216.1,132.9 218.0,132.4 219.8,132.5 221.4,133.1 222.7,134.1 223.7,135.7 224.2,137.6 224.4,139.8 224.2,142.3 223.7,144.8 222.7,147.5 221.4,150.0 219.8,152.4 218.0,154.6 216.1,156.4 214.1,157.8 212.0,158.7 210.1,159.2 208.3,159.1 206.7,158.5 205.4,157.5 204.5,155.9 203.9,154.0\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#BFC5CA\" points=\"207.8,149.7 208.0,147.6 208.7,145.4 209.7,143.3 211.1,141.3 212.6,139.7 214.3,138.4 216.0,137.7 217.6,137.6 218.9,138.0 219.9,139.0 220.6,140.4 220.8,142.2 220.6,144.3 219.9,146.5 218.9,148.6 217.6,150.6 216.0,152.2 214.3,153.4 212.6,154.2 211.1,154.3 209.7,153.9 208.7,152.9 208.0,151.5\" fill=\"#FFFFFF\"></polygon><g transform=\"matrix(.866,-.5,0,1,214.3,146.1)\"><g class=\"b-kol\" stroke=\"#5B6166\" stroke-width=\"1.5\" stroke-linecap=\"round\"><circle r=\"7.6\" fill=\"none\" stroke=\"none\"></circle><path d=\"M0 0V-6.4\" transform=\"rotate(0)\"></path><path d=\"M0 0V-6.4\" transform=\"rotate(72)\"></path><path d=\"M0 0V-6.4\" transform=\"rotate(144)\"></path><path d=\"M0 0V-6.4\" transform=\"rotate(216)\"></path><path d=\"M0 0V-6.4\" transform=\"rotate(288)\"></path></g></g><polygon class=\"cf\" style=\"--f:#5B6166\" points=\"212.5,147.3 212.8,145.9 213.5,144.6 214.6,143.7 215.6,143.4 216.4,143.9 216.6,144.9 216.4,146.3 215.6,147.6 214.6,148.5 213.5,148.8 212.8,148.3\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#1E2326\" points=\"118.7,200.9 118.9,198.4 119.5,195.8 120.5,193.2 121.7,190.6 123.3,188.2 125.1,186.1 127.1,184.3 129.1,182.9 131.1,181.9 133.1,181.5 134.9,181.5 136.4,182.1 137.7,183.2 138.7,184.7 139.3,186.6 139.5,188.9 139.3,191.3 138.7,193.9 137.7,196.5 136.4,199.1 134.9,201.5 133.1,203.6 131.1,205.4 129.1,206.9 127.1,207.8 125.1,208.2 123.3,208.2 121.7,207.6 120.5,206.5 119.5,205.0 118.9,203.1\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#BFC5CA\" points=\"122.9,198.8 123.1,196.7 123.7,194.5 124.8,192.3 126.1,190.4 127.7,188.7 129.4,187.5 131.0,186.8 132.6,186.6 133.9,187.0 135.0,188.0 135.6,189.4 135.8,191.2 135.6,193.3 135.0,195.5 133.9,197.7 132.6,199.6 131.0,201.3 129.4,202.5 127.7,203.2 126.1,203.4 124.8,203.0 123.7,202.0 123.1,200.6\" fill=\"#FFFFFF\"></polygon><g transform=\"matrix(.866,-.5,0,1,129.4,195.1)\"><g class=\"b-kol\" stroke=\"#5B6166\" stroke-width=\"1.5\" stroke-linecap=\"round\"><circle r=\"7.6\" fill=\"none\" stroke=\"none\"></circle><path d=\"M0 0V-6.4\" transform=\"rotate(0)\"></path><path d=\"M0 0V-6.4\" transform=\"rotate(72)\"></path><path d=\"M0 0V-6.4\" transform=\"rotate(144)\"></path><path d=\"M0 0V-6.4\" transform=\"rotate(216)\"></path><path d=\"M0 0V-6.4\" transform=\"rotate(288)\"></path></g></g><polygon class=\"cf\" style=\"--f:#5B6166\" points=\"127.5,196.4 127.8,195.0 128.6,193.7 129.6,192.8 130.7,192.5 131.4,192.9 131.7,194.0 131.4,195.3 130.7,196.6 129.6,197.6 128.6,197.8 127.8,197.4\" fill=\"#FFFFFF\"></polygon></g>\n<g class=\"b-plate\" style=\"--d:0.15s\"><polygon class=\"cf\" style=\"--f:#8A9298\" points=\"250.3,145.7 258.6,150.5 250.3,155.3 242,150.5\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".9\"></polygon><polygon class=\"cf\" style=\"--f:#5E676D\" points=\"258.6,150.5 250.3,155.3 250.3,156.3 258.6,151.5\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".7\"></polygon><polygon class=\"cf\" style=\"--f:#6F787E\" points=\"242,150.5 250.3,155.3 250.3,156.3 242,151.5\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".7\"></polygon></g><g class=\"b-stlp\" style=\"--d:0.15s\" stroke=\"#12171A\" stroke-width=\".9\"><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"253,150.5 250.3,152.1 250.3,87.6 253,86\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3D444A\" points=\"247.5,150.5 250.3,152.1 250.3,87.6 247.5,86\" fill=\"#FFFFFF\"></polygon></g>\n<g class=\"b-plate\" style=\"--d:0.35s\"><polygon class=\"cf\" style=\"--f:#8A9298\" points=\"141.2,208.7 149.5,213.5 141.2,218.3 132.8,213.5\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".9\"></polygon><polygon class=\"cf\" style=\"--f:#5E676D\" points=\"149.5,213.5 141.2,218.3 141.2,219.3 149.5,214.5\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".7\"></polygon><polygon class=\"cf\" style=\"--f:#6F787E\" points=\"132.8,213.5 141.2,218.3 141.2,219.3 132.8,214.5\" fill=\"#FFFFFF\" stroke=\"#12171A\" stroke-width=\".7\"></polygon></g><g class=\"b-stlp\" style=\"--d:0.35s\" stroke=\"#12171A\" stroke-width=\".9\"><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"143.9,213.5 141.2,215.1 141.2,150.6 143.9,149\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3D444A\" points=\"138.4,213.5 141.2,215.1 141.2,150.6 138.4,149\" fill=\"#FFFFFF\"></polygon></g>\n<g class=\"b-roof\" stroke=\"#12171A\" stroke-width=\"1.2\"><polygon class=\"cf\" style=\"--f:#2A3033\" points=\"253,79.5 117.9,157.5 117.9,165 253,87\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#3D444A\" points=\"40,112.5 117.9,157.5 117.9,165 40,120\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#4A5258\" points=\"175.1,34.5 253,79.5 117.9,157.5 40,112.5\" fill=\"#FFFFFF\"></polygon><g stroke-width=\".7\"><polygon class=\"cf\" style=\"--f:#23292D\" points=\"175.1,37.9 247.2,79.5 244.9,80.8 175.1,40.5 48.1,113.8 45.9,112.5\" fill=\"#FFFFFF\"></polygon><polygon class=\"cf\" style=\"--f:#F6F6F4\" points=\"175.1,40.5 244.9,80.8 117.9,154.1 48.1,113.8\" fill=\"#FFFFFF\"></polygon></g><g class=\"b-slats\" stroke=\"none\"><g class=\"b-reb\" style=\"--d:0.825s\"><polygon class=\"cr\" points=\"178.6,42.5 180.3,43.5 53.4,116.8 51.6,115.8\"></polygon><line x1=\"180.3\" y1=\"43.5\" x2=\"53.4\" y2=\"116.8\"></line></g><g class=\"b-reb\" style=\"--d:0.845s\"><polygon class=\"cr\" points=\"184.4,45.9 186.2,46.9 59.2,120.2 57.4,119.2\"></polygon><line x1=\"186.2\" y1=\"46.9\" x2=\"59.2\" y2=\"120.2\"></line></g><g class=\"b-reb\" style=\"--d:0.865s\"><polygon class=\"cr\" points=\"190.2,49.2 192,50.2 65,123.5 63.3,122.5\"></polygon><line x1=\"192\" y1=\"50.2\" x2=\"65\" y2=\"123.5\"></line></g><g class=\"b-reb\" style=\"--d:0.885s\"><polygon class=\"cr\" points=\"196,52.6 197.8,53.6 70.8,126.9 69.1,125.9\"></polygon><line x1=\"197.8\" y1=\"53.6\" x2=\"70.8\" y2=\"126.9\"></line></g><g class=\"b-reb\" style=\"--d:0.905s\"><polygon class=\"cr\" points=\"201.9,55.9 203.6,57 76.6,130.3 74.9,129.2\"></polygon><line x1=\"203.6\" y1=\"57\" x2=\"76.6\" y2=\"130.3\"></line></g><g class=\"b-reb\" style=\"--d:0.925s\"><polygon class=\"cr\" points=\"207.7,59.3 209.4,60.3 82.5,133.6 80.7,132.6\"></polygon><line x1=\"209.4\" y1=\"60.3\" x2=\"82.5\" y2=\"133.6\"></line></g><g class=\"b-reb\" style=\"--d:0.945s\"><polygon class=\"cr\" points=\"213.5,62.7 215.2,63.7 88.3,137 86.5,136\"></polygon><line x1=\"215.2\" y1=\"63.7\" x2=\"88.3\" y2=\"137\"></line></g><g class=\"b-reb\" style=\"--d:0.965s\"><polygon class=\"cr\" points=\"219.3,66 221.1,67 94.1,140.3 92.3,139.3\"></polygon><line x1=\"221.1\" y1=\"67\" x2=\"94.1\" y2=\"140.3\"></line></g><g class=\"b-reb\" style=\"--d:0.985s\"><polygon class=\"cr\" points=\"225.1,69.4 226.9,70.4 99.9,143.7 98.2,142.7\"></polygon><line x1=\"226.9\" y1=\"70.4\" x2=\"99.9\" y2=\"143.7\"></line></g><g class=\"b-reb\" style=\"--d:1.005s\"><polygon class=\"cr\" points=\"230.9,72.7 232.7,73.7 105.7,147 104,146\"></polygon><line x1=\"232.7\" y1=\"73.7\" x2=\"105.7\" y2=\"147\"></line></g><g class=\"b-reb\" style=\"--d:1.025s\"><polygon class=\"cr\" points=\"236.8,76.1 238.5,77.1 111.5,150.4 109.8,149.4\"></polygon><line x1=\"238.5\" y1=\"77.1\" x2=\"111.5\" y2=\"150.4\"></line></g><g class=\"b-reb\" style=\"--d:1.045s\"><polygon class=\"cr\" points=\"242.6,79.5 244.3,80.5 117.4,153.8 115.6,152.8\"></polygon><line x1=\"244.3\" y1=\"80.5\" x2=\"117.4\" y2=\"153.8\"></line></g></g><path class=\"b-hrana\" d=\"M41.4 113.7 L117.9 158.1 L251.7 80.7\" fill=\"none\" stroke=\"rgba(255,255,255,.55)\" stroke-width=\".8\"></path></g>\n<path class=\"b-zvod\" pathLength=\"80\" d=\"M248.2 91.7V148.7q0 3.2 2.8 4.6l2.6 1.4\" fill=\"none\" stroke=\"#12171A\" stroke-width=\"3.4\" stroke-linecap=\"round\"></path><path class=\"b-zvod b-zvod2\" pathLength=\"80\" d=\"M248.2 91.7V148.7q0 3.2 2.8 4.6l2.6 1.4\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"1.7\" stroke-linecap=\"round\"></path></svg>";
  var SF_ZNAK = "<svg class=\"sf-mark\" width=\"96\" height=\"96\" viewBox=\"0 0 104 104\" aria-hidden=\"true\"><circle class=\"sf-disc\" cx=\"52\" cy=\"52\" r=\"48\" fill=\"#12171A\"></circle><circle class=\"sf-ring\" cx=\"52\" cy=\"52\" r=\"48\" fill=\"none\" stroke=\"#FFCC00\" stroke-width=\"3\"></circle><path class=\"sf-mpath\" d=\"M34 54 L46 66 L72 39 L72 39\" fill=\"none\" stroke=\"#FFCC00\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg>";
  /* Telefón: keď zákazník model ťahá (otáča alebo približuje), scéna sa
     zväčší — panel s krokmi zíde nižšie, štítky nad modelom sa schovajú.
     Lišta s cenou ostáva na mieste. Späť sa vráti až tlačidlom „Späť“
     (alebo krokom ďalej/späť) — samo po chvíli sa vracalo uprostred
     prezerania a zákazník nestihol model otočiť, kam chcel.
     Samotné ťuknutie (výber steny, tlačidlá) scénu nemení. */
  function velke3d(root) {
    var mq = window.matchMedia('(max-width: 759px)');
    var grid = root.querySelector('.sp-cfg__grid');
    var stage = root.querySelector('.sp-stage');
    if (!grid || !stage) return;
    var start = null, casovac = 0, prstov = 0;
    var zapni = function () {
      window.clearTimeout(casovac);
      if (grid.classList.contains('kvx-3d-velke')) return;
      if (grid.closest('.sp-cfg.is-full')) return;
      grid.classList.add('kvx-3d-velke');
    };
    var vypni = function () {
      window.clearTimeout(casovac);
      if (!grid.classList.contains('kvx-3d-velke')) return;
      grid.classList.remove('kvx-3d-velke');
      root.dispatchEvent(new CustomEvent('sp:pohlad-spat'));
    };
    var spat = el('button', { type: 'button', class: 'kvx-velke-spat', 'aria-label': 'Späť ku krokom' }, IKONA.spat + '<span>Späť</span>');
    spat.addEventListener('click', vypni);
    stage.appendChild(spat);
    root.addEventListener('click', function (e) {
      if (!grid.classList.contains('kvx-3d-velke')) return;
      if (e.target.closest && e.target.closest('[data-sp-next], [data-sp-back], [data-sp-goto], .sp-rail button')) vypni();
    }, true);
    /* Ťuk kamkoľvek na panel pod zväčšeným 3D (kroky, voľby, lišta
       s cenou) ho zmenší a vráti pohľad — ako Späť (pokyn majiteľa,
       20. 12. 2026). Panel sa pritom posunie, preto sa tento jeden ťuk
       nepoužije na výber (nič sa omylom nezvolí). Ďalej/Späť a kroky
       fungujú hneď. */
    var zhltni = 0;
    root.addEventListener('pointerdown', function (e) {
      if (!grid.classList.contains('kvx-3d-velke')) return;
      if (!e.target.closest || stage.contains(e.target)) return;
      if (e.target.closest('[data-sp-next], [data-sp-back], [data-sp-goto], .sp-rail button')) return;
      vypni();
      zhltni = Date.now();
      if (e.target.closest('input, select, textarea')) e.preventDefault();
    }, true);
    root.addEventListener('click', function (e) {
      if (!zhltni) return;
      var cerstvy = Date.now() - zhltni < 800;
      zhltni = 0;
      if (cerstvy) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    stage.addEventListener('pointerdown', function (e) {
      if (!mq.matches || e.pointerType === 'mouse') return;
      if (e.target.closest && e.target.closest('button, a, select, input, .kvx-tools, .kvx-scenedlg')) return;
      prstov++;
      if (prstov > 1) { zapni(); return; }
      start = { x: e.clientX, y: e.clientY };
      window.clearTimeout(casovac);
    }, { passive: true });
    stage.addEventListener('pointermove', function (e) {
      if (!start || grid.classList.contains('kvx-3d-velke')) return;
      if (Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) > 10) zapni();
    }, { passive: true });
    var koniec = function () {
      prstov = Math.max(0, prstov - 1);
      if (prstov) return;
      start = null;
    };
    window.addEventListener('pointerup', koniec, { passive: true });
    window.addEventListener('pointercancel', koniec, { passive: true });
  }

  function odoslanie(root, page) {
    var form = document.querySelector('#sp-dopyt form[data-k-dopyt]');
    if (!form) return;
    var pole = function (n) { return form.querySelector('[name="' + n + '"]'); };
    var sprava = pole('contact[body]');
    var suhlas = pole('contact[Súhlas]');
    var odkazy = suhlas ? Array.prototype.slice.call(suhlas.closest('label').querySelectorAll('a')) : [];
    var odkaz = function (i, t) { var a = odkazy[i]; return a ? '<a href="' + a.getAttribute('href') + '" target="_blank" rel="noopener">' + t + '</a>' : t; };
    var koverta = page === 'koverta' || page === 'zahrada';
    var REDUCED_M = REDUCED.matches;

    var back = el('div', { class: 'kvx-sf', hidden: '' });
    back.innerHTML = '<div class="kvx-sf__card" role="dialog" aria-modal="true" aria-labelledby="kvx-sf-t">'
      + '<form class="kvx-sf__form" novalidate>'
      + '<div class="kvx-sf__top"><div><h2 id="kvx-sf-t" class="kvx-sf__t">Pošleme vám presnú ponuku</h2>'
      + '<p class="kvx-sf__lead">Stačí meno a telefón. Vašu zostavu priložíme automaticky.</p></div>'
      + '<button type="button" class="kvx-ic kvx-sf__x" aria-label="Zavrieť">' + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'
      + '<div class="kvx-sf__zostava"><span class="kvx-sf__logo" aria-hidden="true"></span><span class="kvx-sf__zt"><b></b><span></span></span><span class="kvx-sf__zc"></span></div>'
      + '<div class="kvx-sf__pola">'
      + '<label class="kvx-sf__f"><span>Meno<i aria-hidden="true"> *</i></span><input class="kvx-sf__in" type="text" name="kvx-meno" autocomplete="name" placeholder="Ján Novák" required></label>'
      + '<label class="kvx-sf__f"><span>Telefón<i aria-hidden="true"> *</i></span><input class="kvx-sf__in" type="tel" name="kvx-tel" inputmode="tel" autocomplete="tel" placeholder="+421 9xx xxx xxx" required></label>'
      + '<label class="kvx-sf__f"><span>E-mail<em> · nepovinné</em></span><input class="kvx-sf__in" type="email" name="kvx-mail" autocomplete="email" placeholder="meno@email.sk"></label>'
      + '<label class="kvx-sf__f"><span>Miesto realizácie<em> · nepovinné</em></span><input class="kvx-sf__in" type="text" name="kvx-miesto" autocomplete="address-level2" placeholder="Obec"></label>'
      + '</div><p class="kvx-sf__err" role="alert" hidden></p>'
      + '<button type="submit" class="kvx-btn kvx-btn--primary kvx-sf__send"><span>Odoslať dopyt</span>' + IKONA.sipka + '</button>'
      + '<p class="kvx-sf__ok">Odoslaním súhlasíte so ' + odkaz(1, 'spracovaním údajov') + ' a ' + odkaz(0, 'podmienkami') + '.</p>'
      + '</form>'
      + '<div class="kvx-sf__stage" hidden><div class="kvx-sf__scena">' + SF_SCENA + '<span class="kvx-sf__znak">' + SF_ZNAK + '</span></div>'
      + '<p class="kvx-sf__cap" role="status">Odosielame váš dopyt</p><span class="kvx-sf__pruh" aria-hidden="true"><i></i></span>'
      + '<div class="kvx-sf__grow"><div class="kvx-sf__growin">'
      + '<p class="kvx-sf__dik" tabindex="-1">Ďakujeme, dopyt je u nás.</p>'
      + '<p class="kvx-sf__dik2">Ozveme sa do jedného pracovného dňa.</p>'
      + '<div class="kvx-sf__dik3"><a class="kvx-sf__tel" href="tel:+421948482266"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>+421 948 482 266</a>'
      + '<button type="button" class="kvx-btn kvx-btn--ink kvx-sf__hotovo">Hotovo</button></div>'
      + '</div></div></div></div>';
    document.body.appendChild(back);
    var card = back.querySelector('.kvx-sf__card');
    var mForm = back.querySelector('.kvx-sf__form');
    var stage = back.querySelector('.kvx-sf__stage');
    var err = back.querySelector('.kvx-sf__err');
    var inMeno = mForm.querySelector('[name="kvx-meno"]');
    var inTel = mForm.querySelector('[name="kvx-tel"]');
    var inMail = mForm.querySelector('[name="kvx-mail"]');
    var inMiesto = mForm.querySelector('[name="kvx-miesto"]');
    var logo = root.querySelector('.kvx-head__logo');
    if (logo) back.querySelector('.kvx-sf__logo').appendChild(logo.cloneNode(true));

    var faza = 'zavrete', predtym = null, autoText = null, scrollY0 = 0, startKresby = 0;
    var hotovoResolve = null;

    function zostava() {
      var w = cislo((root.querySelector('[data-sp-w-out]') || {}).textContent);
      var l = cislo((root.querySelector('[data-sp-l-out]') || {}).textContent);
      var znacka = koverta ? 'Koverta' : 'Soltec';
      back.querySelector('.kvx-sf__zt b').textContent = znacka + (w && l ? ' · ' + fmt(w) + ' × ' + fmt(l) + ' mm' : '');
      var casti = Array.prototype.slice.call(root.querySelectorAll('.kvx-sum__row')).slice(1).map(function (r) {
        var v = r.querySelector('.kvx-sum__val'), sub = r.querySelector('.kvx-sum__sub');
        var cat = (r.querySelector('.kvx-sum__cat') || {}).textContent || '';
        if (/Farba/i.test(cat)) return sub ? sub.textContent : '';
        var t = v ? v.textContent : '';
        /* Malým len bežné slová — skratky (ZIP, K130, ISO) ostávajú, ako sú. */
        return /otvorené|Bez doplnkov/i.test(t) ? '' : t.replace(/\S+/g, function (w) {
          return /\d/.test(w) || w.slice(1) !== w.slice(1).toLowerCase() ? w : w.toLowerCase();
        });
      }).filter(Boolean);
      back.querySelector('.kvx-sf__zt span').textContent = casti.join(' · ');
      var mini = root.querySelector('[data-sp-mini-total]');
      back.querySelector('.kvx-sf__zc').textContent = mini ? mini.textContent.trim() : '';
    }
    function otvor() {
      if (faza !== 'zavrete') return;
      faza = 'formular';
      predtym = document.activeElement;
      zostava();
      err.hidden = true;
      mForm.hidden = false; stage.hidden = true;
      card.classList.remove('is-stage', 'is-done');
      back.hidden = false;
      document.documentElement.classList.add('kvx-sf-open');
      void back.offsetWidth;
      back.classList.add('is-open');
      window.setTimeout(function () { inMeno.focus({ preventScroll: true }); }, 60);
    }
    function zavri() {
      if (faza === 'odosiela') return;
      if (faza === 'hotovo' && hotovoResolve) { hotovoResolve(); return; }
      faza = 'zavrete';
      back.classList.remove('is-open');
      document.documentElement.classList.remove('kvx-sf-open');
      window.setTimeout(function () { if (faza === 'zavrete') back.hidden = true; }, 220);
      if (predtym && predtym.focus) predtym.focus({ preventScroll: true });
    }
    back.querySelector('.kvx-sf__x').addEventListener('click', zavri);
    back.querySelector('.kvx-sf__hotovo').addEventListener('click', function () { if (hotovoResolve) hotovoResolve(); });
    back.addEventListener('mousedown', function (e) { if (e.target === back) zavri(); });
    back.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { zavri(); return; }
      if (e.key !== 'Tab') return;
      var f = Array.prototype.slice.call(card.querySelectorAll('a[href], button, input')).filter(function (x) { return x.offsetParent !== null && !x.disabled; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });

    /* Tlačidlo ponuky: zostavu do správy zapíše pôvodný kód (a posunie
       stránku k formuláru) — posun sa vráti a otvorí sa okno. */
    /* Kód konfigurátora tlačidlo zachytáva už vo fáze zachytenia na
       dokumente a zastaví ho, preto sa tu počúva o úroveň vyššie (window). */
    var caka = false;
    window.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('#SoltecPremium [data-sp-cfg-quote], #SoltecPremium [data-kv-poslat], #SoltecPremium [data-sp-next][data-sp-final="1"]');
      if (!t || faza !== 'zavrete' || caka) return;
      caka = true;
      scrollY0 = window.scrollY;
      if (sprava && autoText != null && sprava.value === autoText) sprava.value = '';
      window.setTimeout(function () {
        caka = false;
        window.scrollTo({ top: scrollY0, behavior: 'auto' });
        otvor();
        /* Odkaz na zostavu sa do správy dopisuje s oneskorením. */
        window.setTimeout(function () { if (sprava) autoText = sprava.value; window.scrollTo({ top: scrollY0, behavior: 'auto' }); }, 260);
      }, 0);
    }, true);

    function koniecChyby(text) {
      faza = 'formular';
      window.__kvPredDakujem = undefined;
      card.classList.remove('is-stage', 'is-done');
      stage.hidden = true; mForm.hidden = false;
      err.textContent = text; err.hidden = false;
    }
    mForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (faza !== 'formular') return;
      err.hidden = true;
      if (!mForm.reportValidity()) return;
      var pocetPriloh = Array.from(form.querySelectorAll('input[type="file"]'))
        .reduce(function (n, x) { return n + (x.files ? x.files.length : 0); }, 0);
      if (pocetPriloh > 4) {
        koniecChyby('V dopyte sú viac ako 4 prílohy. Zatvorte okno a vyberte najviac 4 prílohy vo formulári.');
        return;
      }
      var set = function (n, v) { var x = pole(n); if (x) { x.value = v; x.dispatchEvent(new Event('input', { bubbles: true })); } };
      set('contact[name]', inMeno.value.trim());
      set('contact[phone]', inTel.value.trim());
      set('contact[email]', inMail.value.trim());
      set('contact[Miesto realizácie]', inMiesto.value.trim());
      /* E-mail je v okne nepovinný (server ho nevyžaduje), súhlas dáva veta
         pod tlačidlom „Odoslaním súhlasíte…“. */
      var mail = pole('contact[email]');
      if (mail) mail.required = false;
      if (suhlas) suhlas.checked = true;
      if (!form.checkValidity()) {
        koniecChyby('Niektoré údaje sa nedajú odoslať. Skontrolujte ich prosím, alebo nám zavolajte na +421 948 482 266.');
        return;
      }
      faza = 'odosiela';
      startKresby = Date.now();
      var dakujem = new Promise(function (res) { hotovoResolve = res; });
      window.__kvPredDakujem = function () {
        /* Server dopyt prijal: kresba sa dokreslí (aspoň 1,6 s), potom
           fajka a poďakovanie; ďakovná stránka príde po „Hotovo“
           alebo chvíľu po dočítaní. */
        var zostava = REDUCED_M ? 0 : Math.max(0, 2250 - (Date.now() - startKresby));
        window.setTimeout(function () {
          faza = 'hotovo';
          card.classList.add('is-done');
          stage.classList.add('done');
          var dik = back.querySelector('.kvx-sf__dik');
          window.setTimeout(function () { dik.focus({ preventScroll: true }); }, REDUCED_M ? 0 : 1500);
          window.setTimeout(function () { if (hotovoResolve) hotovoResolve(); }, REDUCED_M ? 3000 : 4900);
        }, zostava);
        return dakujem;
      };
      mForm.hidden = true;
      stage.classList.remove('done');
      stage.hidden = false;
      void stage.offsetWidth;
      card.classList.add('is-stage');
      if (form.requestSubmit) form.requestSubmit();
      else form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    });

    /* Keď server dopyt neprijme, pôvodný skript ukáže pod konfigurátorom
       chybu s náhradnou cestou (e-mail, telefón). Okno sa vráti k formuláru
       a povie to isté. */
    var chyba = form.parentElement && form.parentElement.querySelector('[data-k-chyba]');
    if (chyba) new MutationObserver(function () {
      if (!chyba.hidden && faza === 'odosiela') {
        koniecChyby('Dopyt sa nepodarilo odoslať. Skúste to znova, napíšte na obchod@koverta.sk alebo zavolajte +421 948 482 266.');
      }
    }).observe(chyba, { attributes: true, attributeFilter: ['hidden'] });
  }

  function start() {
    var root = document.getElementById('SoltecPremium');
    if (!root) return;
    /* Čaká sa, kým konfigurátor dobehne celý štart (bootConfigurator):
       ten prestavuje kroky a pridáva ovládanie. Šablóna z cfg-pages.js má
       .sp-rail aj .sp-navrow už pred ním, takže tie nestačia. */
    var hotovo = function () { return root.dataset.spBooted === 'true' && root.querySelector('.sp-rail') && root.querySelector('.sp-navrow'); };
    if (hotovo()) { init(root); return; }
    var mo = new MutationObserver(function () {
      if (hotovo()) { mo.disconnect(); init(root); }
    });
    mo.observe(root, { attributes: true, attributeFilter: ['data-sp-booted'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
