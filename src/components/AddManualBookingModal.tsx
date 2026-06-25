import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarPlus, DollarSign, Info, Loader2, Save, X } from 'lucide-react';
import { Booking } from '../types';
import { BookingCreateChannel, BookingCreateInput, generateBookingId, validateBookingCreateInput } from '../bookingCreation';
import { nightsBetween } from '../dateUtils';

interface AddManualBookingModalProps {
  bookings: Booking[];
  canWriteBookings: boolean;
  onSave: (payload: BookingCreateInput) => Promise<void>;
  onClose: () => void;
}

type BookingDraft = Record<keyof BookingCreateInput, string>;

const BOOKING_CHANNELS: BookingCreateChannel[] = ['Manual/Direct', 'Airbnb', 'VRBO'];

const MONEY_FIELDS: { key: keyof BookingCreateInput; label: string }[] = [
  { key: 'grossRevenue', label: 'Gross Revenue' },
  { key: 'cleaningFee', label: 'Cleaning Fee' },
  { key: 'addGuestFee', label: 'Additional Guest Fee' },
  { key: 'petFee', label: 'Pet Fee' },
  { key: 'earlyCheckInFee', label: 'Early Check-In Fee' },
  { key: 'lateCheckoutFee', label: 'Late Checkout Fee' },
  { key: 'platformFee', label: 'Platform Fee' },
  { key: 'estPayout', label: 'Estimated Payout' }
];

function buildInitialDraft(bookings: Booking[]): BookingDraft {
  return {
    bookingId: generateBookingId(bookings.map(booking => booking.id), 'Manual/Direct'),
    channel: 'Manual/Direct',
    guestName: '',
    phoneNumber: '',
    checkIn: '',
    checkout: '',
    status: 'pending',
    guestCount: '1',
    pets: '0',
    notes: '',
    grossRevenue: '',
    cleaningFee: '',
    addGuestFee: '',
    petFee: '',
    earlyCheckInFee: '',
    lateCheckoutFee: '',
    platformFee: '',
    estPayout: ''
  };
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="text-[10px] font-bold text-[#6f7489] uppercase tracking-wider">{children}</span>;
}

export default function AddManualBookingModal({
  bookings,
  canWriteBookings,
  onSave,
  onClose
}: AddManualBookingModalProps) {
  const existingIds = useMemo(() => bookings.map(booking => booking.id), [bookings]);
  const [draft, setDraft] = useState<BookingDraft>(() => buildInitialDraft(bookings));
  const [errors, setErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const updateDraft = (key: keyof BookingCreateInput, value: string) => {
    setDraft(current => ({ ...current, [key]: value }));
    setErrors([]);
  };

  const updateChannel = (channel: BookingCreateChannel) => {
    setDraft(current => ({
      ...current,
      channel,
      bookingId: generateBookingId(existingIds, channel)
    }));
    setErrors([]);
  };

  const previewNights = draft.checkIn && draft.checkout ? nightsBetween(draft.checkIn, draft.checkout) : 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canWriteBookings || isSaving) return;

    const validation = validateBookingCreateInput(draft, existingIds);
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }

    setIsSaving(true);
    setErrors([]);
    try {
      await onSave({
        ...draft,
        channel: draft.channel as BookingCreateChannel,
        bookingId: draft.bookingId.trim().toUpperCase(),
        status: draft.status === 'confirmed' ? 'confirmed' : 'pending'
      });
    } catch (error: any) {
      setErrors([error.message || 'Could not add the manual booking.']);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl shadow-2xl border border-[#e8e4da] w-full max-w-3xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
      >
        <div className="bg-[#1a1d2e] px-6 py-4 flex justify-between items-center text-white flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-mono bg-[#4263eb] text-white font-extrabold px-2 py-0.5 rounded">
              {draft.channel}
            </span>
            <span className="text-sm font-bold tracking-tight uppercase truncate">Add Booking</span>
          </div>
          <button type="button" onClick={onClose} className="text-[#8a90a6] hover:text-white cursor-pointer p-1 transition-colors" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 flex-1 bg-[#fafaf8]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs md:col-span-2">
              <div className="flex items-center gap-2 mb-3 pb-2 border-b border-[#f3f1eb]">
                <CalendarPlus className="w-4 h-4 text-[#4263eb]" />
                <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider">Booking Details</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <FieldLabel>Channel</FieldLabel>
                  <select
                    value={draft.channel}
                    onChange={(event) => updateChannel(event.target.value as BookingCreateChannel)}
                    className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold text-[#1a1a2e] outline-none focus:border-[#4263eb]"
                  >
                    {BOOKING_CHANNELS.map(channel => (
                      <option key={channel} value={channel}>{channel}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <FieldLabel>Booking ID</FieldLabel>
                  <input
                    value={draft.bookingId}
                    onChange={(event) => updateDraft('bookingId', event.target.value)}
                    className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-mono font-bold text-[#1a1a2e] outline-none focus:border-[#4263eb]"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <FieldLabel>Status</FieldLabel>
                  <select
                    value={draft.status}
                    onChange={(event) => updateDraft('status', event.target.value)}
                    className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold text-[#1a1a2e] outline-none focus:border-[#4263eb]"
                  >
                    <option value="pending">Pending</option>
                    <option value="confirmed">Confirmed</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <FieldLabel>Guest Name</FieldLabel>
                  <input
                    value={draft.guestName}
                    onChange={(event) => updateDraft('guestName', event.target.value)}
                    className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold text-[#1a1a2e] outline-none focus:border-[#4263eb]"
                    placeholder="Guest name"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <FieldLabel>Phone Number</FieldLabel>
                  <input
                    value={draft.phoneNumber}
                    onChange={(event) => updateDraft('phoneNumber', event.target.value)}
                    className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs text-[#1a1a2e] outline-none focus:border-[#4263eb]"
                    placeholder="Optional"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <FieldLabel>Check-In</FieldLabel>
                  <input
                    type="date"
                    value={draft.checkIn}
                    onChange={(event) => updateDraft('checkIn', event.target.value)}
                    className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-mono font-bold text-[#1a1a2e] outline-none focus:border-[#4263eb]"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <FieldLabel>Checkout</FieldLabel>
                  <input
                    type="date"
                    value={draft.checkout}
                    onChange={(event) => updateDraft('checkout', event.target.value)}
                    className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-mono font-bold text-[#1a1a2e] outline-none focus:border-[#4263eb]"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <FieldLabel>Guest Count</FieldLabel>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={draft.guestCount}
                    onChange={(event) => updateDraft('guestCount', event.target.value)}
                    className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold text-[#1a1a2e] outline-none focus:border-[#4263eb]"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <FieldLabel>Pets</FieldLabel>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={draft.pets}
                    onChange={(event) => updateDraft('pets', event.target.value)}
                    className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold text-[#1a1a2e] outline-none focus:border-[#4263eb]"
                  />
                </label>
              </div>
              <div className="mt-3 bg-[#f8f9ff] border border-[#e4e8f5] rounded p-2 text-[11px] text-[#6070b0] font-bold flex items-center justify-between gap-3">
                <span>Guest booking only · source writes as {draft.channel === 'Airbnb' ? 'airbnb' : draft.channel === 'VRBO' ? 'vrbo' : 'manual'}</span>
                <span className="font-mono">{previewNights > 0 ? `${previewNights} nights` : 'Nights calculated on save'}</span>
              </div>
            </div>

            <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs md:col-span-2">
              <div className="flex items-center gap-2 mb-3 pb-2 border-b border-[#f3f1eb]">
                <DollarSign className="w-4 h-4 text-[#2d7e5c]" />
                <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider">Financial Fields</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {MONEY_FIELDS.map(field => (
                  <label key={field.key} className="flex flex-col gap-1.5">
                    <FieldLabel>{field.label}</FieldLabel>
                    <input
                      inputMode="decimal"
                      value={draft[field.key]}
                      onChange={(event) => updateDraft(field.key, event.target.value)}
                      className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-mono text-[#1a1a2e] outline-none focus:border-[#4263eb]"
                      placeholder="Blank"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs md:col-span-2">
              <FieldLabel>Notes</FieldLabel>
              <textarea
                value={draft.notes}
                onChange={(event) => updateDraft('notes', event.target.value)}
                className="mt-1.5 bg-[#fafaf8] border border-[#f0eee6] rounded p-3 text-xs text-[#1a1a2e] min-h-[76px] w-full resize-none outline-none focus:border-[#4263eb]"
                placeholder="Optional booking notes"
              />
            </div>

            {!canWriteBookings && (
              <div className="bg-[#fff8e6] border border-[#f0d48a] p-3 rounded-lg md:col-span-2 flex items-start gap-2 text-xs text-[#7a5600] font-semibold">
                <Info className="w-4 h-4 text-[#c47a3a] shrink-0 mt-0.5" />
                <span>Reconnect Google Sheets to enable append-only booking creation.</span>
              </div>
            )}

            {errors.length > 0 && (
              <div className="bg-[#fff5f5] border border-[#ffc9c9] p-3 rounded-lg md:col-span-2 flex items-start gap-2 text-xs text-[#ff6b6b] font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errors.join(' ')}</span>
              </div>
            )}

            <div className="bg-[#f8f9ff] border border-[#e4e8f5] p-3 rounded-lg md:col-span-2 flex items-start gap-2 text-xs text-[#6070b0] font-semibold">
              <Info className="w-4 h-4 text-[#4263eb] shrink-0 mt-0.5" />
              <span>This flow appends one new guest booking row only. Existing booking rows remain read-only.</span>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-[#f1efe8] border-t border-[#e8e4da] flex justify-end gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-5 py-2 border border-gray-300 text-xs text-[#555] font-bold bg-white hover:bg-gray-100 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canWriteBookings || isSaving}
            className="px-5 py-2 bg-[#4263eb] hover:bg-[#3b5bdb] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Add Booking
          </button>
        </div>
      </form>
    </div>
  );
}
