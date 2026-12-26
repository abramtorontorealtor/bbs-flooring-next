/**
 * The /cheap-flooring-gta shelf: floors a visitor can buy today at a shown price, cheapest first,
 * one card per brand + collection (lib/collection-groups.js) led by its cheapest colour.
 * Pure, server-safe.
 */
import { groupByCollection, shownPrice } from './collection-groups.js';

export function cheapestFloorGroups(products, isBudgetFloor = () => true) {
  const shelf = (products || [])
    .filter((p) => p && p.is_variant !== true && p.in_stock === true && p.slug && p.image_url && shownPrice(p) != null && isBudgetFloor(p))
    // Same price: the shop's own ranking decides, so the order does not jump between two builds.
    .sort((a, b) => shownPrice(a) - shownPrice(b) || (b.sort_score_all || 0) - (a.sort_score_all || 0) || String(a.slug).localeCompare(String(b.slug)));
  return groupByCollection(shelf);
}
