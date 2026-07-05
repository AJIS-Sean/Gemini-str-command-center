import { Booking, ExpenseEntry, LedgerEntry } from './types';
import { LedgerCreateInput } from './operationsLogging';

export interface CashflowPeriodOption {
  value: string;
  label: string;
}

export interface CashflowSuggestion {
  suggestionId: string;
  source: 'booking' | 'expense';
  label: string;
  reason: string;
  payload: LedgerCreateInput;
}

export interface RunningLedgerEntry {
  entry: LedgerEntry;
  ledgerAccount: CashflowLedgerAccount;
  ledgerAmount: number;
  ledgerRunningBalance: number;
  checkingBalance: number;
  capitalOneBalance: number;
  rbfcuBalance: number;
  creditCardBalance: number;
}

export interface CashflowReport {
  selectedPeriod: string;
  periodLabel: string;
  checkingBalance: number;
  capitalOneBalance: number;
  rbfcuBalance: number;
  creditCardBalance: number;
  periodInflow: number;
  periodOutflow: number;
  periodNet: number;
  suggestions: CashflowSuggestion[];
  ledgerRows: RunningLedgerEntry[];
}

export const CAPITAL_ONE_CHECKING = 'CapitalOne Operating Checking';
export const RBFCU_CHECKING = 'RBFCU Operating Checking';
export const BUSINESS_CREDIT_CARD = 'Business Credit Card';
export const LEGACY_OPERATING_CHECKING = 'Operating Checking';
export const CASHFLOW_LEDGER_ACCOUNTS = [CAPITAL_ONE_CHECKING, RBFCU_CHECKING, BUSINESS_CREDIT_CARD] as const;

export type CashflowLedgerAccount = typeof CASHFLOW_LEDGER_ACCOUNTS[number];

function monthKey(date: string | undefined): string {
  const text = String(date || '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 7) : '';
}

function monthSortValue(value: string): number {
  return Number(value.replace('-', ''));
}

function isValidMonth(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value) && Number(value.slice(5, 7)) >= 1 && Number(value.slice(5, 7)) <= 12;
}

function toIsoDateKey(today: Date): string {
  return today.toISOString().slice(0, 7);
}

function toIsoDate(today: Date): string {
  return today.toISOString().slice(0, 10);
}

function currentMonthKey(today: Date): string {
  return toIsoDateKey(today);
}

function isLedgerConfirmed(entry: LedgerEntry): boolean {
  return entry.status === 'confirmed';
}

function isLedgerVisible(entry: LedgerEntry): boolean {
  return entry.status !== 'void';
}

export function normalizeLedgerAccount(account: string): string {
  return account === LEGACY_OPERATING_CHECKING ? CAPITAL_ONE_CHECKING : account;
}

function isCheckingAccount(account: string): boolean {
  const normalized = normalizeLedgerAccount(account);
  return normalized === CAPITAL_ONE_CHECKING || normalized === RBFCU_CHECKING;
}

function signedAccountEffect(entry: LedgerEntry, account: string): number {
  const inflow = entry.inflow || 0;
  const outflow = entry.outflow || 0;
  if (isCheckingAccount(account)) {
    return inflow - outflow;
  }
  if (account === BUSINESS_CREDIT_CARD) {
    return outflow - inflow;
  }
  return inflow - outflow;
}

function applyTransferEffect(entry: LedgerEntry, balances: { capitalOne: number; rbfcu: number; creditCard: number }) {
  const account = normalizeLedgerAccount(entry.account);
  const transferAccount = normalizeLedgerAccount(entry.transferAccount);
  const transferOutflow = entry.outflow || 0;
  if (isCheckingAccount(account) && transferAccount === BUSINESS_CREDIT_CARD && (entry.type === 'Credit Card Payment' || entry.type === 'Transfer')) {
    balances.creditCard -= transferOutflow;
  }
  if (isCheckingAccount(account) && isCheckingAccount(transferAccount) && account !== transferAccount && entry.type === 'Transfer') {
    if (transferAccount === RBFCU_CHECKING) {
      balances.rbfcu += transferOutflow;
    } else {
      balances.capitalOne += transferOutflow;
    }
  }
  if (account === BUSINESS_CREDIT_CARD && isCheckingAccount(transferAccount) && entry.type === 'Transfer') {
    if (transferAccount === RBFCU_CHECKING) {
      balances.rbfcu += transferOutflow;
    } else {
      balances.capitalOne += transferOutflow;
    }
  }
}

function sortLedgerEntries(entries: LedgerEntry[]): LedgerEntry[] {
  return [...entries].sort((a, b) => {
    const dateCompare = (a.date || '').localeCompare(b.date || '');
    if (dateCompare !== 0) return dateCompare;
    return (a.rowIndex || 0) - (b.rowIndex || 0);
  });
}

export function getLedgerAccountEffect(entry: LedgerEntry, ledgerAccount: CashflowLedgerAccount): number {
  const account = normalizeLedgerAccount(entry.account);
  const transferAccount = normalizeLedgerAccount(entry.transferAccount);
  let effect = account === ledgerAccount ? signedAccountEffect(entry, ledgerAccount) : 0;

  if (ledgerAccount === BUSINESS_CREDIT_CARD && isCheckingAccount(account) && transferAccount === BUSINESS_CREDIT_CARD && (entry.type === 'Credit Card Payment' || entry.type === 'Transfer')) {
    effect -= entry.outflow || 0;
  }

  if (isCheckingAccount(ledgerAccount) && isCheckingAccount(account) && transferAccount === ledgerAccount && account !== ledgerAccount && entry.type === 'Transfer') {
    effect += entry.outflow || 0;
  }

  if (ledgerAccount !== BUSINESS_CREDIT_CARD && account === BUSINESS_CREDIT_CARD && transferAccount === ledgerAccount && entry.type === 'Transfer') {
    effect += entry.outflow || 0;
  }

  return effect;
}

function balanceForAccount(balances: { capitalOne: number; rbfcu: number; creditCard: number }, ledgerAccount: CashflowLedgerAccount): number {
  if (ledgerAccount === RBFCU_CHECKING) return balances.rbfcu;
  if (ledgerAccount === BUSINESS_CREDIT_CARD) return balances.creditCard;
  return balances.capitalOne;
}

function isInPeriod(date: string, period: string, today: Date): boolean {
  const key = monthKey(date);
  if (!key) return false;
  if (period === 'all') return true;
  if (period === 'ytd') {
    const currentMonth = currentMonthKey(today);
    return key.startsWith(currentMonth.slice(0, 4)) && monthSortValue(key) <= monthSortValue(currentMonth);
  }
  return key === period;
}

function periodLabel(period: string, today: Date): string {
  if (period === 'all') return 'All periods';
  if (period === 'ytd') return `YTD ${currentMonthKey(today).slice(0, 4)}`;
  if (isValidMonth(period)) return period;
  return currentMonthKey(today);
}

export function getCashflowPeriodOptions(ledger: LedgerEntry[], bookings: Booking[], expenses: ExpenseEntry[], today = new Date()): CashflowPeriodOption[] {
  const months = new Set<string>([currentMonthKey(today)]);
  ledger.forEach(entry => {
    const key = monthKey(entry.date);
    if (key) months.add(key);
  });
  bookings.forEach(booking => {
    const key = monthKey(booking.payoutDate);
    if (key) months.add(key);
  });
  expenses.forEach(expense => {
    const key = monthKey(expense.date);
    if (key) months.add(key);
  });
  return [
    { value: 'all', label: 'All periods' },
    { value: 'ytd', label: `YTD ${currentMonthKey(today).slice(0, 4)}` },
    ...[...months].sort((a, b) => monthSortValue(b) - monthSortValue(a)).map(value => ({ value, label: value }))
  ];
}

export function buildCashflowSuggestions(bookings: Booking[], expenses: ExpenseEntry[], ledger: LedgerEntry[], today = new Date()): CashflowSuggestion[] {
  const confirmedBookingIds = new Set(ledger.filter(isLedgerConfirmed).map(entry => entry.relatedBookingId).filter(Boolean));
  const confirmedExpenseIds = new Set(ledger.filter(isLedgerConfirmed).map(entry => entry.relatedExpenseId).filter(Boolean));
  const suggestions: CashflowSuggestion[] = [];

  bookings.forEach((booking) => {
    if (booking.source === 'blocked' || booking.status === 'cancelled' || !booking.id || confirmedBookingIds.has(booking.id)) {
      return;
    }
    const suggestedDate = booking.payoutDate || booking.start || booking.end || toIsoDate(today);
    const payoutText = booking.estPayout && booking.estPayout > 0 ? booking.estPayout : '';
    const missingDetails = [
      booking.payoutDate ? '' : 'missing payout date',
      booking.estPayout && booking.estPayout > 0 ? '' : 'missing estimated payout'
    ].filter(Boolean);
    const platform = booking.channel || booking.source || 'Booking';
    const description = `${platform} ${booking.guest || booking.id} Payout`;
    suggestions.push({
      suggestionId: `booking-${booking.id}`,
      source: 'booking',
      label: description,
      reason: missingDetails.length > 0
        ? `Booking is not confirmed in cashflow; review ${missingDetails.join(' and ')}.`
        : 'Booking payout has not been confirmed in cashflow.',
      payload: {
        date: suggestedDate,
        account: CAPITAL_ONE_CHECKING,
        type: 'Booking Payout',
        description,
        inflow: payoutText,
        outflow: '',
        relatedBookingId: booking.id,
        relatedExpenseId: '',
        transferAccount: '',
        status: 'confirmed',
        notes: ''
      }
    });
  });

  expenses.forEach((expense) => {
    if (!expense.expenseId || !expense.date || !expense.amount || confirmedExpenseIds.has(expense.expenseId)) {
      return;
    }
    const isCreditCard = expense.paymentMethod === 'Business Credit Card';
    const isChecking = expense.paymentMethod === 'Business Checking';
    suggestions.push({
      suggestionId: `expense-${expense.expenseId}`,
      source: 'expense',
      label: `${expense.vendor || expense.expenseId} expense`,
      reason: isChecking
        ? 'Checking expense has not been confirmed in cashflow.'
        : isCreditCard
          ? 'Credit card charge has not been confirmed in cashflow.'
          : 'Non-operating payment method; confirm only if it should affect operating cashflow.',
      payload: {
        date: expense.date,
        account: isCreditCard ? 'Business Credit Card' : CAPITAL_ONE_CHECKING,
        type: isCreditCard ? 'Credit Card Charge' : 'Expense Payment',
        description: expense.vendor || expense.expenseId,
        inflow: '',
        outflow: expense.amount,
        relatedBookingId: expense.relatedBookingId || '',
        relatedExpenseId: expense.expenseId,
        transferAccount: '',
        status: 'confirmed',
        notes: expense.notes || ''
      }
    });
  });

  return suggestions.sort((a, b) => String(a.payload.date).localeCompare(String(b.payload.date)));
}

export function calculateCashflowReport(
  ledger: LedgerEntry[],
  bookings: Booking[],
  expenses: ExpenseEntry[],
  selectedPeriod: string,
  today = new Date()
): CashflowReport {
  const safePeriod = selectedPeriod === 'all' || selectedPeriod === 'ytd' || isValidMonth(selectedPeriod)
    ? selectedPeriod
    : currentMonthKey(today);
  const confirmedRows = sortLedgerEntries(ledger.filter(isLedgerConfirmed));
  const balances = { capitalOne: 0, rbfcu: 0, creditCard: 0 };
  const runningRows: RunningLedgerEntry[] = [];

  confirmedRows.forEach((entry) => {
    const account = normalizeLedgerAccount(entry.account);
    if (account === CAPITAL_ONE_CHECKING) {
      balances.capitalOne += signedAccountEffect(entry, account);
    }
    if (account === RBFCU_CHECKING) {
      balances.rbfcu += signedAccountEffect(entry, account);
    }
    if (account === BUSINESS_CREDIT_CARD) {
      balances.creditCard += signedAccountEffect(entry, BUSINESS_CREDIT_CARD);
    }
    applyTransferEffect(entry, balances);
    if (isLedgerVisible(entry) && isInPeriod(entry.date, safePeriod, today)) {
      CASHFLOW_LEDGER_ACCOUNTS.forEach((ledgerAccount) => {
        const ledgerAmount = getLedgerAccountEffect(entry, ledgerAccount);
        if (ledgerAmount === 0) return;
        runningRows.push({
          entry,
          ledgerAccount,
          ledgerAmount,
          ledgerRunningBalance: balanceForAccount(balances, ledgerAccount),
          checkingBalance: balances.capitalOne + balances.rbfcu,
          capitalOneBalance: balances.capitalOne,
          rbfcuBalance: balances.rbfcu,
          creditCardBalance: balances.creditCard
        });
      });
    }
  });

  const periodRows = confirmedRows.filter(entry => isLedgerVisible(entry) && isInPeriod(entry.date, safePeriod, today));
  const periodInflow = periodRows.reduce((sum, entry) => sum + (entry.inflow || 0), 0);
  const periodOutflow = periodRows.reduce((sum, entry) => sum + (entry.outflow || 0), 0);

  return {
    selectedPeriod: safePeriod,
    periodLabel: periodLabel(safePeriod, today),
    checkingBalance: balances.capitalOne + balances.rbfcu,
    capitalOneBalance: balances.capitalOne,
    rbfcuBalance: balances.rbfcu,
    creditCardBalance: balances.creditCard,
    periodInflow,
    periodOutflow,
    periodNet: periodInflow - periodOutflow,
    suggestions: buildCashflowSuggestions(bookings, expenses, ledger, today).filter(suggestion => isInPeriod(String(suggestion.payload.date), safePeriod, today)),
    ledgerRows: runningRows.reverse()
  };
}
