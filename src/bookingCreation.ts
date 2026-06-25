import { nightsBetween, toDateString } from './dateUtils';

export type BookingCreateStatus = 'pending' | 'confirmed';
export type BookingCreateChannel = 'Manual/Direct' | 'Airbnb' | 'VRBO';
export type BookingCreateSource = 'manual' | 'airbnb' | 'vrbo';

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
  if (!channel) errors.push('Booking channel must be Manual/Direct, Airbnb, or VRBO.');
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
