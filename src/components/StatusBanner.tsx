import React from 'react';
import { PawPrint, Users } from 'lucide-react';
import { Booking, CalendarImport, DerivedTurnover, SheetSettings, Turnover, Task } from '../types';
import { nightsBetween, parseLocalDate } from '../dateUtils';
import { evaluatePropertyStatus } from '../statusDecision';

interface StatusBannerProps {
  bookings: Booking[];
  todayDate: Date;
  turnovers: Turnover[];
  tasks: Task[];
  calendarImports: CalendarImport[];
  settings: SheetSettings;
  canWriteTurnovers: boolean;
  onTurnoverClick: (turnover: DerivedTurnover) => void;
}

export default function StatusBanner({ bookings, todayDate, turnovers, tasks, calendarImports, settings, canWriteTurnovers, onTurnoverClick }: StatusBannerProps) {
  const decision = evaluatePropertyStatus({ bookings, turnovers, tasks, calendarImports, settings });
  const {
    activeDerivedTurnover,
    currentStay,
    nextStay,
    readiness
  } = decision;
  const gapPct = readiness.percent;
  const readinessIsComplete = readiness.isComplete;

  // Get source background color for initials tag
  const getSourceStyles = (source: string) => {
    switch (source) {
      case 'airbnb': return { bg: 'bg-[#ff6b6b]', text: 'text-white' };
      case 'vrbo': return { bg: 'bg-[#5c7cfa]', text: 'text-white' };
      case 'manual': return { bg: 'bg-[#e8c97a]', text: 'text-[#5a3e00]' };
      case 'blocked': return { bg: 'bg-[#c8cbd4]', text: 'text-[#666]' };
      default: return { bg: 'bg-gray-200', text: 'text-gray-700' };
    }
  };

  // Calculate nights left for Panel 1 if occupied
  const nightsLeft = currentStay 
    ? Math.max(1, Math.round((parseLocalDate(currentStay.end).getTime() - todayDate.getTime()) / 86400000))
    : 0;

  // Calculate Next Stay stay length for Panel 4
  const nextStayNights = nextStay
    ? Math.max(1, nightsBetween(nextStay.start, nextStay.end))
    : 0;

  return (
    <div className="flex-shrink-0 bg-[#fafaf6] border-b border-[#e8e4da] min-h-[76px] grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#e8e4da]">
      {/* PANEL 1: Property Status */}
      <div className="p-3 px-5 flex items-center justify-between gap-3 min-w-0 transition-all hover:bg-[#fafaf6]/60">
        <div className="min-w-0 flex-1">
          <div className="text-[9px] text-[#c47a3a] font-bold uppercase tracking-wider mb-0.5">
            Property Status
          </div>
          <div className="text-sm font-bold text-[#1a1a2e] truncate leading-tight flex items-center gap-1.5">
            {decision.primaryStatus}
          </div>
          <div className="text-[11px] text-[#8a90a6] truncate mt-0.5 font-medium">
            {decision.statusDetail}
          </div>
        </div>

        {/* Right side KPI */}
        {currentStay ? (
          <div className="text-right flex-shrink-0 flex flex-col items-end leading-none">
            <span className="text-3xl font-black text-[#ff6b6b] tracking-tighter leading-none font-mono">
              {nightsLeft}
            </span>
            <span className="text-[8px] font-bold uppercase text-[#8a90a6] tracking-wider mt-0.5 whitespace-nowrap">
              {nightsLeft === 1 ? 'night left' : 'nights left'}
            </span>
          </div>
        ) : (
          <div className="text-right flex-shrink-0 flex flex-col items-end leading-none opacity-40 select-none">
            <span className="text-3xl font-light text-[#8a90a6] font-mono leading-none">
              —
            </span>
            <span className="text-[8px] font-bold uppercase text-[#8a90a6] tracking-wider mt-0.5 whitespace-nowrap">
              no active stay
            </span>
          </div>
        )}
      </div>

      {/* PANEL 2: Readiness Operations & Checklist */}
      <div 
        className={`p-3 px-5 flex items-center justify-between gap-3 min-w-0 hover:bg-[#f6f6f0] transition-colors relative group/readiness select-none shrink-0 ${activeDerivedTurnover ? 'cursor-pointer' : ''}`}
        onClick={() => {
          if (activeDerivedTurnover) {
            onTurnoverClick(activeDerivedTurnover);
          }
        }}
        title={activeDerivedTurnover ? 'Open readiness checklist' : 'No linked turnover checklist'}
      >
        <div className="min-w-0 flex-1">
          <div className="text-[9px] text-[#c47a3a] font-bold uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
            <span>Readiness</span>
            <span className={`font-extrabold text-[8px] border px-1 rounded-full ${
              activeDerivedTurnover && canWriteTurnovers
                ? 'text-[#2d7e5c] bg-[#e0f0e8] border-[#bfe7cf]'
                : 'text-[#c47a3a] bg-[#ede9e2] border-[#e8e4da]'
            }`}>
              {activeDerivedTurnover && canWriteTurnovers ? 'Update' : 'Read-only'}
            </span>
          </div>
          {/* Checklist segment progress */}
          <div
            className="grid gap-1 w-full mb-1 pr-1"
            style={{ gridTemplateColumns: `repeat(${readiness.total}, minmax(0, 1fr))` }}
            aria-label={`${readiness.completed} of ${readiness.total} readiness tasks complete`}
          >
            {Array.from({ length: readiness.total }).map((_, index) => {
              const isFilled = index < readiness.completed;
              return (
                <span
                  key={index}
                  className={`h-1.5 rounded-full transition-colors duration-300 ${
                    isFilled
                      ? readinessIsComplete ? 'bg-[#2d7e5c]' : 'bg-[#d4832c]'
                      : 'bg-[#ede9e2]'
                  }`}
                />
              );
            })}
          </div>
          <div className="text-[11px] text-[#8a90a6] font-medium truncate">
            {readiness.text}
          </div>
        </div>

        {/* Right side percentage KPI */}
        <div className="text-right flex-shrink-0 flex flex-col items-end leading-none">
          <span className={`text-3xl font-black tracking-tighter leading-none font-mono ${readinessIsComplete ? 'text-[#2d7e5c]' : 'text-[#e8a86a]'}`}>
            {gapPct}%
          </span>
          <span className={`text-[8px] font-bold uppercase tracking-wider mt-0.5 whitespace-nowrap ${readinessIsComplete ? 'text-[#2d7e5c]' : 'text-[#c47a3a]'}`}>
            complete
          </span>
        </div>
      </div>

      {/* PANEL 3: Arrival Countdown */}
      <div className="p-3 px-5 flex items-center justify-between gap-3 min-w-0 hover:bg-[#fafaf6]/60 transition-all">
        <div className="min-w-0 flex-1">
          <div className="text-[9px] text-[#c47a3a] font-bold uppercase tracking-wider mb-0.5">
            Arrival Countdown
          </div>
          <div className="text-sm font-bold text-[#1a1a2e] truncate leading-tight capitalize">
            {nextStay ? (decision.arrivalLabel === 'Today' ? 'guest arrives today' : decision.arrivalLabel) : 'no upcoming arrival'}
          </div>
          <div className="text-[11px] text-[#8a90a6] font-medium mt-0.5 truncate">
            {decision.arrivalDetail}
          </div>
        </div>
        
        {/* Right side Days value KPI */}
        <div className="text-right flex-shrink-0 flex flex-col items-end leading-none">
          {decision.arrivalLabel === 'Today' ? (
            <>
              <span className="text-2xl font-black text-[#ff6b6b] tracking-tight leading-none">
                Today
              </span>
              <span className="text-[8px] font-bold uppercase text-[#c47a3a] tracking-wider mt-1 whitespace-nowrap">
                arrival
              </span>
            </>
          ) : decision.arrivalLabel === 'No upcoming arrival' ? (
            <>
              <span className="text-3xl font-light text-[#8a90a6] font-mono leading-none">
                —
              </span>
              <span className="text-[8px] font-bold uppercase text-[#8a90a6] tracking-wider mt-0.5 whitespace-nowrap">
                no arrival
              </span>
            </>
          ) : (
            <>
              <span className="text-3xl font-black text-[#4263eb] tracking-tighter leading-none font-mono">
                {decision.arrivalLabel}
              </span>
              <span className="text-[8px] font-bold uppercase text-[#8a90a6] tracking-wider mt-0.5 whitespace-nowrap">
                arrival
              </span>
            </>
          )}
        </div>
      </div>

      {/* PANEL 4: Next Stay */}
      <div className="p-3 px-5 flex items-center justify-between gap-3 min-w-0 hover:bg-[#fafaf6]/60 transition-all">
        {nextStay ? (
          <>
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              {/* Platform indicator circle */}
              <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-black ${getSourceStyles(nextStay.source).bg} ${getSourceStyles(nextStay.source).text} shadow-xs`}>
                {nextStay.guest.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('')}
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-[9px] text-[#c47a3a] font-bold uppercase tracking-wider mb-0.5">
                  Up Next Stay
                </div>
                <div className="text-sm font-bold text-[#1a1a2e] truncate leading-tight">
                  {nextStay.guest}
                </div>
                <div className="text-[11px] text-[#1a1a2e] font-bold flex items-center gap-2 overflow-hidden whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <Users className="w-3.5 h-3.5 text-[#7d86a8] shrink-0" />
                    <span>{nextStay.guests > 0 ? `${nextStay.guests} guest${nextStay.guests === 1 ? '' : 's'}` : 'Guests not listed'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <PawPrint className="w-3.5 h-3.5 text-[#7d86a8] shrink-0" />
                    <span>{nextStay.pets > 0 ? `${nextStay.pets} pet${nextStay.pets === 1 ? '' : 's'}` : 'No pets listed'}</span>
                  </span>
                </div>
                <div className="text-[9px] text-[#1a1a2e] font-semibold mt-0.5 truncate font-mono">
                  {parseLocalDate(nextStay.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  {' - '}
                  {parseLocalDate(nextStay.end).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </div>
              </div>
            </div>

            {/* Right side Nights value KPI */}
            <div className="text-right flex-shrink-0 flex flex-col items-end leading-none">
              <span className="text-3xl font-black text-[#5c7cfa] tracking-tighter leading-none font-mono">
                {nextStayNights}
              </span>
              <span className="text-[8px] font-bold uppercase text-[#8a90a6] tracking-wider mt-0.5 whitespace-nowrap">
                {nextStayNights === 1 ? 'night' : 'nights'}
              </span>
            </div>
          </>
        ) : (
          <div className="text-right flex items-center justify-between w-full">
            <span className="text-xs text-[#8a90a6] font-medium italic">No upcoming stay scheduled</span>
            <div className="text-right flex-shrink-0 flex flex-col items-end leading-none opacity-40 select-none">
              <span className="text-3xl font-light text-[#8a90a6] font-mono leading-none">—</span>
              <span className="text-[8px] font-bold uppercase text-[#8a90a6] tracking-wider mt-0.5 whitespace-nowrap">no stay</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
