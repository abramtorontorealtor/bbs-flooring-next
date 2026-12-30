// The two files AI assistants read say the same return terms as /return-policy (Dec 30 2026).
// Both promised 30-day returns and no fee while the page, the FAQ and the cart said 14 days with a
// 25% restocking fee. The files are typed by hand, so this holds them to the page and the FAQ.
// Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const FILES = ['public/llms.txt', 'public/llms-full.txt'];
const POLICY_URL = 'https://bbsflooring.ca/return-policy';

// Lines that put a 30-day window next to a return, refund or exchange. The line above counts too:
// in the FAQ parts the question ("What is the return policy?") sits on its own line.
const thirtyDayReturns = (text) => {
  const lines = text.split('\n');
  return lines.filter((line, i) => /\b(30|thirty)[\s\-‐-—]*days?\b/i.test(line)
    && /return|refund|exchange/i.test(`${lines[i - 1] || ''} ${line}`));
};

test('the check itself catches the old wording and leaves other 30-day lines alone', () => {
  assert.equal(thirtyDayReturns('- [Return Policy](x) — 30-day return policy, in-store returns').length, 1);
  assert.equal(thirtyDayReturns('**What is the return policy?**\n30 days, unopened boxes.').length, 1);
  assert.equal(thirtyDayReturns('Returns are accepted within 30 days of purchase.').length, 1);
  assert.equal(thirtyDayReturns('Quotes are held for 30 days.').length, 0);
  assert.equal(thirtyDayReturns('Returns are accepted within 14 days of purchase.').length, 0);
});

for (const file of FILES) {
  test(`${file}: no 30-day return, and the 14 days and the 25% restocking fee are stated`, () => {
    const text = read(file);
    assert.deepEqual(thirtyDayReturns(text), []);
    const policy = text.split('\n').filter((line) => line.includes(POLICY_URL) && /\breturns?\b.*\b14\b/i.test(line));
    assert.equal(policy.length, 1, 'one line states the return terms and links the policy');
    assert.match(policy[0], /\b14[ -]days?\b/);
    assert.match(policy[0], /25% restocking fee/);
  });
}

test('llms.txt uses the return page sentence, word for word', () => {
  const sentence = 'Returns are accepted within 14 days of purchase and are subject to a 25% restocking fee';
  assert.ok(read('app/return-policy/page.jsx').includes(sentence), 'the return page changed: update both llms files');
  assert.ok(read('public/llms.txt').includes(`- [Return Policy](${POLICY_URL}) — ${sentence}\n`));
});

test('llms-full.txt gives the FAQ answer, word for word, with the full link', () => {
  const faq = read('data/general-faqs.js').match(/question: 'What is your return policy\?',\s*answer: '([^']+)'/);
  assert.ok(faq, 'the return answer is in data/general-faqs.js');
  const terms = faq[1].replace(/ Full details at bbsflooring\.ca\/return-policy\.$/, '');
  assert.ok(read('public/llms-full.txt').includes(`**What is the return policy?**\n${terms} Full policy: ${POLICY_URL}\n`));
});
