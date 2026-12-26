# Twiggy UI audit · Phase 6.12.1

**Decision** · Preserve the conversational workspace. Prioritize the visibility of approval, recovery and food selection controls over decoration. The strongest surfaces are sign-in and readable chat. Browse and post-order navigation need the most work. No critical defect was demonstrated.

## Evidence and limits

Reviewed the React routes, pages, components, five stylesheets, public SVGs, relevant stores, hooks, Vitest and Playwright fixtures against [requirements](../REQUIREMENTS.md), [architecture](../ARCHITECTURE.md), [UI](../UI_DESIGN.md), [integration](../INTEGRATION.md), [testing](../TESTING.md) and [plan](../PLAN.md). The root README describes public OAuth. The OAuth package README is empty. Browser sign-in and Genie renewal are distinct from third-party OAuth consent. No provider screen or live tunnel was tested here.

Local Chromium used synthetic data from the existing e2e journeys with temporary capture copies, controlled streams, test clocks and both Vite API proxy targets set to unused loopback port 1. All order actions were intercepted. No database access, real orders or service restarts. 200 Vitest cases in 12 files passed. The first capture run passed 50/50. Supplemental captures exposed an ambiguous desktop Sign out locator in the adapted mobile test because both menu and rail actions exist. Selecting the menu instance resolved it and all three auth cases passed on rerun. Order captures were repeated with explicit waits for receipt and history links. Six order cases passed. Additional checkout runs passed. These are overlapping capture runs, not unique test counts.

All 90 final PNGs were inspected visually in grouped previews with selected originals checked at native size. Find them under `genie-web/artifacts/phase-6.12.1/before/`, ignored by Git. Prefix each suffix below with `WIDTHxHEIGHT-` and append `.png`. Images show the viewport, including intentional scroll positions. UUIDs and clocks can vary. Missing content below a fold does not establish that an action is unreachable.

| Size | PNGs | What to compare |
|---|---:|---|
| 1440×900 | 27 | Three columns, full auth, profile, high approval, uncertain placement, tool running, catalog loading/error/empty |
| 1280×720 | 11 | Reduced vertical room, renewal, manual review |
| 1024×768 | 10 | Rail, three food columns, cart behind checkout |
| 768×1024 | 10 | Rail, two food columns, two tracking columns, tall whitespace |
| 390×844 | 20 | Account flow, history drawer, conversation, streaming and recovery |
| 320×568 | 9 | Compact prompts, wrapped tool labels, obscured tabs and receipt actions |
| 900×900 and 1280×568 | 2 + 1 | Supplemental history drawer and short review stress case |

Every requested size includes `layout-welcome`, `tools-completed`, `catalog-restaurants`, `catalog-menu`, `cart-cart`, `checkout-review*`, `orders-receipt`, `orders-history` and `orders-tracking`. Additional examples include `auth-login`, `auth-registration`, `auth-profile`, `auth-renewal`, `history-navigation`, `history-conversation`, `stream-chat`, `stream-streaming`, `stream-recovery`, `stream-failed` (renewal after failure), `catalog-dish`, `checkout-unknownlost`, `orders-confirming` and `orders-initial` (early tracking).

## Priorities

Critical means an unsafe or blocked core journey. High means substantial friction or concealed task information. Medium means recurring confusion or accessibility risk. Low means polish. Scores are designer judgments out of ten, weighing hierarchy and readability, consistency, task clarity, responsive behavior and accessible feedback equally. Eight means clear with minor friction, six means usable with recurring friction, five means important information is obscured in a tested state. Priority follows the worst consequence.

| Surface | /10 | Priority | Observed strength and reason for deduction |
|---|---:|---|---|
| Login | 8 | Low | Clear labels and prominent submit. Secondary account link relies on color until hover. |
| Registration | 7 | Medium | Familiar account card. Password length hint disappears on typing. |
| Authenticated shell | 7 | Medium | Independent work areas persist. A large empty cart competes with the center on profile and orders. |
| Sidebar and rail | 7 | Medium | Active route is warm and legible. Bright New chat dominates ongoing tasks. Rail icons rely on familiarity. |
| Header | 6 | Medium | Location remains handy. Mobile utensil icon resembles the logo and loses the Browse label. |
| Welcome | 8 | Low | Friendly cloche and clear headline. At tablet portrait the prompts sit far from the input. |
| Prompt cards | 7 | Medium | Concrete choices and consistent alignment. At 320 six pastel tiles wrap unevenly and compete with the composer. |
| Composer | 6 | High | Stable position and clear focus. Weak idle outline, an 11px short-screen hint and icon-only Stop reduce clarity. |
| User messages | 8 | Low | Clear right alignment. Peach fill shares the warning palette. |
| Assistant messages | 8 | Low | Readable line spacing and lists. Large gaps separate short turns and saved status is tiny. |
| Streaming | 6 | Medium | Text distinguishes generation from completion. Small gray phase text and the square Stop icon are easy to miss. |
| Tool activity | 7 | Medium | Familiar disclosures and explicit state. At 320 title and state compete for one line. Expanded completion repeats the title. |
| Conversation history | 7 | Medium | Date groups and active selection work. Long titles truncate beside identical ellipses, with small group captions. |
| Restaurant discovery | 5 | High | Useful filters. At 320 during a turn the sticky write-lock notice covers tab labels. Most of the first screen goes to filters. |
| Restaurant cards | 6 | Medium | Ratings and availability scan well. Repeated storefronts, raw price bands and nearly identical cards make comparison slow. |
| Dish cards and details | 6 | Medium | Prices and recorded allergens are present. Repeated orange disabled Add bars overpower names and diet details. |
| Menu | 5 | High | Adaptive grid works. At the captured menu scroll position the sticky notice covers Menu and filter labels across widths. |
| Live cart | 7 | Medium | Stable subtotal and quantity stepper. Clear, Remove and ordinary navigation share similar warm text. A single line sits far from its subtotal. |
| Checkout review | 7 | High | Address, total and explicit checks are clear at normal sizes. At 1280×568 the scroll boundary bisects approval. Tablet review visibly stacks over a drawer. |
| Unknown placement | 7 | High | Read-only recovery is prominent. The instruction to avoid ordering again is buried in dense paragraphs. |
| Order success | 5 | High | Verified receipt and simulation disclosure. At 320 the scroll area cuts through Track Order while Continue browsing stays prominent. Four exits compete. |
| Order history | 7 | Medium | Explicit badges distinguish outcomes. Full IDs and timestamps wrap heavily at 320. Empty history says 0 of 0 alongside No orders yet. |
| Order tracking | 7 | Medium | Current and Expected are explicit. Future check and delivery symbols resemble achieved milestones. At 320 the first screen ends near the first step. |
| Profile | 6 | Medium | Clear field groups. Coordinates require interpretation and the desktop save action is below the initial fold. |
| Reauthentication | 5 | High | Explains the remaining account session. Inline 70% scroll area clips the submit button at 1280×720 above a second recovery message. |
| Loading | 6 | Medium | Status text is present. Catalog uses a short line where a grid will appear, unlike list placeholders. |
| Error and recovery | 6 | High | Retry and incomplete text are preserved. Consecutive stream errors repeat long red warnings while catalog retry is visually quiet. |
| Empty states | 7 | Low | Bag and order prompts suggest next actions. Catalog no-match feedback lacks an immediate reset. |
| Mobile drawers | 7 | Medium | Named dialogs and Escape restoration work. A narrow exposed strip and stacked dimming leave competing context during review. |

### Accessibility and interpretation

Keep skip navigation, named icon controls, password visibility, native disclosures, visible keyboard outlines, live status and reduced-motion support. The mobile location link has an enlarged pseudo-element. Check the real hit area before changing its visible 21px row. The catalog banner uses sticky top positioning while the scroller reserves only 10px. Check focused controls as well as static pixels. [Contrast calculations](DESIGN_SYSTEM.md) distinguish essential boundaries from decorative rules. Disabled opacity is a readability concern, not an automatic contrast violation.

No screen-reader, physical keyboard overlay, forced-colors, real touch, browser zoom, WebKit or Firefox certification. No live OAuth, real model timing, production photography or exhaustive localization. The desktop reconnect and small receipt are discoverability issues, with successful scripted interactions. Validate with users before claiming task failure or conversion effects.

Continue with [direction](DESIGN_DIRECTION.md), [component specifications](COMPONENT_REFINEMENT.md) and the [gated roadmap](IMPLEMENTATION_PLAN.md).
