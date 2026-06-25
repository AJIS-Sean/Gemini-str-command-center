import { Booking, DerivedTurnover, Turnover, TurnoverChecklistKey } from './types';
import { addDays, parseLocalDate, toDateString } from './dateUtils';

export const TURNOVER_CHECKLIST_ITEMS: { key: TurnoverChecklistKey; label: string }[] = [
  { key: 'bedsReset', label: 'Beds Reset' },
  { key: 'bathroomsCleaned', label: 'Bathrooms Cleaned' },
  { key: 'kitchenCleaned', label: 'Kitchen Cleaned' },
  { key: 'floorsCleaned', label: 'Floors Cleaned' },
  { key: 'trashRemoved', label: 'Trash Removed' },
  { key: 'suppliesRestocked', label: 'Supplies Restocked' },
  { key: 'linensTowelsChecked', label: 'Linens/Towels Checked' },
  { key: 'thermostatChecked', label: 'Thermostat Checked' },
  { key: 'entryAccessConfirmed', label: 'Entry/Access Confirmed' },
  { key: 'finalReadyConfirmed', label: 'Final Ready Confirmed' },
];

export function calculateTurnoverStatus(completedChecklistItems: number, totalChecklistItems: number, issueFlag: boolean): 'Not Started' | 'In Progress' | 'Complete' | 'Blocked' {
  if (issueFlag) return 'Blocked';
  if (completedChecklistItems === 0) return 'Not Started';
  if (completedChecklistItems === totalChecklistItems) return 'Complete';
  return 'In Progress';
}

function normalizedName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function daysApart(left: string, right: string): number {
  const leftDate = parseLocalDate(left);
  const rightDate = parseLocalDate(right);
  return Math.abs(Math.round((leftDate.getTime() - rightDate.getTime()) / 86400000));
}

export function isDerivedTurnoverEligible(booking: Booking): boolean {
  return booking.status !== 'cancelled' &&
    booking.source !== 'blocked' &&
    Boolean(booking.end) &&
    ['airbnb', 'vrbo', 'manual'].includes(booking.source);
}

export function findMatchingTurnover(booking: Booking, turnovers: Turnover[]): Turnover | undefined {
  return turnovers.find(turnover => turnover.bookingId === booking.id) ||
    turnovers.find(turnover => turnover.checkoutDate === booking.end) ||
    turnovers.find(turnover =>
      normalizedName(turnover.guestName) === normalizedName(booking.guest) &&
      Boolean(turnover.checkoutDate) &&
      daysApart(turnover.checkoutDate, booking.end) <= 1
    );
}

export function calculateReadiness(turnover?: Turnover) {
  if (!turnover) {
    return {
      readinessPercent: undefined,
      completedChecklistItems: 0,
      totalChecklistItems: TURNOVER_CHECKLIST_ITEMS.length,
      issueFlag: false,
      statusLabel: 'No checklist linked'
    };
  }

  const completedChecklistItems = TURNOVER_CHECKLIST_ITEMS.filter(item => turnover[item.key] === true).length;
  const totalChecklistItems = TURNOVER_CHECKLIST_ITEMS.length;
  const readinessPercent = Math.round((completedChecklistItems / totalChecklistItems) * 100);
  const issueFlag = turnover.issueFlag === true;
  const statusLabel = calculateTurnoverStatus(completedChecklistItems, totalChecklistItems, issueFlag);

  return {
    readinessPercent,
    completedChecklistItems,
    totalChecklistItems,
    issueFlag,
    statusLabel
  };
}

export function buildDerivedTurnovers(bookings: Booking[], turnovers: Turnover[]): DerivedTurnover[] {
  const blockedDates = new Set(
    bookings
      .filter(booking => booking.source === 'blocked')
      .flatMap(booking => {
        const dates: string[] = [];
        const start = parseLocalDate(booking.start);
        const end = parseLocalDate(booking.end);
        for (let date = start; date < end; date = addDays(date, 1)) {
          dates.push(toDateString(date));
        }
        return dates;
      })
  );

  const seen = new Set<string>();

  return bookings.flatMap(booking => {
    if (!isDerivedTurnoverEligible(booking)) return [];

    const turnoverStart = toDateString(parseLocalDate(booking.end));
    if (!turnoverStart || blockedDates.has(turnoverStart)) return [];

    const id = `derived-turnover-${booking.id}-${turnoverStart}`;
    if (seen.has(id)) return [];
    seen.add(id);

    const matchedTurnover = findMatchingTurnover(booking, turnovers);
    const readiness = calculateReadiness(matchedTurnover);

    return [{
      id,
      booking,
      turnoverStart,
      turnoverEnd: toDateString(addDays(parseLocalDate(turnoverStart), 1)),
      matchedTurnover,
      ...readiness
    }];
  });
}
