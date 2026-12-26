// When a wide table says "Swipe for more" (lib/table-swipe.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { swipeState } from '../lib/table-swipe.js';

test('fits: nothing; hidden columns: more; last column reached: end', () => {
  assert.equal(swipeState({ scrollLeft: 0, scrollWidth: 356, clientWidth: 356 }), null);
  assert.equal(swipeState({ scrollLeft: 0, scrollWidth: 357, clientWidth: 356 }), null);
  assert.equal(swipeState({ scrollLeft: 0, scrollWidth: 533, clientWidth: 356 }), 'more');
  assert.equal(swipeState({ scrollLeft: 100, scrollWidth: 533, clientWidth: 356 }), 'more');
  assert.equal(swipeState({ scrollLeft: 176.4, scrollWidth: 533, clientWidth: 356 }), 'end');
});
