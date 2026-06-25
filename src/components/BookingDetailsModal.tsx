import React from 'react';
import {
  X, Calendar, Users, PawPrint, MessageSquare, DollarSign,
  Link, ClipboardList, Info, CheckSquare, ShieldAlert
} from 'lucide-react';
import { Booking, CalendarImport, Task, Turnover } from '../types';
import { nightsBetween, parseLocalDate } from '../dateUtils';
import { findRelatedCalendarImports, findRelatedTasks, findRelatedTurnovers } from '../relatedRecords';

interface BookingDetailsModalProps {
  booking: Booking;
  turnovers: Turnover[];
  tasks: Task[];
  calendarImports: CalendarImport[];
  onClose: () => void;
}

type DisplayValue = string | number | undefined | null;

function Field({ label, value, mono = false }: { label: string; value: DisplayValue; mono?: boolean }) {
  const hasValue = value !== undefined && value !== null && String(value).trim() !== '';
  return (
    <div className="bg-[#fafaf8] p-2 rounded border border-[#f0eee6]">
      <span className="text-[9px] text-[#8a90a6] font-bold uppercase block">{label}</span>
      <span className={`text-xs font-bold mt-1 block ${mono ? 'font-mono' : ''} ${hasValue ? 'text-[#1a1a2e]' : 'text-[#b0b4c8] italic'}`}>
        {hasValue ? value : 'Not listed'}
      </span>
    </div>
  );
}

function Money({ value }: { value?: number }) {
  if (value === undefined || value === null) return <span className="text-[#b0b4c8] italic">Not listed</span>;
  return <span>{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value)}</span>;
}

function displayOrNotListed(value: DisplayValue) {
  return value !== undefined && value !== null && String(value).trim() !== '' ? String(value) : 'Not listed';
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-xs text-[#8a90a6] bg-[#fafaf8] border border-[#f0eee6] rounded p-3">
      <Info className="w-4 h-4 text-[#4263eb] shrink-0" />
      <span>{children}</span>
    </div>
  );
}

export default function BookingDetailsModal({
  booking,
  turnovers,
  tasks,
  calendarImports,
  onClose
}: BookingDetailsModalProps) {
  const relatedTurnovers = findRelatedTurnovers(booking, turnovers);
  const relatedTasks = findRelatedTasks(booking, tasks, relatedTurnovers);
  const relatedCalendarImports = findRelatedCalendarImports(booking, calendarImports);

  const checkIn = parseLocalDate(booking.start);
  const checkOut = parseLocalDate(booking.end);
  const nights = booking.nights || nightsBetween(booking.start, booking.end);

  const checklistSchema: { key: keyof Turnover; label: string }[] = [
    { key: 'bedsReset', label: 'Beds Reset & Linens' },
    { key: 'bathroomsCleaned', label: 'Bathrooms Disinfected' },
    { key: 'kitchenCleaned', label: 'Kitchen & Fridge' },
    { key: 'floorsCleaned', label: 'Floors Vacuumed' },
    { key: 'trashRemoved', label: 'Trash Cleared' },
    { key: 'suppliesRestocked', label: 'Supplies Restocked' },
    { key: 'linensTowelsChecked', label: 'Fresh Towels Placed' },
    { key: 'thermostatChecked', label: 'Thermostat Set' },
    { key: 'entryAccessConfirmed', label: 'Entry Access Confirmed' },
    { key: 'finalReadyConfirmed', label: 'Final Ready Confirmed' },
  ];

  const getSourceStyles = (source: string) => {
    switch (source) {
      case 'airbnb': return { bg: 'bg-[#ffdcdc] text-[#ff6b6b] border-[#ff6b6b]', label: 'Airbnb' };
      case 'vrbo': return { bg: 'bg-[#e0e8ff] text-[#5c7cfa] border-[#5c7cfa]', label: 'VRBO' };
      case 'manual': return { bg: 'bg-[#fff4d1] text-[#c47a3a] border-[#e8c97a]', label: 'Manual/Direct' };
      case 'blocked': return { bg: 'bg-gray-100 text-gray-700 border-gray-300', label: 'Blocked Period' };
      case 'unknown': return { bg: 'bg-[#f0f2f8] text-[#6070b0] border-[#d4dcf8]', label: 'Source Not Listed' };
      default: return { bg: 'bg-gray-100 text-gray-700 border-gray-300', label: 'Other' };
    }
  };

  const channelInfo = getSourceStyles(booking.source);
  const primaryTurnover = relatedTurnovers[0];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div
        className="bg-white rounded-xl shadow-2xl border border-[#e8e4da] w-full max-w-4xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#1a1d2e] px-6 py-4 flex justify-between items-center text-white flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-mono bg-amber-500 text-black font-extrabold px-2 py-0.5 rounded">
              #{booking.id.toUpperCase()}
            </span>
            <span className="text-sm font-bold tracking-tight uppercase truncate">STR Command Center / Reservation Details</span>
          </div>
          <button onClick={onClose} className="text-[#8a90a6] hover:text-white cursor-pointer p-1 transition-colors" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 flex-1 bg-[#fafaf8]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 flex flex-col gap-6">
              <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs">
                <div className="flex justify-between items-start mb-3 pb-2 border-b border-[#f3f1eb]">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block">Stay Summary</span>
                    <h3 className="text-lg font-bold text-[#1a1a2e] mt-0.5 truncate">{displayOrNotListed(booking.guest)}</h3>
                  </div>
                  <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${channelInfo.bg}`}>
                    {channelInfo.label}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <Field label="Check-In" value={checkIn.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} />
                  <Field label="Check-Out" value={checkOut.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} />
                </div>

                <div className="mt-3 flex items-center justify-between text-xs font-semibold bg-blue-50/50 text-[#4263eb] py-1.5 px-3 rounded border border-blue-100/30">
                  <span>Stay Duration:</span>
                  <span className="font-mono font-bold">{nights} overnight {nights === 1 ? 'night' : 'nights'}</span>
                </div>
              </div>

              <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs">
                <div className="pb-2 border-b border-[#f3f1eb] mb-3">
                  <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block">Guest & Booking Fields</span>
                </div>
                <div className="grid grid-cols-2 gap-3.5 text-xs">
                  <Field label="Phone" value={booking.phoneNumber} mono />
                  <Field label="Payment Status" value={booking.paymentStatus} />
                  <div className="bg-amber-50/20 p-2.5 rounded border border-[#e8e4da]/50 col-span-2">
                    <div className="flex flex-wrap items-center gap-4 text-[#1a1a2e] font-semibold">
                      <div className="flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-[#8a90a6]" />
                        <span>{booking.source === 'blocked' ? 'No guests listed' : (booking.guests > 0 ? `${booking.guests} guests` : 'Guests not listed')}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <PawPrint className="w-4 h-4 text-[#8a90a6]" />
                        <span>{booking.pets > 0 ? `${booking.pets} pets` : 'No pets listed'}</span>
                      </div>
                    </div>
                  </div>
                  <Field label="Payout Date" value={booking.payoutDate} mono />
                  <Field label="Row" value={booking.rowIndex ? `Bookings row ${booking.rowIndex}` : undefined} mono />
                </div>
              </div>

              <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs">
                <div className="pb-2 border-b border-[#f3f1eb] mb-3">
                  <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block">Financial Fields</span>
                </div>
                {booking.source !== 'blocked' ? (
                  <div className="grid grid-cols-2 gap-3 text-xs font-semibold">
                    {[
                      ['Gross Revenue', booking.grossRevenue],
                      ['Cleaning Fee', booking.cleaningFee],
                      ['Additional Guest Fee', booking.addGuestFee],
                      ['Pet Fee', booking.petFee],
                      ['Early Check-In Fee', booking.earlyCheckInFee],
                      ['Late Checkout Fee', booking.lateCheckoutFee],
                      ['Platform Fee', booking.platformFee],
                      ['Estimated Payout', booking.estPayout],
                    ].map(([label, value]) => (
                      <div key={String(label)} className="bg-[#fafaf8] p-2 rounded border border-[#f0eee6] flex items-center justify-between">
                        <span className="text-[#8a90a6] font-bold">{label}</span>
                        <span className="font-mono font-bold text-[#1a1a2e]"><Money value={value as number | undefined} /></span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-[#8a90a6] italic py-2">Blocked periods do not include reservation financials.</div>
                )}
              </div>

              <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs">
                <div className="pb-2 border-b border-[#f3f1eb] mb-2">
                  <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block">Notes</span>
                </div>
                <div className="flex gap-2.5 items-start mt-2">
                  <MessageSquare className="w-4 h-4 text-[#c47a3a] mt-1 flex-shrink-0" />
                  <p className="w-full bg-amber-50/20 text-xs font-medium text-amber-900 leading-normal p-2.5 border border-amber-100/50 rounded-lg min-h-[52px]">
                    {booking.notes || <span className="text-[#b0b4c8] italic">Not listed</span>}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-6">
              <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs">
                <div className="pb-2 border-b border-[#f3f1eb] mb-3">
                  <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block">Turnover Details</span>
                </div>
                {primaryTurnover ? (
                  <div className="flex flex-col gap-2.5 text-xs font-semibold text-[#1a1a2e]">
                    <Field label="Turnover ID" value={primaryTurnover.turnoverId} mono />
                    <Field label="Status" value={primaryTurnover.status} />
                    <Field label="Assigned To" value={primaryTurnover.assignedTo} />
                    <Field label="Checkout Date" value={primaryTurnover.checkoutDate} mono />
                    <Field label="Next Check-In" value={primaryTurnover.nextCheckIn} mono />
                    <div className="grid grid-cols-1 gap-1 mt-1">
                      {checklistSchema.map(item => {
                        const checked = primaryTurnover[item.key] === true;
                        return (
                          <div key={String(item.key)} className="flex items-center gap-2 py-1 px-1.5 rounded">
                            <input type="checkbox" checked={checked} readOnly disabled className="rounded w-3.5 h-3.5 border-gray-300 cursor-not-allowed" />
                            <span className={`text-xs font-semibold ${checked ? 'line-through text-[#8a90a6] font-normal' : 'text-[#1a1a2e]'}`}>{item.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <EmptyState>No matching Turnovers row found for this booking.</EmptyState>
                )}
              </div>

              <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs">
                <div className="pb-2 border-b border-[#f3f1eb] mb-2.5">
                  <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block">Related Tasks</span>
                </div>
                {relatedTasks.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {relatedTasks.map(task => (
                      <div key={task.taskId} className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-bold truncate ${task.description ? 'text-[#1a1a2e]' : 'text-[#b0b4c8] italic'}`}>{displayOrNotListed(task.description)}</span>
                          <span className="text-[9px] font-bold uppercase text-[#6070b0] bg-[#eef1ff] px-1.5 py-0.5 rounded">{displayOrNotListed(task.status)}</span>
                        </div>
                        <div className="mt-1 text-[10px] text-[#8a90a6] font-semibold">
                          {displayOrNotListed(task.priority)} · {displayOrNotListed(task.owner)} · Due {displayOrNotListed(task.dueDate)}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState>No related Tasks rows found.</EmptyState>
                )}
              </div>

              <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs">
                <div className="pb-2 border-b border-[#f3f1eb] mb-3">
                  <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block">Integrity & Source Links</span>
                </div>
                <div className="grid grid-cols-1 gap-2 text-[11px] font-semibold">
                  <Field label="Reconciliation Status" value={booking.reconciliationStatus} />
                  <Field label="Data Completeness" value={booking.dataCompleteness} />
                  <Field label="Calendar UID" value={booking.calendarUid} mono />
                  <Field label="Last Calendar Sync" value={booking.lastCalendarSync} mono />
                  <Field label="Last Email Sync" value={booking.lastEmailSync} mono />
                  <Field label="Conflict Notes" value={booking.conflictNotes} />
                  {booking.sourceEmailLink && (
                    <a href={booking.sourceEmailLink} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-[#4263eb] hover:underline bg-[#f8f9ff] border border-[#e4e8f5] rounded p-2">
                      <Link className="w-3.5 h-3.5" />
                      <span className="truncate">Open source email link</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs">
                <div className="pb-2 border-b border-[#f3f1eb] mb-3 flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5 text-[#c47a3a]" />
                  <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block">Calendar Imports</span>
                </div>
                {relatedCalendarImports.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {relatedCalendarImports.map(item => (
                      <div key={item.calendarUid} className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2 text-xs">
                        <div className={`font-bold truncate ${item.eventSummary || item.calendarUid ? 'text-[#1a1a2e]' : 'text-[#b0b4c8] italic'}`}>{displayOrNotListed(item.eventSummary || item.calendarUid)}</div>
                        <div className="mt-1 text-[10px] text-[#8a90a6] font-semibold">
                          {displayOrNotListed(item.channel)} · {displayOrNotListed(item.startDate)} to {displayOrNotListed(item.endDate)} · {displayOrNotListed(item.matchStatus)}
                        </div>
                        {(item.actionNeeded || item.conflictNotes) && (
                          <div className="mt-1 flex items-start gap-1.5 text-[10px] text-[#c47a3a]">
                            <ShieldAlert className="w-3 h-3 shrink-0" />
                            <span>{item.conflictNotes || 'Action needed'}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState>No matching Calendar Imports rows found.</EmptyState>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-[#f1efe8] border-t border-[#e8e4da] flex justify-between items-center gap-2 flex-shrink-0">
          <div className="flex items-center gap-1.5 text-[10px] text-[#7080b0] font-bold uppercase tracking-wider">
            <CheckSquare className="w-3.5 h-3.5" />
            <span>Read-only Sheet record</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 border border-gray-300 text-xs text-[#555] font-bold bg-white hover:bg-gray-100 rounded-lg cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
