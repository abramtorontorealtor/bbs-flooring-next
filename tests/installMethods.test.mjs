// lib/installMethods.js: herringbone install methods belong to herringbone floors only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPatternFloor, hardwoodMethodsFor, hardwoodMethodFor, installMethodLabel } from '../lib/installMethods.js';

const plank = { name: 'Landmark - Falcon Flooring 6 1/2" Red Oak Engineered Hardwood Flooring', subcategory: null };
const herringbone = { name: 'Milan Herringbone - Woden Monte Rosa American Oak Engineered Hardwood Flooring', subcategory: 'herringbone' };
const bySubcategory = { name: 'Milan - Woden Monte Rosa', subcategory: 'Herringbone' };
const chevron = { name: 'Clear - 5" Chevron Select & Better (AB)' };

test('pattern floors are told by name or subcategory', () => {
  assert.equal(isPatternFloor(plank), false);
  assert.equal(isPatternFloor(herringbone), true);
  assert.equal(isPatternFloor(bySubcategory), true);
  assert.equal(isPatternFloor(chevron), true);
  assert.equal(isPatternFloor(null), false);
  assert.equal(isPatternFloor({}), false);
});

test('a plank floor is never offered or priced as herringbone', () => {
  assert.deepEqual(hardwoodMethodsFor(plank), ['naildown', 'glue_nail']);
  assert.equal(hardwoodMethodFor(plank, 'naildown_herringbone'), 'naildown');
  assert.equal(hardwoodMethodFor(plank, 'glue_nail_herringbone'), 'glue_nail');
  assert.equal(hardwoodMethodFor(plank, 'glue_nail'), 'glue_nail');
  assert.equal(hardwoodMethodFor(plank, undefined), 'naildown');
});

test('a herringbone floor is never offered or priced as plain plank', () => {
  assert.deepEqual(hardwoodMethodsFor(herringbone), ['naildown_herringbone', 'glue_nail_herringbone']);
  assert.equal(hardwoodMethodFor(herringbone, 'naildown'), 'naildown_herringbone');
  assert.equal(hardwoodMethodFor(herringbone, 'glue_nail'), 'glue_nail_herringbone');
  assert.equal(hardwoodMethodFor(herringbone, 'glue_nail_herringbone'), 'glue_nail_herringbone');
  assert.equal(hardwoodMethodFor(chevron, 'floating_house'), 'naildown_herringbone');
});

test('every method the calculator can send has a staff label', () => {
  for (const p of [plank, herringbone]) for (const m of hardwoodMethodsFor(p)) assert.ok(installMethodLabel(m), m);
});
