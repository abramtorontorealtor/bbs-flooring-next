// The outer wrapper of a stored article comes off before the page is cut into pieces (lib/article-html.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { unwrapOuterDiv } from '../lib/article-html.js';

test('one outer wrapper comes off, inner blocks and anything after it stay', () => {
  assert.equal(unwrapOuterDiv('<div><p>a</p><div class="x">b</div><h2>c</h2></div>'), '<p>a</p><div class="x">b</div><h2>c</h2>');
  assert.equal(unwrapOuterDiv(' <div style="x">a</div>\n<script>1</script>'), 'a\n<script>1</script>');
});

test('no wrapper, or one that never closes: unchanged', () => {
  for (const h of ['<p>a</p><div>b</div>', '<div><p>a</p>', '']) assert.equal(unwrapOuterDiv(h), h);
  assert.equal(unwrapOuterDiv(null), '');
});
