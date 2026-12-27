/**
 * Floor Finder ranking (app/api/floor-finder). Pure, no database: the route hands in every floor
 * the site sells and the five answers, this picks up to 6. Dec 27 2026.
 *
 * Why it was rewritten: the route asked for `sort_score` ASCENDING, limit 50, so it chose from the
 * 50 worst-ranked matches (higher is better everywhere else), two colours of one collection was
 * normal, and when nothing matched it dropped the price and waterproof answers without a word.
 *
 * Rules:
 *  1. Only floors that are in stock, priced and pictured are ever recommended.
 *  2. Room, budget and 'waterproof' answers FILTER. The rest move the order.
 *  3. The shop's own ranking (sort_score_all: the quiz mixes categories) is the base of every score.
 *  4. One colour per brand + collection (lib/collection-groups.js, the grids' own grouping).
 *  5. Fewer than MIN_MATCHES floors fit every answer: one answer is relaxed and the result SAYS which.
 *
 * Every point below comes from a column on the product. A blank column earns nothing.
 */
import { groupByCollection, shownPrice } from './collection-groups.js';
import { plankWidth } from './planner-picker.js';
import { veneerMm } from './veneer.js';

export const MAX_RESULTS = 6;
export const MIN_MATCHES = 3; // the page promises 3
const MAX_PER_BRAND = 2;

export const FINDER_CATEGORIES = ['engineered_hardwood', 'solid_hardwood', 'vinyl', 'laminate'];
// Floors whose only picture is the 'image coming soon' card (Dec 19 2026: 57 were served as 'Best Match').
export const PLACEHOLDER_IMAGE = 'bbs-image-coming-soon-placeholder';

// Which floors suit the room, best first (points). A category that is not listed is never shown for it.
const ROOMS = {
  living_room: { categories: { engineered_hardwood: 12, vinyl: 9, solid_hardwood: 9, laminate: 6 } },
  bedroom: { categories: { solid_hardwood: 12, engineered_hardwood: 11, laminate: 7, vinyl: 4 } },
  kitchen: { categories: { vinyl: 12, laminate: 9 }, waterproof: true },
  bathroom: { categories: { vinyl: 12 }, waterproof: true },
  basement: { categories: { vinyl: 12, laminate: 10 }, waterproof: true },
  commercial: { categories: { vinyl: 12, laminate: 10 } },
};

// The buttons say '$1 – $3', '$3 – $5', '$5+': the price on the card is inside the range that was tapped.
const BUDGETS = {
  budget: { max: 3 },
  mid: { min: 3, max: 5 },
  premium: { min: 5 },
};

// ── Colour ──────────────────────────────────────────────────────────────────
// Whole words in the colour's own name. Species words (oak, maple) say nothing about the shade.
const TONE_WORDS = {
  modern_light: 'light lite white whitewashed blonde blond natural nature ivory cream creamy creamwood beige pearl oyster linen canvas sand sandy beach beachy shell snow snowhaze snowfall snowdrift alabaster vanilla birch coconut oatlight bone dune arctic ice icey frosty frosted milk cashmere silk silkstone lace macaron wheat wheatfield prairie nude cloud cloudbeam mist misty nordic champagne bare biscuit cornsilk ecru coastal',
  classic_warm: 'warm honey golden gold amber walnut chestnut cherry teak gunstock autumn butterscotch butter toffee cognac copper cinnamon whiskey whisky saddle toasty nutmeg praline pecan hazelnut russet sienna acorn harvest barley cedar latte cappuccino macchiato tiramisu caraway saffron terra',
  dark_rich: 'dark deep espresso charcoal ebony black chocolate mocha java coffee cocoa cacao brown brownstone mahogany raven ravenwood onyx graphite carbon slate sable shadow smoky midnight night volcano cinder',
};
const WORD_SETS = Object.fromEntries(Object.entries(TONE_WORDS).map(([k, v]) => [k, new Set(v.split(' '))]));

// The maker's or our own description, first lines only: '... is a soft light grey', 'a deep, dark tone'.
// Used when the colour's name says nothing ('Pigeon', 'Lyon', '6661-10').
const SHADE = '(light|pale|blonde?|creamy|whitewashed|warm|golden|honey|amber|dark|deep|espresso|charcoal|chocolate|ebony)';
const THING = '(oak|tones?|browns?|grey|gray|beige|shades?|colou?r|look|hickory|maple|walnut|tan|wood|hues?|white|taupe)';
const DESCRIBED = new RegExp(`\\b${SHADE}(?:[ ,-]+[a-z]+){0,2}?[ ,-]+${THING}\\b`, 'i');
const DESCRIBED_TONE = {
  light: 'modern_light', pale: 'modern_light', blond: 'modern_light', blonde: 'modern_light', creamy: 'modern_light', whitewashed: 'modern_light',
  warm: 'classic_warm', golden: 'classic_warm', honey: 'classic_warm', amber: 'classic_warm',
  dark: 'dark_rich', deep: 'dark_rich', espresso: 'dark_rich', charcoal: 'dark_rich', chocolate: 'dark_rich', ebony: 'dark_rich',
};

/** The colour part of the name: 'Cove - NAF Designer Collection ... White Oak' = 'Cove', 'TFL 610 — Urban Maple' = 'Urban Maple'. */
function colourText(p) {
  const parts = String(p.name || '').split(/\s*[-–—]\s+/);
  const lead = /^(TFL?|TF [A-Z]+)\b/.test(parts[0]) && parts[1] ? parts[1] : parts[0];
  const colour = String(p.colour || '');
  // `colour` is trusted only when the name contains it (lib/planner-picker.js colourLabel: a few are copied or broken).
  return String(p.name || '').toLowerCase().includes(colour.toLowerCase()) ? `${lead} ${colour}` : lead;
}

/** The looks this colour belongs to, as a Set of style answers. Empty = nothing on the row says. */
export function tonesOf(p) {
  const words = colourText(p).toLowerCase().replace(/\bwhite oak\b/g, 'oak').match(/[a-z]+/g) || [];
  const tones = new Set();
  for (const [tone, set] of Object.entries(WORD_SETS)) if (words.some((w) => set.has(w))) tones.add(tone);
  // 'Cashmere Light Brown' is a light floor, 'Natural' walnut is not.
  if (words.includes('light') || words.includes('lite')) { tones.delete('dark_rich'); tones.delete('classic_warm'); }
  if (/walnut/i.test(p.species || '') && words.includes('natural')) { tones.delete('modern_light'); tones.add('classic_warm'); }
  if (!tones.size) {
    const text = String(p.product_description || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
    const hit = text.match(DESCRIBED);
    if (hit) tones.add(DESCRIBED_TONE[hit[1].toLowerCase()]);
  }
  return tones;
}

// ── Facts, each 0 to 1 ──────────────────────────────────────────────────────
const clamp = (n) => Math.max(0, Math.min(1, n));
const firstNumber = (text) => { const m = String(text || '').match(/\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : null; };
const isWood = (p) => p.category === 'engineered_hardwood' || p.category === 'solid_hardwood';

/** How hard-wearing: vinyl by wear layer, laminate by AC rating, engineered by veneer. Solid wood is all wear layer. */
export function wearOf(p) {
  if (p.category === 'solid_hardwood') return 1;
  if (p.category === 'engineered_hardwood') { const mm = veneerMm(p.wear_layer); return mm == null ? 0 : clamp((mm - 1) / 2); }
  if (p.category === 'laminate') return { AC5: 1, AC4: 0.6, AC3: 0.2 }[String(p.ac_rating || '').toUpperCase()] ?? 0;
  const n = firstNumber(p.wear_layer);
  if (n == null) return 0;
  const mil = /mil/i.test(p.wear_layer) ? n : n / 0.0254; // '0.5mm' = 20 mil
  return clamp((mil - 10) / 12);
}
function thickOf(p) {
  const mm = firstNumber(p.thickness);
  if (mm == null) return 0;
  return p.category === 'laminate' ? clamp((mm - 10) / 4) : clamp((mm - 5) / 5);
}
const wideOf = (p) => { const w = plankWidth(p); return w == null ? 0 : clamp((w - 5) / 2.5); };
const isTile = (p) => /\btiles?\b/i.test(`${p.name || ''} ${p.collection || ''}`);
const isTextured = (p) => /brush|scrape|distress|sawn/i.test(`${p.finish || ''} ${p.name || ''}`);

export function isRecommendable(p) {
  return !!p && p.in_stock === true && p.is_variant !== true && p.is_archived_variant !== true && p.hide_price !== true
    && !!p.slug && !!p.image_url && !String(p.image_url).includes(PLACEHOLDER_IMAGE)
    && FINDER_CATEGORIES.includes(p.category) && shownPrice(p) != null;
}

// ── What the answers require ────────────────────────────────────────────────
/** The hard requirements left after relaxing the answers in `relaxed`. */
export function requirements(answers, relaxed = []) {
  const room = ROOMS[answers.room] || ROOMS.living_room;
  const on = (key) => !relaxed.includes(key);
  const range = (on('budget') && BUDGETS[answers.budget]) || {};
  return {
    categories: Object.keys(room.categories),
    min: range.min ?? null,
    max: range.max ?? null,
    waterproof: !!room.waterproof
      || (on('priority') && answers.priority === 'waterproof')
      // Water protection is not asked of a bedroom floor: there it moves the order instead.
      || (on('lifestyle') && answers.lifestyle === 'pets_kids' && answers.room !== 'bedroom'),
  };
}

export function fits(p, need) {
  const price = shownPrice(p);
  return need.categories.includes(p.category)
    && (!need.waterproof || p.is_waterproof === true)
    && (need.min == null || price >= need.min)
    && (need.max == null || price <= need.max);
}

// ── Order ───────────────────────────────────────────────────────────────────
function scorer(answers, pool) {
  const room = ROOMS[answers.room] || ROOMS.living_room;
  const prices = pool.map(shownPrice);
  const low = Math.min(...prices);
  const spread = Math.max(...prices) - low || 1;
  const range = BUDGETS[answers.budget] || {};
  // Place in the shop's ranking among these floors, best = 1.
  const place = new Map([...pool].sort(byShopRank).map((p, i, all) => [p.id, all.length > 1 ? 1 - i / (all.length - 1) : 1]));

  return (p) => {
    const price = shownPrice(p);
    const tones = answers.style === 'no_preference' ? null : tonesOf(p);
    const match = !!tones?.has(answers.style);
    const wear = wearOf(p);
    let s = 24 * place.get(p.id) + (room.categories[p.category] || 0);

    if (tones) s += match ? (answers.priority === 'style' ? 28 : 20) : (tones.size ? -12 : 0);

    if (answers.room === 'commercial') s += 10 * wear;
    if (answers.room === 'basement') s += 8 * thickOf(p);
    // Tile-look vinyl: a kitchen or bathroom floor before it is a living room or bedroom one.
    if (isTile(p)) s += { bathroom: 8, kitchen: 5, living_room: -30, bedroom: -30 }[answers.room] || 0;

    if (answers.priority === 'durability') s += 16 * wear;
    if (answers.priority === 'style') s += 8 * wideOf(p);
    if (answers.priority === 'waterproof' && p.category === 'vinyl') s += 4;
    if (answers.priority === 'budget') s += 18 * (1 - (price - low) / spread);
    if (answers.priority === 'low_maintenance') {
      // Wipe-clean before wood, a hard-wearing surface, fewer joints (wide planks), no brushed grain to hold dirt.
      s += (isWood(p) ? 0 : 6) + (p.category === 'vinyl' ? 4 : 0) + 6 * wear + 4 * wideOf(p) - (isWood(p) && isTextured(p) ? 4 : 0);
    }
    if ((answers.priority === 'budget' || answers.budget === 'budget') && (p.is_on_sale || p.is_clearance)) s += 6;

    if (answers.lifestyle === 'pets_kids') s += (p.is_waterproof ? 8 : 0) + (isWood(p) ? 0 : 10 * wear);

    if (p.is_new_arrival) s += 3;
    if (Number(p.review_rating) >= 4) s += 3;
    if (Number(p.review_count) >= 3) s += 2;

    // Only bites once the budget has been relaxed: the nearest prices to the range come first.
    if (range.min != null && price < range.min) s -= 20 * (range.min - price);
    if (range.max != null && price > range.max) s -= 20 * (price - range.max);
    return s;
  };
}

// Mixed categories rank by sort_score_all, higher is better (lib/sort-score.js). slug: never a coin toss.
function byShopRank(a, b) {
  return (b.sort_score_all || 0) - (a.sort_score_all || 0) || String(a.slug).localeCompare(String(b.slug));
}

/** Best first, one colour per brand + collection. */
function rank(pool, answers) {
  if (!pool.length) return [];
  const score = scorer(answers, pool);
  const scored = pool.map((p) => ({ p, s: score(p) })).sort((a, b) => b.s - a.s || byShopRank(a.p, b.p));
  return groupByCollection(scored.map((x) => x.p)).map((g) =>
    // The owner's cover colour leads a collection unless the shopper asked for a look.
    (answers.style === 'no_preference' ? g.hero : g.colours[0]));
}

/** At most MAX_PER_BRAND per brand, topped up in order when that leaves gaps. */
function pick(ranked, count, taken = []) {
  const brands = {};
  for (const p of taken) brands[p.brand] = (brands[p.brand] || 0) + 1;
  const chosen = [];
  for (const p of ranked) {
    if (chosen.length >= count) break;
    if ((brands[p.brand] || 0) >= MAX_PER_BRAND) continue;
    brands[p.brand] = (brands[p.brand] || 0) + 1;
    chosen.push(p);
  }
  for (const p of ranked) {
    if (chosen.length >= count) break;
    if (!chosen.includes(p)) chosen.push(p);
  }
  return chosen;
}

const collectionOf = (p) => groupByCollection([p])[0].key;

// Which answer gives way first. The room, and 'Waterproof' as the top concern, outlast the budget;
// a stated budget outlasts pets and kids.
const RELAX_ORDER = [['lifestyle'], ['budget'], ['lifestyle', 'budget'], ['lifestyle', 'budget', 'priority']];

/**
 * @returns {{ products: object[], relaxed: string[], exact: number }}
 *   relaxed: the answers that at least one of the products breaks (empty = every floor fits every answer)
 *   exact:   how many of the products, from the start of the list, fit every answer
 */
export function findFloors(floors, answers) {
  const stock = (floors || []).filter(isRecommendable);
  const matching = (relaxed) => { const need = requirements(answers, relaxed); return stock.filter((p) => fits(p, need)); };

  const exact = pick(rank(matching([]), answers), MAX_RESULTS);
  if (exact.length >= MIN_MATCHES) return { products: exact, relaxed: [], exact: exact.length };

  const have = new Set(exact.map(collectionOf));
  let best = { rest: [], relaxed: [] };
  for (const relaxed of RELAX_ORDER) {
    const more = rank(matching(relaxed).filter((p) => !have.has(collectionOf(p))), answers);
    const rest = pick(more, MAX_RESULTS - exact.length, exact);
    if (rest.length > best.rest.length) best = { rest, relaxed };
    if (exact.length + rest.length >= MIN_MATCHES) break;
  }
  // Name only what an added floor breaks: a step can set aside an answer that every floor still fits.
  const relaxed = best.relaxed.filter((key) => {
    const only = requirements(answers, ['lifestyle', 'budget', 'priority'].filter((k) => k !== key));
    return best.rest.some((p) => !fits(p, only));
  });
  return { products: [...exact, ...best.rest], relaxed, exact: exact.length };
}
