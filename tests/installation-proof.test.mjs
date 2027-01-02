// What a phone shows first on /installation and on the home page (Jan 2 2027). On /installation the 'FREE in-home
// measurement' tile pushed 'Book Free Measurement' under the bottom bar: the button says it. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./fixtures/jsx-hooks.mjs', import.meta.url);
const { mount } = await import('./fixtures/drive-form.mjs');
const { default: InstallationClient } = await import('@/components/InstallationClient');
const { default: Showroom } = await import('@/components/home/Showroom');

test('/installation: two price tiles, no FREE tile; the button and the four badges keep their words', () => {
  const hero = mount(InstallationClient).find((p) => p.pricingPills);
  assert.deepEqual(hero.pricingPills, [
    { value: '$2.00', label: 'vinyl/laminate per sqft' },
    { value: '$2.25', label: 'hardwood per sqft' },
  ]);
  assert.deepEqual(hero.primaryCTA, { text: 'Book Free Measurement', route: 'FreeMeasurement' });
  assert.deepEqual(hero.badges, ['⭐ 4.8/5 on Google', '🛡️ WSIB Insured', '📏 Free In-Home Measurement', '🏗️ 12+ Years Experience']);
});

test('home page: the crew sentence shows at every width', () => {
  const line = mount(Showroom).find((p) => p.children === 'Installed by our own crew across the GTA.');
  assert.ok(!line.className.split(' ').some((c) => /(^|:)hidden$/.test(c)), line.className);
});
