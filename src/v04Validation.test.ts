import assert from 'node:assert/strict';
import { matchesBookingControls } from './bookingFilters';
import { monthlyEstimatedPayout } from './bookingMetrics';
import { findRelatedCalendarImports, findRelatedTasks, findRelatedTurnovers } from './relatedRecords';
import { parseBookingRow, parseCurrency, parseExpenseRow, parseHourRow, parseLedgerRow, parseTaskRow, parseTurnoverRow } from './sheetParsing';
import { Booking, CalendarImport } from './types';
import { evaluatePropertyStatus, evaluateTurnoverPill } from './statusDecision';
import { calculateTurnoverStatus, findMatchingTurnover } from './turnoverUtils';
import { detectBookingEditSource, generateBookingId, generateManualBookingId, validateBookingCreateInput, validateBookingEditInput, validateManualBookingCreateInput } from './bookingCreation';
import { generateExpenseId, generateHourEntryId, generateLedgerTransactionId, validateExpenseCreateInput, validateExpenseEditInput, validateHoursCreateInput, validateLedgerCreateInput, validateLedgerEditInput } from './operationsLogging';
import { calculateFinancialReport, getFinancialReportPeriodOptions } from './financialReports';
import { BUSINESS_CREDIT_CARD, CAPITAL_ONE_CHECKING, RBFCU_CHECKING, calculateCashflowReport } from './cashflow';
import { bookingIncomeAmount, calculateActualPayoutsByBooking } from './actualPayouts';

function row(values: Record<number, string>): string[] {
  const result: string[] = [];
  Object.entries(values).forEach(([key, value]) => {
    result[Number(key)] = value;
  });
  return result;
}

const blankBooking = parseBookingRow(row({
  0: 'BK-BLANK',
  4: '2026-06-22',
  5: '2026-06-24'
}), 0);

assert.equal(blankBooking.channel, '');
assert.equal(blankBooking.guest, '');
assert.equal(blankBooking.source, 'unknown');
assert.equal(blankBooking.guests, 0);
assert.equal(blankBooking.pets, 0);

assert.equal(parseCurrency(''), undefined);
assert.equal(parseCurrency('$0'), 0);
assert.equal(parseCurrency('0'), 0);

const hourEntry = parseHourRow(row({
  0: 'HR-001',
  1: '6/25/2026',
  2: 'Anneza',
  3: 'Laundry / Linens',
  4: '1.25',
  5: 'MAN-100',
  6: 'TASK-100',
  7: 'Folded towels',
  8: 'Evening reset'
}), 0);
assert.equal(hourEntry.date, '2026-06-25');
assert.equal(hourEntry.hours, 1.25);
assert.equal(hourEntry.relatedBookingId, 'MAN-100');
assert.equal(hourEntry.notes, 'Evening reset');

const expenseEntry = parseExpenseRow(row({
  0: 'EXP-001',
  1: '2026-06-25',
  2: 'Costco',
  3: 'Supplies',
  4: '$42.50',
  5: 'Business Credit Card',
  6: 'MAN-100',
  7: 'https://example.com/receipt',
  8: 'Supplies',
  9: 'Paper goods'
}), 0);
assert.equal(expenseEntry.date, '2026-06-25');
assert.equal(expenseEntry.amount, 42.5);
assert.equal(expenseEntry.receiptLink, 'https://example.com/receipt');

assert.equal(generateHourEntryId(['HRS-20260622-001'], new Date('2026-06-22T10:00:00-05:00')), 'HRS-20260622-002');
assert.equal(generateExpenseId(['EXP-20260622-001'], new Date('2026-06-22T10:00:00-05:00')), 'EXP-20260622-002');
assert.equal(generateLedgerTransactionId(['LED-20260622-001'], new Date('2026-06-22T10:00:00-05:00')), 'LED-20260622-002');

const hoursCreate = validateHoursCreateInput({
  date: '2026-06-22',
  person: 'Sean',
  category: 'Maintenance',
  hours: '0.25',
  relatedBookingId: 'MAN-100',
  relatedTaskId: 'TASK-100',
  description: 'Checked thermostat',
  notes: ''
}, []);
assert.equal(hoursCreate.ok, true);
assert.equal(hoursCreate.row?.length, 9);
assert.equal(hoursCreate.row?.[2], 'Sean');
assert.equal(hoursCreate.row?.[4], '0.25');

const invalidHoursCreate = validateHoursCreateInput({
  date: '2026-06-22',
  person: 'Someone',
  category: 'Maintenance',
  hours: '-1'
}, []);
assert.equal(invalidHoursCreate.ok, false);
assert.match(invalidHoursCreate.errors.join(' '), /Hours/);
assert.match(invalidHoursCreate.errors.join(' '), /Person/);

const expenseCreate = validateExpenseCreateInput({
  date: '2026-06-22',
  vendor: 'Hardware Store',
  category: 'Repairs',
  amount: '$19.99',
  paymentMethod: 'Business Credit Card',
  relatedBookingId: 'MAN-100',
  receiptLink: '',
  notes: 'Door latch'
}, []);
assert.equal(expenseCreate.ok, true);
assert.equal(expenseCreate.row?.length, 8);
assert.equal(expenseCreate.row?.[2], 'Hardware Store');
assert.equal(expenseCreate.row?.[4], '19.99');

const expenseEdit = validateExpenseEditInput({
  date: '2026-06-23',
  vendor: 'Supply Store',
  category: 'Supplies',
  amount: '12.5',
  paymentMethod: 'Business Checking',
  relatedBookingId: '',
  receiptLink: 'https://example.com/receipt',
  notes: 'Paper towels'
});
assert.equal(expenseEdit.ok, true);
assert.equal(expenseEdit.valuesBH?.length, 7);
assert.equal(expenseEdit.valuesBH?.[1], 'Supply Store');
assert.equal(expenseEdit.notes, 'Paper towels');

const invalidExpenseCreate = validateExpenseCreateInput({
  date: '2026-06-22',
  vendor: '',
  category: 'Repairs',
  amount: '0',
  paymentMethod: ''
}, []);
assert.equal(invalidExpenseCreate.ok, false);
assert.match(invalidExpenseCreate.errors.join(' '), /Amount/);
assert.match(invalidExpenseCreate.errors.join(' '), /Vendor/);

const ledgerEntry = parseLedgerRow(row({
  0: 'LED-001',
  1: '2026-06-22',
  2: 'CapitalOne Operating Checking',
  3: 'Opening Balance',
  4: 'Initial operating balance',
  5: '$1,000',
  10: 'Confirmed',
  11: 'Seed balance'
}), 0);
assert.equal(ledgerEntry.date, '2026-06-22');
assert.equal(ledgerEntry.inflow, 1000);
assert.equal(ledgerEntry.status, 'confirmed');

const ledgerCreate = validateLedgerCreateInput({
  date: '2026-06-22',
  account: 'CapitalOne Operating Checking',
  type: 'Booking Payout',
  description: 'Guest payout',
  inflow: '1250',
  outflow: '',
  relatedBookingId: 'BK-100',
  status: 'confirmed'
}, []);
assert.equal(ledgerCreate.ok, true);
assert.equal(ledgerCreate.row?.length, 12);
assert.equal(ledgerCreate.row?.[2], 'CapitalOne Operating Checking');
assert.equal(ledgerCreate.row?.[5], '1250');

const rbfcuLedgerCreate = validateLedgerCreateInput({
  date: '2026-06-22',
  account: 'RBFCU Operating Checking',
  type: 'Opening Balance',
  description: 'RBFCU opening balance',
  inflow: '300',
  outflow: '',
  status: 'confirmed'
}, []);
assert.equal(rbfcuLedgerCreate.ok, true);
assert.equal(rbfcuLedgerCreate.row?.[2], 'RBFCU Operating Checking');

const ledgerEdit = validateLedgerEditInput({
  date: '2026-06-23',
  account: 'Business Credit Card',
  type: 'Credit Card Charge',
  description: 'Supplies',
  inflow: '',
  outflow: '25',
  relatedExpenseId: 'EXP-001',
  status: 'confirmed'
});
assert.equal(ledgerEdit.ok, true);
assert.equal(ledgerEdit.valuesBL?.length, 11);
assert.equal(ledgerEdit.valuesBL?.[1], 'Business Credit Card');

const invalidLedger = validateLedgerCreateInput({
  date: '2026-06-22',
  account: 'Unknown',
  type: 'Booking Payout',
  description: '',
  inflow: '',
  outflow: ''
}, []);
assert.equal(invalidLedger.ok, false);
assert.match(invalidLedger.errors.join(' '), /Account/);
assert.match(invalidLedger.errors.join(' '), /Description/);
assert.match(invalidLedger.errors.join(' '), /inflow or outflow/);

const baseBooking = parseBookingRow(row({
  0: 'BK-100',
  1: 'Airbnb',
  2: 'Cynthia Salisbury',
  4: '2026-06-10',
  5: '2026-06-14',
  7: '2',
  9: 'Confirmed',
  17: '$1,250',
  21: 'CAL-100',
  23: 'Airbnb',
  29: '$1,225.50'
}), 1);
assert.equal(baseBooking.actualPayout, 1225.5);

const idTurnover = parseTurnoverRow(row({
  0: 'TO-ID',
  1: 'BK-100',
  2: 'Someone Else',
  3: '2026-06-20'
}), 0);

const dateTurnover = parseTurnoverRow(row({
  0: 'TO-DATE',
  2: 'Another Guest',
  3: '2026-06-14'
}), 1);

const nameTurnover = parseTurnoverRow(row({
  0: 'TO-NAME',
  2: 'Cynthia Salisbury',
  3: '2026-06-15'
}), 2);

assert.equal(findMatchingTurnover(baseBooking, [idTurnover])?.turnoverId, 'TO-ID');
assert.equal(findMatchingTurnover(baseBooking, [dateTurnover])?.turnoverId, 'TO-DATE');
assert.equal(findMatchingTurnover(baseBooking, [nameTurnover])?.turnoverId, 'TO-NAME');

const relatedTurnovers = findRelatedTurnovers(baseBooking, [idTurnover, dateTurnover, nameTurnover]);
assert.deepEqual(relatedTurnovers.map(turnover => turnover.turnoverId), ['TO-ID', 'TO-DATE']);

const directTask = parseTaskRow(row({
  0: 'TASK-BOOKING',
  7: 'BK-100',
  9: 'Confirm guest message'
}), 0);
const turnoverTask = parseTaskRow(row({
  0: 'TASK-TURNOVER',
  8: 'TO-DATE',
  9: 'Restock towels'
}), 1);
const blankTask = parseTaskRow(row({
  0: 'TASK-BLANK'
}), 2);

assert.equal(blankTask.priority, '');
assert.equal(blankTask.status, '');
assert.equal(blankTask.owner, '');
assert.equal(blankTask.description, '');
assert.deepEqual(
  findRelatedTasks(baseBooking, [directTask, turnoverTask, blankTask], relatedTurnovers).map(task => task.taskId),
  ['TASK-BOOKING', 'TASK-TURNOVER']
);

const calendarImports: CalendarImport[] = [
  {
    calendarUid: 'CAL-OTHER',
    channel: 'Airbnb',
    propertyFeedSource: '',
    eventSummary: '',
    startDate: '2026-06-10',
    endDate: '2026-06-14',
    nights: 4,
    calendarStatus: '',
    lastSeenInFeed: '',
    matchedBookingId: 'BK-100',
    matchStatus: 'Matched',
    importedReservationId: '',
    guestNameHint: '',
    eventDescriptionNotes: '',
    rawIcsData: '',
    conflictNotes: '',
    actionNeeded: false,
    reviewed: false
  },
  {
    calendarUid: 'CAL-100',
    channel: 'Airbnb',
    propertyFeedSource: '',
    eventSummary: '',
    startDate: '2026-06-10',
    endDate: '2026-06-14',
    nights: 4,
    calendarStatus: '',
    lastSeenInFeed: '',
    matchedBookingId: '',
    matchStatus: '',
    importedReservationId: '',
    guestNameHint: '',
    eventDescriptionNotes: '',
    rawIcsData: '',
    conflictNotes: '',
    actionNeeded: false,
    reviewed: false
  }
];

assert.deepEqual(
  findRelatedCalendarImports(baseBooking, calendarImports).map(item => item.calendarUid),
  ['CAL-OTHER', 'CAL-100']
);

const visibleBookings: Booking[] = [
  baseBooking,
  { ...baseBooking, id: 'BK-CANCELLED', status: 'cancelled', guest: 'Hidden Guest' },
  { ...baseBooking, id: 'BK-VRBO', source: 'vrbo', guest: 'Latasha McIntyre', estPayout: 900 }
];

const sharedVisibleIds = visibleBookings
  .filter(booking => matchesBookingControls(booking, 'all', ''))
  .map(booking => booking.id);
assert.deepEqual(sharedVisibleIds, ['BK-100', 'BK-VRBO']);
assert.deepEqual(
  visibleBookings.filter(booking => matchesBookingControls(booking, 'vrbo', 'latasha')).map(booking => booking.id),
  ['BK-VRBO']
);

const payoutTotal = monthlyEstimatedPayout(visibleBookings, 5, 2026);
assert.equal(payoutTotal, 2150);

assert.equal(calculateTurnoverStatus(0, 10, false), 'Not Started');
assert.equal(calculateTurnoverStatus(4, 10, false), 'In Progress');
assert.equal(calculateTurnoverStatus(10, 10, false), 'Complete');
assert.equal(calculateTurnoverStatus(10, 10, true), 'Blocked');

const arrivalToday = { ...baseBooking, id: 'ARR-TODAY', guest: 'Today Guest', start: '2026-06-22', end: '2026-06-25' };
const priorCheckout = { ...baseBooking, id: 'PRIOR', guest: 'Prior Guest', start: '2026-06-19', end: '2026-06-22' };
const incompleteTurnover = parseTurnoverRow(row({
  0: 'TURN-PRIOR',
  1: 'PRIOR',
  2: 'Prior Guest',
  3: '2026-06-22',
  4: '2026-06-22',
  7: 'TRUE',
  8: 'TRUE'
}), 4);

const todayRisk = evaluatePropertyStatus({
  bookings: [priorCheckout, arrivalToday],
  turnovers: [incompleteTurnover],
  tasks: [],
  now: new Date('2026-06-22T14:00:00-05:00')
});
assert.equal(todayRisk.primaryStatus, 'Turnover Risk');
assert.equal(todayRisk.arrivalLabel, 'Today');
assert.equal(todayRisk.readiness.remaining, 8);
assert.equal(evaluateTurnoverPill({ ...todayRisk.activeDerivedTurnover!, readinessPercent: 20 }, { now: new Date('2026-06-22T14:00:00-05:00') }).label, 'Turnover');

const readyTurnover = parseTurnoverRow(row({
  0: 'TURN-READY',
  1: 'PRIOR',
  2: 'Prior Guest',
  3: '2026-06-22',
  4: '2026-06-22',
  16: 'TRUE'
}), 5);
assert.equal(
  evaluatePropertyStatus({
    bookings: [priorCheckout, arrivalToday],
    turnovers: [readyTurnover],
    tasks: [],
    now: new Date('2026-06-22T14:00:00-05:00')
  }).primaryStatus,
  'Vacant Ready'
);

const occupied = evaluatePropertyStatus({
  bookings: [arrivalToday],
  turnovers: [],
  tasks: [],
  now: new Date('2026-06-22T16:00:00-05:00')
});
assert.equal(occupied.primaryStatus, 'Occupied');

const issueTurnover = parseTurnoverRow(row({
  0: 'TURN-ISSUE',
  1: 'PRIOR',
  2: 'Prior Guest',
  3: '2026-06-22',
  4: '2026-06-22',
  17: 'TRUE'
}), 6);
assert.equal(
  evaluatePropertyStatus({
    bookings: [priorCheckout, arrivalToday],
    turnovers: [issueTurnover],
    tasks: [],
    now: new Date('2026-06-22T14:00:00-05:00')
  }).primaryStatus,
  'Needs Attention'
);

assert.equal(
  evaluatePropertyStatus({
    bookings: [],
    turnovers: [],
    tasks: [],
    now: new Date('2026-06-22T14:00:00-05:00')
  }).primaryStatus,
  'Available'
);

assert.equal(
  generateManualBookingId(['MAN-20260622-001', 'man-20260622-002'], new Date('2026-06-22T10:00:00-05:00')),
  'MAN-20260622-003'
);
assert.equal(generateBookingId([], 'Airbnb', new Date('2026-06-22T10:00:00-05:00')), 'AIR-20260622-001');
assert.equal(generateBookingId([], 'VRBO', new Date('2026-06-22T10:00:00-05:00')), 'VRB-20260622-001');

const manualBookingCreate = validateBookingCreateInput({
  bookingId: 'MAN-20260622-010',
  channel: 'Manual/Direct',
  guestName: 'Manual Guest',
  phoneNumber: '555-1212',
  checkIn: '2026-07-01',
  checkout: '2026-07-04',
  status: 'confirmed',
  guestCount: '4',
  pets: '1',
  notes: 'Late arrival',
  grossRevenue: '1200',
  cleaningFee: '',
  addGuestFee: '50',
  petFee: '75',
  earlyCheckInFee: '',
  lateCheckoutFee: '',
  platformFee: '100',
  estPayout: '1125'
}, ['BK-100']);
assert.equal(manualBookingCreate.ok, true);
assert.equal(manualBookingCreate.nights, 3);
assert.equal(manualBookingCreate.row?.length, 21);
assert.equal(manualBookingCreate.row?.[0], 'MAN-20260622-010');
assert.equal(manualBookingCreate.row?.[1], 'Manual/Direct');
assert.equal(manualBookingCreate.row?.[6], '3');
assert.equal(manualBookingCreate.row?.[10], '1200');
assert.equal(manualBookingCreate.row?.[11], '');
assert.equal(manualBookingCreate.row?.[17], '1125');
assert.equal(manualBookingCreate.row?.[20], 'Late arrival');

const airbnbBookingCreate = validateBookingCreateInput({
  bookingId: 'AIR-20260622-010',
  channel: 'Airbnb',
  guestName: 'Air Guest',
  checkIn: '2026-07-01',
  checkout: '2026-07-04',
  status: 'pending'
}, []);
assert.equal(airbnbBookingCreate.ok, false);
assert.match(airbnbBookingCreate.errors.join(' '), /tracker\/import workflow/);

const vrboBookingCreate = validateBookingCreateInput({
  bookingId: 'VRB-20260622-010',
  channel: 'VRBO',
  guestName: 'Vrbo Guest',
  checkIn: '2026-07-01',
  checkout: '2026-07-04',
  status: 'pending'
}, []);
assert.equal(vrboBookingCreate.ok, false);
assert.match(vrboBookingCreate.errors.join(' '), /tracker\/import workflow/);

const duplicateManualBooking = validateManualBookingCreateInput({
  bookingId: 'MAN-20260622-010',
  guestName: 'Manual Guest',
  checkIn: '2026-07-01',
  checkout: '2026-07-04',
  status: 'pending'
}, ['MAN-20260622-010']);
assert.equal(duplicateManualBooking.ok, false);
assert.match(duplicateManualBooking.errors.join(' '), /already exists/);

const blockedChannelBooking = validateBookingCreateInput({
  bookingId: 'BLK-20260622-010',
  channel: 'Blocked' as any,
  guestName: 'Blocked Guest',
  checkIn: '2026-07-01',
  checkout: '2026-07-04',
  status: 'pending'
}, []);
assert.equal(blockedChannelBooking.ok, false);
assert.match(blockedChannelBooking.errors.join(' '), /Manual\/Direct/);

const invalidDateManualBooking = validateManualBookingCreateInput({
  bookingId: 'MAN-20260622-011',
  guestName: 'Manual Guest',
  checkIn: '2026-07-04',
  checkout: '2026-07-04',
  status: 'pending'
}, []);
assert.equal(invalidDateManualBooking.ok, false);
assert.match(invalidDateManualBooking.errors.join(' '), /Checkout must be after check-in/);

const invalidMoneyManualBooking = validateManualBookingCreateInput({
  bookingId: 'MAN-20260622-012',
  guestName: 'Manual Guest',
  checkIn: '2026-07-01',
  checkout: '2026-07-04',
  status: 'pending',
  estPayout: '-1'
}, []);
assert.equal(invalidMoneyManualBooking.ok, false);
assert.match(invalidMoneyManualBooking.errors.join(' '), /Estimated payout/);

const directEditRow = row({
  0: 'MAN-20260622-010',
  1: 'Manual/Direct',
  2: 'Manual Guest',
  4: '2026-07-01',
  5: '2026-07-04',
  6: '3',
  7: '2',
  8: '0',
  9: 'confirmed'
});

const directEdit = validateBookingEditInput({
  expectedBookingId: 'MAN-20260622-010',
  expectedRowIndex: 24,
  updates: {
    guestName: 'Updated Guest',
    checkIn: '2026-07-02',
    checkout: '2026-07-06',
    grossRevenue: '1300',
    guestCount: '3'
  }
}, directEditRow, 24, detectBookingEditSource('', directEditRow[1]));
assert.equal(directEdit.ok, true);
assert.deepEqual(directEdit.updates.map(update => update.range), [
  'Bookings!C24',
  'Bookings!E24',
  'Bookings!F24',
  'Bookings!K24',
  'Bookings!H24',
  'Bookings!G24'
]);
assert.equal(directEdit.nights, 4);

const bookingIdEdit = validateBookingEditInput({
  expectedBookingId: 'MAN-20260622-010',
  expectedRowIndex: 24,
  updates: { bookingId: 'MAN-CHANGED' }
}, directEditRow, 24, 'manual');
assert.equal(bookingIdEdit.ok, false);
assert.equal(bookingIdEdit.code, 'PROTECTED_FIELD');

const protectedFormulaEdit = validateBookingEditInput({
  expectedBookingId: 'MAN-20260622-010',
  expectedRowIndex: 24,
  updates: { source: 'manual', calendarUid: 'CAL-1' }
}, directEditRow, 24, 'manual');
assert.equal(protectedFormulaEdit.ok, false);
assert.equal(protectedFormulaEdit.code, 'PROTECTED_FIELD');

const airbnbEditRow = row({
  0: 'AIR-20260622-010',
  1: 'Airbnb',
  2: 'Air Guest',
  4: '2026-07-01',
  5: '2026-07-04',
  6: '3'
});
const airbnbEdit = validateBookingEditInput({
  expectedBookingId: 'AIR-20260622-010',
  expectedRowIndex: 25,
  updates: { guestName: 'Air Updated', notes: 'Adjusted', channel: 'Manual/Direct' }
}, airbnbEditRow, 25, detectBookingEditSource('', airbnbEditRow[1]));
assert.equal(airbnbEdit.ok, false);
assert.equal(airbnbEdit.code, 'PROTECTED_FIELD');
assert.match(airbnbEdit.errors.join(' '), /Channel/);

const vrboEditRow = row({
  0: 'VRB-20260622-010',
  1: 'VRBO',
  2: 'Vrbo Guest',
  4: '2026-07-01',
  5: '2026-07-04',
  6: '3'
});
const vrboEdit = validateBookingEditInput({
  expectedBookingId: 'VRB-20260622-010',
  expectedRowIndex: 26,
  updates: { guestName: 'Vrbo Updated', notes: 'Adjusted' }
}, vrboEditRow, 26, detectBookingEditSource('', vrboEditRow[1]));
assert.equal(vrboEdit.ok, true);
assert.deepEqual(vrboEdit.updates.map(update => update.range), ['Bookings!C26', 'Bookings!U26']);

const invalidEditDates = validateBookingEditInput({
  expectedBookingId: 'MAN-20260622-010',
  expectedRowIndex: 24,
  updates: { checkout: '2026-07-01' }
}, directEditRow, 24, 'manual');
assert.equal(invalidEditDates.ok, false);
assert.match(invalidEditDates.errors.join(' '), /Checkout must be after check-in/);

const invalidEditMoney = validateBookingEditInput({
  expectedBookingId: 'MAN-20260622-010',
  expectedRowIndex: 24,
  updates: { estPayout: '-5' }
}, directEditRow, 24, 'manual');
assert.equal(invalidEditMoney.ok, false);
assert.match(invalidEditMoney.errors.join(' '), /Estimated payout/);

const invalidEditInteger = validateBookingEditInput({
  expectedBookingId: 'MAN-20260622-010',
  expectedRowIndex: 24,
  updates: { pets: '1.5' }
}, directEditRow, 24, 'manual');
assert.equal(invalidEditInteger.ok, false);
assert.match(invalidEditInteger.errors.join(' '), /Pets/);

const protectedActualPayoutEdit = validateBookingEditInput({
  expectedBookingId: 'MAN-20260622-010',
  expectedRowIndex: 24,
  updates: { actualPayout: '1200' }
}, directEditRow, 24, 'manual');
assert.equal(protectedActualPayoutEdit.ok, false);
assert.equal(protectedActualPayoutEdit.code, 'PROTECTED_FIELD');
assert.match(protectedActualPayoutEdit.errors.join(' '), /actualPayout/);

const financialBookings: Booking[] = [
  parseBookingRow(row({
    0: 'FIN-AIR-001',
    1: 'Airbnb',
    2: 'July Airbnb',
    4: '2026-07-02',
    5: '2026-07-05',
    6: '3',
    9: 'Confirmed',
    17: '900',
    18: '2026-07-04',
    23: 'Airbnb'
  }), 30),
  parseBookingRow(row({
    0: 'FIN-VRB-001',
    1: 'VRBO',
    2: 'July VRBO',
    4: '2026-07-10',
    5: '2026-07-12',
    6: '2',
    9: 'Confirmed',
    17: '600',
    18: '2026-07-12',
    23: 'VRBO'
  }), 31),
  parseBookingRow(row({
    0: 'FIN-MAN-001',
    1: 'Manual/Direct',
    2: 'June Direct',
    4: '2026-06-20',
    5: '2026-06-22',
    6: '2',
    9: 'Confirmed',
    17: '500',
    18: '2026-06-24',
    23: 'Manual'
  }), 32),
  parseBookingRow(row({
    0: 'FIN-CAN-001',
    1: 'Airbnb',
    2: 'Cancelled July',
    4: '2026-07-15',
    5: '2026-07-16',
    6: '1',
    9: 'Cancelled',
    17: '300',
    23: 'Airbnb'
  }), 33),
  parseBookingRow(row({
    0: 'FIN-BLK-001',
    1: 'Blocked',
    2: 'Owner Block',
    4: '2026-07-18',
    5: '2026-07-20',
    6: '2',
    9: 'Confirmed',
    17: '400',
    23: 'Blocked'
  }), 34),
  parseBookingRow(row({
    0: 'FIN-MISS-001',
    1: 'Airbnb',
    2: 'Missing Payout',
    4: '2026-07-22',
    5: '2026-07-24',
    6: '2',
    9: 'Confirmed',
    17: '0',
    23: 'Airbnb'
  }), 35),
  parseBookingRow(row({
    0: 'FIN-BADSTART-001',
    1: 'VRBO',
    2: 'Bad Start',
    4: '',
    5: '2026-07-29',
    9: 'Confirmed',
    17: '700',
    23: 'VRBO'
  }), 36)
];

const financialExpenses = [
  parseExpenseRow(row({
    0: 'FIN-EXP-001',
    1: '2026-07-03',
    2: 'Cleaner',
    3: 'Cleaning',
    4: '200',
    5: 'Business Checking',
    6: 'FIN-AIR-001'
  }), 20),
  parseExpenseRow(row({
    0: 'FIN-EXP-002',
    1: '2026-07-08',
    2: 'Supply Store',
    3: 'Supplies',
    4: '50',
    5: 'Business Credit Card',
    6: 'UNKNOWN-BOOKING'
  }), 21),
  parseExpenseRow(row({
    0: 'FIN-EXP-003',
    1: '2026-06-21',
    2: 'Repair Co',
    3: 'Repairs',
    4: '100',
    5: 'Business Credit Card'
  }), 22),
  parseExpenseRow(row({
    0: 'FIN-EXP-004',
    1: '2026-07-12',
    2: 'Missing Amount',
    3: 'Maintenance',
    5: 'Business Checking'
  }), 23),
  parseExpenseRow(row({
    0: 'FIN-EXP-005',
    1: '2026-07-13',
    2: 'Missing Category',
    4: '25',
    5: 'Business Checking'
  }), 24)
];

const financialToday = new Date('2026-07-04T10:00:00-05:00');
const financialReport = calculateFinancialReport(financialBookings, financialExpenses, '2026-07', financialToday);
assert.equal(financialReport.periodLabel, 'July 2026 P&L');
assert.equal(financialReport.selected.income, 1500);
assert.equal(financialReport.selected.expenses, 275);
assert.equal(financialReport.selected.net, 1225);
assert.equal(financialReport.selected.bookingCount, 3);
assert.equal(financialReport.selected.bookedNights, 7);
assert.equal(Math.round(financialReport.selected.averagePayoutPerBookedNight || 0), 214);
assert.equal(financialReport.comparisonLabel, 'YTD 2026');
assert.equal(financialReport.comparison.income, 2000);
assert.equal(financialReport.comparison.expenses, 375);
assert.equal(financialReport.incomeBySource.find(item => item.key === 'airbnb')?.amount, 900);
assert.equal(financialReport.incomeBySource.find(item => item.key === 'vrbo')?.amount, 600);
assert.equal(financialReport.expensesByCategory.find(item => item.key === 'Cleaning')?.amount, 200);
assert.equal(financialReport.expensesByCategory.find(item => item.key === 'Supplies')?.amount, 50);
assert.equal(financialReport.warnings.missingPayoutBookings.map(booking => booking.id).join(','), 'FIN-MISS-001');
assert.equal(financialReport.warnings.invalidStartBookings.map(booking => booking.id).join(','), 'FIN-BADSTART-001');
assert.equal(financialReport.warnings.missingAmountExpenses.map(expense => expense.expenseId).join(','), 'FIN-EXP-004');
assert.equal(financialReport.warnings.missingCategoryExpenses.map(expense => expense.expenseId).join(','), 'FIN-EXP-005');
assert.equal(financialReport.warnings.unknownBookingExpenses.map(expense => expense.expenseId).join(','), 'FIN-EXP-002');

const financialYtdReport = calculateFinancialReport(financialBookings, financialExpenses, 'ytd', financialToday);
assert.equal(financialYtdReport.periodLabel, 'YTD 2026 P&L');
assert.equal(financialYtdReport.selected.income, 2000);
assert.equal(financialYtdReport.selected.expenses, 375);
assert.equal(financialYtdReport.comparisonLabel, 'All Periods');

const financialAllReport = calculateFinancialReport(financialBookings, financialExpenses, 'all', financialToday);
assert.equal(financialAllReport.periodLabel, 'All Periods P&L');
assert.equal(financialAllReport.selected.income, 2000);
assert.equal(financialAllReport.selected.expenses, 375);
assert.equal(financialAllReport.comparisonLabel, 'YTD 2026');

const financialPeriodOptions = getFinancialReportPeriodOptions(financialBookings, financialExpenses, financialToday);
assert.deepEqual(financialPeriodOptions.slice(0, 4).map(option => option.value), ['all', 'ytd', '2026-07', '2026-06']);

const actualPayoutLedger = [
  parseLedgerRow(row({
    0: 'LED-ACTUAL-ONE',
    1: '2026-07-04',
    2: 'CapitalOne Operating Checking',
    3: 'Booking Payout',
    4: 'First payout',
    5: '700',
    7: 'FIN-AIR-001',
    10: 'confirmed'
  }), 40),
  parseLedgerRow(row({
    0: 'LED-ACTUAL-TWO',
    1: '2026-07-05',
    2: 'RBFCU Operating Checking',
    3: 'Booking Payout',
    4: 'Second payout',
    5: '225.5',
    7: 'fin-air-001',
    10: 'confirmed'
  }), 41),
  parseLedgerRow(row({
    0: 'LED-ACTUAL-PENDING',
    1: '2026-07-06',
    2: 'CapitalOne Operating Checking',
    3: 'Booking Payout',
    4: 'Pending payout',
    5: '100',
    7: 'FIN-AIR-001',
    10: 'pending'
  }), 42),
  parseLedgerRow(row({
    0: 'LED-ACTUAL-VOID',
    1: '2026-07-07',
    2: 'CapitalOne Operating Checking',
    3: 'Booking Payout',
    4: 'Void payout',
    5: '100',
    7: 'FIN-VRB-001',
    10: 'void'
  }), 43),
  parseLedgerRow(row({
    0: 'LED-ACTUAL-OUTFLOW',
    1: '2026-07-08',
    2: 'CapitalOne Operating Checking',
    3: 'Expense Payment',
    4: 'Not a payout',
    6: '100',
    7: 'FIN-AIR-001',
    10: 'confirmed'
  }), 44)
];
const actualPayoutsByBooking = calculateActualPayoutsByBooking(actualPayoutLedger);
assert.equal(actualPayoutsByBooking.get('FIN-AIR-001'), 925.5);
assert.equal(actualPayoutsByBooking.has('FIN-VRB-001'), false);

const actualPayoutReport = calculateFinancialReport([
  parseBookingRow(row({
    0: 'FIN-ACTUAL-001',
    1: 'Airbnb',
    2: 'Actual Payout Guest',
    4: '2026-07-02',
    5: '2026-07-05',
    6: '3',
    9: 'Confirmed',
    17: '900',
    23: 'Airbnb',
    29: '925.5'
  }), 45),
  parseBookingRow(row({
    0: 'FIN-FALLBACK-001',
    1: 'VRBO',
    2: 'Estimated Payout Guest',
    4: '2026-07-10',
    5: '2026-07-12',
    6: '2',
    9: 'Confirmed',
    17: '600',
    23: 'VRBO'
  }), 46),
  parseBookingRow(row({
    0: 'FIN-NO-PAYOUT-001',
    1: 'Airbnb',
    2: 'No Payout Guest',
    4: '2026-07-15',
    5: '2026-07-16',
    6: '1',
    9: 'Confirmed',
    23: 'Airbnb'
  }), 47)
], [], '2026-07', financialToday);
assert.equal(bookingIncomeAmount(actualPayoutReport.bookingIncomeRows[0].booking), 925.5);
assert.equal(actualPayoutReport.selected.income, 1525.5);
assert.equal(actualPayoutReport.bookingIncomeRows.find(row => row.booking.id === 'FIN-ACTUAL-001')?.amount, 925.5);
assert.equal(actualPayoutReport.bookingIncomeRows.find(row => row.booking.id === 'FIN-FALLBACK-001')?.amount, 600);
assert.equal(actualPayoutReport.warnings.missingPayoutBookings.map(booking => booking.id).join(','), 'FIN-NO-PAYOUT-001');

const cashflowLedger = [
  parseLedgerRow(row({
    0: 'LED-OPEN',
    1: '2026-06-01',
    2: 'CapitalOne Operating Checking',
    3: 'Opening Balance',
    4: 'Opening balance',
    5: '1000',
    10: 'confirmed'
  }), 0),
  parseLedgerRow(row({
    0: 'LED-RBFCU-OPEN',
    1: '2026-06-02',
    2: 'RBFCU Operating Checking',
    3: 'Opening Balance',
    4: 'RBFCU opening balance',
    5: '300',
    10: 'confirmed'
  }), 1),
  parseLedgerRow(row({
    0: 'LED-PAYOUT',
    1: '2026-06-24',
    2: 'CapitalOne Operating Checking',
    3: 'Booking Payout',
    4: 'June Direct payout',
    5: '500',
    7: 'FIN-MAN-001',
    10: 'confirmed'
  }), 2),
  parseLedgerRow(row({
    0: 'LED-CHECKING-EXP',
    1: '2026-06-25',
    2: 'CapitalOne Operating Checking',
    3: 'Expense Payment',
    4: 'Repair Co',
    6: '100',
    8: 'FIN-EXP-003',
    10: 'confirmed'
  }), 3),
  parseLedgerRow(row({
    0: 'LED-CC-CHARGE',
    1: '2026-07-03',
    2: 'Business Credit Card',
    3: 'Credit Card Charge',
    4: 'Cleaner',
    6: '200',
    8: 'FIN-EXP-001',
    10: 'confirmed'
  }), 4),
  parseLedgerRow(row({
    0: 'LED-CC-PAYMENT',
    1: '2026-07-15',
    2: 'CapitalOne Operating Checking',
    3: 'Credit Card Payment',
    4: 'Card payment',
    6: '50',
    9: 'Business Credit Card',
    10: 'confirmed'
  }), 5)
];

const cashflowReport = calculateCashflowReport(cashflowLedger, financialBookings, financialExpenses, 'all', financialToday);
assert.equal(cashflowReport.capitalOneBalance, 1350);
assert.equal(cashflowReport.rbfcuBalance, 300);
assert.equal(cashflowReport.checkingBalance, 1650);
assert.equal(cashflowReport.creditCardBalance, 150);
assert.equal(cashflowReport.periodInflow, 1800);
assert.equal(cashflowReport.periodOutflow, 350);
assert.equal(cashflowReport.periodNet, 1450);
assert.equal(cashflowReport.suggestions.some(suggestion => suggestion.suggestionId === 'booking-FIN-MAN-001'), false);
assert.equal(cashflowReport.suggestions.some(suggestion => suggestion.suggestionId === 'booking-FIN-AIR-001'), true);
assert.equal(cashflowReport.suggestions.some(suggestion => suggestion.suggestionId === 'booking-FIN-VRB-001'), true);
assert.equal(cashflowReport.suggestions.some(suggestion => suggestion.suggestionId === 'booking-FIN-MISS-001'), true);
assert.equal(cashflowReport.suggestions.some(suggestion => suggestion.suggestionId === 'booking-FIN-BADSTART-001'), true);
assert.equal(cashflowReport.suggestions.some(suggestion => suggestion.suggestionId === 'booking-FIN-CAN-001'), false);
assert.equal(cashflowReport.suggestions.some(suggestion => suggestion.suggestionId === 'booking-FIN-BLK-001'), false);
assert.equal(cashflowReport.suggestions.some(suggestion => suggestion.suggestionId === 'expense-FIN-EXP-003'), false);
assert.equal(cashflowReport.suggestions.some(suggestion => suggestion.suggestionId === 'expense-FIN-EXP-002'), true);
const airbnbPayoutSuggestion = cashflowReport.suggestions.find(suggestion => suggestion.suggestionId === 'booking-FIN-AIR-001');
assert.equal(airbnbPayoutSuggestion?.label, 'Airbnb July Airbnb Payout');
assert.equal(airbnbPayoutSuggestion?.payload.description, 'Airbnb July Airbnb Payout');
const missingPayoutSuggestion = cashflowReport.suggestions.find(suggestion => suggestion.suggestionId === 'booking-FIN-MISS-001');
assert.equal(missingPayoutSuggestion?.payload.inflow, '');
assert.equal(missingPayoutSuggestion?.payload.date, '2026-07-22');
assert.match(missingPayoutSuggestion?.reason || '', /missing payout date and missing estimated payout/);

const cashflowJulyReport = calculateCashflowReport(cashflowLedger, financialBookings, financialExpenses, '2026-07', financialToday);
assert.equal(cashflowJulyReport.periodInflow, 0);
assert.equal(cashflowJulyReport.periodOutflow, 250);
assert.equal(cashflowJulyReport.periodNet, -250);
assert.equal(cashflowJulyReport.suggestions.some(suggestion => suggestion.suggestionId === 'booking-FIN-AIR-001'), true);
assert.equal(cashflowJulyReport.suggestions.some(suggestion => suggestion.suggestionId === 'booking-FIN-BADSTART-001'), true);

const cashflowSplitLedgerReport = calculateCashflowReport([
  ...cashflowLedger,
  parseLedgerRow(row({
    0: 'LED-LEGACY-CHECKING',
    1: '2026-06-03',
    2: 'Operating Checking',
    3: 'Opening Balance',
    4: 'Legacy operating balance',
    5: '25',
    10: 'confirmed'
  }), 6),
  parseLedgerRow(row({
    0: 'LED-RBFCU-TO-CAPITALONE',
    1: '2026-06-26',
    2: 'RBFCU Operating Checking',
    3: 'Transfer',
    4: 'Transfer to CapitalOne',
    6: '100',
    9: 'CapitalOne Operating Checking',
    10: 'confirmed'
  }), 7)
], financialBookings, financialExpenses, 'all', financialToday);
const capitalOneLedgerRows = cashflowSplitLedgerReport.ledgerRows.filter(row => row.ledgerAccount === CAPITAL_ONE_CHECKING);
const rbfcuLedgerRows = cashflowSplitLedgerReport.ledgerRows.filter(row => row.ledgerAccount === RBFCU_CHECKING);
const cardLedgerRows = cashflowSplitLedgerReport.ledgerRows.filter(row => row.ledgerAccount === BUSINESS_CREDIT_CARD);
assert.deepEqual(capitalOneLedgerRows.map(row => row.entry.transactionId), [
  'LED-CC-PAYMENT',
  'LED-RBFCU-TO-CAPITALONE',
  'LED-CHECKING-EXP',
  'LED-PAYOUT',
  'LED-LEGACY-CHECKING',
  'LED-OPEN'
]);
assert.deepEqual(rbfcuLedgerRows.map(row => row.entry.transactionId), ['LED-RBFCU-TO-CAPITALONE', 'LED-RBFCU-OPEN']);
assert.deepEqual(cardLedgerRows.map(row => row.entry.transactionId), ['LED-CC-PAYMENT', 'LED-CC-CHARGE']);
assert.equal(capitalOneLedgerRows.find(row => row.entry.transactionId === 'LED-LEGACY-CHECKING')?.ledgerRunningBalance, 1025);
assert.equal(capitalOneLedgerRows.find(row => row.entry.transactionId === 'LED-RBFCU-TO-CAPITALONE')?.ledgerAmount, 100);
assert.equal(capitalOneLedgerRows.find(row => row.entry.transactionId === 'LED-RBFCU-TO-CAPITALONE')?.ledgerRunningBalance, 1525);
assert.equal(rbfcuLedgerRows.find(row => row.entry.transactionId === 'LED-RBFCU-TO-CAPITALONE')?.ledgerAmount, -100);
assert.equal(rbfcuLedgerRows.find(row => row.entry.transactionId === 'LED-RBFCU-TO-CAPITALONE')?.ledgerRunningBalance, 200);
assert.equal(capitalOneLedgerRows.find(row => row.entry.transactionId === 'LED-CC-PAYMENT')?.ledgerAmount, -50);
assert.equal(cardLedgerRows.find(row => row.entry.transactionId === 'LED-CC-CHARGE')?.ledgerAmount, 200);
assert.equal(cardLedgerRows.find(row => row.entry.transactionId === 'LED-CC-PAYMENT')?.ledgerAmount, -50);
assert.equal(cardLedgerRows.find(row => row.entry.transactionId === 'LED-CC-PAYMENT')?.ledgerRunningBalance, 150);

console.log('v0.4-v0.8 validation tests passed');
