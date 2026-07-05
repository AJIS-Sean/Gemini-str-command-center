export interface Booking {
  id: string; // Col A
  channel?: string; // Col B
  guest: string; // Col C
  phoneNumber?: string; // Col D
  start: string; // Col E - YYYY-MM-DD (check-in, inclusive)
  end: string;   // Col F - YYYY-MM-DD (checkout, exclusive)
  nights?: number; // Col G
  guests: number; // Col H
  pets: number; // Col I
  status: 'confirmed' | 'pending' | 'cancelled'; // Col J
  grossRevenue?: number; // Col K
  cleaningFee?: number; // Col L
  addGuestFee?: number; // Col M
  petFee?: number; // Col N
  earlyCheckInFee?: number; // Col O
  lateCheckoutFee?: number; // Col P
  platformFee?: number; // Col Q
  estPayout?: number; // Col R
  payoutDate?: string; // Col S
  paymentStatus?: string; // Col T
  notes?: string; // Col U
  calendarUid?: string; // Col V
  sourceEmailLink?: string; // Col W
  source: BookingSource; // Col X
  reconciliationStatus?: string; // Col Y
  dataCompleteness?: string; // Col Z
  lastCalendarSync?: string; // Col AA
  lastEmailSync?: string; // Col AB
  conflictNotes?: string; // Col AC
  actualPayout?: number; // Col AD
  
  // Backwards compatibility
  pricePerNight: number;
  rowIndex?: number;
}

export type BookingSource = 'airbnb' | 'vrbo' | 'manual' | 'blocked' | 'unknown';
export type ChannelFilter = 'all' | 'airbnb' | 'vrbo' | 'manual';

export interface Turnover {
  turnoverId: string; // Col A
  bookingId: string; // Col B
  guestName: string; // Col C
  checkoutDate: string; // Col D
  nextCheckIn: string; // Col E
  status: string; // Col F
  assignedTo: string; // Col G
  bedsReset: boolean; // Col H
  bathroomsCleaned: boolean; // Col I
  kitchenCleaned: boolean; // Col J
  floorsCleaned: boolean; // Col K
  trashRemoved: boolean; // Col L
  suppliesRestocked: boolean; // Col M
  linensTowelsChecked: boolean; // Col N
  thermostatChecked: boolean; // Col O
  entryAccessConfirmed: boolean; // Col P
  finalReadyConfirmed: boolean; // Col Q
  issueFlag: boolean; // Col R
  notes: string; // Col S
  sourceStatus?: string; // Col T
  lastSynced?: string; // Col U
  rowIndex?: number;
}

export type TurnoverChecklistKey =
  | 'bedsReset'
  | 'bathroomsCleaned'
  | 'kitchenCleaned'
  | 'floorsCleaned'
  | 'trashRemoved'
  | 'suppliesRestocked'
  | 'linensTowelsChecked'
  | 'thermostatChecked'
  | 'entryAccessConfirmed'
  | 'finalReadyConfirmed';

export interface TurnoverChecklistPatch {
  expectedTurnoverId: string;
  expectedRowIndex: number;
  expectedBookingId?: string;
  checklist?: Partial<Record<TurnoverChecklistKey, boolean>>;
  issueFlag?: boolean;
  notes?: string;
}

export interface CalendarImport {
  calendarUid: string; // Col A
  channel: string; // Col B
  propertyFeedSource: string; // Col C
  eventSummary: string; // Col D
  startDate: string; // Col E
  endDate: string; // Col F
  nights: number; // Col G
  calendarStatus: string; // Col H
  lastSeenInFeed: string; // Col I
  matchedBookingId: string; // Col J
  matchStatus: string; // Col K
  importedReservationId: string; // Col L
  guestNameHint: string; // Col M
  eventDescriptionNotes: string; // Col N
  rawIcsData: string; // Col O
  conflictNotes: string; // Col P
  actionNeeded: boolean; // Col Q
  reviewed: boolean; // Col R
}

export interface Task {
  taskId: string; // Col A
  createdDate: string; // Col B
  priority: string; // Col C
  status: string; // Col D
  owner: string; // Col E
  dueDate: string; // Col F
  category: string; // Col G
  relatedBookingId: string; // Col H
  relatedTurnoverId: string; // Col I
  description: string; // Col J
  blocksGuestReadiness: boolean; // Col K
  completedDate: string; // Col L
  notes: string; // Col M
}

export interface HourEntry {
  entryId: string; // Col A
  date: string; // Col B
  person: string; // Col C
  category: string; // Col D
  hours?: number; // Col E
  relatedBookingId: string; // Col F
  relatedTaskId: string; // Col G
  description: string; // Col H
  notes: string; // Col I
  rowIndex?: number;
}

export interface ExpenseEntry {
  expenseId: string; // Col A
  date: string; // Col B
  vendor: string; // Col C
  category: string; // Col D
  amount?: number; // Col E
  paymentMethod: string; // Col F
  relatedBookingId: string; // Col G
  receiptLink: string; // Col H
  taxCategory: string; // Col I
  notes: string; // Col J
  rowIndex?: number;
}

export type LedgerAccount = 'CapitalOne Operating Checking' | 'RBFCU Operating Checking' | 'Business Credit Card';

export type LedgerTransactionType =
  | 'Opening Balance'
  | 'Booking Payout'
  | 'Expense Payment'
  | 'Credit Card Charge'
  | 'Credit Card Payment'
  | 'Transfer'
  | 'Adjustment';

export type LedgerTransactionStatus = 'confirmed' | 'pending' | 'void';

export interface LedgerEntry {
  transactionId: string; // Col A
  date: string; // Col B
  account: LedgerAccount | string; // Col C
  type: LedgerTransactionType | string; // Col D
  description: string; // Col E
  inflow?: number; // Col F
  outflow?: number; // Col G
  relatedBookingId: string; // Col H
  relatedExpenseId: string; // Col I
  transferAccount: LedgerAccount | string; // Col J
  status: LedgerTransactionStatus; // Col K
  notes: string; // Col L
  rowIndex?: number;
}

export interface SheetWarning {
  tab: string;
  code: string;
  message: string;
}

export interface SheetSettings {
  propertyName?: string;
  maxGuests?: number | string;
  [key: string]: string | number | undefined;
}

export interface SheetsDataResponse {
  success: boolean;
  bookings: Booking[];
  turnovers: Turnover[];
  calendarImports: CalendarImport[];
  tasks: Task[];
  hours: HourEntry[];
  expenses: ExpenseEntry[];
  ledger: LedgerEntry[];
  settings: SheetSettings;
  warnings: SheetWarning[];
  loadedAt: string;
  error?: string;
  code?: string;
}

export interface DerivedTurnover {
  id: string;
  booking: Booking;
  turnoverStart: string;
  turnoverEnd: string;
  matchedTurnover?: Turnover;
  readinessPercent?: number;
  completedChecklistItems: number;
  totalChecklistItems: number;
  issueFlag: boolean;
  statusLabel: string;
}

export interface DayInfo {
  date: Date;
  dateString: string;
  dayNum: number;
  isToday: boolean;
  isCurrentMonth: boolean;
  isPast: boolean;
  isFree: boolean;
  booking?: Booking;
}

export interface WeekInfo {
  weekKey: string;
  days: DayInfo[];
  bars: BookingBarSegment[];
  showMonthHeader: boolean;
  monthName: string;
  year: number;
}

export interface BookingBarSegment {
  booking: Booking;
  startCol: number; // 1-7
  endCol: number;   // 2-8
  isStart: boolean;
  isEnd: boolean;
  weeksRemaining: number;
}
