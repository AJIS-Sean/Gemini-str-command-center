import { Booking, ChannelFilter } from './types';
import { isCalendarVisualBooking } from './bookingMetrics';

export function matchesBookingControls(booking: Booking, activeTab: ChannelFilter, searchQuery: string): boolean {
  if (!isCalendarVisualBooking(booking)) return false;
  if (activeTab !== 'all' && booking.source !== activeTab) return false;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  if (!normalizedQuery) return true;

  const searchable = [
    booking.guest,
    booking.id,
    booking.channel,
    booking.calendarUid
  ].filter(Boolean).join(' ').toLowerCase();

  return searchable.includes(normalizedQuery);
}
