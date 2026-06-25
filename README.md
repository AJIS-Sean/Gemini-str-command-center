# STR Command Center

Desktop-first short-term rental calendar connected to Google Sheets through Google OAuth.

Current version: **v0.7 - Append-Only Guest Booking Creation**

## Current Scope

The app renders live Sheet-backed bookings, estimated payout chips/totals, checkout-exclusive occupancy, visual-only derived turnover bars, and linked turnover readiness checklists.

The only allowed write workflows are:

* append-only guest booking creation for Manual/Direct, Airbnb, and VRBO into `Bookings!A:AC`
* linked Turnovers checklist readiness updates
* app-managed Turnovers sync from eligible Bookings rows using `TURN-{Booking ID}`
* Google Sheets auth disconnect

Booking edit/delete, owner/maintenance block creation, task, expense, hour, calendar import, and derived turnover bar writes remain out of scope.

## Run Locally

Prerequisites: Node.js.

1. Install dependencies:
   `npm install`
2. Configure Google OAuth and Sheet environment values:
   `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, and optionally `GOOGLE_SHEET_ID`
3. Run the app:
   `npm run dev`

The default Sheet ID is the documented production tracker fallback in `server.ts`.
