# STR Command Center

Desktop-first short-term rental calendar connected to Google Sheets through Google OAuth.

Current version: **v0.8.3 - Mobile Calendar Optimization**

## Current Scope

The app renders live Sheet-backed bookings, estimated payout chips/totals, checkout-exclusive occupancy, visual-only derived turnover bars, linked turnover readiness checklists, owner/operator hours, and STR expense records. The calendar and reservation list now include optimized mobile layouts that avoid sideways scrolling.

The allowed write workflows are:

* Direct/Manual booking creation into `Bookings!A:U`
* guarded booking edits using precise cell updates
* append-only Hours logging into `Hours!A:I`
* Expense logging, editing, and deleting in the `Expenses` tab, leaving Tax Category derived in the sheet
* linked Turnovers checklist readiness updates
* app-managed Turnovers sync from eligible Bookings rows using `TURN-{Booking ID}`
* Google Sheets auth disconnect

Operational pages are available for:

* Hours from the `Hours` tab
* Expenses from the `Expenses` tab

Hours add modals append new rows only. Expenses support add, edit, and delete while leaving derived Tax Category untouched.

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
