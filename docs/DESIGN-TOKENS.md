# BBS storefront · the Markham mix

Use the role utilities mapped in `tailwind.config.js` from `app/globals.css`. Opt in one surface at a time. Don't replace a legacy Tailwind palette or a shadcn default globally.

| Role / utility suffix | Phone | Desktop (768px+, unless noted) |
|---|---|---|
| `ink` · copy, navigation, Reserve, footer | #0F172A | same |
| `action` · decision (and existing wordmark) | #F59E0B | same |
| `page` · product ground, reverse text | #FFFFFF | same |
| `band` · Oat | #F7F4EE | same |
| `line` · divider | #E5DFD5 | same |
| `second` · Stone | #57534E | same |
| `link` · deep amber on light surfaces | #92400E | same |
| `sale` · sale price/badge only | #B91C1C | same |
| `good` · available, free pickup | #047857 | same |
| `text-title` / `text-section` · Bricolage Grotesque 700 | 30/34, 24/30 | 56/60, 34/40 |
| `tracking-title` | −0.035em (−0.055em below 375) | −0.035em |
| `text-lead tracking-lead` · Inter 500, −0.02em | 18/24 | 22/30 from 1024 |
| `text-card-title` · Inter 700 | 16/22 | same |
| `text-body`, `text-note`, `text-label` · Inter 400 | 16/26, 14/20, 12/16 | same |
| `text-product-name tracking-title` · Bricolage Grotesque 700 | 24/27 | 32/35 |
| `text-product-price tabular-nums` · Inter 800 | 34/38 | 38/42 |
| `text-price tabular-nums` · Inter 800 | 18/26 | same |
| `rounded-button`, `-card`, `-photo`, `-info` | 10, 8, 8, 12 px | same |
| `py-section`, `px-gutter` | 20, 16 px | 40, 32 px (gutter from 640) |
| `h-action`, `border-button`, `min-h-tap` | 48, 1.5, 44 px | same |
| `--header-h` | 56 px | 128 px from 640 |
| `shadow-control`, `shadow-panel` | 0 1px 4px, 0 6px 24px · ink 12% | same |

`@/components/ui/storefront`: `<Heading page>` is H1; `<Heading>` H2. Left aligned, one colour. `<Band>` wraps a centred 1280px section, white by default; `tone="band"` for Oat, `tone="ink"` for Reserve / reversed panels. `bleed` lets a phone swatch rail run to the edge. `<InfoCard>` is Oat with 16px padding and no border. Product photography stays clean: put the link below, never on the photo.

`@/components/ui/button`: `<Button kind="main" asChild><Link …>…</Link></Button>` preserves the original anchor and tracking handler. **Main** = one decision per view, Inter 16/700. Amber on desktop; below 1024 the persistent Call Now cell owns amber, so the in-page primary reverses to white on ink. **`kind="second"`** = alternative or persistent header action, same size, white with ink outline. **`kind="text"`** = lower-priority navigation, deep amber, 44px minimum target. Use page-colour links on ink for contrast. Existing `variant` / `size` callers are unchanged.

Review stars are gold (`text-action`): they are a rating mark, not a button, so they do not count against the one-amber-button rule.

**Product pages only:** `kind="purchase"` uses action on every width with ink text (same 48px height, 10px corners, 16/700 Inter). The sitewide Call Now bar does not appear here. Use for the single purchase or price-request decision, never the secondary form on an active promo. Selected options use an ink outline on Oat; use a second, offset ink line for selected swatches.
