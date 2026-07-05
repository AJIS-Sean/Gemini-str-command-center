import { Booking, ExpenseEntry, BookingSource } from './types';
import { bookingIncomeAmount } from './actualPayouts';

export interface FinancialReport {
  selectedPeriod: string;
  periodLabel: string;
  periodDetail: string;
  comparisonLabel: string;
  comparisonDetail: string;
  selected: FinancialPeriodSummary;
  comparison: FinancialPeriodSummary;
  incomeBySource: FinancialBreakdown[];
  expensesByCategory: FinancialBreakdown[];
  topExpenses: ExpenseEntry[];
  bookingIncomeRows: BookingIncomeRow[];
  warnings: FinancialReportWarnings;
}

export interface FinancialPeriodSummary {
  income: number;
  expenses: number;
  net: number;
  expenseRatio: number | null;
  bookingCount: number;
  bookedNights: number;
  averagePayoutPerBookedNight: number | null;
}

export interface FinancialBreakdown {
  key: string;
  label: string;
  amount: number;
  count: number;
}

export interface BookingIncomeRow {
  booking: Booking;
  amount: number;
  nights: number;
}

export interface FinancialReportWarnings {
  missingPayoutBookings: Booking[];
  invalidStartBookings: Booking[];
  missingAmountExpenses: ExpenseEntry[];
  missingCategoryExpenses: ExpenseEntry[];
  unknownBookingExpenses: ExpenseEntry[];
}

export interface FinancialReportPeriodOption {
  value: string;
  label: string;
}

const SOURCE_LABELS: Record<BookingSource, string> = {
  airbnb: 'Airbnb',
  vrbo: 'VRBO',
  manual: 'Direct / Manual',
  blocked: 'Blocked',
  unknown: 'Unknown'
};

function monthKey(date: string | undefined): string {
  const text = String(date || '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 7) : '';
}

function isValidMonthKey(value: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(value)) return false;
  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

function monthSortValue(value: string): number {
  return Number(value.replace('-', ''));
}

function monthLabel(value: string): string {
  if (!isValidMonthKey(value)) return value || 'No month selected';
  const [year, month] = value.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

function currentMonthKey(today: Date): string {
  return today.toISOString().slice(0, 7);
}

function isEligibleBooking(booking: Booking): boolean {
  return booking.source !== 'blocked' && booking.status !== 'cancelled';
}

function safeNights(booking: Booking): number {
  if (booking.nights !== undefined && Number.isFinite(booking.nights) && booking.nights > 0) {
    return booking.nights;
  }
  if (!booking.start || !booking.end) return 0;
  const start = new Date(`${booking.start}T00:00:00`);
  const end = new Date(`${booking.end}T00:00:00`);
  const nights = Math.round((end.getTime() - start.getTime()) / 86400000);
  return Number.isFinite(nights) && nights > 0 ? nights : 0;
}

function summarize(bookings: Booking[], expenses: ExpenseEntry[]): FinancialPeriodSummary {
  const income = bookings.reduce((sum, booking) => sum + bookingIncomeAmount(booking), 0);
  const expenseTotal = expenses.reduce((sum, expense) => sum + Math.max(expense.amount || 0, 0), 0);
  const bookedNights = bookings.reduce((sum, booking) => sum + safeNights(booking), 0);
  return {
    income,
    expenses: expenseTotal,
    net: income - expenseTotal,
    expenseRatio: income > 0 ? expenseTotal / income : null,
    bookingCount: bookings.length,
    bookedNights,
    averagePayoutPerBookedNight: bookedNights > 0 ? income / bookedNights : null
  };
}

function addBreakdown(map: Map<string, FinancialBreakdown>, key: string, label: string, amount: number) {
  const current = map.get(key) || { key, label, amount: 0, count: 0 };
  current.amount += amount;
  current.count += 1;
  map.set(key, current);
}

export function getFinancialReportMonthOptions(bookings: Booking[], expenses: ExpenseEntry[], today = new Date()): string[] {
  const currentMonth = currentMonthKey(today);
  const months = new Set<string>([currentMonth]);
  bookings.forEach((booking) => {
    const key = monthKey(booking.start);
    if (key) months.add(key);
  });
  expenses.forEach((expense) => {
    const key = monthKey(expense.date);
    if (key) months.add(key);
  });
  return [...months].sort((a, b) => monthSortValue(b) - monthSortValue(a));
}

export function getFinancialReportPeriodOptions(bookings: Booking[], expenses: ExpenseEntry[], today = new Date()): FinancialReportPeriodOption[] {
  const year = currentMonthKey(today).slice(0, 4);
  return [
    { value: 'all', label: 'All periods' },
    { value: 'ytd', label: `YTD ${year}` },
    ...getFinancialReportMonthOptions(bookings, expenses, today).map(value => ({ value, label: value }))
  ];
}

export function calculateFinancialReport(
  bookings: Booking[],
  expenses: ExpenseEntry[],
  selectedPeriod: string,
  today = new Date()
): FinancialReport {
  const currentMonth = currentMonthKey(today);
  const currentYear = currentMonth.slice(0, 4);
  const safeSelectedPeriod = selectedPeriod === 'all' || selectedPeriod === 'ytd' || isValidMonthKey(selectedPeriod)
    ? selectedPeriod
    : currentMonth;
  const eligibleBookings = bookings.filter(isEligibleBooking);
  const bookingIds = new Set(bookings.map(booking => booking.id).filter(Boolean));
  const bookingsWithValidMonth = eligibleBookings.filter(booking => monthKey(booking.start));

  const getYtdBookings = (throughMonth: string) => {
    const selectedSortValue = monthSortValue(throughMonth);
    const selectedYear = throughMonth.slice(0, 4);
    return bookingsWithValidMonth.filter((booking) => {
      const key = monthKey(booking.start);
      return key.startsWith(selectedYear) && monthSortValue(key) <= selectedSortValue;
    });
  };
  const getYtdExpenses = (throughMonth: string) => {
    const selectedSortValue = monthSortValue(throughMonth);
    const selectedYear = throughMonth.slice(0, 4);
    return expenses.filter((expense) => {
      const key = monthKey(expense.date);
      return key.startsWith(selectedYear) && monthSortValue(key) <= selectedSortValue;
    });
  };

  let periodLabelText = '';
  let periodDetail = '';
  let comparisonLabel = '';
  let comparisonDetail = '';
  let selectedBookings: Booking[] = [];
  let selectedExpenses: ExpenseEntry[] = [];
  let comparisonBookings: Booking[] = [];
  let comparisonExpenses: ExpenseEntry[] = [];

  if (safeSelectedPeriod === 'all') {
    periodLabelText = 'All Periods P&L';
    periodDetail = 'All eligible booking starts and all logged expenses.';
    comparisonLabel = `YTD ${currentYear}`;
    comparisonDetail = 'January through current month.';
    selectedBookings = bookingsWithValidMonth;
    selectedExpenses = expenses;
    comparisonBookings = getYtdBookings(currentMonth);
    comparisonExpenses = getYtdExpenses(currentMonth);
  } else if (safeSelectedPeriod === 'ytd') {
    periodLabelText = `YTD ${currentYear} P&L`;
    periodDetail = 'January through current month.';
    comparisonLabel = 'All Periods';
    comparisonDetail = 'All eligible booking starts and all logged expenses.';
    selectedBookings = getYtdBookings(currentMonth);
    selectedExpenses = getYtdExpenses(currentMonth);
    comparisonBookings = bookingsWithValidMonth;
    comparisonExpenses = expenses;
  } else {
    const selectedMonth = safeSelectedPeriod;
    const selectedYear = selectedMonth.slice(0, 4);
    periodLabelText = `${monthLabel(selectedMonth)} P&L`;
    periodDetail = 'Income uses booking start month and estimated payout.';
    comparisonLabel = `YTD ${selectedYear}`;
    comparisonDetail = 'January through selected month.';
    selectedBookings = bookingsWithValidMonth.filter(booking => monthKey(booking.start) === selectedMonth);
    selectedExpenses = expenses.filter(expense => monthKey(expense.date) === selectedMonth);
    comparisonBookings = getYtdBookings(selectedMonth);
    comparisonExpenses = getYtdExpenses(selectedMonth);
  }

  const incomeBySourceMap = new Map<string, FinancialBreakdown>();
  selectedBookings.forEach((booking) => {
    addBreakdown(
      incomeBySourceMap,
      booking.source,
      SOURCE_LABELS[booking.source] || SOURCE_LABELS.unknown,
      bookingIncomeAmount(booking)
    );
  });

  const expensesByCategoryMap = new Map<string, FinancialBreakdown>();
  selectedExpenses.forEach((expense) => {
    const key = expense.category || 'Not listed';
    addBreakdown(expensesByCategoryMap, key, key, Math.max(expense.amount || 0, 0));
  });

  return {
    selectedPeriod: safeSelectedPeriod,
    periodLabel: periodLabelText,
    periodDetail,
    comparisonLabel,
    comparisonDetail,
    selected: summarize(selectedBookings, selectedExpenses),
    comparison: summarize(comparisonBookings, comparisonExpenses),
    incomeBySource: [...incomeBySourceMap.values()].sort((a, b) => b.amount - a.amount),
    expensesByCategory: [...expensesByCategoryMap.values()].sort((a, b) => b.amount - a.amount),
    topExpenses: [...selectedExpenses]
      .filter(expense => expense.amount !== undefined)
      .sort((a, b) => (b.amount || 0) - (a.amount || 0))
      .slice(0, 5),
    bookingIncomeRows: [...selectedBookings]
      .sort((a, b) => a.start.localeCompare(b.start))
      .map(booking => ({ booking, amount: bookingIncomeAmount(booking), nights: safeNights(booking) })),
    warnings: {
      missingPayoutBookings: selectedBookings.filter(booking => bookingIncomeAmount(booking) <= 0),
      invalidStartBookings: eligibleBookings.filter(booking => !monthKey(booking.start)),
      missingAmountExpenses: selectedExpenses.filter(expense => expense.amount === undefined),
      missingCategoryExpenses: selectedExpenses.filter(expense => !expense.category),
      unknownBookingExpenses: selectedExpenses.filter(expense => expense.relatedBookingId && !bookingIds.has(expense.relatedBookingId))
    }
  };
}

export function calculateMonthlyFinancialReport(
  bookings: Booking[],
  expenses: ExpenseEntry[],
  selectedMonth: string
): FinancialReport {
  return calculateFinancialReport(bookings, expenses, selectedMonth);
}
