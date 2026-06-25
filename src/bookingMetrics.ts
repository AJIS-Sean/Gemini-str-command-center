import { Booking } from './types';
import { parseLocalDate } from './dateUtils';

export function isRevenueEligibleBooking(booking: Booking): boolean {
  return booking.source !== 'blocked' && booking.status !== 'cancelled' && Boolean(booking.start && booking.end);
}

export function isOccupancyEligibleBooking(booking: Booking): boolean {
  return booking.source !== 'blocked' && booking.status !== 'cancelled' && Boolean(booking.start && booking.end);
}

export function isCalendarVisualBooking(booking: Booking): boolean {
  return booking.status !== 'cancelled' && Boolean(booking.start && booking.end);
}

export function monthlyEstimatedPayout(bookings: Booking[], month: number, year: number): number {
  return bookings.reduce((sum, booking) => {
    if (!isRevenueEligibleBooking(booking)) return sum;
    const start = parseLocalDate(booking.start);
    if (start.getMonth() !== month || start.getFullYear() !== year) return sum;
    return sum + (booking.estPayout || 0);
  }, 0);
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(value);
}

export function formatCompactCurrency(value: number): string {
  if (value >= 1000) {
    const compact = value / 1000;
    return `$${compact % 1 === 0 ? compact.toFixed(0) : compact.toFixed(1)}k`;
  }
  return `$${Math.round(value)}`;
}
