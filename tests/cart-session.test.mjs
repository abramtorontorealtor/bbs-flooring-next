// The cart header: every browser call on cart_items names its cart (lib/cart-session.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cartSessionFor, withCartSession, CART_SESSION_HEADER } from '../lib/cart-session.js';

function fakeQuery() {
  return { headers: {}, setHeader(name, value) { this.headers[name] = value; return this; } };
}
function withStoredSession(value, fn) {
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const before = globalThis.window;
  globalThis.window = { localStorage: { getItem: (k) => (k === 'bbs_session_id' ? value : null) } };
  try { return fn(); } finally { if (had) globalThis.window = before; else delete globalThis.window; }
}

test('a call that names its cart sends that cart, not the stored one', () => {
  withStoredSession('session_1_stored', () => {
    const q = withCartSession(fakeQuery(), 'cart_items', 'session_2_explicit');
    assert.equal(q.headers[CART_SESSION_HEADER], 'session_2_explicit');
  });
});

test('update / delete by row id fall back to the cart this browser stores', () => {
  withStoredSession('session_1766600000000_ab12cd34e', () => {
    const q = withCartSession(fakeQuery(), 'cart_items');
    assert.equal(q.headers[CART_SESSION_HEADER], 'session_1766600000000_ab12cd34e');
  });
});

test('no stored cart and none named: no header, the query still runs', () => {
  withStoredSession(null, () => {
    const q = withCartSession(fakeQuery(), 'cart_items');
    assert.deepEqual(q.headers, {});
  });
  assert.equal(cartSessionFor(undefined), null); // no window at all (server render)
});

test('other tables never get the header', () => {
  withStoredSession('session_1_stored', () => {
    for (const t of ['products', 'saved_quotes', 'users', 'orders']) {
      assert.deepEqual(withCartSession(fakeQuery(), t, 'session_9').headers, {});
    }
  });
});

test('a value that could not be a header is dropped, not sent', () => {
  for (const bad of ['', 'a b', 'sess\nion', 'é', 'x'.repeat(129), 42, {}, null]) {
    assert.equal(cartSessionFor(bad), null, JSON.stringify(bad));
  }
  withStoredSession('bad value\r\nx: y', () => assert.equal(cartSessionFor(), null));
});

test('a builder without setHeader passes through untouched', () => {
  const q = { marker: 1 };
  assert.equal(withCartSession(q, 'cart_items', 'session_1'), q);
});
