import express from "express";
import path from "path";
import { google } from "googleapis";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import {
  parseBookingRow,
  parseCalendarImportRow,
  parseExpenseRow,
  parseHourRow,
  parseLedgerRow,
  parseCurrency,
  parseSettingsRows,
  parseTaskRow,
  parseTurnoverRow,
  normalizeHeader,
  validateHeaders
} from "./src/sheetParsing";
import { Booking, SheetWarning, Turnover, TurnoverChecklistKey, TurnoverChecklistPatch } from "./src/types";
import { calculateTurnoverStatus, TURNOVER_CHECKLIST_ITEMS } from "./src/turnoverUtils";
import { BookingCreateInput, detectBookingEditSource, validateBookingCreateInput, validateBookingEditInput } from "./src/bookingCreation";
import { validateExpenseCreateInput, validateExpenseEditInput, validateHoursCreateInput, validateHoursEditInput, validateLedgerCreateInput, validateLedgerEditInput, validateTaskCreateInput, validateTaskEditInput } from "./src/operationsLogging";
import { calculateActualPayoutsByBooking, normalizeBookingId } from "./src/actualPayouts";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json());

const SHEETS_WRITE_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const SHEET_ID = process.env.GOOGLE_SHEET_ID || "1jPp9nHjCHOE_Xo-KHjYtoOrLsPZkBiMkdhq_ywISlg8";
const ACTUAL_PAYOUT_HEADER = "Actual Payout";

const CHECKLIST_COLUMN_MAP: Record<TurnoverChecklistKey, string> = {
  bedsReset: "H",
  bathroomsCleaned: "I",
  kitchenCleaned: "J",
  floorsCleaned: "K",
  trashRemoved: "L",
  suppliesRestocked: "M",
  linensTowelsChecked: "N",
  thermostatChecked: "O",
  entryAccessConfirmed: "P",
  finalReadyConfirmed: "Q"
};

function hasWriteScope(tokens: any): boolean {
  return String(tokens?.scope || "").split(/\s+/).includes(SHEETS_WRITE_SCOPE);
}

function jsonError(res: any, status: number, code: string, message: string) {
  return res.status(status).json({ success: false, code, error: message });
}

function rowNumberFromUpdatedRange(updatedRange?: string | null): number | undefined {
  const match = String(updatedRange || "").match(/![A-Z]+(\d+):/);
  return match ? Number(match[1]) : undefined;
}

function isBlockedBooking(booking: Booking): boolean {
  const channel = String(booking.channel || "").toLowerCase();
  return booking.source === "blocked" ||
    channel.includes("owner block") ||
    channel === "blocked" ||
    channel.includes("blocked");
}

function isTurnoverEligibleBooking(booking: Booking): boolean {
  return Boolean(booking.id && booking.start && booking.end) &&
    booking.status !== "cancelled" &&
    !isBlockedBooking(booking);
}

function managedTurnoverId(booking: Booking): string {
  return `TURN-${booking.id}`;
}

function nextCheckInForBooking(booking: Booking, bookings: Booking[]): string {
  const upcoming = bookings
    .filter(candidate => isTurnoverEligibleBooking(candidate) && candidate.start >= booking.end && candidate.id !== booking.id)
    .sort((a, b) => new Date(`${a.start}T00:00:00`).getTime() - new Date(`${b.start}T00:00:00`).getTime());
  return upcoming[0]?.start || "";
}

function isSafeManagedStatus(status: string): boolean {
  const normalized = status.trim().toLowerCase();
  return normalized === "" ||
    normalized === "scheduled" ||
    normalized === "not required" ||
    normalized === "cancelled";
}

function buildManagedTurnoverRow(booking: Booking, bookings: Booking[], syncedAt: string): string[] {
  return [
    managedTurnoverId(booking),
    booking.id,
    booking.guest,
    booking.end,
    nextCheckInForBooking(booking, bookings),
    "Scheduled",
    "",
    "FALSE",
    "FALSE",
    "FALSE",
    "FALSE",
    "FALSE",
    "FALSE",
    "FALSE",
    "FALSE",
    "FALSE",
    "FALSE",
    "FALSE",
    "",
    booking.status,
    syncedAt
  ];
}

function buildManagedTurnoverRowFromExisting(booking: Booking, bookings: Booking[], existing: Turnover | undefined, syncedAt: string): string[] {
  return [
    managedTurnoverId(booking),
    booking.id,
    booking.guest,
    booking.end,
    nextCheckInForBooking(booking, bookings),
    existing?.status || "Scheduled",
    existing?.assignedTo || "",
    existing?.bedsReset ? "TRUE" : "FALSE",
    existing?.bathroomsCleaned ? "TRUE" : "FALSE",
    existing?.kitchenCleaned ? "TRUE" : "FALSE",
    existing?.floorsCleaned ? "TRUE" : "FALSE",
    existing?.trashRemoved ? "TRUE" : "FALSE",
    existing?.suppliesRestocked ? "TRUE" : "FALSE",
    existing?.linensTowelsChecked ? "TRUE" : "FALSE",
    existing?.thermostatChecked ? "TRUE" : "FALSE",
    existing?.entryAccessConfirmed ? "TRUE" : "FALSE",
    existing?.finalReadyConfirmed ? "TRUE" : "FALSE",
    existing?.issueFlag ? "TRUE" : "FALSE",
    existing?.notes || "",
    booking.status,
    syncedAt
  ];
}

function isEmptyTurnoverSlot(row: any[] | undefined): boolean {
  if (!row) return true;
  return [0, 1, 2, 3, 4].every(index => !String(row[index] || "").trim());
}

function parseSheetRows<T>(rows: any[][] | undefined, parser: (row: string[], idx: number) => T): T[] {
  return (rows || []).slice(1).map((row, idx) => parser(row as string[], idx));
}

type SheetsClient = ReturnType<typeof google.sheets>;

async function getSheetIdByTitle(sheets: SheetsClient, title: string): Promise<number | undefined> {
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId: SHEET_ID,
    fields: "sheets.properties(sheetId,title)"
  });
  return metadata.data.sheets?.find(sheet => sheet.properties?.title === title)?.properties?.sheetId ?? undefined;
}

async function ensureLedgerSheet(sheets: SheetsClient) {
  const existingSheetId = await getSheetIdByTitle(sheets, "Ledger");
  if (existingSheetId !== undefined) return;
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SHEET_ID,
    requestBody: {
      requests: [
        {
          addSheet: {
            properties: {
              title: "Ledger"
            }
          }
        }
      ]
    }
  });
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: "Ledger!A1:L1",
    valueInputOption: "USER_ENTERED",
    requestBody: {
      values: [[
        "Transaction ID",
        "Date",
        "Account",
        "Type",
        "Description",
        "Inflow",
        "Outflow",
        "Related Booking ID",
        "Related Expense ID",
        "Transfer Account",
        "Status",
        "Notes"
      ]]
    }
  });
}

async function ensureBookingActualPayoutHeader(sheets: SheetsClient) {
  const headerResult = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: "Bookings!AD1",
  });
  const currentHeader = String(headerResult.data.values?.[0]?.[0] || "");
  if (normalizeHeader(currentHeader) === normalizeHeader(ACTUAL_PAYOUT_HEADER)) return;

  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: "Bookings!AD1",
    valueInputOption: "USER_ENTERED",
    requestBody: {
      values: [[ACTUAL_PAYOUT_HEADER]]
    }
  });
}

async function syncActualPayoutsFromLedger(sheets: SheetsClient): Promise<{ updated: number }> {
  await ensureBookingActualPayoutHeader(sheets);

  const [bookingsResult, ledgerResult] = await Promise.all([
    sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Bookings!A:AD",
    }),
    sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Ledger!A:L",
    })
  ]);

  const bookingRows = bookingsResult.data.values || [];
  const ledgerRows = ledgerResult.data.values || [];
  const ledger = parseSheetRows(ledgerRows, parseLedgerRow);
  const actualPayouts = calculateActualPayoutsByBooking(ledger);
  const data: { range: string; values: string[][] }[] = [];

  bookingRows.slice(1).forEach((row, index) => {
    const bookingId = normalizeBookingId(String(row[0] || ""));
    if (!bookingId) return;

    const rowNumber = index + 2;
    const nextValue = actualPayouts.has(bookingId)
      ? String(Math.round((actualPayouts.get(bookingId)! + Number.EPSILON) * 100) / 100)
      : "";
    const currentValue = parseCurrency(String(row[29] || ""));
    const currentComparable = currentValue === undefined
      ? ""
      : String(Math.round((currentValue + Number.EPSILON) * 100) / 100);

    if (currentComparable !== nextValue) {
      data.push({
        range: `Bookings!AD${rowNumber}`,
        values: [[nextValue]]
      });
    }
  });

  if (data.length > 0) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data
      }
    });
  }

  return { updated: data.length };
}

interface TurnoverSyncSummary {
  created: number;
  updated: number;
  moved: number;
  cancelled: number;
  skippedIneligible: number;
  duplicates: string[];
  syncedAt: string;
}

async function syncManagedTurnovers(sheets: SheetsClient): Promise<TurnoverSyncSummary> {
  const [bookingsResult, turnoversResult] = await Promise.all([
    sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Bookings!A:U",
    }),
    sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Turnovers!A:U",
    })
  ]);

  const bookingRows = bookingsResult.data.values || [];
  const turnoverRows = turnoversResult.data.values || [];
  const bookings = parseSheetRows(bookingRows, parseBookingRow)
    .filter(booking => booking.id && booking.start && booking.end);
  const turnovers = parseSheetRows(turnoverRows, parseTurnoverRow);
  const syncedAt = new Date().toISOString();

  const turnoversById = new Map<string, Turnover[]>();
  turnovers.forEach(turnover => {
    if (!turnover.turnoverId) return;
    const list = turnoversById.get(turnover.turnoverId) || [];
    list.push(turnover);
    turnoversById.set(turnover.turnoverId, list);
  });

  const updateData: { range: string; values: string[][] }[] = [];
  const clearRanges: string[] = [];
  const emptySlotRows = turnoverRows
    .map((row, index) => ({ row, rowNumber: index + 1 }))
    .filter(({ row, rowNumber }) => rowNumber > 1 && isEmptyTurnoverSlot(row))
    .map(({ rowNumber }) => rowNumber);
  const duplicateTurnoverIds: string[] = [];
  let created = 0;
  let updated = 0;
  let moved = 0;
  let cancelled = 0;
  let skippedIneligible = 0;

  bookings.forEach(booking => {
    const turnoverId = managedTurnoverId(booking);
    const linked = turnoversById.get(turnoverId) || [];
    if (linked.length > 1) {
      duplicateTurnoverIds.push(turnoverId);
    }

    const existing = linked[0];
    const nextEmptyRow = () => emptySlotRows.shift();
    if (!isTurnoverEligibleBooking(booking)) {
      skippedIneligible++;
      if (existing?.rowIndex && booking.status === "cancelled" && isSafeManagedStatus(existing.status)) {
        const shouldMarkCancelled = existing.status !== "Not Required" || existing.sourceStatus !== booking.status;
        if (shouldMarkCancelled) {
          updateData.push({
            range: `Turnovers!F${existing.rowIndex}`,
            values: [["Not Required"]]
          });
          updateData.push({
            range: `Turnovers!T${existing.rowIndex}:U${existing.rowIndex}`,
            values: [[booking.status, syncedAt]]
          });
          cancelled++;
        }
      }
      return;
    }

    const nextCheckIn = nextCheckInForBooking(booking, bookings);
    const derivedValues = [
      booking.id,
      booking.guest,
      booking.end,
      nextCheckIn
    ];

    if (!existing?.rowIndex) {
      const emptyRow = nextEmptyRow();
      if (emptyRow) {
        updateData.push({
          range: `Turnovers!A${emptyRow}:U${emptyRow}`,
          values: [buildManagedTurnoverRow(booking, bookings, syncedAt)]
        });
      } else {
        updateData.push({
          range: `Turnovers!A${turnoverRows.length + created + 1}:U${turnoverRows.length + created + 1}`,
          values: [buildManagedTurnoverRow(booking, bookings, syncedAt)]
        });
      }
      created++;
      return;
    }

    const earlierEmptyRow = emptySlotRows.find(rowNumber => rowNumber < existing.rowIndex!);
    if (earlierEmptyRow) {
      emptySlotRows.splice(emptySlotRows.indexOf(earlierEmptyRow), 1);
      updateData.push({
        range: `Turnovers!A${earlierEmptyRow}:U${earlierEmptyRow}`,
        values: [buildManagedTurnoverRowFromExisting(booking, bookings, existing, syncedAt)]
      });
      clearRanges.push(`Turnovers!A${existing.rowIndex}:U${existing.rowIndex}`);
      moved++;
      updated++;
      return;
    }

    const derivedChanged =
      existing.bookingId !== booking.id ||
      existing.guestName !== booking.guest ||
      existing.checkoutDate !== booking.end ||
      existing.nextCheckIn !== nextCheckIn;
    const sourceChanged = existing.sourceStatus !== booking.status;

    if (derivedChanged) {
      updateData.push({
        range: `Turnovers!B${existing.rowIndex}:E${existing.rowIndex}`,
        values: [derivedValues]
      });
    }

    if (derivedChanged || sourceChanged) {
      updateData.push({
        range: `Turnovers!T${existing.rowIndex}:U${existing.rowIndex}`,
        values: [[booking.status, syncedAt]]
      });
      updated++;
    }
  });

  if (updateData.length > 0) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: updateData
      }
    });
  }

  if (clearRanges.length > 0) {
    await sheets.spreadsheets.values.batchClear({
      spreadsheetId: SHEET_ID,
      requestBody: {
        ranges: clearRanges
      }
    });
  }

  return {
    created,
    updated,
    moved,
    cancelled,
    skippedIneligible,
    duplicates: duplicateTurnoverIds,
    syncedAt
  };
}

// Helper to read a cookie from request headers
function getCookie(req: any, name: string): string | null {
  const list: any = {};
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;

  cookieHeader.split(';').forEach((cookie: string) => {
    const parts = cookie.split('=');
    list[parts.shift()!.trim()] = decodeURIComponent(parts.join('='));
  });

  return list[name] || null;
}

// Lazy Sheet Fetch Controller using user OAuth tokens
async function fetchGoogleSheetsData(tokens: any, redirectUri: string) {
  const sheetId = SHEET_ID;
  const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;

  if (!sheetId) {
    throw new Error("GOOGLE_SHEET_ID is not configured.");
  }
  if (!client_id || !client_secret) {
    throw new Error("Google OAuth credentials (GOOGLE_OAUTH_CLIENT_ID or GOOGLE_OAUTH_CLIENT_SECRET) are missing. Please check Settings.");
  }
  if (!tokens) {
    throw new Error("Authentication required. Please sign in with Google.");
  }

  const oauth2Client = new google.auth.OAuth2(
    client_id,
    client_secret,
    redirectUri
  );

  oauth2Client.setCredentials(tokens);

  const sheets = google.sheets({ version: "v4", auth: oauth2Client });

  // Load individual sheets and handle failure individually to support partial sheets setups elegantly
  const data: {
    bookings: any[];
    turnovers: any[];
    calendarImports: any[];
    tasks: any[];
    hours: any[];
    expenses: any[];
    ledger: any[];
    settings: any;
    warnings: SheetWarning[];
    loadedAt: string;
  } = {
    bookings: [],
    turnovers: [],
    calendarImports: [],
    tasks: [],
    hours: [],
    expenses: [],
    ledger: [],
    settings: { propertyName: "STR Command Center" },
    warnings: [],
    loadedAt: new Date().toISOString()
  };

  // 1. Fetch Bookings Tab
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Bookings!A:AD",
    });
    const rows = res.data.values;
    validateHeaders("Bookings", rows?.[0], [
      "Booking ID|ID|Reservation ID", "Channel", "Guest Name|Guest", "Check In|Check-In|Start", "Check Out|Checkout|Check-Out|End", "Status|Booking Status|Reservation Status|Payment Status"
    ], data.warnings, true);
    if (rows && rows.length > 1) {
      // Skip header row
      const dataRows = rows.slice(1);
      data.bookings = dataRows.map(parseBookingRow)
        .filter(b => b.start && b.end)
        .sort((a, b) => new Date(`${a.start}T00:00:00`).getTime() - new Date(`${b.start}T00:00:00`).getTime());
    }
  } catch (err: any) {
    console.error("Error reading Bookings from sheet:", err.message);
    data.warnings.push({ tab: "Bookings", code: "TAB_READ_FAILED", message: err.message || "Bookings tab could not be read." });
  }

  // 2. Fetch Turnovers Tab
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Turnovers!A:U",
    });
    const rows = res.data.values;
    validateHeaders("Turnovers", rows?.[0], [
      "Turnover ID", "Booking ID", "Guest Name|Guest", "Checkout Date|Check Out|Checkout", "Next Check In|Next Check-In", "Status", "Assigned To|Assignee"
    ], data.warnings);
    if (rows && rows.length > 1) {
      const dataRows = rows.slice(1);
      data.turnovers = dataRows.map(parseTurnoverRow);
    }
  } catch (err: any) {
    console.error("Error reading Turnovers from sheet:", err.message);
    data.warnings.push({ tab: "Turnovers", code: "TAB_READ_FAILED", message: err.message || "Turnovers tab could not be read." });
  }

  // 3. Fetch Calendar Imports Tab
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Calendar Imports!A:R",
    });
    const rows = res.data.values;
    validateHeaders("Calendar Imports", rows?.[0], [
      "Calendar UID|UID", "Channel", "Event Summary|Summary", "Start Date|Start", "End Date|End", "Match Status"
    ], data.warnings);
    if (rows && rows.length > 1) {
      const dataRows = rows.slice(1);
      data.calendarImports = dataRows.map(parseCalendarImportRow);
    }
  } catch (err: any) {
    console.error("Error reading Calendar Imports from sheet:", err.message);
    data.warnings.push({ tab: "Calendar Imports", code: "TAB_READ_FAILED", message: err.message || "Calendar Imports tab could not be read." });
  }

  // 4. Fetch Tasks Tab
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Tasks!A:M",
    });
    const rows = res.data.values;
    validateHeaders("Tasks", rows?.[0], [
      "Task ID", "Created Date|Created", "Priority", "Status", "Owner", "Due Date|Due", "Description"
    ], data.warnings);
    if (rows && rows.length > 1) {
      const dataRows = rows.slice(1);
      data.tasks = dataRows.map(parseTaskRow);
    }
  } catch (err: any) {
    console.error("Error reading Tasks from sheet:", err.message);
    data.warnings.push({ tab: "Tasks", code: "TAB_READ_FAILED", message: err.message || "Tasks tab could not be read." });
  }

  // 5. Fetch Hours Tab
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Hours!A:I",
    });
    const rows = res.data.values;
    validateHeaders("Hours", rows?.[0], [
      "Entry ID|ID", "Date", "Person", "Category", "Hours", "Related Booking ID|Booking ID", "Related Task ID|Task ID", "Description", "Notes"
    ], data.warnings);
    if (rows && rows.length > 1) {
      data.hours = rows.slice(1).map(parseHourRow)
        .filter(entry => entry.entryId || entry.date || entry.person || entry.category || entry.hours !== undefined);
    }
  } catch (err: any) {
    console.error("Error reading Hours from sheet:", err.message);
    data.warnings.push({ tab: "Hours", code: "TAB_READ_FAILED", message: err.message || "Hours tab could not be read." });
  }

  // 6. Fetch Expenses Tab
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Expenses!A:J",
    });
    const rows = res.data.values;
    validateHeaders("Expenses", rows?.[0], [
      "Expense ID|ID", "Date", "Vendor", "Category", "Amount", "Payment Method", "Related Booking ID|Booking ID", "Receipt Link", "Notes"
    ], data.warnings);
    if (rows && rows.length > 1) {
      data.expenses = rows.slice(1).map(parseExpenseRow)
        .filter(entry => entry.expenseId || entry.date || entry.vendor || entry.category || entry.amount !== undefined);
    }
  } catch (err: any) {
    console.error("Error reading Expenses from sheet:", err.message);
    data.warnings.push({ tab: "Expenses", code: "TAB_READ_FAILED", message: err.message || "Expenses tab could not be read." });
  }

  // 7. Fetch Settings Tab
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Ledger!A:L",
    });
    const rows = res.data.values;
    validateHeaders("Ledger", rows?.[0], [
      "Transaction ID|ID", "Date", "Account", "Type", "Description", "Inflow", "Outflow", "Related Booking ID|Booking ID", "Related Expense ID|Expense ID", "Transfer Account", "Status", "Notes"
    ], data.warnings);
    if (rows && rows.length > 1) {
      data.ledger = rows.slice(1).map(parseLedgerRow)
        .filter(entry => entry.transactionId || entry.date || entry.account || entry.description || entry.inflow !== undefined || entry.outflow !== undefined);
    }
  } catch (err: any) {
    console.error("Error reading Ledger from sheet:", err.message);
    data.warnings.push({ tab: "Ledger", code: "TAB_READ_FAILED", message: err.message || "Ledger tab could not be read." });
  }

  // 8. Fetch Settings Tab
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: "Settings!A:C",
    });
    const rows = res.data.values;
    validateHeaders("Settings", rows?.[0], ["Key|Setting|Property Name", "Value|Setting Value"], data.warnings);
    if (rows && rows.length > 0) {
      const customSettings = parseSettingsRows(rows);
      data.settings = { ...data.settings, ...customSettings };
    }
  } catch (err: any) {
    console.error("Error reading Settings from sheet:", err.message);
    data.warnings.push({ tab: "Settings", code: "TAB_READ_FAILED", message: err.message || "Settings tab could not be read." });
  }

  if (data.bookings.length === 0) {
    data.warnings.push({
      tab: "Bookings",
      code: "NO_BOOKING_ROWS",
      message: "Bookings tab returned no valid rows with both check-in and checkout dates."
    });
  }

  return data;
}

// Helper to determine the redirect URI dynamically
function getRedirectUri(req: any): string {
  const forwardedProto = req.headers["x-forwarded-proto"];
  const forwardedHost = req.headers["x-forwarded-host"];
  
  const host = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : String(forwardedHost || req.get("host") || "localhost:3000").split(",")[0].trim();
    
  // Google OAuth forbids non-HTTPS redirect URIs on public domains.
  // We force HTTPS unless explicitly running on a local development env (localhost / 127.0.0.1)
  let proto = "https";
  if (host.includes("localhost") || host.includes("127.0.0.1")) {
    proto = Array.isArray(forwardedProto) 
      ? forwardedProto[0] 
      : String(forwardedProto || req.protocol || "http").split(",")[0].trim();
  }
  
  const dynamicCallbackUrl = `${proto}://${host}/auth/callback`;

  // If we are serving on a Google Cloud Run subdomain (.run.app), we MUST use the dynamic cloud callback URL.
  // This ensures OAuth flows from both Dev and Production sandboxes work seamlessly out-of-the-box.
  if (host.includes(".run.app")) {
    return `https://${host}/auth/callback`;
  }

  // Fallback to custom override environment variable if specified and we are not running on Cloud Run
  if (process.env.GOOGLE_OAUTH_REDIRECT_URI) {
    return process.env.GOOGLE_OAUTH_REDIRECT_URI;
  }

  return dynamicCallbackUrl;
}

// REST GET API endpoint
app.get("/api/data", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return res.status(401).json({
        success: false,
        error: "Google Sheets authentication required. Please sign in with Google.",
        code: "AUTH_REQUIRED"
      });
    }

    const tokens = JSON.parse(tokenCookie);
    const redirectUri = getRedirectUri(req);
    const syncWarnings: SheetWarning[] = [];

    const skipTurnoverSync = req.query.skipTurnoverSync === "1";

    if (hasWriteScope(tokens) && !skipTurnoverSync) {
      try {
        const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
        const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
        if (!client_id || !client_secret) {
          throw new Error("Google OAuth credentials are missing.");
        }
        const oauth2Client = new google.auth.OAuth2(client_id, client_secret, redirectUri);
        oauth2Client.setCredentials(tokens);
        const sheets = google.sheets({ version: "v4", auth: oauth2Client });
        await syncManagedTurnovers(sheets);
      } catch (syncError: any) {
        console.error("Automatic turnover sync failed:", syncError);
        syncWarnings.push({
          tab: "Turnovers",
          code: "AUTO_SYNC_FAILED",
          message: syncError.message || "Automatic turnover sync could not complete."
        });
      }
    }

    const result = await fetchGoogleSheetsData(tokens, redirectUri);
    result.warnings = [...syncWarnings, ...result.warnings];
    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error("Google Sheets loader error:", error);
    const isAuthError = error.message?.includes("invalid_grant") || error.message?.includes("expired") || error.message?.includes("Authentication required") || error.status === 401 || error.code === 401;
    res.status(isAuthError ? 401 : 500).json({
      success: false,
      error: error.message || "Failed to load Google Sheets backend data source",
      code: isAuthError ? "AUTH_REQUIRED" : "SHEETS_LOAD_FAILED"
    });
  }
});

app.post("/api/bookings", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable booking creation.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(
      client_id,
      client_secret,
      getRedirectUri(req)
    );
    oauth2Client.setCredentials(tokens);

    const sheets = google.sheets({ version: "v4", auth: oauth2Client });
    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Bookings!A:U",
    });
    const rows = rowsResult.data.values || [];
    const warnings: SheetWarning[] = [];
    validateHeaders("Bookings", rows?.[0], [
      "Booking ID|ID|Reservation ID", "Channel", "Guest Name|Guest", "Check In|Check-In|Start", "Check Out|Checkout|Check-Out|End", "Status|Booking Status|Reservation Status|Payment Status"
    ], warnings, true);

    const existingBookingIds = rows.slice(1).map(row => String(row[0] || "").trim()).filter(Boolean);
    const validation = validateBookingCreateInput(req.body as Partial<BookingCreateInput>, existingBookingIds);
    if (!validation.ok || !validation.row) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        error: validation.errors.join(" "),
        errors: validation.errors
      });
    }

    const appendResult = await sheets.spreadsheets.values.append({
      spreadsheetId: SHEET_ID,
      range: "Bookings!A:U",
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [validation.row]
      }
    });
    await syncManagedTurnovers(sheets);

    res.json({
      success: true,
      bookingId: validation.row[0],
      nights: validation.nights,
      appendedRange: appendResult.data.updates?.updatedRange || null
    });
  } catch (error: any) {
    console.error("Booking append failed:", error);
    const message = error.message || "Could not append the booking.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable booking creation.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.patch("/api/bookings/:id", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable booking edits.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(
      client_id,
      client_secret,
      getRedirectUri(req)
    );
    oauth2Client.setCredentials(tokens);

    const sheets = google.sheets({ version: "v4", auth: oauth2Client });
    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Bookings!A:U",
    });
    const rows = rowsResult.data.values || [];
    const targetId = String(req.params.id || "").trim().toUpperCase();
    const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[0] || "").trim().toUpperCase() === targetId);

    if (rowIndex < 0) {
      return jsonError(res, 404, "BOOKING_NOT_FOUND", "The booking row could not be found in the Bookings tab.");
    }

    const rowNumber = rowIndex + 1;
    const existingRow = rows[rowIndex] as string[];
    const source = detectBookingEditSource("", existingRow[1]);
    const validation = validateBookingEditInput(req.body, existingRow, rowNumber, source);

    if (!validation.ok) {
      return res.status(validation.code === "PROTECTED_FIELD" ? 400 : 422).json({
        success: false,
        code: validation.code || "VALIDATION_ERROR",
        error: validation.errors.join(" "),
        errors: validation.errors
      });
    }

    if (validation.updates.length === 0) {
      return res.json({ success: true, updated: false, bookingId: existingRow[0], nights: validation.nights });
    }

    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: validation.updates.map(update => ({
          range: update.range,
          values: [[update.value]]
        }))
      }
    });

    await syncManagedTurnovers(sheets);

    res.json({
      success: true,
      updated: true,
      bookingId: existingRow[0],
      nights: validation.nights,
      updatedRanges: validation.updates.map(update => update.range)
    });
  } catch (error: any) {
    console.error("Booking edit failed:", error);
    const message = error.message || "Could not update the booking.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable booking edits.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.post("/api/hours", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable hours logging.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Hours!A:I",
    });
    const rows = rowsResult.data.values || [];
    validateHeaders("Hours", rows?.[0], [
      "Entry ID|ID", "Date", "Person", "Category", "Hours", "Related Booking ID|Booking ID", "Related Task ID|Task ID", "Description", "Notes"
    ], [], true);

    const validation = validateHoursCreateInput(req.body, rows.slice(1).map(row => String(row[0] || "").trim()).filter(Boolean));
    if (!validation.ok || !validation.row) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        error: validation.errors.join(" "),
        errors: validation.errors
      });
    }

    const appendResult = await sheets.spreadsheets.values.append({
      spreadsheetId: SHEET_ID,
      range: "Hours!A:I",
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [validation.row]
      }
    });

    res.json({
      success: true,
      entryId: validation.entryId,
      appendedRange: appendResult.data.updates?.updatedRange || null
    });
  } catch (error: any) {
    console.error("Hours append failed:", error);
    const message = error.message || "Could not append the hours entry.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable hours logging.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.patch("/api/hours/:id", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable hours edits.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Hours!A:I",
    });
    const rows = rowsResult.data.values || [];
    const targetId = String(req.params.id || "").trim().toUpperCase();
    const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[0] || "").trim().toUpperCase() === targetId);

    if (rowIndex < 0) {
      return jsonError(res, 404, "ENTRY_NOT_FOUND", "The hours entry row could not be found in the Hours tab.");
    }

    const validation = validateHoursEditInput(req.body);
    if (!validation.ok || !validation.valuesBI) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        error: validation.errors.join(" "),
        errors: validation.errors
      });
    }

    const rowNumber = rowIndex + 1;
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: [
          {
            range: `Hours!B${rowNumber}:I${rowNumber}`,
            values: [validation.valuesBI]
          }
        ]
      }
    });

    res.json({
      success: true,
      updated: true,
      entryId: rows[rowIndex][0],
      updatedRanges: [`Hours!B${rowNumber}:I${rowNumber}`]
    });
  } catch (error: any) {
    console.error("Hours edit failed:", error);
    const message = error.message || "Could not update the hours entry.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable hours edits.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.delete("/api/hours/:id", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable hours deletes.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const [rowsResult, hoursSheetId] = await Promise.all([
      sheets.spreadsheets.values.get({
        spreadsheetId: SHEET_ID,
        range: "Hours!A:I",
      }),
      getSheetIdByTitle(sheets, "Hours")
    ]);
    const rows = rowsResult.data.values || [];
    const targetId = String(req.params.id || "").trim().toUpperCase();
    const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[0] || "").trim().toUpperCase() === targetId);

    if (rowIndex < 0) {
      return jsonError(res, 404, "ENTRY_NOT_FOUND", "The hours entry row could not be found in the Hours tab.");
    }
    if (hoursSheetId === undefined) {
      return jsonError(res, 500, "SHEET_NOT_FOUND", "The Hours tab could not be found.");
    }

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: hoursSheetId,
                dimension: "ROWS",
                startIndex: rowIndex,
                endIndex: rowIndex + 1
              }
            }
          }
        ]
      }
    });

    res.json({
      success: true,
      deleted: true,
      entryId: rows[rowIndex][0]
    });
  } catch (error: any) {
    console.error("Hours delete failed:", error);
    const message = error.message || "Could not delete the hours entry.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable hours deletes.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.post("/api/expenses", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable expense logging.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Expenses!A:J",
    });
    const rows = rowsResult.data.values || [];
    validateHeaders("Expenses", rows?.[0], [
      "Expense ID|ID", "Date", "Vendor", "Category", "Amount", "Payment Method", "Related Booking ID|Booking ID", "Receipt Link", "Notes"
    ], [], true);

    const validation = validateExpenseCreateInput(req.body, rows.slice(1).map(row => String(row[0] || "").trim()).filter(Boolean));
    if (!validation.ok || !validation.row) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        error: validation.errors.join(" "),
        errors: validation.errors
      });
    }

    const appendResult = await sheets.spreadsheets.values.append({
      spreadsheetId: SHEET_ID,
      range: "Expenses!A:H",
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [validation.row]
      }
    });
    const appendedRange = appendResult.data.updates?.updatedRange || null;
    const notes = String(req.body?.notes || "").trim();
    const appendedRowNumber = rowNumberFromUpdatedRange(appendedRange);
    let notesSaved = false;

    if (notes && appendedRowNumber) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: SHEET_ID,
        range: `Expenses!J${appendedRowNumber}`,
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: [[notes]]
        }
      });
      notesSaved = true;
    }

    res.json({
      success: true,
      expenseId: validation.expenseId,
      appendedRange,
      notesSaved
    });
  } catch (error: any) {
    console.error("Expense append failed:", error);
    const message = error.message || "Could not append the expense entry.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable expense logging.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.patch("/api/expenses/:id", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable expense edits.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Expenses!A:J",
    });
    const rows = rowsResult.data.values || [];
    const targetId = String(req.params.id || "").trim().toUpperCase();
    const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[0] || "").trim().toUpperCase() === targetId);

    if (rowIndex < 0) {
      return jsonError(res, 404, "EXPENSE_NOT_FOUND", "The expense row could not be found in the Expenses tab.");
    }

    const validation = validateExpenseEditInput(req.body);
    if (!validation.ok || !validation.valuesBH) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        error: validation.errors.join(" "),
        errors: validation.errors
      });
    }

    const rowNumber = rowIndex + 1;
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: [
          {
            range: `Expenses!B${rowNumber}:H${rowNumber}`,
            values: [validation.valuesBH]
          },
          {
            range: `Expenses!J${rowNumber}`,
            values: [[validation.notes || ""]]
          }
        ]
      }
    });

    res.json({
      success: true,
      updated: true,
      expenseId: rows[rowIndex][0],
      updatedRanges: [`Expenses!B${rowNumber}:H${rowNumber}`, `Expenses!J${rowNumber}`]
    });
  } catch (error: any) {
    console.error("Expense edit failed:", error);
    const message = error.message || "Could not update the expense entry.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable expense edits.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.delete("/api/expenses/:id", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable expense deletes.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const [rowsResult, expensesSheetId] = await Promise.all([
      sheets.spreadsheets.values.get({
        spreadsheetId: SHEET_ID,
        range: "Expenses!A:J",
      }),
      getSheetIdByTitle(sheets, "Expenses")
    ]);
    const rows = rowsResult.data.values || [];
    const targetId = String(req.params.id || "").trim().toUpperCase();
    const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[0] || "").trim().toUpperCase() === targetId);

    if (rowIndex < 0) {
      return jsonError(res, 404, "EXPENSE_NOT_FOUND", "The expense row could not be found in the Expenses tab.");
    }
    if (expensesSheetId === undefined) {
      return jsonError(res, 500, "SHEET_NOT_FOUND", "The Expenses tab could not be found.");
    }

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: expensesSheetId,
                dimension: "ROWS",
                startIndex: rowIndex,
                endIndex: rowIndex + 1
              }
            }
          }
        ]
      }
    });

    res.json({
      success: true,
      deleted: true,
      expenseId: rows[rowIndex][0]
    });
  } catch (error: any) {
    console.error("Expense delete failed:", error);
    const message = error.message || "Could not delete the expense entry.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable expense deletes.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.post("/api/tasks", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable task logging.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Tasks!A:M",
    });
    const rows = rowsResult.data.values || [];
    validateHeaders("Tasks", rows?.[0], [
      "Task ID", "Created Date|Created", "Priority", "Status", "Owner", "Due Date|Due", "Description"
    ], [], true);

    const validation = validateTaskCreateInput(req.body, rows.slice(1).map(row => String(row[0] || "").trim()).filter(Boolean));
    if (!validation.ok || !validation.row) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        error: validation.errors.join(" "),
        errors: validation.errors
      });
    }

    const appendResult = await sheets.spreadsheets.values.append({
      spreadsheetId: SHEET_ID,
      range: "Tasks!A:M",
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [validation.row]
      }
    });

    res.json({
      success: true,
      taskId: validation.taskId,
      appendedRange: appendResult.data.updates?.updatedRange || null
    });
  } catch (error: any) {
    console.error("Task append failed:", error);
    const message = error.message || "Could not append the task entry.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable task logging.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.patch("/api/tasks/:id", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable task edits.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Tasks!A:M",
    });
    const rows = rowsResult.data.values || [];
    const targetId = String(req.params.id || "").trim().toUpperCase();
    const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[0] || "").trim().toUpperCase() === targetId);

    if (rowIndex < 0) {
      return jsonError(res, 404, "TASK_NOT_FOUND", "The task row could not be found in the Tasks tab.");
    }

    const validation = validateTaskEditInput(req.body);
    if (!validation.ok || !validation.valuesBJ) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        error: validation.errors.join(" "),
        errors: validation.errors
      });
    }

    const rowNumber = rowIndex + 1;
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: [
          {
            range: `Tasks!B${rowNumber}:M${rowNumber}`,
            values: [validation.valuesBJ]
          }
        ]
      }
    });

    res.json({
      success: true,
      updated: true,
      taskId: rows[rowIndex][0],
      updatedRanges: [`Tasks!B${rowNumber}:M${rowNumber}`]
    });
  } catch (error: any) {
    console.error("Task edit failed:", error);
    const message = error.message || "Could not update the task entry.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable task edits.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.delete("/api/tasks/:id", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable task deletes.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const [rowsResult, tasksSheetId] = await Promise.all([
      sheets.spreadsheets.values.get({
        spreadsheetId: SHEET_ID,
        range: "Tasks!A:M",
      }),
      getSheetIdByTitle(sheets, "Tasks")
    ]);
    const rows = rowsResult.data.values || [];
    const targetId = String(req.params.id || "").trim().toUpperCase();
    const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[0] || "").trim().toUpperCase() === targetId);

    if (rowIndex < 0) {
      return jsonError(res, 404, "TASK_NOT_FOUND", "The task row could not be found in the Tasks tab.");
    }
    if (tasksSheetId === undefined) {
      return jsonError(res, 500, "SHEET_NOT_FOUND", "The Tasks tab could not be found.");
    }

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: tasksSheetId,
                dimension: "ROWS",
                startIndex: rowIndex,
                endIndex: rowIndex + 1
              }
            }
          }
        ]
      }
    });

    res.json({
      success: true,
      deleted: true,
      taskId: rows[rowIndex][0]
    });
  } catch (error: any) {
    console.error("Task delete failed:", error);
    const message = error.message || "Could not delete the task entry.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable task deletes.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.post("/api/ledger", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable ledger transactions.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    await ensureLedgerSheet(sheets);

    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Ledger!A:L",
    });
    const rows = rowsResult.data.values || [];
    validateHeaders("Ledger", rows?.[0], [
      "Transaction ID|ID", "Date", "Account", "Type", "Description", "Inflow", "Outflow", "Related Booking ID|Booking ID", "Related Expense ID|Expense ID", "Transfer Account", "Status", "Notes"
    ], [], true);

    const validation = validateLedgerCreateInput(req.body, rows.slice(1).map(row => String(row[0] || "").trim()).filter(Boolean));
    if (!validation.ok || !validation.row) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        error: validation.errors.join(" "),
        errors: validation.errors
      });
    }

    const appendResult = await sheets.spreadsheets.values.append({
      spreadsheetId: SHEET_ID,
      range: "Ledger!A:L",
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [validation.row]
      }
    });
    const actualPayoutSync = await syncActualPayoutsFromLedger(sheets);

    res.json({
      success: true,
      transactionId: validation.transactionId,
      appendedRange: appendResult.data.updates?.updatedRange || null,
      actualPayoutSync
    });
  } catch (error: any) {
    console.error("Ledger append failed:", error);
    const message = error.message || "Could not append the ledger transaction.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable ledger transactions.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.patch("/api/ledger/:id", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable ledger edits.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Ledger!A:L",
    });
    const rows = rowsResult.data.values || [];
    const targetId = String(req.params.id || "").trim().toUpperCase();
    const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[0] || "").trim().toUpperCase() === targetId);

    if (rowIndex < 0) {
      return jsonError(res, 404, "LEDGER_NOT_FOUND", "The ledger transaction row could not be found in the Ledger tab.");
    }

    const validation = validateLedgerEditInput(req.body);
    if (!validation.ok || !validation.valuesBL) {
      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        error: validation.errors.join(" "),
        errors: validation.errors
      });
    }

    const rowNumber = rowIndex + 1;
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: [
          {
            range: `Ledger!B${rowNumber}:L${rowNumber}`,
            values: [validation.valuesBL]
          }
        ]
      }
    });
    const actualPayoutSync = await syncActualPayoutsFromLedger(sheets);

    res.json({
      success: true,
      updated: true,
      transactionId: rows[rowIndex][0],
      updatedRanges: [`Ledger!B${rowNumber}:L${rowNumber}`],
      actualPayoutSync
    });
  } catch (error: any) {
    console.error("Ledger edit failed:", error);
    const message = error.message || "Could not update the ledger transaction.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable ledger edits.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.delete("/api/ledger/:id", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable ledger deletes.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(client_id, client_secret, getRedirectUri(req));
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const [rowsResult, ledgerSheetId] = await Promise.all([
      sheets.spreadsheets.values.get({
        spreadsheetId: SHEET_ID,
        range: "Ledger!A:L",
      }),
      getSheetIdByTitle(sheets, "Ledger")
    ]);
    const rows = rowsResult.data.values || [];
    const targetId = String(req.params.id || "").trim().toUpperCase();
    const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[0] || "").trim().toUpperCase() === targetId);

    if (rowIndex < 0) {
      return jsonError(res, 404, "LEDGER_NOT_FOUND", "The ledger transaction row could not be found in the Ledger tab.");
    }
    if (ledgerSheetId === undefined) {
      return jsonError(res, 500, "SHEET_NOT_FOUND", "The Ledger tab could not be found.");
    }

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: ledgerSheetId,
                dimension: "ROWS",
                startIndex: rowIndex,
                endIndex: rowIndex + 1
              }
            }
          }
        ]
      }
    });
    const actualPayoutSync = await syncActualPayoutsFromLedger(sheets);

    res.json({
      success: true,
      deleted: true,
      transactionId: rows[rowIndex][0],
      actualPayoutSync
    });
  } catch (error: any) {
    console.error("Ledger delete failed:", error);
    const message = error.message || "Could not delete the ledger transaction.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable ledger deletes.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.patch("/api/turnovers/:id/checklist", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable turnover checklist updates.");
    }

    const payload = req.body as Partial<TurnoverChecklistPatch>;
    const turnoverId = String(req.params.id || "");
    if (!turnoverId || payload.expectedTurnoverId !== turnoverId || !Number.isInteger(payload.expectedRowIndex)) {
      return jsonError(res, 400, "VALIDATION_ERROR", "A matching turnover ID and row number are required.");
    }

    const checklist = payload.checklist || {};
    const checklistKeys = Object.keys(checklist) as TurnoverChecklistKey[];
    const invalidChecklistKey = checklistKeys.find(key => !(key in CHECKLIST_COLUMN_MAP) || typeof checklist[key] !== "boolean");
    if (invalidChecklistKey) {
      return jsonError(res, 400, "VALIDATION_ERROR", `Invalid checklist field: ${invalidChecklistKey}.`);
    }
    if (payload.issueFlag !== undefined && typeof payload.issueFlag !== "boolean") {
      return jsonError(res, 400, "VALIDATION_ERROR", "Issue flag must be true or false.");
    }
    if (payload.notes !== undefined && typeof payload.notes !== "string") {
      return jsonError(res, 400, "VALIDATION_ERROR", "Notes must be text.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(
      client_id,
      client_secret,
      getRedirectUri(req)
    );
    oauth2Client.setCredentials(tokens);

    const sheets = google.sheets({ version: "v4", auth: oauth2Client });
    const rowsResult = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: "Turnovers!A:S",
    });
    const rows = rowsResult.data.values || [];
    const rowNumber = payload.expectedRowIndex;
    const row = rows[rowNumber - 1];

    if (!row || String(row[0] || "").trim() !== turnoverId) {
      return jsonError(res, 404, "TURNOVER_NOT_FOUND", "The linked turnover row could not be verified in the Turnovers tab.");
    }

    const currentTurnover = parseTurnoverRow(row, rowNumber - 2);
    if (payload.expectedBookingId && currentTurnover.bookingId && currentTurnover.bookingId !== payload.expectedBookingId) {
      return jsonError(res, 409, "TURNOVER_NOT_FOUND", "The linked turnover row no longer matches the expected booking.");
    }

    const updatedTurnover: Turnover = { ...currentTurnover };
    const data: { range: string; values: (string | boolean)[][] }[] = [];

    checklistKeys.forEach((key) => {
      const nextValue = checklist[key] === true;
      updatedTurnover[key] = nextValue;
      if (currentTurnover[key] !== nextValue) {
        data.push({
          range: `Turnovers!${CHECKLIST_COLUMN_MAP[key]}${rowNumber}`,
          values: [[nextValue ? "TRUE" : "FALSE"]]
        });
      }
    });

    if (payload.issueFlag !== undefined) {
      updatedTurnover.issueFlag = payload.issueFlag;
      if (currentTurnover.issueFlag !== payload.issueFlag) {
        data.push({
          range: `Turnovers!R${rowNumber}`,
          values: [[payload.issueFlag ? "TRUE" : "FALSE"]]
        });
      }
    }

    if (payload.notes !== undefined) {
      updatedTurnover.notes = payload.notes;
      if (currentTurnover.notes !== payload.notes) {
        data.push({
          range: `Turnovers!S${rowNumber}`,
          values: [[payload.notes]]
        });
      }
    }

    const readinessChanged = checklistKeys.length > 0 || payload.issueFlag !== undefined;
    if (readinessChanged) {
      const completedChecklistItems = TURNOVER_CHECKLIST_ITEMS.filter(item => updatedTurnover[item.key] === true).length;
      const nextStatus = calculateTurnoverStatus(completedChecklistItems, TURNOVER_CHECKLIST_ITEMS.length, updatedTurnover.issueFlag === true);
      updatedTurnover.status = nextStatus;
      if (currentTurnover.status !== nextStatus) {
        data.push({
          range: `Turnovers!F${rowNumber}`,
          values: [[nextStatus]]
        });
      }
    }

    if (data.length === 0) {
      return res.json({ success: true, updated: false, turnover: updatedTurnover });
    }

    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data
      }
    });

    res.json({ success: true, updated: true, turnover: updatedTurnover, updatedRanges: data.map(item => item.range) });
  } catch (error: any) {
    console.error("Turnover checklist update failed:", error);
    const message = error.message || "Could not update the Turnovers tab.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable turnover checklist updates.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

app.post("/api/turnovers/sync", async (req, res) => {
  try {
    const tokenCookie = getCookie(req, "google_oauth_tokens");
    if (!tokenCookie) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please sign in with Google.");
    }

    const tokens = JSON.parse(tokenCookie);
    if (!hasWriteScope(tokens)) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable turnover generation.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!client_id || !client_secret) {
      return jsonError(res, 500, "SHEETS_UPDATE_FAILED", "Google OAuth credentials are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(
      client_id,
      client_secret,
      getRedirectUri(req)
    );
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    const syncResult = await syncManagedTurnovers(sheets);

    res.json({
      success: true,
      ...syncResult
    });
  } catch (error: any) {
    console.error("Turnover generation sync failed:", error);
    const message = error.message || "Could not sync Turnovers from Bookings.";
    if (error.status === 401 || error.code === 401) {
      return jsonError(res, 401, "AUTH_REQUIRED", "Google Sheets authentication required. Please reconnect Google Sheets.");
    }
    if (error.status === 403 || error.code === 403 || message.toLowerCase().includes("insufficient")) {
      return jsonError(res, 403, "WRITE_SCOPE_REQUIRED", "Reconnect Google Sheets to enable turnover generation.");
    }
    return jsonError(res, 500, "SHEETS_UPDATE_FAILED", message);
  }
});

// OAuth URL generator endpoint
app.get("/api/auth/url", (req, res) => {
  const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const redirectUri = getRedirectUri(req);

  if (!client_id || !client_secret) {
    return res.status(500).json({
      error: "Google OAuth credentials (GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET) are missing or not configured in environment variables. Please check Settings."
    });
  }

  const oauth2Client = new google.auth.OAuth2(
    client_id,
    client_secret,
    redirectUri
  );

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: [SHEETS_WRITE_SCOPE],
    prompt: "consent"
  });

  res.json({ url: authUrl });
});

// OAuth Callback handling
app.get(["/auth/callback", "/auth/callback/"], async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) {
      throw new Error("No authorization code provided in Google redirect.");
    }

    const client_id = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const client_secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    const redirectUri = getRedirectUri(req);

    if (!client_id || !client_secret) {
      throw new Error("Google OAuth credentials are not defined.");
    }

    const oauth2Client = new google.auth.OAuth2(
      client_id,
      client_secret,
      redirectUri
    );

    const { tokens } = await oauth2Client.getToken(String(code));

    // Store tokens in cookies with sameSite: 'none' and secure: true for iframe safety
    res.cookie("google_oauth_tokens", JSON.stringify(tokens), {
      secure: true,
      sameSite: "none",
      httpOnly: true,
      maxAge: 365 * 24 * 60 * 60 * 1000 // 1 year expiry
    });

    res.send(`
      <html>
        <head>
          <title>Authentication Successful</title>
        </head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; background-color: #fafaf6; color: #1a1a2e; text-align: center; padding: 20px;">
          <div style="background: white; border: 1px solid #e8e4da; border-radius: 12px; padding: 32px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05); max-width: 400px; width: 100%;">
            <div style="font-size: 40px; margin-bottom: 16px;">🏠</div>
            <h2 style="margin: 0 0 8px; font-weight: 800; color: #1a1d2e;">Access Authorized Successfully!</h2>
            <p style="margin: 0; color: #8a90a6; font-size: 14px; line-height: 1.5;">Your Google Sheets connection has been set up securely.</p>
            <div style="margin-top: 24px; font-size: 11px; background: #f0f2f8; padding: 8px; border-radius: 6px; color: #4263eb; font-weight: 600;">
              Closing window...
            </div>
          </div>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, '*');
              setTimeout(() => { window.close(); }, 1500);
            } else {
              window.location.href = '/';
            }
          </script>
        </body>
      </html>
    `);
  } catch (err: any) {
    console.error("OAuth callback error:", err);
    res.status(500).send(`
      <html>
        <body style="font-family: sans-serif; padding: 40px; text-align: center; background-color: #fff5f5; color: #ff6b6b; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0;">
          <div style="background: white; border: 1px solid #ffdcdc; border-radius: 12px; padding: 32px; max-width: 450px; width: 100%;">
            <h2 style="margin: 0 0 12px;">Authentication Failed</h2>
            <p style="color: #666; font-size: 14px; margin-bottom: 20px; line-height: 1.6;">${err.message || "Could not exchange code for Google Sheets access token."}</p>
            <button onclick="window.close()" style="background-color: #ff6b6b; color: white; border: none; border-radius: 6px; padding: 10px 24px; font-weight: bold; cursor: pointer;">Close Window</button>
          </div>
        </body>
      </html>
    `);
  }
});

// OAuth connection status
app.get("/api/auth/status", (req, res) => {
  const tokenCookie = getCookie(req, "google_oauth_tokens");
  const isAuthenticated = !!tokenCookie;
  const redirectUri = getRedirectUri(req);
  res.json({
    isAuthenticated,
    sheetId: SHEET_ID,
    clientId: process.env.GOOGLE_OAUTH_CLIENT_ID ? `${process.env.GOOGLE_OAUTH_CLIENT_ID.substring(0, 10)}...` : null,
    redirectUri: redirectUri,
    hasWriteScope: hasWriteScope(JSON.parse(tokenCookie || "null")),
    requiredScope: SHEETS_WRITE_SCOPE
  });
});

// OAuth disconnect/logout
app.post("/api/auth/disconnect", (req, res) => {
  res.clearCookie("google_oauth_tokens", {
    secure: true,
    sameSite: "none",
    httpOnly: true
  });
  res.json({ success: true });
});

// Serve frontend assets & initialize development/production flow
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, process.env.HOST || "0.0.0.0", () => {
    console.log(`Server successfully started at http://localhost:${PORT}`);
  });
}

startServer();
