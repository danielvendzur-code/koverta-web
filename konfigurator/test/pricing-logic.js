const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitRender(page) {
  await page.waitForTimeout(180);
  const total = page.locator('#SoltecPremium [data-sp-total]').first();
  await total.waitFor({ state: 'attached' });
  await page.waitForFunction(() => {
    const el = document.querySelector('#SoltecPremium [data-sp-total]');
    return !!el && !!(el.textContent || '').trim() && (el.textContent || '').trim() !== '—';
  });
}

async function revealControl(page, selector) {
  const control = page.locator(selector).first();
  await control.waitFor({ state: 'attached' });
  const step = await control.evaluate(el => {
    const panel = el.closest('[data-sp-stepno]');
    return panel ? panel.getAttribute('data-sp-stepno') : '';
  });
  if (step) {
    const go = page.locator('[data-sp-goto="' + step + '"]').first();
    if (await go.count()) {
      await go.click();
      await control.waitFor({ state: 'visible' });
    }
  }
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const prepareContext = require('./browser-qa').prepareContext;
    await prepareContext(context);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push('pageerror: ' + error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push('console: ' + message.text());
    });

    const url = process.env.KV_URL || 'http://127.0.0.1:8901/konfigurator/?page=koverta';
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.locator('#SoltecPremium[data-sp-page="koverta"]').waitFor();
    await waitRender(page);

    const catalogue = await page.evaluate(() => {
      const node = document.querySelector('[data-sp-bio-data]');
      if (!node) throw new Error('Missing Koverta product data');
      const bio = JSON.parse(node.textContent);
      const model = bio.models.K;
      return {
        widths: model.widths,
        lengths: model.lengths,
        prices: model.prices,
        maxW: model.maxW,
        maxL: model.maxL,
        wallSide: model.wallSide,
        wallBack: model.wallBack,
        wallSideBySize: model.wallSideBySize,
        wallBackBySize: model.wallBackBySize,
        wallPriced: model.wallPriced,
        stenyPriplatokBySize: model.stenyPriplatokBySize,
        maxStien: model.maxStien,
        priceNote: bio.priceNote,
        placements: bio.placements,
        gutter: bio.picks.find(group => group.id === 'odkvap'),
        anchoring: bio.picks.find(group => group.id === 'kotvenie'),
        extras: bio.extras,
        colors: bio.colors,
        sideOpts: bio.sideOpts,
        surcharge: bio.surcharge
      };
    });

    const expectedWidths = [2500, 2800, 3000, 3200, 3500, 3800, 4000, 4200, 4500, 5000, 5200, 5400, 5600, 5800, 6000, 6200, 6400, 6600, 6800, 7000];
    const expectedLengths = [5200, 5600, 6000];
    const expectedPrices = [
      // Cenník majiteľa z 15. 12. 2026 (1 auto 2,5–5,4 m, 2 autá 5,6–7 m).
      [4697, 4897, 5097, 5297, 5597, 5797, 5997, 6197, 6497, 6897, 7097, 7397, 7597, 7797, 7997, 8297, 9697, 10297, 10497, 10797],
      [4897, 5097, 5297, 5497, 5797, 5997, 6197, 6397, 6697, 7097, 7297, 7697, 7897, 8097, 8297, 8597, 9997, 10597, 10897, 11097],
      [5097, 5297, 5497, 5697, 5997, 6197, 6397, 6597, 6897, 7297, 7497, 7997, 8197, 8397, 8597, 8897, 10297, 10897, 11197, 11397]
    ];
    assert(JSON.stringify(catalogue.widths) === JSON.stringify(expectedWidths), 'Koverta width catalogue changed');
    assert(JSON.stringify(catalogue.lengths) === JSON.stringify(expectedLengths), 'Koverta length catalogue changed');
    assert(JSON.stringify(catalogue.prices) === JSON.stringify(expectedPrices), 'Koverta base-price matrix no longer matches the verified catalogue snapshot');
    assert(catalogue.maxW === 7000 && catalogue.maxL === 6000, 'Configurator catalogue scope is not 7000 × 6000 mm');
    /* Ceny stien sú z cenníka pôvodného konfigurátora Expivi
       (archiv-expivi/cennik-destilovany.json, commit 04b2c0c): ľavá a pravá
       podľa hĺbky, zadná podľa šírky, každá pre konkrétny rozmer. Prednú
       stenu Expivi nemal — tá ostáva na nacenenie. Steny v Expivi išli len
       so šesťstĺpovou konštrukciou, ktorá je pri užších rozmeroch o 600 €
       drahšia. Pásmové tabuľky bez zdroja sa nepoužívajú. */
    assert(catalogue.wallSide === null && catalogue.wallBack === null,
      'Wall prices must come from the exact Expivi per-size tables, not from bands');
    const allSizes = expectedLengths.flatMap(l => expectedWidths.map(w => `${w}x${l}`));
    assert(allSizes.every(k => catalogue.wallSideBySize[k] && catalogue.wallBackBySize[k]),
      'Some catalogue size has no Expivi wall price');
    for (const [size, table, mat, eur] of [
      ['2500x5200', 'side', 'drevo', 1056], ['4000x6000', 'side', 'hlinik', 1956],
      ['4000x6000', 'back', 'hlinik', 1554], ['5400x6000', 'side', 'hlinik', 1950],
      ['5400x6000', 'back', 'drevo', 1368], ['6600x6000', 'side', 'wpc', 1404],
      ['7000x5200', 'back', 'wpc', 1818],
      // Nové šírky majú lamely ako najbližšia väčšia šírka (pokyn majiteľa).
      ['6400x5600', 'side', 'hlinik', 1836], ['6400x6000', 'back', 'drevo', 1464],
      ['6800x5200', 'back', 'hlinik', 2322], ['6800x6000', 'side', 'wpc', 1404]
    ]) {
      const got = (table === 'side' ? catalogue.wallSideBySize : catalogue.wallBackBySize)[size][mat];
      assert(got === eur, `Expivi wall price ${size}/${table}/${mat} is ${got}, expected ${eur}`);
    }
    /* Vjazd (Predná) je kratší koniec pri príjazde – vnútorne strana left. */
    assert(JSON.stringify(catalogue.wallPriced) === JSON.stringify(['rear', 'front', 'right']),
      'Only left, right and rear walls have Expivi prices; the front wall must stay quote-only');
    assert(allSizes.every(k => (Number(k.split('x')[0]) <= 6200) === (catalogue.stenyPriplatokBySize[k] === 600)),
      'Wall construction surcharge must be exactly the Expivi 6-post difference (600 €) on sizes up to 6.2 m');
    assert(catalogue.maxStien === 3, 'Koverta must not be enclosable on all four sides');
    /* Doprava aj montáž sú v cene vždy, na každej podstránke to tak stojí.
       Poznámka pri cene v konfigurátore to musí hovoriť rovnako. */
    assert(/vrátane DPH, dopravy aj montáže/.test(catalogue.priceNote) && !/dopravu.*potvrdíme/i.test(catalogue.priceNote),
      'Koverta price note does not state that VAT, transport and installation are included');
    assert(catalogue.placements.length === 1
      && catalogue.placements[0].id === 'kv-free',
      'Hidden or unsupported placement variants are still exposed in Koverta product data');
    assert(JSON.stringify(catalogue.colors.map(item => item.ral)) === JSON.stringify([
      'RAL 9010','RAL 9006','RAL 9007','RAL 7005','RAL 7016','RAL 9005','RAL 8017',
      'RAL 8028','RAL 6003','RAL 6005','RAL 6020','RAL 3000','RAL 3009','RAL 5010'
    ]), 'Koverta current RAL palette changed');
    assert(catalogue.surcharge && catalogue.surcharge.frame == null && catalogue.surcharge.louver == null,
      'Configurator invented a Koverta colour surcharge');
    assert(JSON.stringify(catalogue.sideOpts.filter(item => item.id !== 'open').map(item => item.id)) === JSON.stringify([
      'kvdrevo','kvhlinik'
    ]), 'Current supported Koverta side-wall material set changed (WPC sa neponúka)');
    /* Kotvenie do betónu aj odkvap so zvodom sú súčasťou zostavy, takže sa
       ako voľba neponúkajú vôbec; izolácia strechy z ponuky doplnkov odišla
       spolu s nimi. Zostáva svetlo a elektrická prípojka. */
    assert(!catalogue.gutter && !catalogue.anchoring,
      'Odstránené voľby kotvenia a odkvapu sa vrátili do produktových dát');
    assert(Array.isArray(catalogue.extras) && catalogue.extras.length === 1,
      'Koverta sourced accessory group is missing');
    const accessoryItems = catalogue.extras[0].items || [];
    assert(JSON.stringify(accessoryItems.map(item => item.id)) === JSON.stringify(['kv-led', 'kv-elektro']),
      'Unsupported Koverta accessory was exposed or a sourced accessory is missing');
    assert(accessoryItems.every(item => item.price == null),
      'Koverta accessory received an invented numeric price');

    const allTemplateText = await page.locator('#SoltecPremium').textContent();
    assert(!allTemplateText.includes('celá paleta RAL v cene'),
      'Unsupported claim that the full RAL palette is included is still present');
    /* Neštandardný odtieň musí byť priznaný ako vec na nacenenie — to je
       podstata tejto kontroly a tá platí ďalej. Strážila sa však doslovným
       znením „Cenový dopad zvoleného odtieňa: na nacenenie“, ktoré majiteľ
       odmietol ako úradnícke. Nové znenie hovorí to isté ľudsky, tak sa
       kontroluje požiadavka, nie tá jedna veta. */
    assert(/na mieru/i.test(allTemplateText) && /pre cenu a termín/i.test(allTemplateText),
      'Unknown Koverta color is no longer disclosed as made to order with a price impact');

    const visibleText = await page.locator('#SoltecPremium').innerText();
    assert(allTemplateText.includes('Iný počet stĺpov je na individuálne nacenenie'),
      'Configurator still implies the 3D base post count is the only commercial variant');
    for (const forbidden of ['Táto dĺžka potrebuje', 'Profil obvodový', 'Najväčší rozmer', 'Svetlá výška']) {
      assert(!visibleText.includes(forbidden), 'Technical info block is still visible: ' + forbidden);
    }
    assert(visibleText.includes('s DPH, dopravou aj montážou'), 'Compact price note omits transport and installation');
    assert(allTemplateText.includes('vrátane DPH, dopravy aj montáže'), 'Summary price note omits transport and installation');

    const initialWidth = await page.locator('[data-sp-w-out]').textContent();
    const initialLength = await page.locator('[data-sp-l-out]').textContent();
    assert(/2\s*500/.test(initialWidth), 'Unexpected initial Koverta width: ' + initialWidth);
    assert(/5\s*200/.test(initialLength), 'Unexpected initial Koverta depth: ' + initialLength);
    /* Odkvap so zvodom je v cene, nie na nacenenie — základná zostava má
       teda celú cenu, nie cenu „od". */
    assert((await page.locator('[data-sp-total]').textContent()).trim().replace(/\s+/g, ' ') === '4 697 €',
      'Included drainage must leave the verified catalogue price closed, not a starting price');
    const initialSnapshot = await page.evaluate(() => window.SP_TEST.snapshot());
    assert(initialSnapshot.price.open === false && initialSnapshot.price.total === 4697,
      'Runtime and displayed price state disagree once drainage is included');
    const drainageRow = await page.locator('[data-sp-lines]').innerText();
    assert(/Odkvap a zvod[\s\S]*?v cene/.test(drainageRow), 'Included drainage is not shown as part of the price');

    // Exercise all 60 published catalogue points through the real controls.
    for (let li = 0; li < expectedLengths.length; li++) {
      for (let wi = 0; wi < expectedWidths.length; wi++) {
        const width = expectedWidths[wi];
        const length = expectedLengths[li];
        const price = expectedPrices[li][wi];
        await page.evaluate(({ width, length }) => {
          const w = document.querySelector('[data-sp-w]');
          const l = document.querySelector('[data-sp-l]');
          w.value = String(width);
          l.value = String(length);
          w.dispatchEvent(new Event('input', { bubbles: true }));
          l.dispatchEvent(new Event('input', { bubbles: true }));
          w.dispatchEvent(new Event('change', { bubbles: true }));
          l.dispatchEvent(new Event('change', { bubbles: true }));
        }, { width, length });
        await page.waitForFunction(({ width, length, price }) => {
          if (!window.SP_TEST || typeof window.SP_TEST.snapshot !== 'function') return false;
          const snap = window.SP_TEST.snapshot();
          const total = document.querySelector('#SoltecPremium [data-sp-total]');
          const totalText = total ? String(total.textContent || '').trim() : '';
          return snap.width === width
            && snap.length === length
            && snap.price.total === price
            && snap.price.open === false
            && !/^od\s/i.test(totalText)
            && totalText.replace(/[^0-9]/g, '') === String(price);
        }, { width, length, price }, { timeout: 4000 });
      }
    }

    // Verify the published 6200 -> 6600 price transition separately from the renderer's post-count default.
    await page.evaluate(() => {
      const w = document.querySelector('[data-sp-w]');
      const l = document.querySelector('[data-sp-l]');
      w.value = '6200';
      l.value = '6000';
      w.dispatchEvent(new Event('input', { bubbles: true }));
      l.dispatchEvent(new Event('input', { bubbles: true }));
      w.dispatchEvent(new Event('change', { bubbles: true }));
      l.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await waitRender(page);
    assert(/6\s*200/.test(await page.locator('[data-sp-w-out]').textContent()), '6200 mm width is not selectable');
    assert(/6\s*000/.test(await page.locator('[data-sp-l-out]').textContent()), '6000 mm depth is not selectable');
    assert((await page.locator('[data-sp-total]').textContent()).trim().replace(/\s+/g, ' ') === '8 897 €',
      '6200 × 6000 base price changed from the verified public catalogue');
    assert(/4\s+stĺpy/.test((await page.locator('[data-sp-dims]').textContent()).replace(/\s+/g, ' ')),
      'Current base renderer no longer uses the documented four-post visualization at 6200 mm');

    await page.evaluate(() => {
      const w = document.querySelector('[data-sp-w]');
      w.value = '6600';
      w.dispatchEvent(new Event('input', { bubbles: true }));
      w.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await waitRender(page);
    assert(/6\s*600/.test(await page.locator('[data-sp-w-out]').textContent()), '6600 mm width is not selectable');
    assert((await page.locator('[data-sp-total]').textContent()).trim().replace(/\s+/g, ' ') === '10 897 €',
      '6600 × 6000 base price changed from the verified public catalogue');
    assert(/6\s+stĺpov/.test((await page.locator('[data-sp-dims]').textContent()).replace(/\s+/g, ' ')),
      'Current base renderer no longer uses the documented six-post visualization at 6600 mm');

    // Return to the default catalogue point before testing independent options.
    await page.evaluate(() => {
      const w = document.querySelector('[data-sp-w]');
      const l = document.querySelector('[data-sp-l]');
      w.value = '2500';
      l.value = '5200';
      w.dispatchEvent(new Event('input', { bubbles: true }));
      l.dispatchEvent(new Event('input', { bubbles: true }));
      w.dispatchEvent(new Event('change', { bubbles: true }));
      l.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await waitRender(page);

    // Odvodnenie ostáva v zostave aj bez prepínača — a jeho voľby sa nesmú vrátiť.
    await revealControl(page, '[data-sp-addons]');
    assert(await page.locator('[data-sp-add-opt^="pick:"]').count() === 0,
      'Odstránené voľby kotvenia a odkvapu sa vrátili do ponuky');
    assert((await page.evaluate(() => window.SP_TEST.snapshot())).geometry.accessories.gutter,
      'Odvodnenie zmizlo z modelu spolu s odstráneným prepínačom');

    // Sourced Koverta accessories remain quote-only and must survive a compatible size change.
    /* Nový vzhľad (kv-ui.js) skupinu doplnkov Koverty otvorí sám a ukáže
       priamo počítadlá; starý prepínač sa klikne len tam, kde ešte je. */
    const accessoryToggle = page.locator('[data-sp-add-on="x-kv"]');
    if (!(await accessoryToggle.isChecked())) await accessoryToggle.locator('xpath=ancestor::label[1]').click();
    assert(await accessoryToggle.isChecked(), 'Accessory group did not open');
    assert(await page.locator('[data-sp-x="kv-izol"]').count() === 0,
      'Odstránená izolácia strechy sa vrátila medzi doplnky');
    const ledPlus = page.locator('[data-sp-x="kv-led"][data-sp-xd="1"]');
    await ledPlus.waitFor({ state: 'visible' });
    await ledPlus.click();
    await waitRender(page);
    let accessorySnapshot = await page.evaluate(() => window.SP_TEST.snapshot());
    assert(accessorySnapshot.extras['kv-led'] === 1, 'LED accessory did not enter runtime state');
    assert(accessorySnapshot.price.open === true, 'Unpriced LED accessory did not open the price');
    assert(accessorySnapshot.price.total === null && accessorySnapshot.price.catalogueSubtotal === 4697,
      'Open Koverta snapshot still presents the catalogue subtotal as a final numeric total');
    assert(accessorySnapshot.price.lines.some(line => line.v === null && /LED/.test(line.k)),
      'LED accessory is missing its quote-only price line');
    assert((await page.locator('[data-sp-total]').textContent()).trim().startsWith('od '),
      'Selected unpriced accessory still presents an exact final total');

    await page.evaluate(() => {
      const w = document.querySelector('[data-sp-w]');
      w.value = '2800';
      w.dispatchEvent(new Event('input', { bubbles: true }));
      w.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await waitRender(page);
    accessorySnapshot = await page.evaluate(() => window.SP_TEST.snapshot());
    assert(accessorySnapshot.width === 2800 && accessorySnapshot.extras['kv-led'] === 1,
      'Compatible accessory was lost after dimension change');

    await page.evaluate(() => {
      const w = document.querySelector('[data-sp-w]');
      w.value = '2500';
      w.dispatchEvent(new Event('input', { bubbles: true }));
      w.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await waitRender(page);

    // Back/next must remain reversible.
    const stepCap = page.locator('[data-sp-stepcap]');
    const stepBefore = (await stepCap.textContent()).trim();
    await page.locator('[data-sp-next]:visible').first().click();
    await page.waitForTimeout(80);
    const stepAfter = (await stepCap.textContent()).trim();
    assert(stepAfter !== stepBefore, 'Next did not advance the configurator');
    const visibleBack = page.locator('[data-sp-back]:visible').first();
    assert(!(await visibleBack.isDisabled()), 'Back stayed disabled after advancing');
    await visibleBack.click();
    await page.waitForTimeout(80);
    assert((await stepCap.textContent()).trim() === stepBefore, 'Back did not return to the previous step');

    // Ľavá stena má cenu z Expivi a s ňou ide 6-stĺpová konštrukcia (+600 €).
    await revealControl(page, '[data-sp-side="rear"]');
    await page.locator('[data-sp-side="rear"]').click();
    await page.locator('[data-sp-side-opt="kvdrevo"]').click();
    await waitRender(page);
    const wallSnap = await page.evaluate(() => window.SP_TEST.snapshot());
    const wallLine = wallSnap.price.lines.find(line => /Ľavá: Lamely, drevo/.test(line.k));
    assert(wallLine && wallLine.v === 1056,
      'Left wooden wall 2500 × 5200 does not carry the Expivi price 1 056 €: ' + JSON.stringify(wallLine));
    const constructionLine = wallSnap.price.lines.find(line => /Konštrukcia pre steny/.test(line.k));
    assert(constructionLine && constructionLine.v === 600,
      'Wall selection did not add the Expivi 6-post construction difference (600 €)');
    assert(wallSnap.geometry.wallMode === true && wallSnap.geometry.postCount === 6,
      'One side wall must stand on six posts, three on each side, as priced in Expivi');
    // Prednú stranu (vjazd) Koverta stenou uzavrieť neponúka.
    assert(await page.locator('[data-sp-side="left"]').isHidden(), 'Front (entrance) wall must not be offered');
    await page.locator('[data-sp-side="rear"]').click();

    // A dimension change keeps a compatible selected side and recomputes the base band.
    await page.evaluate(() => {
      const slider = document.querySelector('[data-sp-w]');
      slider.value = '6600';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await waitRender(page);
    const changedWidth = await page.locator('[data-sp-w-out]').textContent();
    assert(/6\s*600/.test(changedWidth), 'Width did not cross into the 6600 mm catalogue band after change: ' + changedWidth);
    await page.locator('[data-sp-side="rear"]').click();
    const woodPressed = await page.locator('[data-sp-side-opt="kvdrevo"]').getAttribute('aria-pressed');
    assert(woodPressed === 'true', 'Compatible side selection was lost after dimension change');

    // Deterministic payload must carry the selected placement, options and safe price wording.
    const payload = await page.evaluate(() => window.KVBuildKovertaQuote());
    assert(payload && payload.body, 'Koverta payload builder returned no payload');
    assert(payload.body.includes('Umiestnenie: Samostatne stojaci.'), 'Payload omits the actual default placement');
    assert(payload.body.includes('na nacenenie'), 'Payload omits quote-only state from selected unpriced configuration');
    assert(payload.body.includes('Lamely, drevo'), 'Payload omits selected side wall');
    assert(payload.body.includes('LED'), 'Payload omits selected sourced accessory');
    // 14 odtieňov RAL má Koverta bez príplatku (uvádza to aj web), v dopyte musí byť kód farby.
    assert(/Farba konštrukcie: .*RAL \d{4} \(v cene\)\./.test(payload.body),
      'Payload omits the RAL code or the included-in-price colour note');
    assert(payload.body.includes('vrátane DPH, dopravy aj montáže'), 'Payload omits verified VAT/transport/installation scope');
    assert(payload.body.includes('Položky označené „na nacenenie“ potvrdíme v ponuke.'),
      'Payload omits quote-only disclaimer');
    assert(!payload.body.includes('Dopravu a položky'), 'Payload still treats transport as unresolved');
    /* Kotvenie a odkvap sa už nevyberajú, ale odvodnenie je súčasťou zostavy
       a jeho cena sa potvrdzuje v ponuke — v dopyte teda musí ostať uvedené. */
    assert(!payload.body.includes('Kotvenie stĺpov:'), 'Payload still offers the removed anchoring choice');
    assert(payload.body.includes('Odkvap a zvod'), 'Payload omits mandatory drainage state');
    assert(!payload.body.includes('voda steká z hrany') && !payload.body.includes('kotvenie podľa podkladu'),
      'Payload leaks helper copy into selected-option values');
    assert((payload.body.match(/Umiestnenie:/g) || []).length === 1 && !payload.body.includes('Umiestnenie —'),
      'Payload duplicates placement in the summary lines');
    /* Doprava aj montáž sú v cene vždy — stránka to sľubuje na každej
       podstránke, takže to musí sedieť aj v dopyte z konfigurátora. */
    assert(payload.body.includes('Odkvap a zvod: v cene'), 'Payload prices the included drainage as an extra');

    // Reset is an explicit fresh Koverta route, so it cannot leave stale options behind.
    await revealControl(page, '[data-kv-reset]');
    const reset = page.locator('[data-kv-reset]');
    await reset.waitFor();
    const resetHref = await reset.getAttribute('href');
    assert(resetHref && resetHref.includes('?page=koverta'), 'Reset does not target a fresh Koverta route');
    await reset.click();
    await page.waitForLoadState('load');
    await page.locator('#SoltecPremium[data-sp-page="koverta"]').waitFor();
    await waitRender(page);
    assert(/2\s*500/.test(await page.locator('[data-sp-w-out]').textContent()), 'Reset did not restore initial width');
    assert(await page.locator('[data-sp-place]').count() === 0,
      'Single-model Koverta unexpectedly exposes a hidden placement control after reset');
    const resetPayload = await page.evaluate(() => window.KVBuildKovertaQuote());
    assert(resetPayload.body.includes('Umiestnenie: Samostatne stojaci.'),
      'Reset payload did not restore the implicit standalone placement');
    const resetSnapshot = await page.evaluate(() => window.SP_TEST.snapshot());
    assert(resetSnapshot.price.total === 4697 && resetSnapshot.price.open === false,
      'Reset lost the verified catalogue price or reopened it without a reason');
    assert(!Object.keys(resetSnapshot.picks).length,
      'Reset brought the removed anchoring/gutter choices back');
    assert(resetSnapshot.geometry.accessories.gutter && resetSnapshot.geometry.accessories.downpipe,
      'Reset lost the drainage that is part of the assembly');
    assert(Object.values(resetSnapshot.extras).every(value => !value),
      'Reset left a selected Koverta accessory in runtime state');

    /* Rozmer na mieru: napísaný rozmer mimo katalógu nesmie dostať
       katalógovú cenu, nesmie sám otvoriť poštu a do dopytu ide s príznakom. */
    const root = page.locator('#SoltecPremium');
    await revealControl(page, '[data-sp-w]');
    const bigW = page.locator('.kvx-big[name="kvx-w"]');
    await bigW.waitFor({ state: 'visible' });
    await bigW.fill('7800');
    await bigW.press('Enter');
    await waitRender(page);
    assert(await root.evaluate(el => el.hasAttribute('data-sp-na-mieru')), 'Typed out-of-catalogue width did not switch to custom size');
    assert(/Cena na vyžiadanie/.test(await page.locator('[data-sp-mini-total]').textContent()), 'Custom size still shows a catalogue price');
    assert(!/\d/.test(await page.locator('.kvx-odo').textContent()), 'Custom size price bar still shows a number');
    assert(!(await root.getAttribute('data-sp-quote-href')), 'Custom size prematurely generated a quote');
    const naMieruQuote = await page.evaluate(() => window.KVBuildKovertaQuote(null));
    assert(/na_mieru: true/.test(naMieruQuote.body) && /7\s?800 mm/.test(naMieruQuote.body.replace(/\u00a0/g, ' ')),
      'Custom size quote is missing the na_mieru flag or the typed width: ' + naMieruQuote.body.slice(0, 200));
    await page.locator('.kvx-mieru button, .kvx-mieru a').first().click().catch(() => {});
    await page.evaluate(() => { const w = document.querySelector('[data-sp-w]'); w.value = '2500'; w.dispatchEvent(new Event('input', { bubbles: true })); });
    await waitRender(page);
    assert(!(await root.evaluate(el => el.hasAttribute('data-sp-na-mieru'))), 'Moving the slider did not leave custom size');

    const customPayload = await page.evaluate(() => window.KVBuildKovertaQuote({
      w: 7800,
      l: 5700,
      h: 2500,
      note: 'QA atypický rozmer'
    }));
    assert(customPayload.body.includes('7\u00a0800 mm') || customPayload.body.includes('7 800 mm'),
      'Custom payload lost requested width');
    assert(customPayload.body.includes('5\u00a0700 mm') || customPayload.body.includes('5 700 mm'),
      'Custom payload lost requested depth');
    assert(customPayload.body.includes('QA atypický rozmer'), 'Custom payload lost note');
    assert(customPayload.body.includes('Najbližšia katalógová zostava použitá iba ako cenová referencia'),
      'Custom payload does not distinguish requested and catalogue dimensions');
    assert(customPayload.body.includes('Konfigurátor nepotvrdzuje jeho realizovateľnosť ani cenu'),
      'Outside-catalogue request incorrectly implies technical feasibility or a valid catalogue price');

    assert(errors.length === 0, 'Browser errors: ' + errors.join(' | '));
    console.log('PRICING_LOGIC_PASS all 60 catalogue points, 6200/6600 transition, RAL disclosure, side options, gutter/anchoring state, sourced accessories, no hidden placement variants, unknown-price handling, back/next, dimension persistence, reset, payload, custom validation');
    await context.close();
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exit(1);
});
