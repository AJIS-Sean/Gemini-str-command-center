import { Booking, CalendarImport, DerivedTurnover, SheetSettings, Task, Turnover } from './types';
import { addDays, nightsBetween, parseLocalDate, toDateString } from './dateUtils';
import { isOccupancyEligibleBooking } from './bookingMetrics';
import { calculateTurnoverStatus, findMatchingTurnover, TURNOVER_CHECKLIST_ITEMS } from './turnoverUtils';

export type PrimaryPropertyStatus =
  | 'Needs Attention'
  | 'Turnover Risk'
  | 'Occupied'
  | 'Turnover Required'
  | 'Vacant Ready'
  | 'Available'
  | 'Blocked'
  | 'Needs Review';

const CENTRAL_TIME_ZONE = 'America/Chicago';
const DEFAULT_CHECK_IN_MINUTES = 15 * 60;
const DEFAULT_CHECKOUT_MINUTES = 11 * 60;

export interface CentralTimeState {
  dateString: string;
  date: Date;
  minutes: number;
}

export interface ReadinessDecision {
  percent: number;
  completed: number;
  total: number;
  remaining: number;
  isComplete: boolean;
  issueOpen: boolean;
  text: string;
}

export interface StatusDecision {
  primaryStatus: PrimaryPropertyStatus;
  statusDetail: string;
  readiness: ReadinessDecision;
  arrivalLabel: string;
  arrivalDetail: string;
  nextStay?: Booking;
  currentStay?: Booking;
  activeTurnover?: Turnover;
  activeDerivedTurnover?: DerivedTurnover;
  blockingTasks: Task[];
  needsReviewCalendarImports: CalendarImport[];
  timeToNextCheckInMinutes?: number;
  timeToNextCheckInText: string;
}

export interface TurnoverPillDecision {
  label: string;
  chip: string;
  dotTone: 'green' | 'yellow' | 'red' | 'gray';
  chipTone: 'green' | 'yellow' | 'red' | 'gray';
}

function normalized(value: string | undefined) {
  return String(value || '').trim().toLowerCase();
}

function isOpenTask(task: Task) {
  const status = normalized(task.status);
  return !task.completedDate && !['complete', 'completed', 'done', 'closed', 'cancelled', 'canceled'].includes(status);
}

function isBlockBooking(booking: Booking) {
  const channel = normalized(booking.channel);
  return booking.source === 'blocked' || channel.includes('owner block') || channel.includes('blocked');
}

export function centralNowParts(now = new Date()): CentralTimeState {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: CENTRAL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(now);

  const valueFor = (type: string) => parts.find(part => part.type === type)?.value || '';
  const dateString = `${valueFor('year')}-${valueFor('month')}-${valueFor('day')}`;
  const minutes = Number(valueFor('hour')) * 60 + Number(valueFor('minute'));
  return { dateString, date: parseLocalDate(dateString), minutes };
}

function parseTimeToMinutes(value: string | number | undefined, fallback: number) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const text = String(value || '').trim();
  if (!text) return fallback;

  const timeMatch = text.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!timeMatch) return fallback;

  let hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2] || 0);
  const period = timeMatch[3]?.toLowerCase();
  if (period === 'pm' && hour < 12) hour += 12;
  if (period === 'am' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return fallback;
  return hour * 60 + minute;
}

function settingValue(settings: SheetSettings | undefined, names: string[]) {
  if (!settings) return undefined;
  const wanted = names.map(name => normalized(name).replace(/[^a-z0-9]/g, ''));
  const entry = Object.entries(settings).find(([key]) => wanted.includes(normalized(key).replace(/[^a-z0-9]/g, '')));
  return entry?.[1];
}

export function getDefaultCheckInMinutes(settings?: SheetSettings) {
  return parseTimeToMinutes(
    settingValue(settings, ['Default Check-in Time', 'Default Check In Time', 'Check-in Time']),
    DEFAULT_CHECK_IN_MINUTES
  );
}

function isStayActive(booking: Booking, central: CentralTimeState, checkInMinutes: number) {
  if (!isOccupancyEligibleBooking(booking) || isBlockBooking(booking)) return false;
  if (booking.start === central.dateString) {
    return central.minutes >= checkInMinutes && booking.end > central.dateString;
  }
  if (booking.end === central.dateString) {
    return central.minutes < DEFAULT_CHECKOUT_MINUTES && booking.start < central.dateString;
  }
  return booking.start < central.dateString && booking.end > central.dateString;
}

function isUpcomingArrival(booking: Booking, central: CentralTimeState, checkInMinutes: number) {
  if (!isOccupancyEligibleBooking(booking)) return false;
  return booking.start > central.dateString ||
    (booking.start === central.dateString && central.minutes < checkInMinutes);
}

function minutesUntilDateTime(dateString: string, timeMinutes: number, central: CentralTimeState) {
  const dateDiffDays = Math.round((parseLocalDate(dateString).getTime() - central.date.getTime()) / 86400000);
  return dateDiffDays * 1440 + timeMinutes - central.minutes;
}

export function formatTimeRemaining(minutes: number | undefined) {
  if (minutes === undefined) return 'No upcoming arrival';
  const abs = Math.abs(minutes);
  const days = Math.floor(abs / 1440);
  const hours = Math.floor((abs % 1440) / 60);
  const mins = abs % 60;

  if (minutes < 0) {
    if (hours === 0 && days === 0) return `Overdue by ${mins}m`;
    return `Overdue by ${days > 0 ? `${days}d ` : ''}${hours}h ${mins}m`;
  }
  if (minutes < 60) return `${minutes}m left`;
  if (minutes <= 1440) return `${hours}h ${mins}m left`;
  return `${days}d ${hours}h left`;
}

export function calculateStatusReadiness(turnover?: Turnover): ReadinessDecision {
  if (!turnover) {
    return {
      percent: 0,
      completed: 0,
      total: TURNOVER_CHECKLIST_ITEMS.length,
      remaining: TURNOVER_CHECKLIST_ITEMS.length,
      isComplete: false,
      issueOpen: false,
      text: 'No active turnover'
    };
  }

  const completed = TURNOVER_CHECKLIST_ITEMS.filter(item => turnover[item.key] === true).length;
  const total = TURNOVER_CHECKLIST_ITEMS.length;
  const isComplete = turnover.finalReadyConfirmed === true || completed === total;
  const percent = isComplete ? 100 : Math.round((completed / total) * 100);
  const remaining = isComplete ? 0 : total - completed;
  const issueOpen = turnover.issueFlag === true;
  return {
    percent,
    completed: isComplete ? total : completed,
    total,
    remaining,
    isComplete,
    issueOpen,
    text: issueOpen ? `Issue open · ${remaining} tasks left` : remaining === 0 ? 'Ready' : `${remaining} tasks left`
  };
}

function derivedTurnoverFrom(activeTurnover: Turnover, booking: Booking, readiness: ReadinessDecision): DerivedTurnover {
  const turnoverStart = activeTurnover.checkoutDate || booking.end;
  return {
    id: `status-turnover-${activeTurnover.turnoverId || activeTurnover.bookingId}`,
    booking,
    turnoverStart,
    turnoverEnd: toDateString(addDays(parseLocalDate(turnoverStart), 1)),
    matchedTurnover: activeTurnover,
    readinessPercent: readiness.percent,
    completedChecklistItems: readiness.completed,
    totalChecklistItems: readiness.total,
    issueFlag: readiness.issueOpen,
    statusLabel: calculateTurnoverStatus(readiness.completed, readiness.total, readiness.issueOpen)
  };
}

function findTurnoverForNextStay(nextStay: Booking | undefined, turnovers: Turnover[]) {
  if (!nextStay) return undefined;
  return [...turnovers]
    .filter(turnover => turnover.nextCheckIn === nextStay.start)
    .sort((a, b) => parseLocalDate(b.checkoutDate).getTime() - parseLocalDate(a.checkoutDate).getTime())[0];
}

function findActiveIncompleteTurnover(turnovers: Turnover[], central: CentralTimeState) {
  return [...turnovers]
    .filter(turnover => turnover.turnoverId && !calculateStatusReadiness(turnover).isComplete)
    .filter(turnover => !turnover.checkoutDate || turnover.checkoutDate <= central.dateString || turnover.nextCheckIn >= central.dateString)
    .sort((a, b) => parseLocalDate(a.checkoutDate || a.nextCheckIn).getTime() - parseLocalDate(b.checkoutDate || b.nextCheckIn).getTime())[0];
}

function hasCalendarReviewImport(calendarImport: CalendarImport, central: CentralTimeState, nextStay?: Booking) {
  const matchStatus = normalized(calendarImport.matchStatus);
  const reviewStatus = !calendarImport.matchedBookingId ||
    ['unmatched', 'possible match', 'conflict'].some(status => matchStatus.includes(status));
  if (!reviewStatus) return false;
  const affectsToday = calendarImport.startDate <= central.dateString && calendarImport.endDate > central.dateString;
  const affectsNextStay = nextStay && calendarImport.startDate <= nextStay.start && calendarImport.endDate >= nextStay.start;
  return affectsToday || Boolean(affectsNextStay);
}

export function evaluatePropertyStatus(input: {
  bookings: Booking[];
  turnovers: Turnover[];
  tasks: Task[];
  calendarImports?: CalendarImport[];
  settings?: SheetSettings;
  now?: Date;
}): StatusDecision {
  const { bookings, turnovers, tasks, calendarImports = [], settings, now } = input;
  const central = centralNowParts(now);
  const checkInMinutes = getDefaultCheckInMinutes(settings);
  const currentStay = bookings.find(booking => isStayActive(booking, central, checkInMinutes));
  const nextStay = [...bookings]
    .filter(booking => isUpcomingArrival(booking, central, checkInMinutes))
    .sort((a, b) => parseLocalDate(a.start).getTime() - parseLocalDate(b.start).getTime())[0];
  const activeBlock = bookings.find(booking => isBlockBooking(booking) && booking.start <= central.dateString && booking.end > central.dateString);
  const nextCheckInMinutes = nextStay ? minutesUntilDateTime(nextStay.start, checkInMinutes, central) : undefined;
  const nextCheckInText = formatTimeRemaining(nextCheckInMinutes);
  const nextStayTurnover = findTurnoverForNextStay(nextStay, turnovers);
  const activeTurnover = nextStayTurnover ||
    (currentStay ? findMatchingTurnover(currentStay, turnovers) : undefined) ||
    findActiveIncompleteTurnover(turnovers, central);
  const readiness = calculateStatusReadiness(activeTurnover);
  const activeTurnoverBooking = activeTurnover
    ? bookings.find(booking => booking.id === activeTurnover.bookingId) ||
      bookings.find(booking => booking.end === activeTurnover.checkoutDate && booking.guest === activeTurnover.guestName)
    : undefined;
  const activeDerivedTurnover = activeTurnover && activeTurnoverBooking
    ? derivedTurnoverFrom(activeTurnover, activeTurnoverBooking, readiness)
    : undefined;
  const blockingTasks = tasks.filter(task => task.blocksGuestReadiness && isOpenTask(task));
  const issueTurnover = turnovers.find(turnover => turnover.issueFlag === true);
  const reviewImports = calendarImports.filter(calendarImport => hasCalendarReviewImport(calendarImport, central, nextStay));
  const turnoverRequired = Boolean(activeTurnover && !readiness.isComplete);

  const baseDecision = {
    readiness,
    nextStay,
    currentStay,
    activeTurnover,
    activeDerivedTurnover,
    blockingTasks,
    needsReviewCalendarImports: reviewImports,
    timeToNextCheckInMinutes: nextCheckInMinutes,
    timeToNextCheckInText: nextCheckInText
  };

  if (issueTurnover || blockingTasks.length > 0) {
    const taskCount = readiness.remaining + blockingTasks.length;
    return {
      ...baseDecision,
      primaryStatus: 'Needs Attention',
      statusDetail: 'Issue or task is blocking guest readiness',
      readiness: { ...readiness, text: `Issue open · ${taskCount} tasks left` },
      arrivalLabel: nextCheckInMinutes !== undefined && nextCheckInMinutes < 0 ? 'Overdue' : nextStay ? nextCheckInText : 'No upcoming arrival',
      arrivalDetail: nextStay ? `Check-in: ${formatShortDate(nextStay.start)}` : 'No upcoming arrival'
    };
  }

  if (!currentStay && turnoverRequired && nextCheckInMinutes !== undefined && nextCheckInMinutes < 0) {
    return {
      ...baseDecision,
      primaryStatus: 'Turnover Risk',
      statusDetail: `Overdue · ${readiness.remaining} tasks left`,
      arrivalLabel: 'Overdue',
      arrivalDetail: formatTimeRemaining(nextCheckInMinutes)
    };
  }

  if (!currentStay && turnoverRequired && nextStay?.start === central.dateString) {
    return {
      ...baseDecision,
      primaryStatus: 'Turnover Risk',
      statusDetail: `Guest arrives in ${nextCheckInText.replace(' left', '')} · ${readiness.remaining} tasks left`,
      arrivalLabel: 'Today',
      arrivalDetail: `Check-in: ${formatShortDate(nextStay.start)} at ${formatMinutes(checkInMinutes)} CT`
    };
  }

  if (!currentStay && turnoverRequired && nextCheckInMinutes !== undefined && nextCheckInMinutes <= 1440) {
    return {
      ...baseDecision,
      primaryStatus: 'Turnover Risk',
      statusDetail: `Guest arrives in ${nextCheckInText.replace(' left', '')} · ${readiness.remaining} tasks left`,
      arrivalLabel: nextCheckInText.replace(' left', ''),
      arrivalDetail: `Check-in: ${formatShortDate(nextStay!.start)} at ${formatMinutes(checkInMinutes)} CT`
    };
  }

  if (currentStay) {
    return {
      ...baseDecision,
      primaryStatus: 'Occupied',
      statusDetail: 'Guest is currently in stay',
      arrivalLabel: currentStay.end ? `Checkout ${formatShortDate(currentStay.end)}` : 'Occupied',
      arrivalDetail: nextStay ? `Next check-in: ${formatShortDate(nextStay.start)}` : 'No upcoming arrival'
    };
  }

  if (!currentStay && turnoverRequired) {
    return {
      ...baseDecision,
      primaryStatus: 'Turnover Required',
      statusDetail: 'Cleanup/reset is needed, but not urgent yet',
      arrivalLabel: nextStay ? nextCheckInText : 'No upcoming arrival',
      arrivalDetail: nextStay ? `Next check-in: ${formatShortDate(nextStay.start)}` : 'No upcoming guest scheduled'
    };
  }

  if (!currentStay && readiness.isComplete && nextStay) {
    return {
      ...baseDecision,
      primaryStatus: 'Vacant Ready',
      statusDetail: 'Property is ready for upcoming guest',
      arrivalLabel: nextStay.start === central.dateString ? 'Today' : nextCheckInText.replace(' left', ''),
      arrivalDetail: `Check-in: ${formatShortDate(nextStay.start)} at ${formatMinutes(checkInMinutes)} CT`
    };
  }

  if (!currentStay && !turnoverRequired && nextStay) {
    return {
      ...baseDecision,
      primaryStatus: 'Vacant Ready',
      statusDetail: 'No cleanup is pending; next stay is scheduled',
      arrivalLabel: nextStay.start === central.dateString ? 'Today' : nextCheckInText.replace(' left', ''),
      arrivalDetail: `Check-in: ${formatShortDate(nextStay.start)} at ${formatMinutes(checkInMinutes)} CT`
    };
  }

  if (!currentStay && !nextStay && !turnoverRequired && activeBlock) {
    return {
      ...baseDecision,
      primaryStatus: 'Blocked',
      statusDetail: 'Owner block or manual block is active',
      arrivalLabel: 'Blocked',
      arrivalDetail: 'Guest-ready not required'
    };
  }

  if (reviewImports.length > 0) {
    return {
      ...baseDecision,
      primaryStatus: 'Needs Review',
      statusDetail: 'Calendar-only event needs booking review',
      arrivalLabel: 'Needs Review',
      arrivalDetail: 'Calendar-only event'
    };
  }

  return {
    ...baseDecision,
    primaryStatus: 'Available',
    statusDetail: 'No active stay and no upcoming guest scheduled',
    arrivalLabel: 'No upcoming arrival',
    arrivalDetail: 'No dates listed'
  };
}

export function formatShortDate(dateString: string) {
  return parseLocalDate(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatMinutes(minutes: number) {
  const hour24 = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const hour12 = hour24 % 12 || 12;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function evaluateTurnoverPill(turnover: DerivedTurnover, input: {
  settings?: SheetSettings;
  now?: Date;
} = {}): TurnoverPillDecision {
  const central = centralNowParts(input.now);
  const checkInMinutes = getDefaultCheckInMinutes(input.settings);
  const nextDate = turnover.matchedTurnover?.nextCheckIn || turnover.booking.start;
  const timeLeft = nextDate ? minutesUntilDateTime(nextDate, checkInMinutes, central) : undefined;

  if (turnover.issueFlag) {
    return {
      label: 'Issue',
      chip: `${turnover.readinessPercent ?? 0}%${timeLeft !== undefined ? ` · ${formatTimeRemaining(timeLeft).replace(' left', '')}` : ''}`,
      dotTone: 'red',
      chipTone: 'red'
    };
  }

  if (turnover.readinessPercent === 100) {
    return {
      label: 'Ready',
      chip: '100%',
      dotTone: 'green',
      chipTone: 'green'
    };
  }

  const isUrgent = timeLeft !== undefined && timeLeft <= 1440;
  const isOverdue = timeLeft !== undefined && timeLeft < 0;

  if (isOverdue) {
    return {
      label: 'Turnover',
      chip: 'Overdue',
      dotTone: 'yellow',
      chipTone: 'yellow'
    };
  }

  if (isUrgent) {
    return {
      label: 'Turnover',
      chip: `${turnover.readinessPercent ?? 0}% · ${formatTimeRemaining(timeLeft).replace(' left', '')}`,
      dotTone: 'yellow',
      chipTone: 'yellow'
    };
  }

  return {
    label: 'Reset Day',
    chip: `${turnover.readinessPercent ?? 0}%`,
    dotTone: 'yellow',
    chipTone: 'yellow'
  };
}
