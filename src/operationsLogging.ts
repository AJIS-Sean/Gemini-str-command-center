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

export interface LedgerCreateInput {
  date: string;
  account: string;
  type: string;
  description: string;
  inflow?: number | string;
  outflow?: number | string;
  relatedBookingId?: string;
  relatedExpenseId?: string;
  transferAccount?: string;
  status?: string;
  notes?: string;
}

export type ExpenseEditInput = ExpenseCreateInput;
export type LedgerEditInput = LedgerCreateInput;

export interface RowValidationResult {
  ok: boolean;
  errors: string[];
  row?: string[];
  entryId?: string;
  expenseId?: string;
  transactionId?: string;
}

export interface ExpenseEditValidationResult {
  ok: boolean;
  errors: string[];
  valuesBH?: string[];
  notes?: string;
}

export interface LedgerEditValidationResult {
  ok: boolean;
  errors: string[];
  valuesBL?: string[];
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

export const LEDGER_ACCOUNTS = [
  'CapitalOne Operating Checking',
  'RBFCU Operating Checking',
  'Business Credit Card'
];

export const LEDGER_TRANSACTION_TYPES = [
  'Opening Balance',
  'Booking Payout',
  'Expense Payment',
  'Credit Card Charge',
  'Credit Card Payment',
  'Transfer',
  'Adjustment'
];

export const LEDGER_STATUSES = [
  'confirmed',
  'pending',
  'void'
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

function parseOptionalNonNegativeNumber(value: unknown, fieldLabel: string, errors: string[]): string {
  const text = cleanText(value).replace(/[$,]/g, '');
  if (!text) return '';
  const parsed = Number(text);
  if (!Number.isFinite(parsed) || parsed < 0) {
    errors.push(`${fieldLabel} must be zero or greater.`);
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

export function generateLedgerTransactionId(existingIds: Iterable<string>, date = new Date()) {
  return generateEntryId(existingIds, 'LED', date);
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

function validateLedgerValues(input: Partial<LedgerCreateInput>, errors: string[]) {
  const date = cleanText(input.date);
  const account = cleanText(input.account);
  const type = cleanText(input.type);
  const description = cleanText(input.description);
  const inflow = parseOptionalNonNegativeNumber(input.inflow, 'Inflow', errors);
  const outflow = parseOptionalNonNegativeNumber(input.outflow, 'Outflow', errors);
  const transferAccount = cleanText(input.transferAccount);
  const status = cleanText(input.status) || 'confirmed';

  if (!date) errors.push('Date is required.');
  if (date && !isIsoDate(date)) errors.push('Date must use YYYY-MM-DD.');
  if (!LEDGER_ACCOUNTS.includes(account)) errors.push('Account must be CapitalOne Operating Checking, RBFCU Operating Checking, or Business Credit Card.');
  if (!LEDGER_TRANSACTION_TYPES.includes(type)) errors.push('Transaction type is not supported.');
  if (!description) errors.push('Description is required.');
  if (!LEDGER_STATUSES.includes(status)) errors.push('Status must be confirmed, pending, or void.');

  const inflowNumber = inflow ? Number(inflow) : 0;
  const outflowNumber = outflow ? Number(outflow) : 0;
  if (inflowNumber <= 0 && outflowNumber <= 0) errors.push('Enter an inflow or outflow amount.');
  if (inflowNumber > 0 && outflowNumber > 0) errors.push('Use either inflow or outflow, not both.');
  if ((type === 'Credit Card Payment' || type === 'Transfer') && transferAccount && !LEDGER_ACCOUNTS.includes(transferAccount)) {
    errors.push('Transfer account must be CapitalOne Operating Checking, RBFCU Operating Checking, or Business Credit Card.');
  }

  return {
    date,
    account,
    type,
    description,
    inflow,
    outflow,
    relatedBookingId: cleanText(input.relatedBookingId),
    relatedExpenseId: cleanText(input.relatedExpenseId),
    transferAccount,
    status,
    notes: cleanText(input.notes)
  };
}

export function validateLedgerCreateInput(input: Partial<LedgerCreateInput>, existingIds: Iterable<string>): RowValidationResult {
  const errors: string[] = [];
  const values = validateLedgerValues(input, errors);
  const transactionId = generateLedgerTransactionId(existingIds);

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    transactionId,
    row: [
      transactionId,
      values.date,
      values.account,
      values.type,
      values.description,
      values.inflow,
      values.outflow,
      values.relatedBookingId,
      values.relatedExpenseId,
      values.transferAccount,
      values.status,
      values.notes
    ]
  };
}

export function validateLedgerEditInput(input: Partial<LedgerEditInput>): LedgerEditValidationResult {
  const errors: string[] = [];
  const values = validateLedgerValues(input, errors);

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    valuesBL: [
      values.date,
      values.account,
      values.type,
      values.description,
      values.inflow,
      values.outflow,
      values.relatedBookingId,
      values.relatedExpenseId,
      values.transferAccount,
      values.status,
      values.notes
    ]
  };
}

export interface TaskCreateInput {
  createdDate?: string;
  priority?: string;
  status?: string;
  owner?: string;
  dueDate: string;
  category?: string;
  relatedBookingId?: string;
  relatedTurnoverId?: string;
  description: string;
  blocksGuestReadiness?: boolean | string;
  notes?: string;
}

export type TaskEditInput = TaskCreateInput;

export function generateTaskId(existingIds: Iterable<string>, date = new Date()) {
  return generateEntryId(existingIds, 'TSK', date);
}

export function validateTaskCreateInput(input: Partial<TaskCreateInput>, existingIds: Iterable<string>): RowValidationResult & { taskId?: string } {
  const errors: string[] = [];
  const createdDate = cleanText(input.createdDate) || toDateString(new Date());
  const priority = cleanText(input.priority) || 'Medium';
  const status = cleanText(input.status) || 'Open';
  const owner = cleanText(input.owner) || 'Sean';
  const dueDate = cleanText(input.dueDate);
  const category = cleanText(input.category) || 'Maintenance';
  const description = cleanText(input.description);
  const blocksGuestReadiness = input.blocksGuestReadiness === true || cleanText(input.blocksGuestReadiness).toUpperCase() === 'TRUE';
  const taskId = generateTaskId(existingIds);

  if (!dueDate) errors.push('Due date is required.');
  if (dueDate && !isIsoDate(dueDate)) errors.push('Due date must use YYYY-MM-DD.');
  if (!description) errors.push('Description is required.');

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    taskId,
    row: [
      taskId,
      createdDate,
      priority,
      status,
      owner,
      dueDate,
      category,
      cleanText(input.relatedBookingId),
      cleanText(input.relatedTurnoverId),
      description,
      blocksGuestReadiness ? 'TRUE' : 'FALSE',
      status === 'Completed' ? toDateString(new Date()) : '',
      cleanText(input.notes)
    ]
  };
}

export interface TaskEditValidationResult {
  ok: boolean;
  errors: string[];
  valuesBJ?: string[];
}

export function validateTaskEditInput(input: Partial<TaskEditInput>): TaskEditValidationResult {
  const errors: string[] = [];
  const createdDate = cleanText(input.createdDate);
  const priority = cleanText(input.priority) || 'Medium';
  const status = cleanText(input.status) || 'Open';
  const owner = cleanText(input.owner) || 'Sean';
  const dueDate = cleanText(input.dueDate);
  const category = cleanText(input.category) || 'Maintenance';
  const description = cleanText(input.description);
  const blocksGuestReadiness = input.blocksGuestReadiness === true || cleanText(input.blocksGuestReadiness).toUpperCase() === 'TRUE';

  if (!dueDate) errors.push('Due date is required.');
  if (dueDate && !isIsoDate(dueDate)) errors.push('Due date must use YYYY-MM-DD.');
  if (!description) errors.push('Description is required.');

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    valuesBJ: [
      createdDate,
      priority,
      status,
      owner,
      dueDate,
      category,
      cleanText(input.relatedBookingId),
      cleanText(input.relatedTurnoverId),
      description,
      blocksGuestReadiness ? 'TRUE' : 'FALSE',
      status === 'Completed' ? toDateString(new Date()) : '',
      cleanText(input.notes)
    ]
  };
}

