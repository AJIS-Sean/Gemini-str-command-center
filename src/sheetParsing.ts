import { Booking, BookingSource, CalendarImport, ExpenseEntry, HourEntry, LedgerEntry, LedgerTransactionStatus, SheetSettings, SheetWarning, Task, Turnover } from './types';

export function valAt(row: string[], idx: number, fallback = ''): string {
  return row && row[idx] !== undefined && row[idx] !== null ? String(row[idx]).trim() : fallback;
}

export function normalizeHeader(value: string): string {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function validateHeaders(tab: string, headerRow: string[] | undefined, expectedHeaders: string[], warnings: SheetWarning[], critical = false) {
  if (!headerRow || headerRow.length === 0) {
    const message = `${tab} has no header row.`;
    warnings.push({ tab, code: 'MISSING_HEADER_ROW', message });
    if (critical) throw new Error(message);
    return;
  }

  const normalizedActual = headerRow.map(normalizeHeader);
  const missing = expectedHeaders.filter(header => {
    const aliases = header.split('|').map(normalizeHeader);
    return !aliases.some(alias => normalizedActual.includes(alias));
  }).map(header => header.split('|')[0]);

  if (missing.length > 0) {
    const message = `${tab} is missing expected header${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`;
    warnings.push({ tab, code: 'HEADER_MISMATCH', message });
  }
}

export function parseCurrency(value: string): number | undefined {
  const cleaned = value.replace(/[$,]/g, '').trim();
  if (!cleaned) return undefined;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function parseInteger(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function parseBoolean(value: string): boolean {
  const l = value.toLowerCase();
  return l === 'true' || l === '1' || l === 'yes' || l === 'complete' || l === 'completed' || l === 'checked' || l === 'x' || l === '✓' || l === 'blocks';
}

export function normalizeSheetDate(value: string): string {
  if (!value) return '';

  const serial = Number(value);
  if (Number.isFinite(serial) && serial > 20000 && serial < 80000) {
    const epoch = new Date(Date.UTC(1899, 11, 30));
    epoch.setUTCDate(epoch.getUTCDate() + serial);
    return epoch.toISOString().slice(0, 10);
  }

  const isoMatch = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const slashMatch = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slashMatch) {
    const [, m, d, yRaw] = slashMatch;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }

  return value;
}

function nightsBetweenDates(start: string, end: string): number | undefined {
  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);
  const nights = Math.round((endDate.getTime() - startDate.getTime()) / 86400000);
  return Number.isFinite(nights) && nights >= 0 ? nights : undefined;
}

export function normalizeSource(sourceValue: string, channelValue: string): BookingSource {
  const source = sourceValue.toLowerCase();
  const channel = channelValue.toLowerCase();
  if (source.includes('airbnb') || channel.includes('airbnb')) return 'airbnb';
  if (source.includes('vrbo') || channel.includes('vrbo')) return 'vrbo';
  if (source.includes('block') || source.includes('maintenance') || channel.includes('block') || channel.includes('maintenance')) return 'blocked';
  if (source.includes('manual') || source.includes('direct') || channel.includes('manual') || channel.includes('direct')) return 'manual';
  return 'unknown';
}

export function parseBookingRow(row: string[], idx: number): Booking {
  const id = valAt(row, 0, `bk-row-${idx + 2}`);
  const channel = valAt(row, 1);
  const guestName = valAt(row, 2);
  const checkIn = normalizeSheetDate(valAt(row, 4));
  const checkOut = normalizeSheetDate(valAt(row, 5));
  const nights = parseInteger(valAt(row, 6)) ?? nightsBetweenDates(checkIn, checkOut) ?? 0;
  const guests = parseInteger(valAt(row, 7)) ?? 0;
  const pets = parseInteger(valAt(row, 8)) ?? 0;
  const statusRaw = valAt(row, 9).toLowerCase();
  const status = statusRaw.includes('cancel')
    ? 'cancelled'
    : ((statusRaw === 'confirmed' || statusRaw === 'confirmed status' || statusRaw === 'paid') ? 'confirmed' : 'pending');
  const grossRevenue = parseCurrency(valAt(row, 10));
  const estPayout = parseCurrency(valAt(row, 17));
  const source = normalizeSource(valAt(row, 23), channel);
  const pricePerNight = grossRevenue && nights ? Math.round(grossRevenue / nights) : 0;

  return {
    id,
    channel,
    guest: guestName,
    phoneNumber: valAt(row, 3),
    start: checkIn,
    end: checkOut,
    nights,
    guests,
    pets,
    status,
    grossRevenue,
    cleaningFee: parseCurrency(valAt(row, 11)),
    addGuestFee: parseCurrency(valAt(row, 12)),
    petFee: parseCurrency(valAt(row, 13)),
    earlyCheckInFee: parseCurrency(valAt(row, 14)),
    lateCheckoutFee: parseCurrency(valAt(row, 15)),
    platformFee: parseCurrency(valAt(row, 16)),
    estPayout,
    payoutDate: valAt(row, 18),
    paymentStatus: valAt(row, 19),
    notes: valAt(row, 20),
    calendarUid: valAt(row, 21),
    sourceEmailLink: valAt(row, 22),
    source,
    reconciliationStatus: valAt(row, 24),
    dataCompleteness: valAt(row, 25),
    lastCalendarSync: valAt(row, 26),
    lastEmailSync: valAt(row, 27),
    conflictNotes: valAt(row, 28),
    actualPayout: parseCurrency(valAt(row, 29)),
    pricePerNight,
    rowIndex: idx + 2
  };
}

export function parseTurnoverRow(row: string[], idx: number): Turnover {
  return {
    turnoverId: valAt(row, 0, `t-${idx + 2}`),
    bookingId: valAt(row, 1),
    guestName: valAt(row, 2),
    checkoutDate: normalizeSheetDate(valAt(row, 3)),
    nextCheckIn: normalizeSheetDate(valAt(row, 4)),
    status: valAt(row, 5),
    assignedTo: valAt(row, 6),
    bedsReset: parseBoolean(valAt(row, 7)),
    bathroomsCleaned: parseBoolean(valAt(row, 8)),
    kitchenCleaned: parseBoolean(valAt(row, 9)),
    floorsCleaned: parseBoolean(valAt(row, 10)),
    trashRemoved: parseBoolean(valAt(row, 11)),
    suppliesRestocked: parseBoolean(valAt(row, 12)),
    linensTowelsChecked: parseBoolean(valAt(row, 13)),
    thermostatChecked: parseBoolean(valAt(row, 14)),
    entryAccessConfirmed: parseBoolean(valAt(row, 15)),
    finalReadyConfirmed: parseBoolean(valAt(row, 16)),
    issueFlag: parseBoolean(valAt(row, 17)),
    notes: valAt(row, 18),
    sourceStatus: valAt(row, 19),
    lastSynced: valAt(row, 20),
    rowIndex: idx + 2
  };
}

export function parseCalendarImportRow(row: string[], idx: number): CalendarImport {
  return {
    calendarUid: valAt(row, 0, `cal-import-idx-${idx}`),
    channel: valAt(row, 1),
    propertyFeedSource: valAt(row, 2),
    eventSummary: valAt(row, 3),
    startDate: normalizeSheetDate(valAt(row, 4)),
    endDate: normalizeSheetDate(valAt(row, 5)),
    nights: parseInteger(valAt(row, 6)) || 0,
    calendarStatus: valAt(row, 7),
    lastSeenInFeed: valAt(row, 8),
    matchedBookingId: valAt(row, 9),
    matchStatus: valAt(row, 10),
    importedReservationId: valAt(row, 11),
    guestNameHint: valAt(row, 12),
    eventDescriptionNotes: valAt(row, 13),
    rawIcsData: valAt(row, 14),
    conflictNotes: valAt(row, 15),
    actionNeeded: parseBoolean(valAt(row, 16)),
    reviewed: parseBoolean(valAt(row, 17))
  };
}

export function parseTaskRow(row: string[], idx: number): Task {
  return {
    taskId: valAt(row, 0, `task-${idx + 2}`),
    createdDate: normalizeSheetDate(valAt(row, 1)),
    priority: valAt(row, 2),
    status: valAt(row, 3),
    owner: valAt(row, 4),
    dueDate: normalizeSheetDate(valAt(row, 5)),
    category: valAt(row, 6),
    relatedBookingId: valAt(row, 7),
    relatedTurnoverId: valAt(row, 8),
    description: valAt(row, 9),
    blocksGuestReadiness: parseBoolean(valAt(row, 10)),
    completedDate: normalizeSheetDate(valAt(row, 11)),
    notes: valAt(row, 12)
  };
}

export function parseHourRow(row: string[], idx: number): HourEntry {
  const hoursText = valAt(row, 4).replace(/,/g, '');
  const hours = hoursText ? Number(hoursText) : undefined;
  return {
    entryId: valAt(row, 0, `hours-row-${idx + 2}`),
    date: normalizeSheetDate(valAt(row, 1)),
    person: valAt(row, 2),
    category: valAt(row, 3),
    hours: Number.isFinite(hours) ? hours : undefined,
    relatedBookingId: valAt(row, 5),
    relatedTaskId: valAt(row, 6),
    description: valAt(row, 7),
    notes: valAt(row, 8),
    rowIndex: idx + 2
  };
}

export function parseExpenseRow(row: string[], idx: number): ExpenseEntry {
  return {
    expenseId: valAt(row, 0, `expense-row-${idx + 2}`),
    date: normalizeSheetDate(valAt(row, 1)),
    vendor: valAt(row, 2),
    category: valAt(row, 3),
    amount: parseCurrency(valAt(row, 4)),
    paymentMethod: valAt(row, 5),
    relatedBookingId: valAt(row, 6),
    receiptLink: valAt(row, 7),
    taxCategory: valAt(row, 8),
    notes: valAt(row, 9),
    rowIndex: idx + 2
  };
}

function normalizeLedgerStatus(value: string): LedgerTransactionStatus {
  const normalized = value.toLowerCase();
  if (normalized === 'pending') return 'pending';
  if (normalized === 'void' || normalized === 'voided' || normalized === 'cancelled') return 'void';
  return 'confirmed';
}

export function parseLedgerRow(row: string[], idx: number): LedgerEntry {
  return {
    transactionId: valAt(row, 0, `ledger-row-${idx + 2}`),
    date: normalizeSheetDate(valAt(row, 1)),
    account: valAt(row, 2),
    type: valAt(row, 3),
    description: valAt(row, 4),
    inflow: parseCurrency(valAt(row, 5)),
    outflow: parseCurrency(valAt(row, 6)),
    relatedBookingId: valAt(row, 7),
    relatedExpenseId: valAt(row, 8),
    transferAccount: valAt(row, 9),
    status: normalizeLedgerStatus(valAt(row, 10)),
    notes: valAt(row, 11),
    rowIndex: idx + 2
  };
}

export function parseSettingsRows(rows: string[][]): SheetSettings {
  const customSettings: SheetSettings = {};
  const hasHeader = normalizeHeader(valAt(rows[0], 0)) === 'key' || normalizeHeader(valAt(rows[0], 1)) === 'value';
  const settingRows = hasHeader ? rows.slice(1) : rows;
  settingRows.forEach((row) => {
    const key = valAt(row, 0);
    const value = valAt(row, 1);
    if (key) {
      customSettings[key] = value;
      if (normalizeHeader(key) === 'propertyname') {
        customSettings.propertyName = value;
      }
    }
  });
  return customSettings;
}
