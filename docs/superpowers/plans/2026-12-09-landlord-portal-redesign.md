# Landlord Portal Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the public landlord portal (`/landlord/[token]`) to the approved "Landlord Portal Redesign" mockup: calm neutral ground, white hairline cards, one plum accent, proportioned type. Every existing behavior must keep working: estimates approve/decline/question, invoice payment (payment link or pay-by-card with surcharge), the consolidated invoice banner and its PDF, the ticket detail modal, Download PDF (print) and Copy Link, and the mobile tabs.

**Architecture:** Presentation only. The data loading at the top of `page.tsx` (lines 1–196) does not change, except for adding two derived values (balance due, last payment date). All server actions, payment actions and prop contracts between components stay the same. Restyle with inline styles plus the existing `<style>` block in `page.tsx` (class names prefixed `lp-`). Font: Instrument Sans via `next/font/google`, applied only to the landlord page root.

**Tech Stack:** Next.js 16.5 App Router (read `node_modules/next/dist/docs/` before using an unfamiliar API), React client components, inline styles.

## Global Constraints

- Design tokens (use these exact values):
  - ground `#F6F5F8`
  - surface `#FFFFFF`
  - card border `1px solid #E6E3EC`, radius `12px`, no drop shadows on cards
  - inner divider `#ECE9F1`
  - ink `#1C1726`, body text `#3D3748`, muted `#6B6578`
  - accent plum `#4A2080` (hover `#2E1257`)
  - header band solid `#2E1257`, no gradient
  - due chip: bg `#FBF0DC`, text `#8A5100`
  - overdue chip: bg `#FDE8E8`, text `#B42318`
  - paid chip: bg `#E7F4EC`, text `#1C6B43`
  - in-progress chip: bg `#E8EEFB`, text `#1D4ED8`
  - chips: `border-radius: 999px; padding: 3px 10px; font-size: 12px; font-weight: 600`
- Type scale:
  - page h1 40px/600, letter-spacing -.02em
  - section h2 18px/600
  - row title 15px/600
  - body 14–15px
  - meta 12–13px muted
  - stat value 28px/600
  - all numbers `font-variant-numeric: tabular-nums`
- No emoji anywhere in the landlord UI (replace the existing 📋, ✓ text glyphs with inline stroke SVG icons or plain words).
- Buttons:
  - primary is plum `#4A2080` on white text, height 44–46px, radius 10px, weight 600
  - secondary is white with `1px solid #D8D3E0`
  - every button keeps a visible keyboard focus
  - touch targets are ≥ 44px tall on mobile
- Dates are shown as `Dec 6, 2026` (`toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })`). Invoice dates are `YYYY-MM-DD` strings: parse them as `new Date(d + 'T00:00:00')`.
- Keep all existing server actions, forms, hidden inputs, handlers, prop names and types. Do not change `actions.ts`, `payment-actions.ts`, `lib/surcharge.ts` or any data query.
- Keep `className="no-print"` on interactive-only areas, and keep a print stylesheet that prints the header, stats and work orders.
- Copy stays in English.

---

### Task 1: Page shell — header, stats, two-column layout, mobile tabs

**Files:**
- Modify: `app/landlord/[token]/page.tsx` (from the `return (` at ~line 198 to the end; plus derived values just above it)
- Modify: `app/landlord/[token]/LandlordActions.tsx` (restyle the buttons for a white header bar)
- Modify: `app/landlord/[token]/LandlordMobileTabs.tsx` (markup only if needed; it is mostly styled from page.tsx CSS)

**Target structure (desktop ≥ 961px):**

1. **Top bar.** White background, bottom border `#E6E3EC`. Inner container `max-width: 1200px; margin: 0 auto; padding: 0 32px; height: 72px`, flex, space-between.
   - Left: `<img src="/logo.png" alt="Rose Legacy Home Solutions" width=40 height=40 style radius 10px>`, then "Rose Legacy Home Solutions" (17px/600), a 1px×22px divider, then "Owner portal" (15px muted).
   - Right, in a `no-print` wrapper:
     - `<a href="tel:8162984828">` reading "Questions? (816) 298-4828" (14px muted)
     - `<LandlordActions>` as two compact secondary buttons, "Download PDF" and "Copy link", each with an icon, height 36px, 13px. On ≤600px hide the phone text and keep the actions as icon buttons with `aria-label`.
2. **Header band.** Background `#2E1257`, white text. Container 1200px, padding `36px 32px 40px`. Flex, wrap, align-end, space-between.
   - Left: an optional property photo (64px square, radius 12px, `1px solid rgba(255,255,255,.25)`), then a column:
     - eyebrow "Property report" (12px/600, uppercase, letter-spacing .08em, color `#CDBDEB`)
     - `<h1>` property.name (40px/600, white)
     - address line (16px, `rgba(255,255,255,.78)`)
   - Right: "Updated <today's date>" (13px, `rgba(255,255,255,.7)`).
   - On ≤600px: h1 28px, padding `24px 20px 28px`.
3. **Main container.** `max-width: 1200px; margin: 0 auto; padding: 28px 32px 64px; display: flex; flex-direction: column; gap: 28px` (on ≤600px padding 20px).
4. **Stats row.** `display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 16px`. On ≤960px use 2 columns. Four white cards, padding 20px, column gap 8px, each with a label (13px muted), a value (28px/600) and a note (13px):
   - "Balance due" — `fmtMoney(balanceDue)`. Note: `"{n} invoice(s) awaiting payment"` in `#8A5100` when n > 0, else "All invoices paid" in `#1C6B43`.
   - "Open work orders" — `activeCount`. Note: "Nothing in progress" if 0, else `"{n} in progress"`.
   - "Completed" — `completedCount`. Note: "This property".
   - "Last payment" — the short date (`Aug 13`) of the most recent paid invoice date, or "—". Note: the full date with year, or "No payments yet".
5. **Two columns.** A flex row with wrap and gap 24px.
   - **Main** (`flex: 999 1 560px; min-width: 0`):
     - If there are standalone estimates: a white card titled "Estimates awaiting your review" containing the existing `StandaloneEstimateCard`s.
     - Then a white card "Work orders" with a header row: h2 plus a small muted count ("8 total"). Inside:
       - an "In progress" group (only if any), with a group label row (12px/600 uppercase muted, padding 10px 20px, background `#FAF9FB`, top/bottom divider `#ECE9F1`)
       - a "Completed" group the same way
       - each group renders `renderTicket` rows stacked with no gap (the rows draw their own bottom divider, Task 2)
       - empty state: "No work orders yet for this property." centered, padding 32px, muted.
   - **Aside** (`flex: 1 1 340px; max-width: 400px; display: flex; flex-direction: column; gap: 24px`):
     - Card "Amount due":
       - h2, then the total `fmtMoney(balanceDue)` (32px/600)
       - then the existing payment components in the same order as today: standalone `SingleInvoicePaymentBanner`s, `ConsolidatedPaymentBanner`, ticket `SingleInvoicePaymentBanner`s
       - when nothing is pending, show instead a paid-state row: a check icon in a `#E7F4EC` circle and "All invoices are up to date" (14px/600 `#1C6B43`).
     - Card "Payment history" (only if there are paid items):
       - rows with title (14px), then "Inv 000388 · Aug 13, 2026" (12px muted), then a right-aligned "Paid" (13px/600 `#1C6B43`)
       - rows separated by a `#F0EEF3` divider, no divider on the last row
       - include paid consolidated invoices as rows titled `"Consolidated invoice"`.
6. **Mobile (≤960px).** Keep the `LandlordMobileTabs` behavior (Overview / Work orders / Payments) with the same sections:
   - overview = stats row (move the stats into the `overview` slot)
   - workOrders = main column
   - payments = aside

   The tab bar is white with a bottom border `#E6E3EC`, sticky at top 0, z-index 10. Tabs are 14px/600, muted when inactive, ink plus a 2px `#4A2080` bottom border when active. The badge has a `#4A2080` background and white 11px text. On desktop all three slots show; the stats row sits above the two columns. Make the slots work so that on desktop: stats first, full width; then the main and aside columns side by side. A workable approach: render the overview slot as a full-width row and wrap main and aside in the two-column flex row, all inside `.lp-tab-section` wrappers that use `display: contents` on desktop as today. Adjust `LandlordMobileTabs` markup if needed while keeping its props.

**Derived values to add** (above `return`, using existing variables):
- `pendingInvoicesAll`: the union of the standalone invoices with status `pending`/`overdue`, `standaloneUnpaid`, and `pendingConsolidated`.
- `balanceDue`: the sum of `Number(total)` over that union.
- `pendingCount`: its length.
- `lastPaidDate`: the max of the invoice dates among `paidHistoryItems` and `paidConsolidated`.
- `fmtMoney(n)`: `` `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` ``.

Remove the old purple sidebar, the gradient header, the header stats and their CSS. Keep the `@media print` rules updated so the tab bar, aside and actions are hidden when printing.

- [ ] Step 1: Load Instrument Sans in page.tsx: `import { Instrument_Sans } from 'next/font/google'`, `const instrument = Instrument_Sans({ subsets: ['latin'], weight: ['400','500','600','700'] })`, and apply `className={instrument.className}` on the root `<main>`. Check node_modules/next/dist/docs for next/font usage in this Next version first.
- [ ] Step 2: Implement the structure above.
- [ ] Step 3: Run `npx tsc --noEmit`, `npx eslint 'app/landlord/[token]'` and `npm run build`. All must pass with no new lint errors.
- [ ] Step 4: Commit `feat(landlord): new portal shell — header band, stats, two-column layout`.

### Task 2: Work order rows and detail modal

**Files:**
- Modify: `app/landlord/[token]/LandlordTicketCard.tsx`

**Row (the clickable summary).** It is no longer a separate card. It is a full-width row inside the "Work orders" card:
- `padding: 16px 20px; border-bottom: 1px solid #ECE9F1; background #fff`, hover background `#FAF9FB`
- it must be a real `<button type="button">` (`width: 100%`, `text-align: left`, `font: inherit`, no border except the bottom divider) that opens the modal; keep `setExpanded(true)`. Layout is a flex row with gap 16px, align center, wrap:
  - Left (flex 1, min-width 0):
    - title (15px/600 ink)
    - meta line (13px muted): `ticket.unit_number` (skip it if empty or "N/A"), then " · ", then the created date as `Dec 6, 2026`.
  - Thumbnails: up to 3 photos at 40×40, radius 6px, gap 4px, then "+N" (12px muted) when there are more. Hidden on ≤600px.
  - Invoice: if the ticket has an invoice (prefer `pendingInvoice`, else the first invoice), right-aligned: amount (14px/600) above "Inv {number}" (12px muted).
  - Status chip, in this order of preference:
    - pending invoice → "Due" (due colors), or "Overdue" (overdue colors) if overdue
    - else if the ticket has a paid invoice or `paidInvoiceNumber` → "Paid" (paid colors)
    - else the ticket status (completed → "Completed" paid colors; in_progress/dispatched → "In progress" in-progress colors; other → capitalized status in neutral `#F1EFF4` / `#3D3748`).
  - Drop the "View details ▼" text. Add a chevron-right icon (16px, muted) at the far right.

**Modal.**
- Overlay `rgba(28,23,38,.55)`. Panel white, radius 16px, `max-width: 760px`, padding 28px (20px on mobile).
- Panel header: title 24px/600, meta line 14px muted (same format as the row), the status chip, and a Close button (secondary style, "Close" with an x icon, `aria-label="Close"`).
- `role="dialog" aria-modal="true" aria-labelledby` on the panel, and close on Escape. Use a keydown listener added only while the modal is open and removed on close.
- Inside `detailContent`, restyle only:
  - section headings → 16px/600 ink with 8px bottom margin
  - the recommended-action box → background `#F6F5F8`, border `1px solid #ECE9F1`, radius 10px
  - estimate blocks → white, border `#E6E3EC`, radius 12px. Approve stays primary plum, Decline is secondary, "I have questions" is a text button in plum
  - estimate status chips → due/paid/overdue colors for pending/approved/rejected
  - invoice pay buttons → primary plum.
- Replace any emoji or ✓ glyph with an SVG or a word. Keep every form, hidden input, action and handler exactly.

- [ ] Step 1: Implement.
- [ ] Step 2: Run `npx tsc --noEmit`, `npx eslint 'app/landlord/[token]'` and `npm run build`.
- [ ] Step 3: Commit `feat(landlord): work order rows and calmer detail modal`.

### Task 3: Payment and estimate cards

**Files:**
- Modify: `app/landlord/[token]/SingleInvoicePaymentBanner.tsx`
- Modify: `app/landlord/[token]/ConsolidatedPaymentBanner.tsx` (rendering only, lines ~240–end; the PDF generator stays)
- Modify: `app/landlord/[token]/StandaloneEstimateCard.tsx`

**SingleInvoicePaymentBanner (`variant 'request'`).** These now sit inside the "Amount due" card, so each one is a bordered row block: `border: 1px solid #ECE9F1; border-radius: 10px; padding: 14px; margin-bottom: 10px`.
- Top row:
  - left: work order title (14px/600), then "Inv {number} · {Dec 6, 2026}" (12px muted)
  - right: amount (15px/600) and, under it, a status chip only when overdue.
- Then a full-width primary button:
  - if `paymentLink` → `<a>` "Pay {amount}" (plum, height 44px, radius 10px, white, with a card icon)
  - else the existing `startPay` button labelled "Pay {gross} by card" (busy: "Opening…"), also plum.
- Fee disclosure (no paymentLink only): 12px muted text "Includes a ${fee} card processing fee." with no colored box. The error stays in 12px `#B42318`.
- Breakdown toggle: a text button (13px/600 plum) "View breakdown (2 items)" with a chevron; the expanded list keeps its rows (13px), and the total row is "Total due" with the amount 15px/600. Remove the DM Serif Display font usage.
- `variant 'paid'`: a quiet row with the title, "Inv · date", the amount and a "Paid" chip.

**ConsolidatedPaymentBanner.** Same visual language: a bordered block titled "Combined invoice {number}", the amount, the list of covered work orders (13px rows with a divider), a primary Pay button (same logic as today), a secondary "Download PDF" button and the fee text as above. Keep all logic, state and the PDF function untouched.

**StandaloneEstimateCard.** A white card (border `#E6E3EC`, radius 12px, padding 20px):
- description (15px)
- amount (20px/600)
- status chip (pending → due colors "Awaiting approval", approved → paid colors, rejected → overdue colors)
- actions: Approve (primary plum), Decline (secondary), "I have questions" (text button plum)
- the question textarea uses the global input style, with a 10px radius.

Keep every form, hidden input and action.

- [ ] Step 1: Implement.
- [ ] Step 2: Run `npx tsc --noEmit`, `npx eslint 'app/landlord/[token]'` and `npm run build`.
- [ ] Step 3: Commit `feat(landlord): quieter payment and estimate cards`.
