import React from 'react';
import { Booking } from '../types';
import { parseLocalDate } from '../dateUtils';
import { formatCurrency, isOccupancyEligibleBooking, monthlyEstimatedPayout } from '../bookingMetrics';

interface FooterProps {
  bookings: Booking[];
  todayDate: Date;
}

export default function Footer({ bookings, todayDate }: FooterProps) {
  // Get active month of June 2026 info
  const activeMonth = todayDate.getMonth(); // 5 = June (0-indexed)
  const activeYear = todayDate.getFullYear(); // 2026
  
  const monthName = todayDate.toLocaleString('en-US', { month: 'long' });

  // Calculate stats for today's month
  const startOfMonth = new Date(activeYear, activeMonth, 1);
  const endOfMonth = new Date(activeYear, activeMonth + 1, 1);
  const totalDays = Math.round((endOfMonth.getTime() - startOfMonth.getTime()) / 86400000);
  
  let occupiedNights = 0;
  for (let d = 0; d < totalDays; d++) {
    const day = new Date(activeYear, activeMonth, d + 1);
    day.setHours(0, 0, 0, 0);

    const isBooked = bookings.some(b => {
      if (!isOccupancyEligibleBooking(b)) return false;
      const bs = parseLocalDate(b.start);
      const be = parseLocalDate(b.end);
      return day >= bs && day < be;
    });

    if (isBooked) occupiedNights++;
  }

  const occPct = totalDays > 0 ? Math.round((occupiedNights / totalDays) * 100) : 0;

  const totalRev = monthlyEstimatedPayout(bookings, activeMonth, activeYear);

  return (
    <footer className="flex-shrink-0 bg-[#f7f8ff] border-t border-[#e4e8f5] px-3 sm:px-5 min-h-11 py-2 sm:py-0 flex items-center justify-between gap-3 text-[#1a1a2e] z-20">
      {/* Scrollable container for mobile/fluid responsiveness */}
      <div className="flex items-center gap-2 sm:gap-3 flex-1 max-w-lg min-w-0">
        <span className="text-[10px] sm:text-xs font-bold text-[#7080b0] whitespace-nowrap uppercase tracking-wider">{monthName} Occupancy</span>
        <div className="flex-1 h-1.5 bg-[#dde3f5] rounded-full overflow-hidden">
          <div 
            className="h-full bg-[#4263eb] rounded-full transition-all duration-700 ease-out"
            style={{ width: `${occPct}%` }}
          />
        </div>
        <span className="text-[13px] font-extrabold text-[#4263eb] tracking-tight whitespace-nowrap">{occPct}%</span>
        <span className="hidden sm:inline text-xs text-[#8a90a6] font-semibold whitespace-nowrap">
          · {formatCurrency(totalRev)} est. payout
        </span>
      </div>

      {/* Right channel legend */}
      <div className="hidden lg:flex items-center gap-4 text-[11px] text-[#666] font-semibold select-none flex-shrink-0">
        <div className="flex items-center gap-1.5 font-medium">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#ff6b6b] inline-block shadow-xs"></span>
          <span>Airbnb</span>
        </div>
        <div className="flex items-center gap-1.5 font-medium">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#5c7cfa] inline-block shadow-xs"></span>
          <span>VRBO</span>
        </div>
        <div className="flex items-center gap-1.5 font-medium">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#e8c97a] inline-block shadow-xs"></span>
          <span>Manual</span>
        </div>
        <div className="flex items-center gap-1.5 font-medium">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#c8cbd4] inline-block shadow-xs"></span>
          <span>Blocked</span>
        </div>
      </div>
    </footer>
  );
}
