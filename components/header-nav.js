// Both menus use the same destinations, grouped differently on small screens.
export const allFloors = { name: 'All floors', path: '/products' };
export const finder = { name: 'Find my floor', path: '/floor-finder' };
export const materials = [
  { name: 'Vinyl', path: '/vinyl' },
  { name: 'Laminate', path: '/laminate' },
  { name: 'Engineered hardwood', path: '/engineered-hardwood' },
  { name: 'Solid hardwood', path: '/solid-hardwood' },
  { name: 'Waterproof flooring', path: '/waterproof-flooring' },
];
export const moreFloors = [
  { name: 'White Oak Flooring', path: '/white-oak-flooring' },
  { name: 'Walnut Flooring', path: '/walnut-flooring' },
  { name: 'BBS Reserve — Our Label', path: '/bbs-reserve' },
  { name: 'Accessories & Supplies', path: '/flooring-accessories' },
];
export const trade = { name: 'Trade pricing', path: '/contractor-flooring' };
export const services = [
  { name: 'Quote Calculator', path: '/quote-calculator' },
  { name: 'Project Planner', path: '/planner' },
  { name: 'Installation', path: '/installation' },
  { name: 'Stairs', path: '/stairs' },
  { name: 'Hardwood Refinishing', path: '/hardwood-refinishing' },
  { name: 'Carpet Removal', path: '/carpet-removal' },
  { name: 'Contractor & Trade Pricing', path: trade.path },
];
export const clearance = { name: 'Clearance', path: '/clearance', accent: true };
export const showroom = { name: 'Showroom & hours', path: '/contact' };
export const explore = [
  { name: 'Gallery', path: '/gallery' },
  { name: 'Financing', path: '/financing' },
  { name: 'Blog', path: '/blog' },
];

export const desktopNav = [
  { name: 'Products', submenu: [allFloors, finder, ...materials, ...moreFloors] },
  { name: 'Services', submenu: services },
  clearance,
  trade,
  // Below xl the drawer holds the overflow links.
  ...[...explore, showroom].map(item => ({ ...item, wide: true })),
];
