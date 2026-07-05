# STR Command Center

Desktop-first short-term rental calendar connected to Google Sheets through Google OAuth.

Current version: **v0.8.3 plus financial reports and cashflow ledger updates**

## Current Scope

The app renders live Sheet-backed bookings, estimated payout chips/totals, checkout-exclusive occupancy, visual-only derived turnover bars, linked turnover readiness checklists, owner/operator hours, STR expense records, read-only financial reports, and a lightweight cashflow ledger. The calendar and reservation list include optimized mobile layouts that avoid sideways scrolling.

The allowed write workflows are:

* Direct/Manual booking creation into `Bookings!A:U`
* System-managed Actual Payout updates into `Bookings!AD` from confirmed Ledger inflows
* guarded booking edits using precise cell updates
* append-only Hours logging into `Hours!A:I`
* Expense logging, editing, and deleting in the `Expenses` tab, leaving Tax Category derived in the sheet
* Ledger transaction add/edit/delete support in the `Ledger` tab for confirmed cashflow activity
* linked Turnovers checklist readiness updates
* app-managed Turnovers sync from eligible Bookings rows using `TURN-{Booking ID}`
* Google Sheets auth disconnect

Operational pages are available for:

* Hours from the `Hours` tab
* Expenses from the `Expenses` tab
* Reports from Bookings and Expenses, excluding labor
* Cashflow from confirmed Ledger rows plus unconfirmed booking/expense suggestions

Hours add modals append new rows only. Expenses support add, edit, and delete while leaving derived Tax Category untouched. Cashflow balances come only from confirmed ledger rows; booking and expense suggestions remain suggestions until confirmed.

Financial reporting:

* Reports supports All periods, YTD, and individual month filters.
* P&L income uses eligible booking `Actual Payout` when available, falling back to `Est. Payout`, assigned by booking start month.
* P&L expenses use expense date month.
* Labor/hours are excluded from Reports P&L.

Cashflow ledger:

* Operating accounts are `CapitalOne Operating Checking`, `RBFCU Operating Checking`, and `Business Credit Card`.
* Older `Operating Checking` ledger rows are treated as `CapitalOne Operating Checking`.
* Booking payout suggestions use booking payout date.
* Suggestions are opened from the Suggestions KPI card in a bottom drawer.

Mobile polish:

* Header navigation, KPI cards, calendar controls, calendar grid, and footer compact for phone-sized screens.
* Property KPI cards can collapse on mobile while keeping three mini metrics visible.
* Mobile calendar grid fits the viewport without horizontal scrolling.
* Mobile reservation list uses compact booking rows instead of the desktop table.
* App scroll containers hide inactive scrollbars to preserve usable space.

Booking guardrails:

* Airbnb and VRBO bookings cannot be created in the app.
* Booking ID is locked after creation for all booking sources.
* Direct bookings can be edited only in allowed input columns `B:U`.
* Airbnb and VRBO bookings can be edited only in allowed input columns `C:U`.
* Formula/system-managed columns `V:AC` are never written by booking create/edit flows.

Booking delete, owner/maintenance block creation, task, expense, hour, calendar import, and derived turnover bar writes remain out of scope.

## Run Locally

Prerequisites: Node.js.

1. Install dependencies:
   `npm install`
2. Configure Google OAuth and Sheet environment values:
   `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`, and optionally `GOOGLE_SHEET_ID`
3. Run the app:
   `npm run dev`

The default Sheet ID is the documented production tracker fallback in `server.ts`.
