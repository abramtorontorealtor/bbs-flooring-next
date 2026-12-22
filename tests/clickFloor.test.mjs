// Click floor rule (lib/clickFloor.js). Abram Dec 22 2026: a click tag on click engineered,
// and underpad as an easy add-on for click engineered and laminate. One test drives both.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clickMix, clickChip, isClickEngineered, optionIsClick, groupClick, withOptionClick,
  floatsOnUnderpad, cartNameIsClickEngineered, CLICK_CHIP, CLICK_CHIP_OPTION,
} from '../lib/clickFloor.js';
import { buildInstallKit, underpadMode } from '../lib/installKit.js';

const eng = (name, extra = {}) => ({ category: 'engineered_hardwood', name, ...extra });

const CLICK_NAMES = [
  'Autumn - NAF 5-inch White Oak Click Engineered Hardwood Flooring',
  'Cove - NAF Designer Collection 7½" White Oak Click Engineered Hardwood',
  'Damask - 1/2 Oak (Click System) - Northernest Engineered Hardwood Flooring',
  'Storm Grey - Tosca Magic Collection 5" Click Engineered Hardwood Flooring',
];

test('the four live click engineered name shapes are click floors', () => {
  for (const n of CLICK_NAMES) {
    assert.equal(clickMix(eng(n)), 'all', n);
    assert.equal(clickChip(eng(n)), CLICK_CHIP, n);
    assert.equal(cartNameIsClickEngineered(n), true, n);
  }
});

test('collection, dimensions or an Installation: Click spec line also count', () => {
  assert.equal(isClickEngineered(eng('Golden', { collection: 'Oak Click System' })), true);
  assert.equal(isClickEngineered(eng('Storm Grey', { dimensions: '1/2" x 5" x 4\' Click' })), true);
  assert.equal(isClickEngineered(eng('Cove', { specifications: 'Finish: Matte | Installation: Click (floating)' })), true);
});

test('no click word = no tag; description text and thickness are never read', () => {
  assert.equal(clickChip(eng('Simba Ash Brown - Birch 1/2" Engineered Hardwood', { thickness: '1/2"' })), null);
  assert.equal(clickChip(eng('Whiskey - Zinbahr 7.5" Oak', { specifications: 'Profile: Tongue & groove | Installation: Nail down' })), null);
  assert.equal(clickChip(eng('Provence - Vidar Black Walnut', { product_description: 'nail-down or glue-down, never click-lock', product_details: 'wider click floors in our lineup' })), null);
  assert.equal(clickChip(eng('Clickety Oak')), null);
});

test('the tag is engineered only', () => {
  assert.equal(clickChip({ category: 'laminate', name: '12mm Waterproof Laminate Click' }), null);
  assert.equal(clickChip({ category: 'vinyl', name: 'SPC Click Vinyl' }), null);
  assert.equal(cartNameIsClickEngineered('Falcon 12mm Waterproof Laminate Click'), false);
});

test('a click OPTION makes the colour "option", read from variants_json', () => {
  const vidar = eng('Macaroon - Vidar White Oak Engineered Hardwood', {
    variants_json: [
      { label: '7 1/2" Select', pattern: 'Plank' },
      { label: 'Click System — Character (ABCD)', pattern: 'Click System' },
    ],
  });
  assert.equal(optionIsClick(vidar.variants_json[1]), true);
  assert.equal(optionIsClick(vidar.variants_json[0]), false);
  assert.equal(clickChip(vidar), null, 'not read until the options are');
  const read = withOptionClick(vidar);
  assert.equal(read.click_mix, 'some');
  assert.ok(Array.isArray(read.variants_json), 'variants_json is kept');
  assert.equal(clickChip(read), CLICK_CHIP_OPTION);
  assert.equal(isClickEngineered(read), false, 'the colour itself is not a click floor');
});

test('collection card: chip only when every colour is click, a note when part is', () => {
  assert.equal(groupClick(CLICK_NAMES.map((n) => eng(n))).clickChip, CLICK_CHIP);
  const mixed = groupClick([eng(CLICK_NAMES[1]), eng('Teak - NAF Designer Collection'), eng('Onyx - NAF Designer Collection')]);
  assert.equal(mixed.clickChip, null);
  assert.equal(mixed.clickNote, `${CLICK_CHIP} on 1 of 3 colours`);
  assert.deepEqual(groupClick([eng('Whiskey')]), { clickChip: null, clickNote: null, clickCount: 0 });
});

test('underpad: laminate and click engineered float on it, nothing else', () => {
  assert.equal(floatsOnUnderpad({ category: 'laminate', name: 'Any laminate' }), true);
  assert.equal(floatsOnUnderpad(eng(CLICK_NAMES[0])), true);
  assert.equal(floatsOnUnderpad(eng('Whiskey - Zinbahr 7.5" Oak')), false);
  assert.equal(floatsOnUnderpad({ category: 'solid_hardwood', name: 'Red Oak Click' }), false);
});

test('install kit: click engineered leads with underpad and drops the glue; nail / glue engineered is unchanged', () => {
  const click = buildInstallKit(eng(CLICK_NAMES[3])).lines.map((l) => l.key);
  assert.equal(click[0], 'underpad_3_black');
  assert.ok(!click.includes('prosol_eco983'), 'no glue-down adhesive on a click floor');
  assert.ok(click.includes('shoe_d02'));
  const tg = buildInstallKit(eng('Whiskey - Zinbahr 7.5" Oak')).lines.map((l) => l.key);
  assert.ok(!tg.includes('underpad_3_black'));
  assert.ok(tg.includes('prosol_eco983'));
});

test('accessories box: underpad is recommended on click engineered, hidden on nail / glue engineered', () => {
  assert.equal(underpadMode(eng(CLICK_NAMES[0])), 'recommend');
  assert.equal(underpadMode(eng('Whiskey - Zinbahr 7.5" Oak')), 'hidden');
  assert.equal(underpadMode({ category: 'solid_hardwood', name: 'Red Oak Click' }), 'hidden');
  // a click OPTION (Vidar White Oak) does not make the colour a floating floor
  assert.equal(underpadMode({ ...eng('Coffee - Vidar White Oak Engineered Hardwood'), click_mix: 'some' }), 'hidden');
});

test('cart: a Vidar Click System option row is a click floor once its variant_label is read', () => {
  assert.equal(cartNameIsClickEngineered('coffee - vidar white oak engineered hardwood'), false);
  assert.equal(cartNameIsClickEngineered('coffee - vidar white oak engineered hardwood Click System — Character (ABCD)'), true);
  assert.equal(cartNameIsClickEngineered('coffee - vidar white oak engineered hardwood Standard · 5" · Character (ABCD)'), false);
});
