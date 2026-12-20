import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zdrojNavstevy, popisZdroja } from '../api/dopyt.js';

test('zdroj návštevy: kategória, kampaň, vstup; zlé ID kliknutia sa zahodí', () => {
  const z = zdrojNavstevy({ zdroj: 'Google Ads', kampan: 'pmax', vstup: '/collections/pristresky-pre-auta', cas: '2026-12-20T09:00:00Z', klik: 'gclid:Abc-1_2.3' });
  assert.deepEqual(z, { zdrojDopytu: 'Google Ads', kampan: 'pmax', vstupnaStranka: '/collections/pristresky-pre-auta', prichodNaWeb: '2026-12-20T09:00:00Z', idKliku: 'gclid:Abc-1_2.3' });
  assert.equal(zdrojNavstevy({ zdroj: 'x', klik: 'gclid:<script>' }).idKliku, undefined);
  assert.deepEqual(zdrojNavstevy(null), {});
  assert.deepEqual(zdrojNavstevy('text'), {});
});

test('popis zdroja v e-maile je escapovaný', () => {
  assert.equal(popisZdroja({ zdrojDopytu: 'Google Ads', kampan: '<b>', vstupnaStranka: '/' }), 'Google Ads · kampaň &lt;b&gt; · vstup /');
  assert.equal(popisZdroja({}), '');
});
