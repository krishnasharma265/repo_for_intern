# Frontend verification strategy

This is a test specification. No frontend runner exists in Phase 6.1. See [delivery gates](PLAN.md) for future commands. Link failures to [requirement IDs](REQUIREMENTS.md). Keep transport fixtures consistent with [HTTP schemas](../API_CONTRACTS.md) and [stream payloads](INTEGRATION.md).

## Vitest units

| Area | Cases and assertions |
|---|---|
| A1–A3 client | Verify relative URLs, exact slashes, encoded IDs, repeated array filters, target query, body and bearer matrix. Reject absolute destinations. Parse structured 409, string errors, 422 arrays, non-JSON 500 and malformed success. Distinguish abort, timeout and offline. Assert zero automatic writes on retry. |
| A2 identity | Fake both expiry clocks, wrong audiences, malformed hints, parallel 401s, late 401 after renewal, partial login, sign-out during requests and account switching. Assert one prompt, no persisted credentials and no former-user data. |
| C1–C2 stream | Feed all 15 known event shapes. Split every byte position including a ₹ character and CRLF. Combine multiple frames per chunk. Test repeated data lines, comments, idle timeout, unknown names, invalid JSON, wrong IDs and EOF before completion. Final text must appear once. |
| C2 transitions | Cover tools in sequence, unsuccessful calls, intermediate text, iteration limit, error then failed completion, error then unsaved completion, error then EOF, Stop and late deltas. Assert timers released, no silent resend and one owner per request. |
| D1/K1 synchronization | Simulate old searches resolving last, late cart reads, equal-version price change, mismatched user, refresh_required, missing cart, failed read, cross-restaurant conflict and interruption after a write. Preserve server totals, coalesce refreshes and invalidate stale previews. |
| K2 approval | Test changes while preview loads, stale hash/version, address edits, exact decimal round trip, amount mismatch, expired ID and two rapid submits. Exercise ₹2,000 and ₹2,000.01 with matching flags and a separately forced true flag. Assert the flag governs UI. Confirm only after consent. Place only after valid approval. No new approval during uncertain replay. |
| O1 polling | Fake time, visibility, route changes, terminal statuses, abort and offline backoff. Assert one pending request at most, no timers after teardown and no synthetic status transitions. |

## React Testing Library

Render in a memory router with fresh stores per test. Use accessible role, name and label queries. Mock fetch at the network boundary using controlled promises and ReadableStream fixtures. Exercise React strict-mode remounts. Avoid snapshots as the sole assertion.

- **Login and profile.** Check keyboard submission, labeled errors, partial sign-in, expiry focus, draft preservation, missing profile, grouped location updates and account replacement.
- **Navigation and chat.** Check selected session, drawer focus restoration, accessible deletion, IME handling, multiline entry, blank/oversized rejection, Send/Stop switching and recovery. Verify intermediate versus final text, malicious HTML and unsafe link handling. Ensure user scroll position survives updates.
- **ToolActivity.** Test all 14 labels, generic fallback, running/success/failure/cancelled, safe disclosure and absence of arguments, internal IDs and model reasoning.
- **Food and cart.** Cover missing distance, closed restaurant, allergen labels, numeric limits, quantity versus increment, disabled conflicting controls, clearing confirmation, empty and syncing states.
- **Checkout.** Test complete itemization, independent extra consent, no implicit Enter submission, no purchase from generated text or history, interrupted preview, uncertain submission and receipt link. Assert exact request order and counts.
- **Timeline.** Test stored ETA, chronological milestones, simulated label, visible stale status, no cancellation button and terminal polling cleanup.

## Playwright journeys

Run the default suite against intercepted responses with synthetic identities and deterministic delays. Use separate contexts for accounts. Check desktop, tablet and 320/390 px mobile layouts, reduced motion and keyboard navigation. Add the following scenarios incrementally.

1. Register, handle duplicate email, log in, create a profile, revisit a protected URL, reload and sign out. Verify user isolation and absence of credentials in storage or URLs.
2. Open a fresh chat, send, observe a delta before completion, stop and resume deliberately. Switch sessions, reload a recent turn and test unavailable IDs. Simulate expiry mid-turn and save conflict after a successful cart write.
3. Browse a restaurant, inspect menu, add, update, remove and clear. Exercise agent changes, a lost mutation response, cart conflict and reconciliation.
4. Review an ordinary order and a high-value order. Block missing secondary consent. Change the cart while review is open. Simulate confirmation expiry, double-click submission, lost placement response and manual same-ID recovery. Verify a single resulting order.
5. Inspect order list, detail and tracking, navigate away during polling, simulate offline recovery, return and observe terminal status. Verify no further reads.
6. Confirm overlays trap and restore focus, the composer remains reachable, long names wrap, and CTA labels fit at 200% zoom. Verify on a real mobile keyboard in addition to emulation.

## Live checks and release evidence

Run separately against approved isolated services on revision `f37c9927a481` with synthetic data. Never point write tests at production. Use the existing [backend verification record](../../PROGRESS.md) for prerequisites. A real browser through the Vite proxy should register, obtain both tokens, create a profile, browse, mutate a cart, review, consent, place and retrieve a simulated order. Verify wrong-audience and cross-account rejection. Confirm the receipt against owner history and one order after replay.

For a deterministic live chat journey, use a controlled model substitute in an approved test environment if available. Otherwise retain intercepted chat tests and report the live gap. Live Groq requires a separately configured account and must be reported separately. Browser interception alone cannot verify proxy buffering. Through the intended HTTPS proxy verify incremental bytes before completion, idle heartbeat, abort propagation, deep-link fallback and private exchange/MCP isolation. Inspect network behavior without recording bearer values, credentials, addresses or transcripts.

Record environment, commit or working tree, browser, viewport, exact command, mock boundaries, passed/failed/skipped counts, outstanding risks and sanitized evidence. Fail the phase for an unauthorized write, stale-account display, duplicated order, missing required check or inaccessible critical action. Never substitute prior backend test results for frontend acceptance.
