import { nightsBetween, toDateString } from './dateUtils';
import { normalizeSheetDate } from './sheetParsing';

export type BookingCreateStatus = 'pending' | 'confirmed';
export type BookingCreateChannel = 'Manual/Direct' | 'Airbnb' | 'VRBO';
export type BookingCreateSource = 'manual' | 'airbnb' | 'vrbo';
export type BookingEditStatus = BookingCreateStatus | 'cancelled';
export type BookingEditSource = 'manual' | 'airbnb' | 'vrbo' | 'unknown';

export interface BookingCreateInput {
  bookingId: string;
  channel: BookingCreateChannel;
  guestName: string;
  phoneNumber?: string;
  checkIn: string;
  checkout: string;
  status: BookingCreateStatus;
  guestCount?: number | string;
  pets?: number | string;
  notes?: string;
  grossRevenue?: number | string;
  cleaningFee?: number | string;
  addGuestFee?: number | string;
  petFee?: number | string;
  earlyCheckInFee?: number | string;
  lateCheckoutFee?: number | string;
  platformFee?: number | string;
  estPayout?: number | string;
}

export interface BookingBuildResult {
  row: string[];
  nights: number;
}

export interface BookingValidationResult {
  ok: boolean;
  errors: string[];
  row?: string[];
  nights?: number;
}

export interface BookingEditInput {
  expectedRowIndex?: number;
  expectedBookingId?: string;
  updates?: Record<string, unknown>;
}

export interface BookingCellUpdate {
  column: string;
  range: string;
  value: string;
}

export interface BookingEditValidationResult {
  ok: boolean;
  errors: string[];
  code?: 'VALIDATION_ERROR' | 'PROTECTED_FIELD';
  updates: BookingCellUpdate[];
  nights?: number;
}

const CHANNEL_OPTIONS: Record<BookingCreateChannel, { source: BookingCreateSource; prefix: string }> = {
  'Manual/Direct': { source: 'manual', prefix: 'MAN' },
  Airbnb: { source: 'airbnb', prefix: 'AIR' },
  VRBO: { source: 'vrbo', prefix: 'VRB' }
};

function cleanText(value: unknown): string {
  return String(value ?? '').trim();
}

function parseNonNegativeInteger(value: unknown, fieldLabel: string, errors: string[]): number {
  const text = cleanText(value);
  if (!text) return 0;
  const parsed = Number(text);
  if (!Number.isInteger(parsed) || parsed < 0) {
    errors.push(`${fieldLabel} must be a non-negative whole number.`);
    return 0;
  }
  return parsed;
}

function formatMoneyCell(value: unknown, fieldLabel: string, errors: string[]): string {
  const text = cleanText(value);
  if (!text) return '';
  const cleaned = text.replace(/[$,]/g, '');
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) {
    errors.push(`${fieldLabel} must be blank or a non-negative amount.`);
    return '';
  }
  return String(parsed);
}

function formatOptionalText(value: unknown): string {
  return cleanText(value);
}

function isIsoDate(value: string): boolean {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  return date.toISOString().slice(0, 10) === value;
}

export function generateManualBookingId(existingIds: Iterable<string>, date = new Date()): string {
  return generateBookingId(existingIds, 'Manual/Direct', date);
}

export function generateBookingId(existingIds: Iterable<string>, channel: BookingCreateChannel = 'Manual/Direct', date = new Date()): string {
  const datePart = toDateString(date).replace(/-/g, '');
  const prefix = `${CHANNEL_OPTIONS[channel].prefix}-${datePart}-`;
  const taken = new Set(Array.from(existingIds).map(id => id.trim().toUpperCase()));

  for (let sequence = 1; sequence <= 999; sequence += 1) {
    const candidate = `${prefix}${String(sequence).padStart(3, '0')}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }

  return `${prefix}${Date.now().toString().slice(-6)}`;
}

export function buildBookingRow(input: BookingCreateInput): BookingBuildResult {
  const errors: string[] = [];
  const channel = input.channel;
  const channelConfig = CHANNEL_OPTIONS[channel];
  const checkIn = cleanText(input.checkIn);
  const checkout = cleanText(input.checkout);
  const nights = nightsBetween(checkIn, checkout);
  const guestCount = parseNonNegativeInteger(input.guestCount, 'Guest count', errors);
  const pets = parseNonNegativeInteger(input.pets, 'Pets', errors);
  const grossRevenue = formatMoneyCell(input.grossRevenue, 'Gross revenue', errors);
  const cleaningFee = formatMoneyCell(input.cleaningFee, 'Cleaning fee', errors);
  const addGuestFee = formatMoneyCell(input.addGuestFee, 'Additional guest fee', errors);
  const petFee = formatMoneyCell(input.petFee, 'Pet fee', errors);
  const earlyCheckInFee = formatMoneyCell(input.earlyCheckInFee, 'Early check-in fee', errors);
  const lateCheckoutFee = formatMoneyCell(input.lateCheckoutFee, 'Late checkout fee', errors);
  const platformFee = formatMoneyCell(input.platformFee, 'Platform fee', errors);
  const estPayout = formatMoneyCell(input.estPayout, 'Estimated payout', errors);

  if (errors.length > 0) {
    throw new Error(errors.join(' '));
  }

  if (!channelConfig) {
    throw new Error('Booking channel must be Manual/Direct, Airbnb, or VRBO.');
  }

  return {
    nights,
    row: [
      cleanText(input.bookingId),
      channel,
      cleanText(input.guestName),
      cleanText(input.phoneNumber),
      checkIn,
      checkout,
      String(nights),
      String(guestCount),
      String(pets),
      input.status,
      grossRevenue,
      cleaningFee,
      addGuestFee,
      petFee,
      earlyCheckInFee,
      lateCheckoutFee,
      platformFee,
      estPayout,
      '',
      '',
      cleanText(input.notes)
    ]
  };
}

export function buildManualBookingRow(input: Omit<BookingCreateInput, 'channel'>): BookingBuildResult {
  return buildBookingRow({ ...input, channel: 'Manual/Direct' });
}

function normalizeChannel(value: unknown): BookingCreateChannel | undefined {
  const normalized = cleanText(value).toLowerCase();
  if (normalized === 'manual/direct' || normalized === 'manual' || normalized === 'direct') return 'Manual/Direct';
  if (normalized === 'airbnb') return 'Airbnb';
  if (normalized === 'vrbo') return 'VRBO';
  return undefined;
}

export function detectBookingEditSource(sourceValue: unknown, channelValue: unknown): BookingEditSource {
  const source = cleanText(sourceValue).toLowerCase();
  const channel = cleanText(channelValue).toLowerCase();
  if (source.includes('airbnb') || channel.includes('airbnb')) return 'airbnb';
  if (source.includes('vrbo') || channel.includes('vrbo')) return 'vrbo';
  if (source.includes('manual') || source.includes('direct') || channel.includes('manual') || channel.includes('direct')) return 'manual';
  return 'unknown';
}

function normalizeCreateChannel(value: unknown): BookingCreateChannel | undefined {
  return normalizeChannel(value);
}

function normalizeEditStatus(value: unknown, errors: string[]): BookingEditStatus {
  const normalized = cleanText(value).toLowerCase();
  if (normalized === 'confirmed') return 'confirmed';
  if (normalized === 'pending') return 'pending';
  if (normalized === 'cancelled' || normalized === 'canceled') return 'cancelled';
  errors.push('Booking status must be pending, confirmed, or cancelled.');
  return 'pending';
}

const FIELD_TO_COLUMN: Record<string, { column: string; index: number; label: string; kind: 'text' | 'date' | 'integer' | 'money' | 'status' | 'channel' }> = {
  channel: { column: 'B', index: 1, label: 'Channel', kind: 'channel' },
  guestName: { column: 'C', index: 2, label: 'Guest name', kind: 'text' },
  phoneNumber: { column: 'D', index: 3, label: 'Phone number', kind: 'text' },
  checkIn: { column: 'E', index: 4, label: 'Check-in date', kind: 'date' },
  checkout: { column: 'F', index: 5, label: 'Checkout date', kind: 'date' },
  guestCount: { column: 'H', index: 7, label: 'Guest count', kind: 'integer' },
  pets: { column: 'I', index: 8, label: 'Pets', kind: 'integer' },
  status: { column: 'J', index: 9, label: 'Booking status', kind: 'status' },
  grossRevenue: { column: 'K', index: 10, label: 'Gross revenue', kind: 'money' },
  cleaningFee: { column: 'L', index: 11, label: 'Cleaning fee', kind: 'money' },
  addGuestFee: { column: 'M', index: 12, label: 'Additional guest fee', kind: 'money' },
  petFee: { column: 'N', index: 13, label: 'Pet fee', kind: 'money' },
  earlyCheckInFee: { column: 'O', index: 14, label: 'Early check-in fee', kind: 'money' },
  lateCheckoutFee: { column: 'P', index: 15, label: 'Late checkout fee', kind: 'money' },
  platformFee: { column: 'Q', index: 16, label: 'Platform fee', kind: 'money' },
  estPayout: { column: 'R', index: 17, label: 'Estimated payout', kind: 'money' },
  payoutDate: { column: 'S', index: 18, label: 'Payout date', kind: 'text' },
  paymentStatus: { column: 'T', index: 19, label: 'Payment status', kind: 'text' },
  notes: { column: 'U', index: 20, label: 'Notes', kind: 'text' }
};

const PROTECTED_FIELDS = new Set([
  'bookingId',
  'id',
  'a',
  'calendarUid',
  'sourceEmailLink',
  'source',
  'reconciliationStatus',
  'dataCompleteness',
  'lastCalendarSync',
  'lastEmailSync',
  'conflictNotes',
  'actualPayout',
  'v',
  'w',
  'x',
  'y',
  'z',
  'aa',
  'ab',
  'ac',
  'ad'
]);

function valueForField(key: string, value: unknown, errors: string[]): string {
  const field = FIELD_TO_COLUMN[key];
  switch (field.kind) {
    case 'channel': {
      const channel = normalizeCreateChannel(value);
      if (channel !== 'Manual/Direct') {
        errors.push('Direct booking channel must remain Manual/Direct.');
        return 'Manual/Direct';
      }
      return channel;
    }
    case 'date': {
      const date = cleanText(value);
      if (!date) {
        errors.push(`${field.label} is required.`);
      } else if (!isIsoDate(date)) {
        errors.push(`${field.label} must use YYYY-MM-DD.`);
      }
      return date;
    }
    case 'integer':
      return String(parseNonNegativeInteger(value, field.label, errors));
    case 'money':
      return formatMoneyCell(value, field.label, errors);
    case 'status':
      return normalizeEditStatus(value, errors);
    case 'text':
    default:
      return formatOptionalText(value);
  }
}

function isAllowedColumnForSource(column: string, source: BookingEditSource): boolean {
  if (source === 'airbnb' || source === 'vrbo') {
    return column >= 'C' && column <= 'U';
  }
  return column >= 'B' && column <= 'U';
}

export function validateBookingEditInput(
  input: BookingEditInput,
  existingRow: string[],
  rowNumber: number,
  source: BookingEditSource = detectBookingEditSource('', existingRow[1])
): BookingEditValidationResult {
  const errors: string[] = [];
  const protectedErrors: string[] = [];
  const updates = input.updates || {};
  const keys = Object.keys(updates);

  if (!Number.isInteger(input.expectedRowIndex) || input.expectedRowIndex !== rowNumber) {
    errors.push('A matching booking row number is required.');
  }
  if (!input.expectedBookingId || cleanText(input.expectedBookingId).toUpperCase() !== cleanText(existingRow[0]).toUpperCase()) {
    errors.push('The expected Booking ID does not match the target row.');
  }
  if (keys.length === 0) {
    errors.push('At least one booking field is required.');
  }

  const nextRow = [...existingRow];
  const cellUpdates: BookingCellUpdate[] = [];

  keys.forEach((key) => {
    if (PROTECTED_FIELDS.has(key)) {
      protectedErrors.push(`${key} is protected.`);
      return;
    }

    const field = FIELD_TO_COLUMN[key];
    if (!field) {
      errors.push(`Unsupported booking field: ${key}.`);
      return;
    }
    if (!isAllowedColumnForSource(field.column, source)) {
      protectedErrors.push(`${field.label} is protected for this booking source.`);
      return;
    }

    const value = valueForField(key, updates[key], errors);
    nextRow[field.index] = value;
  });

  const checkIn = normalizeSheetDate(cleanText(nextRow[4]));
  const checkout = normalizeSheetDate(cleanText(nextRow[5]));
  if (checkIn && checkout && isIsoDate(checkIn) && isIsoDate(checkout)) {
    const nights = nightsBetween(checkIn, checkout);
    if (nights <= 0) {
      errors.push('Checkout must be after check-in.');
    } else {
      nextRow[6] = String(nights);
    }
  }

  keys.forEach((key) => {
    const field = FIELD_TO_COLUMN[key];
    if (!field || !isAllowedColumnForSource(field.column, source)) return;
    const current = cleanText(existingRow[field.index]);
    const next = cleanText(nextRow[field.index]);
    if (current !== next) {
      cellUpdates.push({
        column: field.column,
        range: `Bookings!${field.column}${rowNumber}`,
        value: next
      });
    }
  });

  const datesChanged = keys.includes('checkIn') || keys.includes('checkout');
  if (datesChanged && cleanText(existingRow[6]) !== cleanText(nextRow[6])) {
    cellUpdates.push({
      column: 'G',
      range: `Bookings!G${rowNumber}`,
      value: cleanText(nextRow[6])
    });
  }

  if (protectedErrors.length > 0) {
    return { ok: false, errors: protectedErrors, code: 'PROTECTED_FIELD', updates: [] };
  }
  if (errors.length > 0) {
    return { ok: false, errors, code: 'VALIDATION_ERROR', updates: [] };
  }

  return {
    ok: true,
    errors: [],
    updates: cellUpdates,
    nights: Number(nextRow[6]) || undefined
  };
}

export function validateBookingCreateInput(
  input: Partial<BookingCreateInput>,
  existingIds: Iterable<string>
): BookingValidationResult {
  const errors: string[] = [];
  const bookingId = cleanText(input.bookingId).toUpperCase();
  const channel = normalizeChannel(input.channel);
  const guestName = cleanText(input.guestName);
  const checkIn = cleanText(input.checkIn);
  const checkout = cleanText(input.checkout);
  const status = input.status === 'confirmed' ? 'confirmed' : input.status === 'pending' ? 'pending' : undefined;
  const taken = new Set(Array.from(existingIds).map(id => id.trim().toUpperCase()).filter(Boolean));

  if (!bookingId) errors.push('Booking ID is required.');
  if (bookingId && taken.has(bookingId)) errors.push('Booking ID already exists.');
  if (!channel) errors.push('Booking channel must be Manual/Direct.');
  if (channel && channel !== 'Manual/Direct') {
    errors.push('Airbnb and VRBO bookings are created through the tracker/import workflow. Use Add Direct Booking for direct reservations.');
  }
  if (!guestName) errors.push('Guest name is required.');
  if (!checkIn) errors.push('Check-in date is required.');
  if (!checkout) errors.push('Checkout date is required.');
  if (checkIn && !isIsoDate(checkIn)) errors.push('Check-in date must use YYYY-MM-DD.');
  if (checkout && !isIsoDate(checkout)) errors.push('Checkout date must use YYYY-MM-DD.');
  if (!status) errors.push('Booking status must be pending or confirmed.');

  if (checkIn && checkout && isIsoDate(checkIn) && isIsoDate(checkout)) {
    const nights = nightsBetween(checkIn, checkout);
    if (nights <= 0) {
      errors.push('Checkout must be after check-in.');
    }
  }

  const normalized: BookingCreateInput = {
    bookingId,
    channel: channel || 'Manual/Direct',
    guestName,
    phoneNumber: cleanText(input.phoneNumber),
    checkIn,
    checkout,
    status: status || 'pending',
    guestCount: input.guestCount,
    pets: input.pets,
    notes: cleanText(input.notes),
    grossRevenue: input.grossRevenue,
    cleaningFee: input.cleaningFee,
    addGuestFee: input.addGuestFee,
    petFee: input.petFee,
    earlyCheckInFee: input.earlyCheckInFee,
    lateCheckoutFee: input.lateCheckoutFee,
    platformFee: input.platformFee,
    estPayout: input.estPayout
  };

  let built: BookingBuildResult | undefined;
  if (errors.length === 0) {
    try {
      built = buildBookingRow(normalized);
    } catch (error: any) {
      errors.push(error.message || 'Booking row could not be built.');
    }
  } else {
    parseNonNegativeInteger(input.guestCount, 'Guest count', errors);
    parseNonNegativeInteger(input.pets, 'Pets', errors);
    formatMoneyCell(input.grossRevenue, 'Gross revenue', errors);
    formatMoneyCell(input.cleaningFee, 'Cleaning fee', errors);
    formatMoneyCell(input.addGuestFee, 'Additional guest fee', errors);
    formatMoneyCell(input.petFee, 'Pet fee', errors);
    formatMoneyCell(input.earlyCheckInFee, 'Early check-in fee', errors);
    formatMoneyCell(input.lateCheckoutFee, 'Late checkout fee', errors);
    formatMoneyCell(input.platformFee, 'Platform fee', errors);
    formatMoneyCell(input.estPayout, 'Estimated payout', errors);
  }

  if (errors.length > 0 || !built) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    errors: [],
    row: built.row,
    nights: built.nights
  };
}

export function validateManualBookingCreateInput(
  input: Partial<Omit<BookingCreateInput, 'channel'>>,
  existingIds: Iterable<string>
): BookingValidationResult {
  return validateBookingCreateInput({ ...input, channel: 'Manual/Direct' }, existingIds);
}
