# HAND-BACK: the two AI-facing files say the return page's terms (Dec 30 2026)

Branch `llms-returns`, worktree `/home/ubuntu/bbs-llms-returns`, cut from `main` e69444b. Not pushed, merged, built or deployed.
Changed: one line in each public file, plus a new test `tests/llms-returns.test.mjs`.

## Before / after (`git diff main -U0 -- public`)
The old text is quoted in full as the brief asks, so the two words still being decided appear in this report (that quote and the search commands), and nowhere in the site files or the test I changed.

**`public/llms.txt` line 220**
- Before: `- [Return Policy](https://bbsflooring.ca/return-policy) — 30-day return policy, in-store returns`
- After: `- [Return Policy](https://bbsflooring.ca/return-policy) — Returns are accepted within 14 days of purchase and are subject to a 25% restocking fee`
- Source: `app/return-policy/page.jsx` line 21, word for word (last full stop left off, like the other lines in that list).

**`public/llms-full.txt` line 378** (answer to "What is the return policy?")
- Before: `30-day returns on unopened products in original packaging. In-store returns only. Custom orders and clearance items are final sale. Full policy: https://bbsflooring.ca/return-policy`
- After: `Returns are accepted within 14 days of purchase and are subject to a 25% restocking fee. Items must be unused, in their original packaging and in original condition; material that has been installed or cut cannot be returned. The customer is responsible for return transport costs. The restocking fee may be waived for a documented manufacturer defect or shipping damage, and custom colour or custom gloss products may not be eligible for return. Full policy: https://bbsflooring.ca/return-policy`
- Source: `data/general-faqs.js` line 116, word for word. Only its last sentence ("Full details at bbsflooring.ca/return-policy.") is swapped for the file's own "Full policy:" link, so the link is not given twice.

## Where the files come from: static, typed by hand
- The brief's `grep -rn -i "llms"` in the site repo finds only links to the files (`app/api/md`, `app/robots.js`, `app/sitemap.js`). No route, no rewrite, and `grep -rn writeFile` finds no script that writes files.
- `git log -- public/llms.txt public/llms-full.txt`: every change is a hand commit.
- Same grep in the workspace `scripts/`: only `scripts/archive/prerender-proxy-worker.js`, an old archived Worker with its own copy of llms.txt. A grep for a return policy in it finds nothing. Not touched.
- The live files matched `main` byte for byte before this change (`curl` of both, `cmp` against `git show main:...`), so this repo is what the site serves.

## Sweep for other return, refund or exchange lines
`grep -n -i -E "return|refund|exchange|restock|final sale|clearance|[0-9]+[- ]days?|cancel" public/llms.txt public/llms-full.txt`
- The two lines above: fixed.
- `public/llms-full.txt` line 16, sample board "$20 deposit per board, refunded when you bring it back": left. It is a board deposit, not a floor return.
- No other line states a return, refund or exchange window.

## Proof
- Suite (`npm test`, `node_modules` linked, link removed after): before 703 tests, 703 pass; after 708 tests, 708 pass, 0 fail.
- New test, 5 checks: on the OLD files 4 fail and 1 passes (the one that tests the check itself); on the new files 5 pass. It also ties each line to the return page and the FAQ, so changing either wording fails the test until these files follow.
- `grep -n -i -E "30[- ]day|final sale" public/llms.txt public/llms-full.txt`: no output (exit 1).

## For the boss to know
1. **Clearance:** the new answer no longer mentions clearance, so an AI will apply the 14 days / 25% to clearance floors too. That is what the page and FAQ say today; it changes only if the open decision does.
2. **Custom colour / gloss:** the FAQ says these "may not be eligible for return". The return page's deposit section is stricter: "not refundable once the order is placed". I used the FAQ as briefed. The page's own code comment says cancel terms stay on that page only.
3. **"In-store returns" is gone** from both files: neither the return page nor the FAQ says it. The FAQ line that the customer pays return transport is in instead (it is in the FAQ, not on the return page).

## Seen, not touched
- `components/RequestQuoteBox.jsx` lines 65 and 164 use the undecided two-word wording for made-to-order widths.
- Product counts in the files disagree with each other: vinyl 188 vs 233 (`llms.txt` 41, 235); laminate 99 vs 145 (45, 145); solid 75 vs 81 (37, 144); engineered 258 vs "447+" (32, 138); Vidar 192 vs 180 (32, 229).
- Clearance "from $1.99" (`llms.txt` 49; `llms-full.txt` 60, 156, 324). A comment in `tests/clearance-meta.test.mjs` says the cheapest floor was 1.49 on Dec 28. Not checked against the database.

## NOT checked
- Nothing seen on a preview or the live site after the change (none built).
- What AI assistants say now: they keep old copies until they read the files again.
- Blog posts and other text in the database, for 30-day wording. In the repo's code and text files, the only 30-day return lines were these two.
