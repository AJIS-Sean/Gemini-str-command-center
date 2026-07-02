import { toDateString } from './dateUtils';

export interface HoursCreateInput {
  date: string;
  person: string;
  category: string;
  hours: number | string;
  relatedBookingId?: string;
  relatedTaskId?: string;
  description?: string;
  notes?: string;
}

export interface ExpenseCreateInput {
  date: string;
  vendor: string;
  category: string;
  amount: number | string;
  paymentMethod: string;
  relatedBookingId?: string;
  receiptLink?: string;
  notes?: string;
}

export type ExpenseEditInput = ExpenseCreateInput;

export interface RowValidationResult {
  ok: boolean;
  errors: string[];
  row?: string[];
  entryId?: string;
  expenseId?: string;
}

export interface ExpenseEditValidationResult {
  ok: boolean;
  errors: string[];
  valuesBH?: string[];
  notes?: string;
}

export const HOUR_CATEGORIES = [
  'Cleaning / Turnover',
  'Laundry / Linens',
  'Guest Communication',
  'Maintenance',
  'Supplies / Restocking',
  'Lawn / Exterior',
  'Admin / Finance',
  'Listing / Pricing',
  'Travel / Property Visit',
  'Other'
];

export const EXPENSE_CATEGORIES = [
  'Cleaning',
  'Supplies',
  'Maintenance',
  'Repairs',
  'Utilities',
  'Lawn / Exterior',
  'Platform Fees',
  'Insurance',
  'Mortgage / Interest Reference',
  'HOA / Compliance',
  'Furniture / Appliances',
  'Admin / Software',
  'Other'
];

export const PAYMENT_METHODS = [
  'Business Checking',
  'Business Credit Card',
  'Personal Reimbursement',
  'Cash',
  'Other'
];

function cleanText(value: unknown): string {
  return String(value ?? '').trim();
}

function isIsoDate(value: string): boolean {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  return date.toISOString().slice(0, 10) === value;
}

function parsePositiveNumber(value: unknown, fieldLabel: string, errors: string[]): string {
  const text = cleanText(value).replace(/[$,]/g, '');
  const parsed = Number(text);
  if (!text || !Number.isFinite(parsed) || parsed <= 0) {
    errors.push(`${fieldLabel} must be greater than zero.`);
    return '';
  }
  return String(parsed);
}

function generateEntryId(existingIds: Iterable<string>, prefix: string, date = new Date()): string {
  const datePart = toDateString(date).replace(/-/g, '');
  const taken = new Set(Array.from(existingIds).map(id => id.trim().toUpperCase()));
  for (let sequence = 1; sequence <= 999; sequence += 1) {
    const candidate = `${prefix}-${datePart}-${String(sequence).padStart(3, '0')}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${prefix}-${datePart}-${Date.now().toString().slice(-6)}`;
}

export function generateHourEntryId(existingIds: Iterable<string>, date = new Date()) {
  return generateEntryId(existingIds, 'HRS', date);
}

export function generateExpenseId(existingIds: Iterable<string>, date = new Date()) {
  return generateEntryId(existingIds, 'EXP', date);
}

export function validateHoursCreateInput(input: Partial<HoursCreateInput>, existingIds: Iterable<string>): RowValidationResult {
  const errors: string[] = [];
  const date = cleanText(input.date);
  const person = cleanText(input.person);
  const category = cleanText(input.category);
  const hours = parsePositiveNumber(input.hours, 'Hours', errors);
  const entryId = generateHourEntryId(existingIds);

  if (!date) errors.push('Date is required.');
  if (date && !isIsoDate(date)) errors.push('Date must use YYYY-MM-DD.');
  if (person !== 'Sean' && person !== 'Anneza') errors.push('Person must be Sean or Anneza.');
  if (!category) errors.push('Category is required.');

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    entryId,
    row: [
      entryId,
      date,
      person,
      category,
      hours,
      cleanText(input.relatedBookingId),
      cleanText(input.relatedTaskId),
      cleanText(input.description),
      cleanText(input.notes)
    ]
  };
}

export function validateExpenseCreateInput(input: Partial<ExpenseCreateInput>, existingIds: Iterable<string>): RowValidationResult {
  const errors: string[] = [];
  const date = cleanText(input.date);
  const vendor = cleanText(input.vendor);
  const category = cleanText(input.category);
  const amount = parsePositiveNumber(input.amount, 'Amount', errors);
  const paymentMethod = cleanText(input.paymentMethod);
  const expenseId = generateExpenseId(existingIds);

  if (!date) errors.push('Date is required.');
  if (date && !isIsoDate(date)) errors.push('Date must use YYYY-MM-DD.');
  if (!vendor) errors.push('Vendor is required.');
  if (!category) errors.push('Category is required.');
  if (!paymentMethod) errors.push('Payment method is required.');

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    expenseId,
    row: [
      expenseId,
      date,
      vendor,
      category,
      amount,
      paymentMethod,
      cleanText(input.relatedBookingId),
      cleanText(input.receiptLink)
    ]
  };
}

export function validateExpenseEditInput(input: Partial<ExpenseEditInput>): ExpenseEditValidationResult {
  const errors: string[] = [];
  const date = cleanText(input.date);
  const vendor = cleanText(input.vendor);
  const category = cleanText(input.category);
  const amount = parsePositiveNumber(input.amount, 'Amount', errors);
  const paymentMethod = cleanText(input.paymentMethod);

  if (!date) errors.push('Date is required.');
  if (date && !isIsoDate(date)) errors.push('Date must use YYYY-MM-DD.');
  if (!vendor) errors.push('Vendor is required.');
  if (!category) errors.push('Category is required.');
  if (!paymentMethod) errors.push('Payment method is required.');

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    valuesBH: [
      date,
      vendor,
      category,
      amount,
      paymentMethod,
      cleanText(input.relatedBookingId),
      cleanText(input.receiptLink)
    ],
    notes: cleanText(input.notes)
  };
}

export type HoursEditInput = HoursCreateInput;

export interface HoursEditValidationResult {
  ok: boolean;
  errors: string[];
  valuesBI?: string[];
}

export function validateHoursEditInput(input: Partial<HoursEditInput>): HoursEditValidationResult {
  const errors: string[] = [];
  const date = cleanText(input.date);
  const person = cleanText(input.person);
  const category = cleanText(input.category);
  const hours = parsePositiveNumber(input.hours, 'Hours', errors);

  if (!date) errors.push('Date is required.');
  if (date && !isIsoDate(date)) errors.push('Date must use YYYY-MM-DD.');
  if (person !== 'Sean' && person !== 'Anneza') errors.push('Person must be Sean or Anneza.');
  if (!category) errors.push('Category is required.');

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    valuesBI: [
      date,
      person,
      category,
      hours,
      cleanText(input.relatedBookingId),
      cleanText(input.relatedTaskId),
      cleanText(input.description),
      cleanText(input.notes)
    ]
  };
}

