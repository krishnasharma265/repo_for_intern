# Twiggy design system · Phase 6.12.2

The implemented baseline lives in [tokens.css](../../../genie-web/src/styles/tokens.css). Use its Tailwind theme, component classes and CSS variables. The original audit follows as a historical reference. This section supersedes its proposed values where they differ.

## Implemented palette

Names in the table follow the `--color-*` namespace. Contrast values use opaque sRGB pairs, rounded to two decimals.

| Role | Tokens and values | Usage and contrast |
|---|---|---|
| Brand | primary #F97316, primary-hover #EA580C, primary-edge #9A3412 | Ink labels 6.32 and 4.98. Edge on white 7.31. Never pair normal white labels with these orange fills |
| Brand planes | primary-soft #FFF7ED, primary-tint #FFEDD5 | Edge text 6.88 and 6.38. Used for active and pending cues with explicit text |
| Planes | background #FAFAF9, surface #FFFFFF, subtle #F4F4F5 | Canvas, cards and quiet wells. No dark theme |
| Type | ink #18181B, secondary #52525B, muted #71717A | On white 17.72, 7.73 and 4.83. Use muted only on white or canvas. Use secondary for tinted panels and disabled copy |
| Lines and focus | border #E4E4E7, control-edge aliases muted, focus #1D4ED8 | Decorative rule 1.27, field boundary 4.83, focus 6.70 on white. Use 3px outline and separation, including focus-within on composite fields |
| Disabled | disabled aliases secondary, disabled-fill aliases subtle | 7.03. Keep full opacity and native disabled semantics. Explain blocked work in context |
| Status | success #15803D on #F0FDF4, warning #B45309 on #FFFBEB | 4.79 and 4.84 |
| Recovery | error #B91C1C on #FEF2F2, error-hover #991B1B | Error text 5.91 on soft. Destructive solid controls use white text on dark red |
| Information | info #2563EB on #EFF6FF, progress #3730A3 on #EEF2FF | 4.75 and 8.88. Preserve the separate indigo delivery cue |

## Type and dimensions

- Inter if installed, then ui-sans-serif, system-ui and sans-serif. No network fonts. Body uses 16/24 regular. Long answers use 1.7 line height with 12px paragraph gaps. Display uses 26–32px bold at 1.25, with 24px on short phones. Page titles use 24/32 bold, sections and card titles 18/26 semibold or bold. Heading tracking is −0.025em. Brand and constrained header typography keep optical exceptions.
- Buttons use 15/20 semibold. Labels use 14/20 medium. Supporting text, help and field errors use 14/20. Metadata and badges use 12/16. The compact short-phone prompt and intro use 13px to avoid excessive wrapping. Use existing Tailwind weights 400, 500, 600 and 700.
- The 0.25rem spacing unit gives 4, 8, 12, 16, 20, 24, 32, 40 and 48px at the default root size. Use 16px card inset and form gap, 24px section spacing. Dialog padding is 16px vertically and 24px horizontally, reduced to 12/16 at ≤640px. Radii are small 8, input 10, control 12, card 16 and dialog 20px. Keep full-screen sheets square.
- Standard button and field targets are at least 44px high. Compact actions use 36px on fine pointers and 44px on coarse pointers. Allow taller form submits, multiline text and wrapped labels. Lucide uses stroke 2, 16px small/status, 20px action/navigation and 40px empty illustration icon. Keep named controls and decorative SVGs hidden from assistive tech. The illustrated cloche, bag and mark are unchanged.

## Shared patterns

| Family | How to use |
|---|---|
| Actions | Use `primary-action`, `secondary-action`, `outline-action`, `ghost-action`, `destructive-action` or `icon-action`. Add `action-compact` for dense contexts or `danger` on a destructive ghost. Keep the native element, explicit type, accessible name, disabled gate and request guard. Pair a pending label or indicator with aria-busy. Styling never locks a request |
| Fields | `field` wraps an icon and native input. `control` handles standalone fields. Profile and filters share these primitives via scoped selectors. Native 20px checkbox and radio controls use the brand edge accent with a larger label target. Associate `field-help` and `field-error` with persistent labels, aria-describedby and aria-invalid where applicable |
| Surfaces | `surface-card` supplies the shared card foundation. Add `interactive-card` to a genuine interactive surface or `shadow-panel` to a raised panel. Existing food, order, prompt and account selectors consume the same rules. Use `highlight-panel`, `empty-state` or `feedback tone-info` for contextual content |
| Feedback | Combine `status-badge` or `feedback` with `tone-*` for neutral, active, pending, success, warning, error, info or progress. Use visible text plus an icon where helpful. Preserve existing status mappings. Use `loading-inline`, `spinner` and decorative `skeleton` with a named status. Keep errors adjacent to the action. Do not announce individual streaming tokens |
| Overlays | Native dialog backdrop uses 42% ink. `dialog-panel` shares padding, radius, scrolling and elevation. Checkout retains its independently scrolling body and fixed action area. Drawers keep the edge-aligned shape, safe inset and existing restoration and dismissal handlers |
| Motion | `--motion-fast` 120ms for action feedback, `--motion-standard` 160ms for surface edges and `--motion-panel` 200ms reserved for future panels. Ease out. Existing Tailwind spin is motion-safe. Reduced motion suppresses transitions and animation loops. No delayed navigation or submission |

The shell keeps 1200/768px thresholds, compact height rules at 740 and 700px, 640px review sheet and 590px order container. Keep isolated scroll regions, safe areas, responsive gutters and viewport resizing. Catalog scroll padding reserves 4rem when the sticky notice is present to help reveal focused controls. Manual scrolling can still position content under it. Keep layout exceptions in feature CSS, not theme overrides.

## Verification boundaries

The [foundation tests](../../../genie-web/e2e/design-system.spec.ts) exercise the real login form and temporary in-browser style samples. Chromium checked keyboard traversal, pending duplicate suppression, validation presentation, variant contrast, field edges, placeholders, disabled states, reduced motion and a forced-colors login smoke test with CSS zoom at 200%. CSS zoom is a reflow approximation. Physical keyboards, other browser engines, OS high contrast, screen readers and true browser zoom need independent verification. No blanket WCAG conformance claim.

---

# Phase 6.12.1 historical assessment and proposed tokens

Keep Tailwind’s existing theme in `genie-web/src/styles/tokens.css` as the single source for semantic values. Introduce aliases incrementally after approval. Retain current class names, DOM order and feature state during migration.

## Contrast evidence

Calculated from source hex values using linearized sRGB relative luminance (0.2126 R + 0.7152 G + 0.0722 B), adding 0.05 to each luminance before dividing lighter by darker. Rounded ratios below use opaque pairs. Aim for 4.5:1 for normal text, 3:1 for large text, necessary graphics and essential boundaries. Check focus against adjacent colors. Verify blended and interactive states separately in the browser.

| Foreground or role | White #FFFFFF | Canvas #FAFAF9 | Decision |
|---|---:|---:|---|
| Ink #18181B | 17.72 | 16.96 | Primary text |
| Secondary #71717A | 4.83 | 4.63 | Plain light planes only. On #FFEDD5 it falls to 4.22 |
| Muted strong #52525B | 7.73 | 7.40 | Secondary detail on tints, 6.75 on #FFEDD5 |
| Primary #F97316 | 2.80 | 2.68 | Fill with ink labels and dark outline |
| Hover #EA580C | 3.56 | 3.41 | Fill, never small text on white |
| Edge #9A3412 | 7.31 | 7.00 | Brand links and perimeter on light surfaces |
| Focus #1D4ED8 | 6.70 | 6.42 | Retain white separation on colored controls |
| Error #DC2626 | 4.83 | 4.62 | Pair with explanation. On #FFEDD5 only 4.21 |
| Success #16A34A / #166534 | 3.30 / 7.13 | 3.16 / 6.83 | Icon / normal text respectively |
| Divider #E4E4E7 | 1.27 | 1.21 | Decorative only |
| Composer #A1A1AA | 2.56 | 2.45 | Strengthen idle input edge when needed to identify field |
| Browse border #FDBA74 | 1.69 | 1.61 | Do not depend on this alone for selected state |

**Orange labels** · Ink on primary and hover gives 6.32 and 4.98 respectively. White gives only 2.80 and 3.56. Keep dark text. Current primary action uses ink. White appears on the darker count badge and destructive confirmation, not standard orange. Hover fill needs its own tested label. Use explicit disabled foreground and fill instead of fading whole controls at 50%. Preserve native disabled behavior and readable reasons.

## Inventory and migration

| Area | Current divergence | Proposed shared rule |
|---|---|---|
| Color | Theme names coexist with literal white, peach, zinc and Tailwind state colors in components and orderStatus.ts | Alias surface, canvas, ink, muted, strong-muted, line, control-edge, action, action-hover, on-action, accent-soft, focus, danger, warning, success, info. Give each state a text, surface and icon role. Separate speech from warnings. |
| Typography | Inter is requested with system fallback. No bundled Inter in public. Brand 750, orders 26/17/13px, welcome 22–36px, short hint 11px | Use existing sans fallback. Define rem sizes with size/line pairs of 32/40 hero (26/34 mobile), 24/32 page, 18/26 panel, 16/24 body/input, 15/20 button, 14/20 metadata and 12/16 nonessential badge. Weights 400, 500, 600, 700. Tabular price and time. |
| Spacing | 4px unit plus 5, 6, 10, 18 and 23px exceptions | Prefer 4/8/12/16/20/24/32/48. Name field gap, row gap, card inset, section gap, gutter and safe bottom. Keep optical adjustments only where measured. |
| Radius and elevation | 12/16 theme, menu 10/14, checkout 20, status 20, composer and prompt shadows, floating panels | 12 control, 16 card/dialog, full pill, square full-screen sheets. Flat content and one restrained floating shadow. Use one scrim for a foreground task. |
| Actions | `.primary-action`, `.send`, `.icon-action`, `.food-link`, nav links and inline destructive classes diverge | Shared primary, secondary, quiet, destructive and icon styles. Default, hover, active, focus, pending, blocked, disabled. 44×44 action targets, visible names for critical steps. Underline contextual links. |
| Fields | `.field`, profile selectors, catalog inputs and composer each implement borders and focus | Shared 48px field, persistent label, 16px input, help/error association and 3px focus with white gap. Keep multiline growth and checkbox hit zones independent. |
| Cards | `.food-card` and `.order-box` repeat white/background/border with 16 vs 18px padding. Account and renewal repeat selectors | One surface treatment, 16px inset, separate form and dense row variants. Preserve content-specific grid rules. |
| Dialogs | Drawer, conversation actions and checkout have distinct sizing, backdrop and focus paths. Renewal is inline | Share surface, scrim and header/footer spacing. Keep native dialog lifecycle, focus return and task-specific scrolling. No conversion of renewal into a blocking modal without separate review. |
| Badges and icons | 13–20px Lucide glyphs, colored prompt squares, status pills, tiny activity text | 20px action, 16px metadata, 32–36px milestone container. Use icon plus text and shape. Preserve three local SVGs. Label icon-only actions and hide decoration. |
| Feedback | Conversation and order placeholders coexist with catalog, checkout and profile loading text | Reserve expected row height on first load, one named status, decorative placeholders hidden from assistive tech. Keep existing data during refresh with truthful freshness text. No forced shimmer. |
| Motion | Global reduced motion exists alongside local hover and activity cues | Brief 120–180ms feedback only where helpful. Disable nonessential motion under reduced motion. No delayed consent, focus or streaming. |

## Layout constraints

Preserve actual geometry first. `layout.css` uses 256px navigation, 76px rail, 312–340px cart, 680px transcript content and 64px header. The earlier [design](../UI_DESIGN.md) proposed 248/72/336/760. Resolve differences through comparisons before changing geometry. Current drawers use min(92vw, 348px). Shell switches below 1200 and 768, catalog uses 767, checkout sheets at ≤640, height adjustments at 740 and 700 with 479px width. Orders use a 590px **container** query. Catalog minimums are 245px per card and 150px per filter. Keep container behavior distinct from viewport rules.

Document breakpoint values alongside theme definitions and align CSS and React media queries in the same change. CSS custom properties cannot directly replace media query thresholds. Test both sides of every boundary, including fractional widths, 200% zoom, short landscape and safe areas. Preserve native scrolling, input focus and reading order. Verify each alias on an actual component before deleting redundant selectors.
