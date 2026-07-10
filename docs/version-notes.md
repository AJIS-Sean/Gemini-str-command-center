# STR Command Center Handoff Notes

## Completed Phase Notes

These notes summarize the completed work through the current STR Command Center baseline so a new session can continue without relying on prior chat context.

### v0.8.4 - Reports Dynamic Period Selectors, Page Width Expansion, and Task Deletion Flow

This update introduces high-impact layout expansion, more precise and contextual date filter capabilities in the Reports engine, and a cleaner task-deletion workflow on the Calendar.

Key outcomes:

* **Reports Dynamic Period Selector**: Rewrote the period filters in the Reports dashboard. The selection dropdown now adapts dynamically to the active `Period Type` tab. When MTD is selected, it displays a dropdown of available months. When QTD is selected, it displays a dropdown of available quarters (e.g. Q1 2026). When YTD is selected, it displays a dropdown of available years.
* **Contextual Prior Period Label**: Added a dynamic calculation for the prior-period comparison column header. Instead of a generic "Prior Period" label, it now evaluates the selected period and displays exact names, such as "January 2026" (for MTD), "Q4 2025" (for QTD), or "2025" (for YTD).
* **Page Width Expansion**: Replaced maximum width constraints (`max-w-7xl` and `max-w-4xl`) with responsive edge-to-edge full width (`w-full`) across all core pages—including Reports, Cashflow, Hours, Expenses, and the main App container. This ensures dense operational tables utilize the entire desktop viewport.
* **Streamlined Task Deletion**: Simplified the calendar maintenance task delete interaction by refactoring the multi-click inline confirm UI to a native, direct browser confirmation prompt (`window.confirm`). This prevents cluttered states inside the edit task dialog and provides instant actionability.

### Post-v0.8.3 - Financial Reports + Cashflow Ledger

This update adds the first real financial reporting layer and a lightweight cashflow ledger for operating account tracking.

Reports are read-only and calculate P&L from bookings and expenses only. Labor/hours remain available elsewhere in the app but are not included in P&L calculations.

Reports key outcomes:

* Replaced the Reports placeholder with a compact executive dashboard.
* Added period filters for All periods, YTD, and individual months.
* Monthly/YTD P&L uses booking `start` month for income assignment.
* Income uses each eligible booking's `Est. Payout`.
* Cancelled bookings and blocked records are excluded from income.
* Expenses are grouped by expense date month.
* Added income, expenses, net, expense ratio, booking count, booked nights, and average payout per booked night.
* Added income by source, expenses by category, top expenses, booking income rows, and reconciliation warnings.
* Reconciliation warnings identify missing payouts, missing/invalid booking starts, missing expense amounts/categories, and expenses linked to unknown bookings.

Cashflow key outcomes:

* Added a top-level Cashflow route.
* Added Sheet-backed `Ledger` support using `Ledger!A:L`.
* Added system-managed Booking `Actual Payout` in `Bookings!AD`, populated from confirmed Ledger inflows by related Booking ID.
* Added ledger create, edit, and delete APIs guarded by Transaction ID row lookup.
* Added first-save Ledger tab/header bootstrap if the Sheet does not already contain the tab.
* Confirmed ledger transactions are the source of truth for running balances.
* Bookings and expenses generate suggested cashflow transactions, but suggestions do not affect balances until confirmed.
* Booking cashflow suggestions use booking `payoutDate`, not booking start date.
* Expense suggestions map Business Checking to checking outflows and Business Credit Card to card charges.
* Confirmed ledger entries hide matching booking/expense suggestions through related Booking ID and Expense ID.
* Financial reports use `Actual Payout` when present and fall back to `Est. Payout`.
* Added period, account, and status filters.
* Added add/edit/delete transaction modal workflow.

Operating accounts:

* `CapitalOne Operating Checking`
* `RBFCU Operating Checking`
* `Business Credit Card`

The prior `Operating Checking` account label is treated as `CapitalOne Operating Checking` for display, filters, and running balance calculations so older ledger rows continue to work after the rename.

Cashflow dashboard refinements:

* CapitalOne and RBFCU checking balances are shown as separate KPI cards.
* Business Credit Card is shown as balance owed.
* Running ledger table shows separate CapitalOne, RBFCU, and card owed running balances.
* Suggestions KPI acts as a button.
* Clicking Suggestions opens/closes a bottom suggested transactions drawer.
* Suggested transactions are no longer permanently shown in the main page column.
* Mobile viewport was checked for no document-level horizontal overflow.

Ledger tab mapping:

```text
A: Transaction ID
B: Date
C: Account
D: Type
E: Description
F: Inflow
G: Outflow
H: Related Booking ID
I: Related Expense ID
J: Transfer Account
K: Status
L: Notes
```

Validation:

* TypeScript lint passes.
* Validation tests pass.
* Cashflow route loads at `/cashflow`.
* Suggestions KPI opens and closes the bottom drawer.
* Existing `Operating Checking` rows display and calculate as CapitalOne.

### v0.4 - Booking Details + Related Records Validation

v0.4 established the app as a trustworthy read-only validation tool against real Google Sheet-backed data.

The main focus was making sure booking details, turnover records, tasks, calendar imports, and payout calculations were tied to real Sheet values rather than inferred or demo-style placeholders. Parser behavior was tightened so blank Sheet fields remain blank and display as `Not listed`, while explicit zero values such as `$0` are preserved correctly.

Key outcomes:

* Preserved the read-only `/api/data` behavior for the validation milestone.
* Removed invented fallback values such as fake task names, fake assignees, fake channels, and fake operational defaults.
* Centralized turnover matching logic across booking details, status banner readiness, and calendar turnover bars.
* Matched turnovers by booking ID first, checkout date second, and guest/date fallback third.
* Matched related tasks by booking ID or linked turnover ID.
* Matched calendar imports by matched booking ID or exact calendar UID.
* Aligned calendar and list views so both show the same eligible booking set.
* Kept cancelled and invalid rows out of active calendar/list views.
* Improved booking details modal readability while keeping the app read-only.
* Added validation tests for parser behavior, matching, filters, payout consistency, and related records.

Result: v0.4 gave us confidence that the app was accurately reflecting the live tracker before introducing any write workflows.

### v0.5 - Turnover Checklist Updates

v0.5 introduced the first controlled write workflow: updating turnover checklist fields in the Google Sheets `Turnovers` tab.

This was intentionally narrow. Booking records, tasks, expenses, hours, and calendar imports remain read-only. Writes are limited to linked turnover rows and precise checklist-related cells.

Key outcomes:

* Updated Google Sheets OAuth scope from read-only to write-capable Sheets access.
* Added write-scope awareness and reconnect messaging when needed.
* Added a focused turnover checklist update API.
* Writes target only the matched Turnovers row.
* Checklist writes are limited to columns `H:Q`.
* Optional issue flag and notes support were added without broad row overwrites.
* Booking data remains protected from mutation.
* Derived turnover bars remain visual and are not directly written as Sheet records.
* Added Save / Cancel behavior in the Turnover / Readiness modal.
* Save refreshes Sheet data, recalculates readiness, updates calendar bars, and updates the status banner.
* Save failure keeps the modal open and preserves local changes for retry.

Result: v0.5 safely moved the app from read-only validation into controlled operations, starting with the lowest-risk workflow: turnover readiness updates.

### App-Managed Turnover Generation

After v0.5, turnover generation was added so the app can keep the `Turnovers` tab aligned with eligible bookings.

For every eligible booking, the app now ensures a linked turnover exists using:

```text
TURN-{Booking ID}
```

Eligibility rules:

* Booking ID is present.
* Check-in and checkout dates are present.
* Booking status is not cancelled.
* Channel is not Owner Block or Blocked.

Sync behavior:

* Reads Bookings and Turnovers.
* Creates missing turnover rows.
* Updates only booking-derived turnover fields.
* Preserves manual turnover fields such as status, assignee, checklist items, issue flag, and notes.
* Cancelled linked bookings are marked as not required/cancelled rather than deleting turnover rows.
* Calendar imports do not create turnovers.

Result: Turnovers are now app-managed from Bookings, while manual operational fields remain protected.

### Automatic Turnover Sync

Turnover sync was improved so the user no longer needs to press a manual sync button after a new booking appears.

Key outcomes:

* Turnover sync now runs automatically during data refresh.
* New eligible bookings are picked up and linked turnovers are created.
* The app quietly refreshes data while visible and when no modal is open.
* Manual turnover fields continue to be preserved.
* No booking writes were introduced.

Result: The tracker now behaves more like a live operations board: new bookings naturally produce linked turnover records.

### Readiness Workflow Improvements

Several readiness UX and logic improvements were completed after the initial v0.5 write workflow.

Key outcomes:

* Final Ready Confirmed now acts as a shortcut that checks all checklist items and brings the turnover to 100%.
* The readiness card in the status banner can open the same editable Turnover / Readiness modal used by calendar turnover bars.
* Readiness updates from the banner write back to the same linked Turnovers row.
* The status banner now reflects the current relevant turnover checklist.
* Readiness indicators use green for 100% complete and yellow/orange for incomplete.
* Turnover bars are gray, with readiness/status indicators providing the color signal.
* The readiness status bar now displays 10 checklist segments and scales to the available card width.

Result: Readiness can now be inspected and updated from both the calendar turnover bar and the top status banner, using one consistent write path.

### Property Status + Time-Aware Decision Matrix

The status banner was updated to use a clearer decision matrix tied to Central Time.

Key outcomes:

* Property status now respects check-in time, not just calendar date.
* A guest arriving today does not make the property `Occupied` before the configured check-in time.
* Today's arrival messaging includes check-in time in CT.
* Status states now better distinguish vacant ready, turnover risk, guest arriving today, occupied, and upcoming stay conditions.
* Readiness and arrival countdown logic are now coordinated through a centralized decision helper.

Result: The top banner better reflects real-world operating status instead of date-only assumptions.

### Calendar + Turnover Visual Refinements

The calendar view received targeted refinements without changing the overall design.

Key outcomes:

* Turnover bars were changed to gray for visual consistency.
* Readiness indicators and percentages now carry the operational color signal.
* 100% readiness is green.
* Less than 100% readiness is yellow/orange.
* Hover summary popups now render above month banners and avoid being clipped at screen edges.
* Hover summaries were relabeled to read more naturally, such as `Turnover from [Guest Name]`.

Result: The calendar remains familiar, but operational signals are clearer and easier to scan.

### v0.8.3 - Mobile Calendar Optimization

v0.8.3 makes the calendar area usable on phone-sized screens without sideways scrolling.

Key outcomes:

* Header navigation wraps into a compact mobile layout while preserving the same major app routes.
* Property status KPI cards can collapse on mobile.
* Collapsed mobile status still shows three mini metrics: nights left, readiness, and check-in countdown.
* Calendar controls fit on mobile with icon-only Add Direct Booking and Refresh buttons.
* Calendar day headers and the calendar grid fit the mobile viewport without horizontal scrolling.
* Booking and turnover bars use tighter mobile spacing, labels, and heights.
* Footer occupancy summary is compressed on mobile.
* Reservation List view now uses stacked compact booking rows on mobile instead of the desktop table.
* Desktop List view keeps the full operational table.
* App scroll containers hide inactive scrollbars so mobile screen space is not consumed by scrollbar gutters.
* Hours and Expenses pages received matching mobile padding and overflow polish, without changing their data or write behavior.

Validation:

* TypeScript lint passes.
* Production build passes.
* Calendar and List views were checked at a 390px mobile viewport with no horizontal document overflow.

### v0.8.2 - Expense Edit/Delete

v0.8.2 streamlines the Expenses page and adds focused edit/delete support for expense rows.

Key outcomes:

* Expenses page summary now keeps only monthly and yearly expense totals.
* Expenses filters are compacted into a single-row control strip on desktop.
* Expense rows can be edited with precise updates to columns `B:H` and `J`.
* Expense ID in column `A` and derived Tax Category in column `I` are not edited by the app.
* Expense rows can be deleted by removing the matched `Expenses` row after lookup by Expense ID.
* Add Expense still writes app-entered values to `Expenses!A:H` and writes Notes directly to `J` when present.

### v0.8.1 - Hours and Expense Logging

v0.8.1 enabled append-only write support for the Hours and Expenses pages.

Key outcomes:

* Added `POST /api/hours`.
* Added `POST /api/expenses`.
* Hours entries append only to `Hours!A:I`.
* Expense entries append only to `Expenses!A:H`, with Notes written directly to column `J` when present.
* The app does not write Tax Category; column `I` is reserved for spreadsheet-derived values.
* Existing Hours and Expenses rows are not edited, deleted, cleared, or overwritten.
* Hours entries validate date, person, category, and positive decimal hours.
* Expense entries validate date, vendor, category, positive amount, and payment method.
* Add Hours and Add Expense modals now save when Google Sheets write scope is available.
* Save success refreshes Sheet data and returns the generated entry ID.
* Reconnect messaging is shown when write scope is unavailable.

### v0.8 - Hours and Expense Pages

v0.8 adds read-only operational pages for owner/operator participation hours and STR expenses.

Key outcomes:

* Added compact header navigation routes for Calendar, Tasks, Hours, Expenses, and Reports.
* Added `/hours` page backed by the `Hours` tab.
* Added `/expenses` page backed by the `Expenses` tab.
* Hours page shows monthly/yearly totals, Sean and Anneza month totals, most common category, filters, and a clean hours table.
* Expenses page shows monthly/yearly totals, largest monthly expense, most common category, filters, receipt links, and a clean expense table.
* Empty fields display as `Not listed`.
* Decimal hours such as `0.25`, `0.5`, and `1.25` are supported for display and summaries.
* Expense amounts format as currency.
* Add Hours and Add Expense modals were design-ready, but save was disabled with write-support-coming-next notes.
* No Hours or Expenses write workflow was added in this phase.

Hours tab mapping:

```text
A: Entry ID
B: Date
C: Person
D: Category
E: Hours
F: Related Booking ID
G: Related Task ID
H: Description
I: Notes
```

Expenses tab mapping:

```text
A: Expense ID
B: Date
C: Vendor
D: Category
E: Amount
F: Payment Method
G: Related Booking ID
H: Receipt Link
I: Tax Category (spreadsheet-derived, not app-written)
J: Notes
```

### v0.7.1 - Booking Create/Edit Guardrails

v0.7.1 tightens booking writes before Hours and Expenses work begins.

* Replaced generic booking creation with Direct booking creation only.
* Airbnb and VRBO booking creation removed from the app.
* Direct bookings can be created from the app.
* Direct booking creation writes only to `Bookings!A:U`.
* Booking ID is locked after creation for all booking sources.
* Direct bookings can be edited only in allowed input columns B:U.
* Airbnb and VRBO bookings can be edited only in allowed input columns C:U.
* App never writes to formula/system columns V:AC.
* Booking edits use precise cell updates.
* Existing turnover checklist writes remain intact.
* Existing app-managed turnover sync remains intact.

### v0.7 - Append-Only Guest Booking Creation

v0.7 adds the first Booking write workflow as a tightly scoped append-only creation flow for guest bookings.

Key outcomes:

* Preserved the v0.5 visual baseline and calendar-first layout.
* Added append-only guest booking creation into `Bookings!A:AC` for Manual/Direct, Airbnb, and VRBO.
* Booking IDs are suggested as `MAN-YYYYMMDD-###`, `AIR-YYYYMMDD-###`, or `VRB-YYYYMMDD-###`, remain editable, and are uniqueness-validated before append.
* New guest bookings capture essential stay fields plus payout/fee fields.
* Existing Booking rows remain protected from edit, delete, reorder, clear, and overwrite actions.
* Owner/maintenance block creation remains out of scope.
* Kept linked Turnovers checklist readiness as the only turnover readiness write workflow.
* Confirmed task, expense, hour, and calendar import writes remain out of scope.
* Retained automatic app-managed turnover sync from eligible Bookings rows using `TURN-{Booking ID}`.
* Retained readiness edits from the turnover modal and top status banner.
* Retained Final Ready Confirmed as the 100% readiness shortcut.
* Retained 10-segment readiness progress, gray turnover bars, and green/yellow readiness indicators.
* Retained Central Time property status logic and clamped hover summaries.
* Aligned the fallback Sheet ID with the documented production tracker.

Result: v0.7 permits append-only guest booking creation and linked turnover readiness writes, while block creation, broader edit/delete, and operational write workflows remain intentionally deferred.

### Current Baseline

The app now supports:

* Live Google Sheets connection.
* Calendar-first STR command center layout.
* Compact header navigation for Calendar, Tasks, Hours, Expenses, Reports, and Settings.
* Booking/list consistency.
* Sheet-backed booking details.
* Linked turnover records.
* Automatic turnover generation from eligible bookings.
* Direct/Manual booking creation.
* Guarded booking edits for Direct, Airbnb, and VRBO records.
* Append-only Hours logging.
* Expense add/edit/delete support with protected derived Tax Category.
* Controlled turnover checklist writes.
* Readiness updates from calendar bars and the status banner.
* Time-aware property status in Central Time.
* Payout totals based on estimated payout.
* Hours page from `Hours!A:I` with append-only add support.
* Expenses page from `Expenses!A:J` with add/edit/delete support that leaves derived Tax Category untouched.
* Read-only protection for existing bookings, tasks, expenses, hours, and calendar imports.

The app remains desktop-first and operationally focused, with no unrelated write workflows added.

## Current Version

**v0.8.4 - Reports Refinements & Full-Width Layouts**

## Current State

The app is now an STR Command Center connected to the Google Sheet through Google OAuth, with controlled write workflows for Direct booking creation, guarded booking edits, append-only Hours logging, expense add/edit/delete support, app-managed turnover sync, and linked turnover checklist rows. Calendar and List views include mobile-optimized layouts that avoid sideways scrolling.

The current app should be treated as the v0.8.4 baseline. Task data, calendar imports, formula/system booking columns, Booking IDs, derived turnover bars, existing Hours rows, and the derived Expense Tax Category column remain protected from broad writes.

## Current Capabilities

* App connects to Google Sheets through Google OAuth.
* OAuth now requests the full Sheets scope required for booking and turnover checklist updates.
* Users with older read-only tokens may need to disconnect and reconnect Google Sheets.
* Runtime mock/sample booking data has been removed.
* App uses live Sheet data states:

  * loading
  * connected
  * auth-required
  * config-error
  * load-error
  * empty
* Header navigation includes Calendar, Tasks, Hours, Expenses, Reports, and Settings.
* Calendar renders live Sheet-backed bookings.
* Direct/Manual guest bookings can be appended to the `Bookings` tab from the Add Direct Booking modal.
* Airbnb and VRBO bookings are created outside the app through tracker/import workflows.
* Direct booking creation appends exactly one `Bookings!A:U` row and does not write formula/system columns `V:AC`.
* Booking creation keeps `B: Channel` fixed to Manual/Direct and does not write `X: Source`.
* Booking creation calculates `G: Nights` checkout-exclusively from check-in and checkout dates.
* Booking ID is locked after creation for all booking sources.
* Direct bookings can be edited only in allowed input columns `B:U`.
* Airbnb and VRBO bookings can be edited only in allowed input columns `C:U`.
* Booking edits use precise cell updates and never write `Bookings!V:AC`.
* Booking bars use `Est. Payout` from the Sheet as the right-side chip.
* Monthly estimated payout totals use `Est. Payout`, not gross booking revenue.
* Occupancy remains checkout-exclusive.
* Calendar bars visually reflect bookings without changing occupancy logic.
* Derived turnover bars are created visually after eligible guest bookings based on checkout date.
* Derived turnover bars are not written to Google Sheets.
* Turnover bars align with booking bars and visually block reset days.
* Turnover bars link to readiness where possible and show a compact readiness indicator.
* Booking details remain centered modals.
* Linked turnover readiness checklists can be updated from the centered Turnover / Readiness modal.
* Turnover checklist writes are limited to the matched `Turnovers` row.
* Checklist writes update only columns `H:Q`, plus calculated `F: Status`, optional `R: Issue Flag`, and optional `S: Notes`.
* Save refreshes Sheet data and updates readiness indicators.
* Missing app-managed linked Turnovers rows are created automatically from eligible Bookings.
* Manually-created unmatched turnover rows remain protected from readiness writes unless they are linked to a derived turnover.
* Managed turnover IDs use `TURN-{Booking ID}`.
* Turnover sync updates booking-derived fields only: Booking ID, Guest Name, Checkout Date, Next Check-in, Source Status, and Last Synced.
* Turnover sync preserves manual status, assignment, checklist, issue flag, and notes fields on existing rows.
* Booking delete, reorder, clear, and broad overwrite actions remain disabled or absent.
* Hours page reads `Hours!A:I`, calculates compact summaries, filters entries, and displays hours rows.
* Add Hours modal appends new rows to `Hours!A:I` when write scope is available.
* Expenses page reads `Expenses!A:J`, calculates compact summaries, filters expenses, and displays receipt links where present.
* Add Expense modal appends app-entered values to `Expenses!A:H` and writes Notes to `J` when write scope is available.
* Expense rows can be edited with precise updates to `B:H` and `J`; Expense ID and derived Tax Category are not edited by the app.
* Expense rows can be deleted by removing the matched `Expenses` row after lookup by Expense ID.
* Calendar and List views are optimized for phone-sized screens without horizontal page scrolling.
* Property KPI cards can collapse on mobile while preserving compact mini metrics.
* App scroll containers hide inactive scrollbars to preserve mobile space.
* No mobile/PWA, email parsing, ICS parsing, booking delete, task writes, or hours edit/delete workflows have been added.

## Current Visual Direction

Preserve the current visual baseline:

* Dark navy header
* `STR Command Center` title
* `Sheets Live` status badge
* Compact KPI/status banner
* Channel filters
* Calendar/List toggle
* Calendar-first layout
* Month headers
* Multi-day booking bars
* Est. payout chips on booking bars
* Derived gray turnover bars
* Footer occupancy/payout summary
* Centered booking detail modals

Do not redesign the app unless specifically requested. Future work should refine and extend this design.

## Data Source

Primary backend is the Google Sheet:

**STR Command Center - Phase 1 Tracker**

Sheet ID:

```text
1jPp9nHjCHOE_Xo-KHjYtoOrLsPZkBiMkdhq_ywISlg8
```

Current app uses Google OAuth user credentials, not a service account key.

OAuth now requests:

```text
https://www.googleapis.com/auth/spreadsheets
```

This is required for the booking append and turnover checklist update workflows.

## Important Sheet Tabs

The app expects these tabs:

* `Bookings`
* `Turnovers`
* `Calendar Imports`
* `Tasks`
* `Reports`
* `Settings`

## Bookings Tab Mapping

```text
A: Booking ID
B: Channel
C: Guest Name
D: Phone Number
E: Check-in
F: Checkout
G: Nights
H: Guest Count
I: Pets
J: Booking Status
K: Gross Booking Revenue
L: Cleaning Fee
M: Additional Guest Fee
N: Pet Fee
O: Early Check-In Fee
P: Late Checkout Fee
Q: Platform Fee
R: Est. Payout
S: Payout Date
T: Payment Status
U: Notes
V: Calendar UID
W: Source Email Link
X: Source
Y: Reconciliation Status
Z: Data Completeness
AA: Last Calendar Sync
AB: Last Email Sync
AC: Conflict Notes
```

## Key Business Logic

### Occupancy

Occupancy remains checkout-exclusive:

```text
date >= checkIn && date < checkout
```

Checkout day does not count as a guest occupied night.

### Revenue

Estimated payout totals should use:

```text
Bookings!R: Est. Payout
```

Do not use gross booking revenue for estimated payout totals.

If `Est. Payout` is blank, show `Not listed` at the booking level and treat as zero in monthly totals unless a future fallback rule is explicitly defined.

### Derived Turnover Bars

Derived turnover bars are visual-only.

For each eligible booking:

```text
turnoverStart = booking.checkout
turnoverEnd = booking.checkout + 1 day
```

Derived turnover bars:

* appear after eligible guest bookings
* visually block the reset day
* link to readiness where possible
* are not written to Google Sheets
* do not count toward payout
* do not count as guest occupied nights

## Current Known Good Behavior

* Cynthia Salisbury and Latasha McIntyre booking/turnover spacing has been balanced.
* Turnover bars now sit visually with booking bars, not as separate lower task pills.
* `TO` circle was removed.
* Turnover bar uses a compact readiness indicator.
* Calendar and footer use estimated payout language.
* The app is stable as a read-only calendar foundation.

## Known Next Steps

### v0.4 - Booking Details + Related Records Validation

Focus:

1. Validate booking details modal against real Sheet data.
2. Confirm related Turnovers display correctly.
3. Confirm related Tasks display correctly.
4. Confirm related Calendar Imports and reconciliation fields display correctly.
5. Ensure empty fields show `Not listed`, not invented values.
6. Confirm no demo/PMS/Tahoe/generated data remains.
7. Confirm calendar and list view use the same booking set.
8. Confirm month header and footer payout totals match.
9. Confirm current stay, next stay, arrival countdown, and readiness logic work with live data.

Do not add write actions in v0.4 unless the validation pass is complete.

### v0.5 - Turnover Checklist Updates

First write feature is turnover checklist updates.

Why this first:

* Operationally useful
* Lower risk than editing bookings
* Already connected to turnover bars
* Easy to validate against the `Turnovers` tab
* Creates the foundation for readiness tracking

Implemented turnover write scope:

* Allow checking/unchecking turnover checklist items.
* Write updates back to the `Turnovers` tab only.
* Update `F: Status` from readiness state:

  * `Not Started`
  * `In Progress`
  * `Complete`
  * `Blocked`

* Optionally update `R: Issue Flag` and `S: Notes`.
* Preserve booking rows.
* Do not add booking write actions.
* Keep all writes explicit and confirmed.
* Do not create new turnover rows.
* Do not write derived turnover bars to Sheets.

v0.5 summary:

* Added first Google Sheets write workflow.
* Turnover checklist items can be updated from the app.
* Writes are limited to linked Turnovers rows.
* Added app-managed Turnovers generation from eligible Bookings.
* Missing managed turnovers are created with `TURN-{Booking ID}` and default status `Scheduled`.
* Existing managed turnovers preserve manual fields while booking-derived fields sync from Bookings.
* Booking rows remain read-only.
* Derived turnover bars remain visual-only.
* Readiness indicators update after save.
* App remains desktop-first.
* No booking/task/expense/hour write workflows added yet.

### Later Write Actions

After turnover writes, guarded Direct booking create/edit, append-only Hours logging, and expense add/edit/delete:

1. Add task creation/update.
2. Add hours edit/delete workflow if needed.
3. Add expense reporting/reconciliation workflow if needed.
4. Add owner/maintenance block creation.
5. Add booking delete/cancel workflow.
6. Add broader reconciliation/import review workflows.
7. Add calendar import / ICS processing.
8. Add email parsing.
9. Add mobile/PWA.

## Recommended Next Chat Starting Prompt

Use this prompt to continue in a new chat:

```text
We are continuing work on my STR Command Center app.

Current version is v0.8.4 - Reports Refinements & Full-Width Layouts.

The app is a desktop-first STR calendar connected to Google Sheets through Google OAuth. It renders live bookings, uses Est. Payout for booking chips and monthly payout totals, keeps occupancy checkout-exclusive, and creates visual-only derived turnover bars after bookings. Direct/Manual guest bookings can be created through an append-only `Bookings!A:U` workflow. Booking IDs are locked after creation. Direct bookings can be edited only in allowed input columns `B:U`, and Airbnb/VRBO bookings can be edited only in allowed input columns `C:U`. Booking create/edit flows never write formula/system columns `V:AC`. Linked turnover records are generated automatically from eligible Bookings rows using TURN-{Booking ID}. Linked turnover checklists can be updated back to the Turnovers tab only. Hours and Expenses pages read their Sheet tabs. Hours are append-only. Expenses support add/edit/delete while leaving the derived Tax Category column untouched.

The current baseline includes automatic turnover sync, editable readiness from the turnover modal and top status banner, Final Ready Confirmed as a 100% shortcut, 10-segment readiness progress in the banner, gray turnover bars with green/yellow readiness indicators, Central Time property status logic, and clamped hover summaries that should stay above month banners and screen edges.

The Reports dashboard has dynamic selectors for Month/Quarter/Year depending on the period selection (MTD/QTD/YTD) and displays precise prior period labels. The main viewports (Reports, Cashflow, Hours, Expenses, and general layouts) use w-full edge-to-edge widths. Calendar task deletion is streamlined via a direct confirmation alert dialog.

The visual baseline should be preserved: dark navy header, Sheets Live badge, compact KPI banner, calendar-first layout, channel filters, centered modals, booking bars with payout chips, and gray turnover bars.

Next milestone should build from this v0.8.4 baseline after offline production workflow testing.

Please preserve the current visual baseline and keep booking delete, owner/maintenance block creation, task writes, and Hours edit/delete workflows out of scope unless explicitly requested. Booking writes are limited to Direct booking creation, safe input-field edits, and protected precise cell updates. Hours writes are append-only. Expense writes are limited to add/edit/delete on the Expenses tab, with Tax Category left to spreadsheet formulas.
```

## Do Not Do Yet

Do not add these until explicitly requested:

* Booking delete/reorder/overwrite workflows
* Owner/maintenance block creation
* Expense writes
* Hours writes
* Task writes
* ICS parsing
* Email parsing
* Guest messaging
* Mobile/PWA
* Native macOS/iOS app
* Firebase/Firestore/Supabase
* Multi-property support
