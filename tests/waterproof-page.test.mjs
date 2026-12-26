// /waterproof-flooring: which floors the page shows. The rows the grid sends carry no
// description and no tags, so the rule may only read the tick, the name and the category.
import test from 'node:test';
import assert from 'node:assert/strict';
import { waterproofFlooringData, isWaterproofProduct } from '../data/landingPages.js';

const rule = waterproofFlooringData.productFilter;

test('a laminate ticked Waterproof shows, whatever its name says', () => {
  assert.equal(rule({ name: 'TF 6601 — Alpine', category: 'laminate', is_waterproof: true }), true);
});

test('every vinyl floor shows, ticked or not', () => {
  assert.equal(rule({ name: 'Simba Galaxy 6.5mm Vinyl Flooring', category: 'vinyl', is_waterproof: false }), true);
});

test('a floor named waterproof or SPC shows without the tick', () => {
  assert.equal(rule({ name: 'GC1060 - Golden Choice - 12mm Waterproof Laminate', category: 'laminate', is_waterproof: false }), true);
  assert.equal(rule({ name: 'TF SPC 501 — Coffee Date', category: 'laminate' }), true);
});

test('hardwood and plain laminate stay off the page', () => {
  assert.equal(rule({ name: 'Natural White Oak', category: 'engineered_hardwood', is_waterproof: false }), false);
  assert.equal(rule({ name: 'AC4 Laminate Oak', category: 'laminate', is_waterproof: null }), false);
  assert.equal(rule({ name: 'Red Oak Select', category: 'solid_hardwood' }), false);
});

test('words in a description do not decide it (the grid never sends one)', () => {
  assert.equal(rule({ name: 'Maple Natural', category: 'solid_hardwood', product_description: '100% waterproof SPC', tags: 'waterproof' }), false);
});

test('an empty row is not a waterproof floor', () => {
  assert.equal(isWaterproofProduct(null), false);
  assert.equal(isWaterproofProduct({}), false);
});
