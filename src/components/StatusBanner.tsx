import React, { useState } from 'react';
import { ChevronDown, PawPrint, Users } from 'lucide-react';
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

function KpiShell({
  children,
  className = '',
  clickable = false,
  onClick,
  title
}: {
  children: React.ReactNode;
  className?: string;
  clickable?: boolean;
  onClick?: () => void;
  title?: string;
}) {
  return (
    <div
      className={`bg-white border border-[#e7eaf3] rounded-xl shadow-[0_2px_12px_rgba(26,29,46,0.08)] px-3 py-3 sm:px-5 sm:py-4 min-w-0 transition-colors ${clickable ? 'cursor-pointer hover:bg-[#fbfbff]' : ''} ${className}`}
      onClick={onClick}
      title={title}
    >
      {children}
    </div>
  );
}

function KpiLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10px] text-[#c47a3a] font-black uppercase tracking-wider">
      {children}
    </div>
  );
}

function ValueBadge({
  value,
  label,
  tone = 'blue'
}: {
  value: React.ReactNode;
  label: string;
  tone?: 'blue' | 'orange' | 'red' | 'green' | 'yellow' | 'muted' | 'brand-airbnb' | 'brand-vrbo' | 'brand-manual' | 'brand-blocked';
}) {
  const toneClasses = {
    blue: 'bg-[#eef4ff] border-[#d9e4ff] text-[#4263eb]',
    orange: 'bg-[#fff8ed] border-[#f6d9b8] text-[#f97316]',
    red: 'bg-[#fff1f2] border-[#ffd6dc] text-[#ff4d6d]',
    green: 'bg-[#e0f0e8] border-[#bfe7cf] text-[#2d7e5c]',
    yellow: 'bg-[#fff3c4] border-[#e8c97a] text-[#7a5600]',
    muted: 'bg-[#f7f8fb] border-[#e4e7f0] text-[#8a90a6]',
    'brand-airbnb': 'bg-[#fff1f2] border-[#ffd6dc] text-[#ff6b6b]',
    'brand-vrbo': 'bg-[#eef4ff] border-[#d9e4ff] text-[#5c7cfa]',
    'brand-manual': 'bg-[#fff8ed] border-[#f6d9b8] text-[#c47a3a]',
    'brand-blocked': 'bg-[#f3f4f6] border-[#e5e7eb] text-[#6b7280]'
  }[tone];
  const valueClass = String(value).length > 3 ? 'text-lg' : 'text-2xl';

  return (
    <div className={`w-[66px] h-[54px] sm:w-[74px] sm:h-[58px] rounded-xl border flex flex-col items-center justify-center shrink-0 ${toneClasses}`}>
      <span className={`${valueClass} font-black leading-none font-mono whitespace-nowrap`}>{value}</span>
      <span className="mt-1 text-[9px] font-black uppercase tracking-wider text-current">{label}</span>
    </div>
  );
}

function GuestStayDetails({
  booking,
  label,
  sourceStyles,
  dateSuffix
}: {
  booking: Booking;
  label: string;
  sourceStyles: { bg: string; text: string };
  dateSuffix?: string;
}) {
  const initials = booking.guest.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '—';

  return (
    <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
      <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center flex-shrink-0 text-xs sm:text-sm font-black ${sourceStyles.bg} ${sourceStyles.text} shadow-xs`}>
        {initials}
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-2">
          <KpiLabel>{label}</KpiLabel>
        </div>
        <div className="text-base sm:text-lg font-black text-[#1a1a2e] truncate leading-tight">
          {booking.guest || 'Guest not listed'}
        </div>
        <div className="text-[10px] sm:text-[11px] text-[#1a1a2e] font-bold flex items-center gap-2 overflow-hidden whitespace-nowrap mt-1">
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <Users className="w-3.5 h-3.5 text-[#7d86a8] shrink-0" />
            <span>{booking.guests > 0 ? `${booking.guests} guest${booking.guests === 1 ? '' : 's'}` : 'Guests not listed'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <PawPrint className="w-3.5 h-3.5 text-[#7d86a8] shrink-0" />
            <span>{booking.pets > 0 ? `${booking.pets} pet${booking.pets === 1 ? '' : 's'}` : 'No pets listed'}</span>
          </span>
        </div>
        <div className="text-[11px] text-[#1a1a2e] font-semibold mt-1 truncate font-mono">
          {parseLocalDate(booking.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          {' - '}
          {parseLocalDate(booking.end).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          {dateSuffix ? ` · ${dateSuffix}` : ''}
        </div>
      </div>
    </div>
  );
}

function checkInBadgeText(value: string) {
  return value
    .replace(' left', '')
    .replace('Overdue by ', '')
    .trim();
}

function MiniMetric({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <span className="min-w-[48px] rounded-md border border-[#e4e8f5] bg-[#f8f9ff] px-1.5 py-1 text-center leading-none">
      <span className="block text-[11px] font-black text-[#1a1a2e] normal-case tracking-normal font-mono whitespace-nowrap">{value}</span>
      <span className="mt-0.5 block text-[7px] font-black uppercase tracking-wider text-[#8a90a6] whitespace-nowrap">{label}</span>
    </span>
  );
}

export default function StatusBanner({ bookings, todayDate, turnovers, tasks, calendarImports, settings, canWriteTurnovers, onTurnoverClick }: StatusBannerProps) {
  const [mobileCollapsed, setMobileCollapsed] = useState(false);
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
  const nextStayNightsLabel = `${nextStayNights} ${nextStayNights === 1 ? 'night' : 'nights'}`;
  const nextCheckInBadgeValue = checkInBadgeText(decision.timeToNextCheckInText);
  const nextCheckInBadgeLabel = decision.timeToNextCheckInMinutes !== undefined && decision.timeToNextCheckInMinutes < 0
    ? 'overdue'
    : 'to check-in';

  return (
    <div className="flex-shrink-0 bg-[#fbfbfa] border-b border-[#e8e4da] p-2 sm:p-3">
      <button
        type="button"
        onClick={() => setMobileCollapsed(current => !current)}
        className="md:hidden w-full mb-2 bg-white border border-[#e7eaf3] rounded-lg px-3 py-2 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#7080b0] shadow-[0_1px_6px_rgba(26,29,46,0.06)]"
        aria-expanded={!mobileCollapsed}
      >
        <span className="shrink-0">{mobileCollapsed ? 'Show property status' : 'Hide property status'}</span>
        <span className="flex items-center gap-1.5 ml-auto">
          {mobileCollapsed && (
            <span className="flex items-center gap-1">
              <MiniMetric value={currentStay ? `${nightsLeft}n` : '—'} label={currentStay ? 'left' : 'open'} />
              <MiniMetric value={`${gapPct}%`} label="ready" />
              <MiniMetric value={nextStay ? nextCheckInBadgeValue : '—'} label="check-in" />
            </span>
          )}
          <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${mobileCollapsed ? '' : 'rotate-180'}`} />
        </span>
      </button>

      <div className={`${mobileCollapsed ? 'hidden md:grid' : 'grid'} grid-cols-1 md:grid-cols-3 gap-2 sm:gap-3`}>
      {/* PANEL 1: Property Status */}
      <KpiShell className="flex items-center justify-between gap-4">
        {currentStay ? (
          <GuestStayDetails
            booking={currentStay}
            label="Current Stay"
            sourceStyles={getSourceStyles(currentStay.source)}
          />
        ) : (
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 mb-3">
              <KpiLabel>Property Status</KpiLabel>
            </div>
            <div className="text-2xl font-black text-[#1a1a2e] truncate leading-none flex items-center gap-1.5">
              {decision.primaryStatus}
            </div>
            <div className="text-[12px] text-[#8a90a6] truncate mt-2 font-semibold">
              {decision.statusDetail}
            </div>
          </div>
        )}

        {currentStay ? (
          <ValueBadge
            value={nightsLeft}
            label={nightsLeft === 1 ? 'night left' : 'nights left'}
            tone={
              currentStay.source === 'airbnb' ? 'brand-airbnb' :
              currentStay.source === 'vrbo' ? 'brand-vrbo' :
              currentStay.source === 'manual' ? 'brand-manual' :
              currentStay.source === 'blocked' ? 'brand-blocked' :
              'muted'
            }
          />
        ) : (
          <ValueBadge value="—" label="no stay" tone="muted" />
        )}
      </KpiShell>

      {/* PANEL 2: Readiness Operations & Checklist */}
      <KpiShell
        className="flex items-center justify-between gap-4 select-none"
        clickable={Boolean(activeDerivedTurnover)}
        onClick={() => {
          if (activeDerivedTurnover) {
            onTurnoverClick(activeDerivedTurnover);
          }
        }}
        title={activeDerivedTurnover ? 'Open readiness checklist' : 'No linked turnover checklist'}
      >
        <div className="min-w-0 flex-1">
          <div className="mb-3 flex items-center gap-2">
            <KpiLabel>Readiness</KpiLabel>
            <span className={`font-extrabold text-[8px] border px-1 rounded-full ${
              activeDerivedTurnover && canWriteTurnovers
                ? 'text-[#2d7e5c] bg-[#e0f0e8] border-[#bfe7cf]'
                : 'text-[#c47a3a] bg-[#ede9e2] border-[#e8e4da]'
            }`}>
              {activeDerivedTurnover && canWriteTurnovers ? 'Update' : 'Read-only'}
            </span>
          </div>
          <div className="text-[13px] text-[#4b5575] font-bold truncate mb-3">
            {readiness.text}
          </div>
          <div
            className="grid gap-1 w-full pr-1"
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
        </div>

        <ValueBadge value={`${gapPct}%`} label="complete" tone={readinessIsComplete ? 'green' : 'yellow'} />
      </KpiShell>

      {/* PANEL 3: Next Stay */}
      <KpiShell className="flex items-center justify-between gap-4">
        {nextStay ? (
          <>
            <GuestStayDetails
              booking={nextStay}
              label="Up Next Stay"
              sourceStyles={getSourceStyles(nextStay.source)}
              dateSuffix={nextStayNightsLabel}
            />
            <ValueBadge
              value={nextCheckInBadgeValue}
              label={nextCheckInBadgeLabel}
              tone={decision.timeToNextCheckInMinutes !== undefined && decision.timeToNextCheckInMinutes <= 1440 ? 'red' : 'blue'}
            />
          </>
        ) : (
          <div className="text-right flex items-center justify-between w-full">
            <span className="text-xs text-[#8a90a6] font-medium italic">No upcoming stay scheduled</span>
            <ValueBadge value="—" label="no stay" tone="muted" />
          </div>
        )}
      </KpiShell>
      </div>
    </div>
  );
}
