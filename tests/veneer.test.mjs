// Veneer rule (lib/veneer.js). Abram Dec 22 2026: every current and future 3mm+ veneer
// engineered hardwood carries the 3mm+ tag on its swatch. swatchVeneer() is the one test
// every swatch surface calls, so a new product is tagged from its data alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  is3mmPlus, swatchVeneer, withOptionVeneer, groupVeneer, veneerMix, VENEER_CHIP, VENEER_CHIP_OPTION,
} from '../lib/veneer.js';

const eng = (wear_layer, extra = {}) => ({ category: 'engineered_hardwood', wear_layer, ...extra });

test('is3mmPlus reads the first number; blank is under 3mm', () => {
  for (const v of ['3mm', '3mm Top Layer', '4mm', '3.0 mm', '6mm']) assert.equal(is3mmPlus(v), true, v);
  for (const v of ['2mm', '2mm Top Layer', '1.5mm', '1.2mm', '', null, undefined, 'n/a']) assert.equal(is3mmPlus(v), false, String(v));
});

test('swatchVeneer tags every 3mm+ engineered colour and nothing else', () => {
  assert.equal(swatchVeneer(eng('3mm')), 'all');
  assert.equal(swatchVeneer(eng('4mm')), 'all');
  assert.equal(swatchVeneer(eng('2mm')), null);
  assert.equal(swatchVeneer(eng('')), null);
  // not veneer: solid hardwood, vinyl, laminate never carry the tag
  assert.equal(swatchVeneer({ category: 'solid_hardwood', wear_layer: '4mm' }), null);
  assert.equal(swatchVeneer({ category: 'vinyl', wear_layer: '20mil' }), null);
});

test('withOptionVeneer reads the options and drops variants_json', () => {
  // Impressive Contempa: own 2mm, options 2mm + 4mm = a 3mm+ option exists
  const contempa = withOptionVeneer(eng('2mm', { variants_json: [{ wear_layer: '2mm' }, { wear_layer: '4mm' }] }));
  assert.equal('variants_json' in contempa, false);
  assert.equal(contempa.veneer_mix, 'some');
  assert.equal(swatchVeneer(contempa), 'some');
  // every option 3mm+
  assert.equal(swatchVeneer(withOptionVeneer(eng('2mm', { variants_json: '[{"wear_layer":"4mm"},{"wear_layer":"3mm"}]' }))), 'all');
  // every option under 3mm beats an own value that says 3mm
  assert.equal(swatchVeneer(withOptionVeneer(eng('3mm', { variants_json: [{ wear_layer: '2mm' }] }))), null);
  // Vidar: options carry no wear_layer, so the colour's own value decides
  const vidar = withOptionVeneer(eng('3mm', { variants_json: [{ sku: 'A', width: '7 1/2"' }] }));
  assert.equal(vidar.veneer_mix, undefined);
  assert.equal(swatchVeneer(vidar), 'all');
  assert.equal(swatchVeneer(withOptionVeneer(eng('2mm', { variants_json: [{ sku: 'A' }] }))), null);
  // flat rows and rows without the column are untouched
  const flat = eng('3mm');
  assert.equal(withOptionVeneer(flat), flat);
  assert.equal(swatchVeneer(withOptionVeneer(eng('3mm', { variants_json: null }))), 'all');
  assert.equal(swatchVeneer(withOptionVeneer(eng('3mm', { variants_json: 'not json' }))), 'all');
  // other categories never get a veneer_mix
  assert.equal(withOptionVeneer({ category: 'vinyl', variants_json: [{ wear_layer: '4mm' }] }).veneer_mix, undefined);
});

test('a collection where every colour is 3mm+ tags every swatch (was untagged before Dec 22 2026)', () => {
  const all = [eng('3mm'), eng('4mm'), eng('3mm Top Layer')];
  assert.equal(groupVeneer(all).veneerChip, VENEER_CHIP);
  assert.equal(groupVeneer(all).veneerNote, null);
  assert.deepEqual(all.map(swatchVeneer), ['all', 'all', 'all']);
  const mixed = [eng('3mm'), eng('2mm'), eng('')];
  assert.equal(groupVeneer(mixed).veneerNote, '3mm+ veneer on 1 of 3 colours');
  assert.deepEqual(mixed.map(swatchVeneer), ['all', null, null]);
  const option = [eng('2mm', { veneer_mix: 'some' }), eng('4mm', { veneer_mix: 'some' })];
  assert.equal(groupVeneer(option).veneerChip, VENEER_CHIP_OPTION);
  assert.equal(veneerMix(option[0]), 'some');
});
