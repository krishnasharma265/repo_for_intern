# Design direction · A warm, dependable table

Keep the Genie cloche, Twiggy utensil mark and line-art bag. Let the customer recognize one place from the first question through delivery. The most visually important element should answer the question the customer has right now.

| Moment | First read | Supporting information | Deliberately quiet |
|---|---|---|---|
| Arriving | Ask Genie or Browse food | Location, sample requests | Empty cart, previous chats |
| Talking | Latest reply or current operation | Tool state, Stop, saving status | Completed operations and timestamps |
| Choosing | Dish or restaurant name, price, availability | Diet, listed allergens, rating, prep | Generic icons and repeated context |
| Editing | Item, quantity, subtotal | Sync state, budget, recovery | Clear and remove until intended |
| Approving | Destination, items, final total, required consent | Simulation and budget notices | Background chat, navigation and cart |
| After submission | Verified outcome or uncertainty | Track order or Check order status | Further shopping and other routes |

## Composition

Use the readable center column and steady input familiar from conversational apps such as ChatGPT and Claude. Borrow the quick comparison of price, availability and dietary attributes common to Swiggy and Zomato. Keep Twiggy’s own illustrations, geometry, language and independent cart. No copied branding, fabricated imagery, inferred delivery promises, urgency devices or ornamental motion.

- **Conversation.** Give the last speaker and the next action priority. Let the assistant read like a short answer. Indent activity just enough to connect it to its turn. Keep completion quieter than running, interrupted or uncertain states. Suggestions should read as editable examples.
- **Discovery.** A short search row leads into a responsive grid. Keep selected constraints and the result count visible when secondary filters collapse. Use typographic emphasis, truthful food descriptors and consistent comparison rows. Avoid repeating the same large icon on every result. Preserve listed allergens in readable text.
- **Commerce.** Use straight numeric alignment, restrained separators and a single clearly dominant next action within each task. Keep the amount and consent in the same visual sequence. After success, lead with Track order. During uncertainty, lead with “Your order may already be placed. Check its status before ordering again.” Preserve session-loss guidance and read-only recovery.
- **Tone.** Welcome can be playful. Recovery should name the state and the safe next step. For example, “Cart changes are paused while Genie replies.” Keep simulation, unsaved changes, failed writes, unknown outcomes and confirmed success distinct. Avoid internal jargon such as “Commerce catalog” in customer copy.

## Responsive intent

Keep the rail and drawers at the current boundaries initially. At desktop widths, use quieter side panels and align headings with their content. On tablets, prevent the drawer and review from looking simultaneously actionable. On phones, keep a visible route into Browse, a stable input and one scrollable foreground task. Prefer vertical flow to shrinking labels. Short landscape viewports need the same scrutiny as 320px portrait.

## Decision checks

A new customer should find manual browsing without starting a turn. A returning customer should identify their current conversation and account. Someone using a keyboard should reach the selected dish and see why Add is unavailable. A buyer should identify the destination, amount and exact outcome without interpreting assistant prose. Validate these tasks with the [baseline](UI_AUDIT.md) and [phase gates](IMPLEMENTATION_PLAN.md). All changes are proposals.
