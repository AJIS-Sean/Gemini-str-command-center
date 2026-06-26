import assert from 'node:assert/strict';
import { matchesBookingControls } from './bookingFilters';
import { monthlyEstimatedPayout } from './bookingMetrics';
import { findRelatedCalendarImports, findRelatedTasks, findRelatedTurnovers } from './relatedRecords';
import { parseBookingRow, parseCurrency, parseExpenseRow, parseHourRow, parseTaskRow, parseTurnoverRow } from './sheetParsing';
import { Booking, CalendarImport } from './types';
import { evaluatePropertyStatus, evaluateTurnoverPill } from './statusDecision';
import { calculateTurnoverStatus, findMatchingTurnover } from './turnoverUtils';
import { detectBookingEditSource, generateBookingId, generateManualBookingId, validateBookingCreateInput, validateBookingEditInput, validateManualBookingCreateInput } from './bookingCreation';
import { generateExpenseId, generateHourEntryId, validateExpenseCreateInput, validateExpenseEditInput, validateHoursCreateInput } from './operationsLogging';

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
  23: 'Airbnb'
}), 1);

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

console.log('v0.4-v0.8 validation tests passed');
