import { LedgerEntry } from './types';

export function normalizeBookingId(value: string | undefined): string {
  return String(value || '').trim().toUpperCase();
}

export function calculateActualPayoutsByBooking(ledger: LedgerEntry[]): Map<string, number> {
  const payouts = new Map<string, number>();

  ledger.forEach((entry) => {
    const bookingId = normalizeBookingId(entry.relatedBookingId);
    const inflow = entry.inflow || 0;
    if (!bookingId || entry.status !== 'confirmed' || inflow <= 0) return;
    payouts.set(bookingId, (payouts.get(bookingId) || 0) + inflow);
  });

  return payouts;
}

export function bookingIncomeAmount(booking: { actualPayout?: number; estPayout?: number }): number {
  const payout = booking.actualPayout !== undefined ? booking.actualPayout : booking.estPayout;
  return Math.max(payout || 0, 0);
}
