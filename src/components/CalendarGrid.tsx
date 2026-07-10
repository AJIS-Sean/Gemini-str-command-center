import React, { useState } from 'react';
import { Booking, ChannelFilter, DerivedTurnover, SheetSettings, Turnover, WeekInfo, DayInfo, Task } from '../types';
import { Database, Wrench, CheckCircle2, Clock, Trash2, Plus, X, AlertTriangle } from 'lucide-react';
import { nightsBetween, parseLocalDate, toDateString } from '../dateUtils';
import { formatCurrency, formatCompactCurrency, isCalendarVisualBooking, isOccupancyEligibleBooking, isRevenueEligibleBooking, monthlyEstimatedPayout } from '../bookingMetrics';
import { buildDerivedTurnovers } from '../turnoverUtils';
import { matchesBookingControls } from '../bookingFilters';
import { evaluateTurnoverPill } from '../statusDecision';

interface CalendarGridProps {
  bookings: Booking[];
  searchQuery: string;
  activeTab: ChannelFilter;
  todayDate: Date;
  turnovers: Turnover[];
  settings: SheetSettings;
  onBookingClick: (booking: Booking) => void;
  onTurnoverClick: (turnover: DerivedTurnover) => void;
  tasks?: Task[];
  canWriteTasks?: boolean;
  onSaveTask?: (payload: any) => Promise<void>;
  onUpdateTask?: (taskId: string, payload: any) => Promise<void>;
  onDeleteTask?: (taskId: string) => Promise<void>;
}

export default function CalendarGrid({
  bookings,
  searchQuery,
  activeTab,
  todayDate,
  turnovers,
  settings,
  onBookingClick,
  onTurnoverClick,
  tasks = [],
  canWriteTasks = false,
  onSaveTask,
  onUpdateTask,
  onDeleteTask
}: CalendarGridProps) {
  const derivedTurnovers = buildDerivedTurnovers(bookings, turnovers);
  const [hoveredBooking, setHoveredBooking] = useState<{
    booking: Booking;
    durationNights: number;
    style: React.CSSProperties;
  } | null>(null);

  // Maintenance Task Modal State
  const [taskModalDate, setTaskModalDate] = useState<string | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Form states
  const [taskDescription, setTaskDescription] = useState('');
  const [taskPriority, setTaskPriority] = useState('Medium');
  const [taskStatus, setTaskStatus] = useState('Open');
  const [taskOwner, setTaskOwner] = useState('Sean');
  const [taskNotes, setTaskNotes] = useState('');
  const [taskBlocks, setTaskBlocks] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [isTaskSaving, setIsTaskSaving] = useState(false);

  const closeTaskModal = () => {
    setIsTaskModalOpen(false);
    setShowDeleteConfirm(false);
  };

  const handleOpenAddTask = (dateStr: string) => {
    if (!canWriteTasks) return;
    setTaskModalDate(dateStr);
    setEditingTask(null);
    setTaskDescription('');
    setTaskPriority('Medium');
    setTaskStatus('Open');
    setTaskOwner('Sean');
    setTaskNotes('');
    setTaskBlocks(false);
    setTaskError(null);
    setShowDeleteConfirm(false);
    setIsTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: Task) => {
    if (!canWriteTasks) return;
    setTaskModalDate(task.dueDate);
    setEditingTask(task);
    setTaskDescription(task.description);
    setTaskPriority(task.priority || 'Medium');
    setTaskStatus(task.status || 'Open');
    setTaskOwner(task.owner || 'Sean');
    setTaskNotes(task.notes || '');
    setTaskBlocks(task.blocksGuestReadiness === true);
    setTaskError(null);
    setShowDeleteConfirm(false);
    setIsTaskModalOpen(true);
  };

  const handleSaveTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isTaskSaving) return;
    if (!taskDescription.trim()) {
      setTaskError('Description is required.');
      return;
    }

    setIsTaskSaving(true);
    setTaskError(null);

    try {
      if (editingTask) {
        if (onUpdateTask) {
          await onUpdateTask(editingTask.taskId, {
            createdDate: editingTask.createdDate,
            priority: taskPriority,
            status: taskStatus,
            owner: taskOwner,
            dueDate: taskModalDate || editingTask.dueDate,
            category: 'Maintenance',
            relatedBookingId: editingTask.relatedBookingId || '',
            relatedTurnoverId: editingTask.relatedTurnoverId || '',
            description: taskDescription,
            blocksGuestReadiness: taskBlocks,
            notes: taskNotes
          });
        }
      } else {
        if (onSaveTask) {
          await onSaveTask({
            createdDate: toDateString(new Date()),
            priority: taskPriority,
            status: taskStatus,
            owner: taskOwner,
            dueDate: taskModalDate || toDateString(new Date()),
            category: 'Maintenance',
            description: taskDescription,
            blocksGuestReadiness: taskBlocks,
            notes: taskNotes
          });
        }
      }
      closeTaskModal();
    } catch (err: any) {
      setTaskError(err.message || 'Failed to save the maintenance task.');
    } finally {
      setIsTaskSaving(false);
    }
  };

  const handleDeleteTaskSubmit = async () => {
    if (!editingTask || !onDeleteTask || isTaskSaving) return;
    
    const confirmed = window.confirm(`Delete maintenance task "${editingTask.description}"?`);
    if (!confirmed) return;

    setIsTaskSaving(true);
    setTaskError(null);

    try {
      await onDeleteTask(editingTask.taskId);
      closeTaskModal();
    } catch (err: any) {
      setTaskError(err.message || 'Failed to delete the maintenance task.');
    } finally {
      setIsTaskSaving(false);
    }
  };

  const showBookingTooltip = (booking: Booking, event: React.MouseEvent<HTMLDivElement>) => {
    const shouldDisableTooltip = window.matchMedia('(max-width: 767px)').matches
      || !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (shouldDisableTooltip) {
      setHoveredBooking(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const width = 240;
    const estimatedHeight = booking.notes ? 148 : 118;
    const margin = 12;
    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - width / 2, margin),
      window.innerWidth - width - margin
    );
    const preferredTop = rect.top - estimatedHeight - margin;
    const top = preferredTop >= margin
      ? preferredTop
      : Math.min(rect.bottom + margin, window.innerHeight - estimatedHeight - margin);

    setHoveredBooking({
      booking,
      durationNights: nightsBetween(booking.start, booking.end),
      style: {
        left,
        top: Math.max(margin, top),
        width
      }
    });
  };

  // Generate weeks starting from Nov 2025 going forward 18 months from the present month
  const generateCalendarWeeks = (): WeekInfo[] => {
    // Start Sunday of Nov 2025 (Nov 1, 2025 is a Saturday, so Sunday of that week is Oct 26, 2025)
    const startSunday = new Date(2025, 10, 1);
    startSunday.setDate(startSunday.getDate() - startSunday.getDay());
    startSunday.setHours(0, 0, 0, 0);

    // End boundary: 18 months from the present month's start (e.g. if today is June 2026, +18 months is December 2027)
    const presentMonth = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
    const targetMonth = new Date(presentMonth.getFullYear(), presentMonth.getMonth() + 18, 1);
    const endOfTargetMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0); // Last day of that 18th month

    // Align to Sunday of next week so the full last week is covered
    const endBoundary = new Date(endOfTargetMonth);
    endBoundary.setDate(endOfTargetMonth.getDate() + (7 - endOfTargetMonth.getDay()));
    endBoundary.setHours(0, 0, 0, 0);

    const weeks: WeekInfo[] = [];
    let previousMonthKey = '';
    const totalWeeks = Math.max(16, Math.ceil((endBoundary.getTime() - startSunday.getTime()) / (7 * 86400000)) + 1);

    for (let w = 0; w < totalWeeks; w++) {
      const wkStart = new Date(startSunday);
      wkStart.setDate(startSunday.getDate() + w * 7);

      const wkEnd = new Date(wkStart);
      wkEnd.setDate(wkStart.getDate() + 7);

      // Midnight midpoint of week to pick the dominant month
      const midWeek = new Date(wkStart);
      midWeek.setDate(wkStart.getDate() + 3);
      const weekMonth = midWeek.getMonth();
      const weekYear = midWeek.getFullYear();

      // Build out 7 days
      const days: DayInfo[] = [];
      for (let d = 0; d < 7; d++) {
        const dt = new Date(wkStart);
        dt.setDate(wkStart.getDate() + d);
        dt.setHours(0, 0, 0, 0);

        const isToday = dt.getTime() === parseLocalDate(todayDate).getTime();
        const isCurrentMonth = dt.getMonth() === weekMonth;
        const isPast = dt < todayDate;

        // Check overnight occupancy rule: date >= b.start && date < b.end
        const bookingOcc = bookings.find(b => {
          if (!isCalendarVisualBooking(b)) return false;
          const bs = parseLocalDate(b.start);
          const be = parseLocalDate(b.end);
          return dt >= bs && dt < be;
        });
        const hasDerivedTurnover = derivedTurnovers.some(turnover => turnover.turnoverStart === toDateString(dt));

        // Ensure this booking matches the active tab filter and search query (or display as open if filtered)
        const activeBooking = bookingOcc && matchesBookingControls(bookingOcc, activeTab, searchQuery);

        days.push({
          date: dt,
          dateString: toDateString(dt),
          dayNum: dt.getDate(),
          isToday,
          isCurrentMonth,
          isPast,
          isFree: !bookingOcc && !hasDerivedTurnover,
          booking: activeBooking ? bookingOcc : undefined
        });
      }

      // Check if month changes to show sticky month header block
      const monthKey = `${weekYear}-${weekMonth}`;
      const showMonthHeader = monthKey !== previousMonthKey;
      if (showMonthHeader) {
        previousMonthKey = monthKey;
      }

      const monthName = midWeek.toLocaleString('en-US', { month: 'long' });

      weeks.push({
        weekKey: toDateString(wkStart),
        days,
        bars: [], // we will overlay bars dynamically using absolute positioning / CSS grid
        showMonthHeader,
        monthName,
        year: weekYear
      });
    }

    return weeks;
  };

  const weeksList = generateCalendarWeeks();

  // Helper: Calculate occupancy rate for a given month & year
  const getMonthStats = (month: number, year: number) => {
    const startOfMonth = new Date(year, month, 1);
    const endOfMonth = new Date(year, month + 1, 1);
    const totalDays = Math.round((endOfMonth.getTime() - startOfMonth.getTime()) / 86400000);
    
    let occupiedNights = 0;
    
    for (let dayOffset = 0; dayOffset < totalDays; dayOffset++) {
      const dayToCheck = new Date(startOfMonth);
      dayToCheck.setDate(startOfMonth.getDate() + dayOffset);
      dayToCheck.setHours(0, 0, 0, 0);

      const hasBooking = bookings.some(b => {
        if (!isOccupancyEligibleBooking(b)) return false;
        const bs = parseLocalDate(b.start);
        const be = parseLocalDate(b.end);
        return dayToCheck >= bs && dayToCheck < be;
      });
      if (hasBooking) occupiedNights++;
    }

    const occupancyPct = Math.round((occupiedNights / totalDays) * 100);
    const estimatedRev = monthlyEstimatedPayout(bookings, month, year);
    return {
      pct: occupancyPct,
      rev: formatCurrency(estimatedRev)
    };
  };

  // Get background color for day cells based on occupancy source
  const getDayCellClass = (day: DayInfo) => {
    if (day.isToday) return 'bg-[#eef1ff] border-t-3 border-[#4263eb]';
    
    if (day.booking) {
      switch (day.booking.source) {
        case 'airbnb': return 'bg-[#fff5f5]';
        case 'vrbo': return 'bg-[#f0f4ff]';
        case 'manual': return 'bg-[#fffbf0]';
        case 'blocked': return 'bg-[#f4f4f4]';
        default: return 'bg-white';
      }
    }

    if (derivedTurnovers.some(turnover => turnover.turnoverStart === day.dateString)) {
      return 'bg-[#f4f4f4]';
    }
    
    if (day.isPast) return 'bg-[#fafafa]';
    return 'bg-[#f5fef9]'; // future available
  };

  const getSourceBadgeColor = (source: string) => {
    switch (source) {
      case 'airbnb': return 'bg-[#ff6b6b] text-white';
      case 'vrbo': return 'bg-[#5c7cfa] text-white';
      case 'manual': return 'bg-[#e8c97a] text-[#5a3e00]';
      case 'blocked': return 'bg-[#c8cbd4] text-[#666]';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden relative h-full str-scroller bg-white">
      <div className="w-full">
      {weeksList.map((week, wIndex) => {
        // Find dominant month stats
        const weekMidTime = new Date(week.days[3].date);
        const stats = getMonthStats(weekMidTime.getMonth(), week.year);

        // Filter bookings that overlap this week
        const wkStart = new Date(week.days[0].date);
        const wkEnd = new Date(week.days[6].date);
        wkEnd.setDate(wkEnd.getDate() + 1); // boundary is end of Saturday / start of next Sunday
        
        const weekBookings = bookings.filter(b => {
          if (!matchesBookingControls(b, activeTab, searchQuery)) return false;

          const bs = parseLocalDate(b.start);
          const be = parseLocalDate(b.end);
          return bs < wkEnd && be >= wkStart;
        });

        const weekTurnovers = derivedTurnovers.filter(turnover => {
          if (!matchesBookingControls(turnover.booking, activeTab, searchQuery)) return false;
          const turnoverDate = parseLocalDate(turnover.turnoverStart);
          return turnoverDate >= wkStart && turnoverDate < wkEnd;
        });

        const weekTasks = (tasks || []).filter(t => {
          const cat = t.category?.toLowerCase();
          return (cat === 'maintenance' || !cat) && week.days.some(d => d.dateString === t.dueDate);
        });

        const maxTasksInWeek = Math.max(
          0,
          ...week.days.map(day => {
            return weekTasks.filter(t => t.dueDate === day.dateString).length;
          })
        );

        const getTurnoverStatusClass = (_turnover: DerivedTurnover) => {
          return 'bg-[#d8d9df] text-[#4f5360] border border-[#c4c6cf]';
        };

        const getTurnoverIndicator = (turnover: DerivedTurnover) => {
          return evaluateTurnoverPill(turnover, { settings }).chip;
        };

        const getTurnoverDotClass = (turnover: DerivedTurnover) => {
          const tone = evaluateTurnoverPill(turnover, { settings }).dotTone;
          if (tone === 'green') return 'bg-[#2d7e5c]';
          if (tone === 'red') return 'bg-[#ff6b6b]';
          if (tone === 'yellow') return 'bg-[#e8c97a]';
          return 'bg-[#9aa0aa]';
        };

        const getTurnoverIndicatorClass = (turnover: DerivedTurnover) => {
          const tone = evaluateTurnoverPill(turnover, { settings }).chipTone;
          if (tone === 'green') return 'bg-[#e0f0e8] text-[#2d7e5c]';
          if (tone === 'red') return 'bg-[#fff5f5] text-[#ff6b6b]';
          if (tone === 'yellow') return 'bg-[#fff3c4] text-[#7a5600]';
          return 'bg-black/10 text-[#5a5d6a]';
        };

        const getTurnoverLabel = (turnover: DerivedTurnover) => {
          return evaluateTurnoverPill(turnover, { settings }).label;
        };

        const getTurnoverSubLabel = (turnover: DerivedTurnover) => {
          const label = getTurnoverLabel(turnover);
          if (label === 'Ready') return '';
          return label === 'Reset Day' ? 'complete' : 'reset';
        };

        return (
          <div key={week.weekKey} className="relative select-none">
            {/* Sticky Month Section Header */}
            {week.showMonthHeader && (
              <div className="sticky top-0 z-10 bg-[#eef1ff] border-t border-b border-[#d4dcf8] px-3 sm:px-5 py-1.5 flex justify-between items-center shadow-xs">
                <span className="text-[12px] sm:text-[13px] font-bold text-[#2a3f99] tracking-tight">
                  {week.monthName} {week.year}
                </span>
                <span className="hidden sm:inline-block text-[11px] font-semibold text-[#6070b0]">
                  {stats.pct}% occupancy · {stats.rev} est. payout
                </span>
              </div>
            )}

            {/* Week Grid Block */}
            <div 
              className="relative min-h-[92px] sm:min-h-[115px] border-b border-[#eef0f8]"
              id={week.days.some(d => d.isToday) ? 'str-today-week' : undefined}
            >
              {/* Layer 1: 7 Day Cells Backgrounds */}
              <div className="absolute inset-0 grid grid-cols-7 divide-x divide-[#eef0f8]">
                {week.days.map((day) => {
                  const cellClass = getDayCellClass(day);
                  const isCurrent = day.isCurrentMonth;
                  const dayTasks = (tasks || []).filter(t => t.dueDate === day.dateString && (t.category?.toLowerCase() === 'maintenance' || !t.category));

                  return (
                    <div
                      key={day.dateString}
                      className={`h-full p-1 sm:p-2 flex flex-col justify-between relative transition-all duration-150 group/cell ${cellClass}`}
                    >
                      {/* Top row of cell: date number + NOW badge */}
                      <div className="flex justify-between items-start select-none">
                        <span className={`text-[11px] sm:text-[12px] font-semibold tracking-tight ${
                          day.isToday 
                            ? 'text-[#4263eb] font-bold text-sm' 
                            : (isCurrent ? 'text-[#2a2a3a]' : 'text-[#ccc]')
                        }`}>
                          {day.dayNum}
                        </span>
                        
                        {day.isToday && (
                          <span className="hidden lg:inline-block text-[9px] font-bold bg-[#4263eb] text-white px-1.5 py-0.5 rounded leading-none">
                            TODAY
                          </span>
                        )}
                      </div>
 
                      {/* Open dates "avail" subtle stamp */}
                      {day.isFree && !day.isPast && dayTasks.length === 0 && (
                        <div className="hidden lg:block text-center mb-1 text-[9px] font-bold uppercase tracking-wider text-[#9dd4af] animate-pulse">
                          avail
                        </div>
                      )}

                      {/* Bottom half of the date block: Maintenance Tasks area */}
                      <div 
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canWriteTasks) {
                            handleOpenAddTask(day.dateString);
                          }
                        }}
                        className="mt-auto pt-1 min-h-[35px] flex flex-col justify-start gap-1 cursor-pointer pointer-events-auto hover:bg-black/5 rounded-sm p-1 transition-colors"
                      >
                        {/* List current tasks */}
                        {dayTasks.map((task) => (
                          <div
                            key={task.taskId}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEditTask(task);
                            }}
                            className="text-[8px] sm:text-[9px] px-2 py-1 rounded leading-none font-semibold flex items-center justify-between gap-1 transition-all hover:scale-[1.02] cursor-pointer bg-[#424B54] text-white border border-[#424B54] shadow-xs"
                            title={`Maintenance Task: ${task.description}`}
                          >
                            <span className="truncate flex items-center gap-1">
                              <Wrench className="w-2.5 h-2.5 text-[#fafafa] shrink-0" />
                              {task.description}
                            </span>
                          </div>
                        ))}

                        {/* Interactive "+ Add" trigger on hover */}
                        {canWriteTasks && dayTasks.length === 0 && (
                          <span className="hidden group-hover/cell:inline-block text-[8px] text-gray-400 font-bold text-center self-center bg-gray-50 hover:bg-gray-100 hover:text-[#4263eb] px-1.5 py-0.5 rounded border border-gray-200 border-dashed transition-all select-none">
                            + Add Task
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Layer 2: Booking Bars Canvas (Overlay) */}
              {/* Spaced downward to leave dates readable */}
              <div 
                className="relative pt-[23px] sm:pt-[28px] px-0 z-5 pointer-events-none flex flex-col gap-1"
                style={{
                  paddingBottom: `${8 + maxTasksInWeek * 24}px`,
                  minHeight: `${85 + maxTasksInWeek * 24}px`
                }}
              >
                {(() => {
                  // Sort & segment bookings into tracks so they don't overlap vertically on nights
                  const sortedWeekBookings = [...weekBookings].sort((a, b) => {
                    const checkInDiff = new Date(a.start).getTime() - new Date(b.start).getTime();
                    if (checkInDiff !== 0) return checkInDiff;
                    return new Date(a.end).getTime() - new Date(b.end).getTime();
                  });

                  const tracks: Booking[][] = [];
                  for (const bk of sortedWeekBookings) {
                    let assignedTrackIndex = -1;
                    for (let t = 0; t < tracks.length; t++) {
                      let hasCollision = false;
                      for (const other of tracks[t]) {
                        // Collision check: do they share any occupied night inside this week?
                        for (const day of week.days) {
                          const dtStr = day.dateString;
                          const isDayOccupiedByBk = (dtStr >= bk.start && dtStr < bk.end);
                          const isDayOccupiedByOther = (dtStr >= other.start && dtStr < other.end);
                          if (isDayOccupiedByBk && isDayOccupiedByOther) {
                            hasCollision = true;
                            break;
                          }
                        }
                        if (hasCollision) break;
                      }
                      if (!hasCollision) {
                        assignedTrackIndex = t;
                        break;
                      }
                    }

                    if (assignedTrackIndex === -1) {
                      tracks.push([bk]);
                    } else {
                      tracks[assignedTrackIndex].push(bk);
                    }
                  }

                  // Default empty state placeholder track to keep grid spacing even
                  const renderTracks = tracks.length > 0 ? tracks : [[]];

                  return renderTracks.map((track, trackIndex) => {
                    const trackTurnovers = weekTurnovers.filter(turnover => track.some(booking => booking.id === turnover.booking.id));

                    return (
                      <div key={trackIndex} className="relative h-[28px] sm:h-[38px] w-full flex-shrink-0">
                        {track.map((bk) => {
                        const bs = parseLocalDate(bk.start);
                        const be = parseLocalDate(bk.end);

                        const overlapStart = bs < wkStart ? wkStart : bs;
                        const overlapEnd = be > wkEnd ? wkEnd : be;

                        const startsInWeek = bs >= wkStart;
                        const endsInWeek = be <= wkEnd;

                        const DAY_WIDTH_PCT = 100 / 7;

                        let leftPct = 0;
                        if (startsInWeek) {
                          const dCheckIn = bs.getDay();
                          leftPct = (dCheckIn + 0.55) * DAY_WIDTH_PCT;
                        } else {
                          leftPct = 0;
                        }

                        let rightPct = 100;
                        if (endsInWeek) {
                          const dCheckout = be.getDay();
                          const checkoutIsWeekEndBoundary = be.getTime() === wkEnd.getTime();
                          rightPct = checkoutIsWeekEndBoundary ? 100 : (dCheckout + 0.45) * DAY_WIDTH_PCT;
                        } else {
                          rightPct = 100;
                        }

                        const widthPct = Math.max(1.5, rightPct - leftPct);

                        const startsHere = bs.getTime() === overlapStart.getTime();
                        const durationNights = nightsBetween(bk.start, bk.end);
                        const initials = bk.guest.replace(/[^A-Za-z ]/g, '').split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('');
                        const showPayoutChip = isRevenueEligibleBooking(bk) && bk.estPayout !== undefined && bk.estPayout > 0;
                        const payoutLabel = showPayoutChip
                          ? (widthPct < 18 ? formatCompactCurrency(bk.estPayout || 0) : formatCurrency(bk.estPayout || 0))
                          : '';

                          return (
                            <div
                              key={bk.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setHoveredBooking(null);
                                onBookingClick(bk);
                              }}
                              onMouseEnter={(event) => showBookingTooltip(bk, event)}
                              onMouseMove={(event) => showBookingTooltip(bk, event)}
                              onMouseLeave={() => setHoveredBooking(null)}
                              style={{ 
                                left: `${leftPct}%`, 
                                width: `${widthPct}%`,
                                position: 'absolute'
                              }}
                              className={`h-full p-0.5 px-1 sm:p-1 sm:px-2.5 rounded-md flex flex-col justify-center pointer-events-auto cursor-pointer group/bar hover:shadow-md transition-all active:scale-[0.98] ${
                                bk.source === 'airbnb' ? 'bg-[#ff6b6b] text-white' :
                                bk.source === 'vrbo' ? 'bg-[#5c7cfa] text-white' :
                                bk.source === 'manual' ? 'bg-[#e8c97a] text-[#5a3e00]' :
                                'bg-[#c8cbd4] text-[#555]'
                              }`}
                            >
                            {/* Row 1: Initials, Name, Nights */}
                            <div className="flex items-center gap-1 sm:gap-1.5 overflow-hidden">
                              <div className="w-[16px] h-[16px] sm:w-[18px] sm:h-[18px] rounded-full bg-black/15 flex items-center justify-center text-[8px] sm:text-[9px] font-extrabold flex-shrink-0 select-none">
                                {bk.source === 'blocked' ? 'BLK' : initials || 'G'}
                              </div>
                              <span className="truncate text-[9px] sm:text-[11px] font-bold tracking-tight">
                                {startsHere ? bk.guest : `→ ${bk.guest}`}
                              </span>
                              {startsHere && showPayoutChip && (
                                <span className="hidden sm:inline ml-auto text-[10px] font-bold opacity-80 whitespace-nowrap self-center bg-black/10 px-1 rounded font-mono">
                                  {payoutLabel}
                                </span>
                              )}
                            </div>

                            {/* Row 2: Sub-info (nights, guest count, pets) */}
                            {startsHere && bk.source !== 'blocked' && (
                              <div className="hidden lg:block text-[9px] opacity-90 pl-[23px] font-semibold leading-tight mt-0.5 whitespace-nowrap overflow-hidden text-overflow-ellipsis">
                                {durationNights} nights · {bk.guests} guests {bk.pets > 0 ? `· ${bk.pets} pet${bk.pets > 1 ? 's' : ''}` : ''}
                              </div>
                            )}

                            </div>
                          );
                        })}
                        {trackTurnovers.map((turnover) => {
                          const turnoverDate = parseLocalDate(turnover.turnoverStart);
                          const DAY_WIDTH_PCT = 100 / 7;
                          const TURNOVER_START_OFFSET = 0.47;
                          const CHECKOUT_SEGMENT_END_OFFSET = 0.45;
                          const BOOKING_START_OFFSET = 0.55;
                          const mirroredGapOffset = TURNOVER_START_OFFSET - CHECKOUT_SEGMENT_END_OFFSET;
                          const turnoverEndOffset = BOOKING_START_OFFSET - mirroredGapOffset;
                          const leftPct = (turnoverDate.getDay() + TURNOVER_START_OFFSET) * DAY_WIDTH_PCT;
                          const widthPct = (1 + turnoverEndOffset - TURNOVER_START_OFFSET) * DAY_WIDTH_PCT;

                          return (
                            <div
                              key={turnover.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                onTurnoverClick(turnover);
                              }}
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                position: 'absolute'
                              }}
                              className={`h-full px-1 sm:px-2 rounded-md flex items-center gap-1 sm:gap-1.5 pointer-events-auto cursor-pointer hover:shadow-md transition-all active:scale-[0.98] ${getTurnoverStatusClass(turnover)}`}
                              title={`Turnover for ${turnover.booking.guest}`}
                            >
                              <span className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full flex-shrink-0 ${getTurnoverDotClass(turnover)}`} />
                              <span className="truncate text-[9px] sm:text-[11px] font-extrabold tracking-tight">
                                {getTurnoverLabel(turnover)}
                              </span>
                              {getTurnoverSubLabel(turnover) && (
                                <span className="hidden xl:inline text-[9px] opacity-80 font-semibold truncate">
                                  {getTurnoverSubLabel(turnover)}
                                </span>
                              )}
                              <span className={`ml-auto text-[8px] sm:text-[10px] font-bold whitespace-nowrap px-1 rounded font-mono ${getTurnoverIndicatorClass(turnover)}`}>
                                {getTurnoverIndicator(turnover)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        );
      })}
      {bookings.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-white border border-[#eef0f8] rounded-xl shadow-sm max-w-sm mx-4 p-5 text-center">
            <Database className="w-9 h-9 text-[#4263eb] mx-auto mb-3" />
            <h3 className="text-sm font-black text-[#1a1a2e] uppercase tracking-wider">No Sheet bookings loaded</h3>
            <p className="text-xs text-[#7080b0] mt-2 leading-relaxed">
              Calendar rows remain empty until the Bookings tab returns valid reservation rows.
            </p>
          </div>
        </div>
      )}
      </div>
      {hoveredBooking && (
        <div
          className="fixed bg-[#1a1d2e] text-white p-3 rounded-lg shadow-2xl z-[9999] pointer-events-none flex flex-col gap-1.5 animate-in fade-in duration-100 border border-[#363c6a]"
          style={hoveredBooking.style}
        >
          <div className="flex justify-between items-center gap-3 pb-1 border-b border-[#252a48]">
            <span className="font-bold text-xs truncate text-white min-w-0">{hoveredBooking.booking.guest}</span>
            <span className={`text-[9px] px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider shrink-0 ${getSourceBadgeColor(hoveredBooking.booking.source)}`}>
              {hoveredBooking.booking.source}
            </span>
          </div>
          <div className="text-[10px] text-[#8899cc] leading-none">
            Stay dates: <strong className="text-white font-mono">{hoveredBooking.booking.start}</strong> to <strong className="text-white font-mono">{hoveredBooking.booking.end}</strong>
          </div>
          <div className="flex justify-between text-[10px] py-0.5 text-white">
            <span>Nights: <strong>{hoveredBooking.durationNights}</strong></span>
            <span>Guests: <strong>{hoveredBooking.booking.guests}</strong></span>
            {hoveredBooking.booking.pets > 0 && <span>Pets: <strong>{hoveredBooking.booking.pets}</strong></span>}
          </div>
          {hoveredBooking.booking.notes && (
            <div className="text-[9px] text-[#a0a5c0] italic border-t border-[#252a48]/60 pt-1">
              “{hoveredBooking.booking.notes}”
            </div>
          )}
          <div className="text-[9px] text-right font-semibold text-[#4263eb] pt-0.5 uppercase tracking-wide">
            Click to inspect Sheet details
          </div>
        </div>
      )}

      {/* Maintenance Task Modal */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveTaskSubmit}
            className="bg-white rounded-xl shadow-2xl border border-[#e8e4da] w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col"
          >
            <div className="bg-[#1a1d2e] px-6 py-4 flex justify-between items-center text-white flex-shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Wrench className="w-4 h-4 text-[#e8c97a]" />
                <span className="text-sm font-bold tracking-tight uppercase truncate">
                  {editingTask ? 'Edit Maintenance Task' : 'Add Maintenance Task'}
                </span>
              </div>
              <button 
                type="button" 
                onClick={closeTaskModal} 
                className="text-[#8a90a6] hover:text-white cursor-pointer p-1 transition-colors" 
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 flex-1 bg-[#fafaf8] space-y-4">
              {taskError && (
                <div className="bg-red-50 border border-red-200 text-red-800 p-3 rounded text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{taskError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-[#6f7489] uppercase tracking-wider">Scheduled Date</span>
                  <div className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold text-[#1a1a2e] font-mono">
                    {taskModalDate}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-[#6f7489] uppercase tracking-wider">Category</span>
                  <div className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold text-[#1a1a2e]">
                    Maintenance
                  </div>
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold text-[#6f7489] uppercase tracking-wider">Description</span>
                <input
                  type="text"
                  required
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
                  className="bg-white border border-[#e8e4da] rounded p-2.5 text-xs font-bold text-[#1a1a2e] outline-none focus:border-[#4263eb] transition-all"
                  placeholder="e.g. Repair master bathroom sink faucet"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold text-[#6f7489] uppercase tracking-wider">Notes (Optional)</span>
                <textarea
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  className="bg-white border border-[#e8e4da] rounded p-2.5 text-xs text-[#1a1a2e] outline-none focus:border-[#4263eb] transition-all min-h-[60px]"
                  placeholder="Add details, materials needed, etc."
                />
              </label>
            </div>

            <div className="bg-[#fafaf8] px-6 py-4 border-t border-[#e8e4da] flex justify-between gap-3">
              {editingTask ? (
                <button
                  type="button"
                  onClick={handleDeleteTaskSubmit}
                  disabled={isTaskSaving}
                  className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-extrabold text-xs uppercase px-4 py-2.5 rounded transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              ) : (
                <div />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={closeTaskModal}
                  className="bg-white hover:bg-gray-100 text-[#5a5f75] border border-gray-300 text-xs uppercase font-extrabold px-4 py-2.5 rounded transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isTaskSaving}
                  className="bg-[#4263eb] hover:bg-[#3553ce] text-white text-xs uppercase font-extrabold px-5 py-2.5 rounded transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isTaskSaving ? 'Saving...' : 'Save Task'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
