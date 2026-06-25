import { Booking, CalendarImport, Task, Turnover } from './types';
import { findMatchingTurnover } from './turnoverUtils';

export function findRelatedTurnovers(booking: Booking, turnovers: Turnover[]): Turnover[] {
  const primary = findMatchingTurnover(booking, turnovers);
  const related = turnovers.filter(turnover =>
    turnover.bookingId === booking.id ||
    (!!booking.end && turnover.checkoutDate === booking.end) ||
    (!!primary && turnover.turnoverId === primary.turnoverId)
  );

  if (primary && !related.some(turnover => turnover.turnoverId === primary.turnoverId)) {
    return [primary, ...related];
  }

  return related;
}

export function findRelatedTasks(booking: Booking, tasks: Task[], relatedTurnovers: Turnover[]): Task[] {
  const turnoverIds = new Set(relatedTurnovers.map(turnover => turnover.turnoverId).filter(Boolean));
  return tasks.filter(task =>
    task.relatedBookingId === booking.id ||
    (!!task.relatedTurnoverId && turnoverIds.has(task.relatedTurnoverId))
  );
}

export function findRelatedCalendarImports(booking: Booking, calendarImports: CalendarImport[]): CalendarImport[] {
  return calendarImports.filter(item =>
    item.matchedBookingId === booking.id ||
    (!!booking.calendarUid && item.calendarUid === booking.calendarUid)
  );
}
