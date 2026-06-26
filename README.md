# STR Command Center

Desktop-first short-term rental calendar connected to Google Sheets through Google OAuth.

Current version: **v0.7.1 - Booking Create/Edit Guardrails**

## Current Scope

The app renders live Sheet-backed bookings, estimated payout chips/totals, checkout-exclusive occupancy, visual-only derived turnover bars, and linked turnover readiness checklists.

The allowed write workflows are:

* Direct/Manual booking creation into `Bookings!A:U`
* guarded booking edits using precise cell updates
* linked Turnovers checklist readiness updates
* app-managed Turnovers sync from eligible Bookings rows using `TURN-{Booking ID}`
* Google Sheets auth disconnect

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
