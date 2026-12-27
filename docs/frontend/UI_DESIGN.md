# Twiggy interface specification

**Phase 6.12.2 implementation** · Use the [current semantic tokens and shared patterns](refinement/DESIGN_SYSTEM.md) for new work. Earlier compositions and values below record the original direction. The implemented shell retains 256px navigation, a 76px rail, a 312–340px cart and a 680px reading column. Existing native controls, focus ownership and scroll behavior remain in place.

Orange actions use charcoal labels, secondary copy uses #52525B and essential field edges use #71717A. Disabled actions use explicit neutral colors. Use visible text for every state, a separated 3px focus outline and reduced-motion-safe feedback. See [remaining screen work](refinement/IMPLEMENTATION_PLAN.md#original-6122-handoff).

Make Genie the starting point. Keep “Browse food” within reach for customers who prefer direct selection. Use a warm neutral canvas, crisp white work areas, charcoal text and orange for the most important next action. Avoid gradients, decorative motion, fake dish photography and visual clutter.

## Desktop composition

```text
┌─────────────────────┬─────────────────────────────────────────┬─────────────────────────┐
│ Twiggy           «  │ Genie                     Browse food   │ Your cart           (2) │
│ + New chat          ├─────────────────────────────────────────┤ Restaurant name         │
│                     │                                         │                         │
│ Recent              │       What would you like to eat?       │ Dish name        ₹…     │
│ • Dinner in Pune    │       [Quick lunch] [Veg under ₹400]    │ [−] 2 [+]       Remove  │
│   Lunch ideas       │                                         │                         │
│                     │                   Your message          │                         │
│                     │ Genie                                   │                         │
│                     │ ✓ Viewing restaurant menu               │                         │
│                     │ Assistant answer / browse cards         │                         │
│                     │ Review order / receipt when available   │                         │
│ Orders              ├─────────────────────────────────────────┤ Subtotal          ₹…    │
│ Profile             │ [ Ask Genie…                    Send ]  │ [ Review checkout ]     │
│ Sign out            │                                         │                         │
└─────────────────────┴─────────────────────────────────────────┴─────────────────────────┘
```

Illustrative regions show empty and active states together. Hide welcome and suggestions once the first turn starts. Use a 100dvh shell, independently scrolling list, transcript and cart lines, with composer and subtotal outside scroll regions. The central column hosts profile or order pages on navigation. Retain the cart. Use a centered 440 px maximum width panel for login and signup with persistent labels, inline errors and password-manager support.

| Viewport | Layout |
|---|---|
| ≥1200 px | Navigation 248 px collapses to 72 px labeled-on-focus icon rail. Flexible center with 760 px maximum reading width. Cart 336 px. Allow wider margins on large monitors. |
| 768–1199 px | Compact rail opens full navigation overlay. Cart button shows server count and opens a right drawer up to 384 px. Center uses remaining width. |
| 320–767 px | Single column, 16 px gutters, modal navigation and full-width cart sheet. One card per row. Full-height review uses scrollable content with visible total and action footer. |

```text
[Menu]   Genie   [Browse] [Cart 2]
──────────────────────────────────
Genie     Your conversation
          Tool status
          [ Dish · price     Add ]
          [ Review order         ]
             ↓ Latest
──────────────────────────────────
[ Ask Genie…               Stop ]
          safe-area inset
```

Use dynamic viewport height and safe-area padding. Keep the composer in normal flex flow with a shrinkable transcript, allow input growth up to five lines and scroll the textarea beyond that. Handle visual viewport resize where the keyboard overlays controls. Restore scroll position after drawer dismissal. Follow incoming text only near the bottom, otherwise show “Latest”. Do not steal focus during updates.

## Tokens and measured contrast

Inter with system sans fallback, locally hosted if supplied. Use tabular figures for price and ETA. Type scale in px shown as size/line height with rem equivalents in implementation. Welcome 32/40 bold (26/34 mobile), page 24/32 semibold, panel 18/26 semibold, body and input 16/24 regular, button 15/20 semibold, metadata 14/20 regular and compact badge 12/16 medium. Use 4, 8, 12, 16, 20, 24, 32 and 48 px spacing. Radius 12 px for inputs/buttons, 16 px for cards and overlays. Use shadows only for floating layers.

Relative luminance ratios calculated from the specified sRGB values using (lighter + 0.05)/(darker + 0.05). Target 4.5:1 for normal text and 3:1 for large text, essential graphics and component boundaries.

| Role | Colors | Contrast and use |
|---|---|---|
| Surface / background | #FFFFFF / #FAFAF9 | Default light planes |
| Primary text | #18181B | 17.72 on surface, 16.96 on background |
| Secondary text | #71717A | 4.83 and 4.63 respectively. Also input outlines and necessary icons. |
| Primary / hover | #F97316 / #EA580C | Dark #18181B labels give 6.32 and 4.98. White labels give only 2.80 and 3.56. Use #9A3412 edge on light surfaces for a distinct boundary. |
| Divider | #E4E4E7 | 1.27 on white. Decorative separators only. |
| Success | #16A34A | 3.30 on white for check icon. Use #166534 for success text at 7.13. |
| Error | #DC2626 | 4.83 on white, 4.62 on canvas. Pair with text and icon. |
| Link / focus | #1D4ED8 | 6.70 on white, 6.42 on canvas. Underline links. Use a 3 px focus outline with 2 px white separation. |

## Components and interaction

- **Controls.** Primary solid for Send and checkout, outlined secondary for Browse and Retry, text-only with visible hover for less prominent actions, destructive red label on white for removal. Minimum 44 × 44 px targets. Keep pending labels visible, disable repeat clicks and explain unavailable actions. Use 18–20 px Lucide icons, hide decorative SVGs and name icon buttons by action and item.
- **Fields.** Labels above, help and errors below, outlined 48 px minimum control height. Associate descriptions, mark invalid fields, focus the first invalid entry and retain safe input. Profile displays separate preference and delivery sections. Explain why all location fields are required together.
- **Navigation.** Highlight the active row with weight, indicator and aria-current. Truncate long titles visually while preserving the accessible name. Collapsed rail exposes a history button. Confirm deletion and clearing with item-specific copy and focus Cancel first.
- **Transcript.** User messages align right in quiet neutral bubbles. Genie replies use left-aligned readable paragraphs. Suggestions such as “Find a vegetarian lunch under ₹400” populate the composer. Enter sends, Shift+Enter inserts a newline and IME composition never sends. Replace Send with Stop during an active turn. Preserve interrupted content with an “Incomplete” label.
- **Tool activity.** One compact disclosure per call with icon, approved label, state and optional elapsed duration. Running uses a restrained indicator, success a check, failure an alert and cancelled a stop icon with “Stopped watching”. Only show verified public details per [integration rules](INTEGRATION.md). No reasoning or raw arguments.
- **Browse.** Inline center-panel search, filter controls, result count and Load more. Cards use 16 px padding and a clear title, metadata and action row. Restaurant cards show cuisine, city, rating, opening state and optional distance. View menu opens the menu in the same panel with Back. Dish cards show diet, Jain flag, recorded allergens, rating, prep minutes, price and Add. No images or invented delivery estimates. Disable Add for known closed restaurants.
- **Cart.** Header with total_items, optional resolved restaurant and Clear. Lines show dish name, unit price, quantity stepper, total and Remove. Disable decrement at one and increment at 99. Keep previous totals labeled “Updating” during sync. Empty cart offers Browse. Show budget warnings separately from errors. Review checkout stays unavailable until synchronized and nonempty.
- **Review.** One active review, even if copied in older messages. Display server lines, address, subtotal, total and budget warning. Require an unchecked acknowledgment of the order and address. For flagged totals add a separate unchecked acknowledgment showing the amount. Primary label “Confirm and place order · ₹…” clearly communicates the consequence. No default Enter submission. Stale cards become read-only with Review again. Receipt shows order ID, total and View order.
- **Orders.** List cards show date, status, total and detail link. Detail shows lines, delivery address, stored ETA and an ordered list of actual milestones labeled “Simulated delivery”. Include a text marker for current status, timestamps and last update. Never interpolate progress or imply a live courier.
- **Feedback.** Use shape-matched skeletons with aria-busy for first load and a quiet updating badge thereafter. Empty lists give a next action. Inline errors persist through recovery. Toasts supplement noncritical success only. Keep checkout failure and uncertain submission visible until resolved.
- **Accessibility.** Use landmarks, a skip link, logical headings and native buttons. Announce phase changes and completed replies through a polite live region, never every delta. Reserve assertive alerts for blocking failures. Dialogs and drawers have names, trapped focus, inert background and return focus. Escape dismisses without consenting. Dismissal cannot undo an in-flight write. Avoid stacked overlays. Respect reduced motion, forced colors, 200% zoom and reflow at 320 px.
