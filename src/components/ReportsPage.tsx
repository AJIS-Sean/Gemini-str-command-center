import React, { useMemo, useState, useEffect } from 'react';
import {
  BarChart3,
  Percent,
  Coins,
  TrendingUp,
  Moon,
  DollarSign,
  Activity,
  Target,
  ChevronDown,
  Edit2,
  Sliders,
  X,
  Check,
  AlertTriangle
} from 'lucide-react';
import { Booking, ExpenseEntry } from '../types';
import { bookingIncomeAmount } from '../actualPayouts';

// --- CONFIGURATION CONSTANTS & DEFAULTS ---
const DEFAULT_BUDGET = {
  revenue: 6000,
  occupancy: 70,
  adr: 180,
  revpar: 120,
  bookedNights: 21,
  expenses: 2500,
  netIncome: 3500
};

const DEFAULT_CATEGORY_BUDGETS: Record<string, number> = {
  'Mortgage Interest': 1200,
  'Property Taxes': 300,
  'Insurance': 150,
  'Electric': 150,
  'Water / Sewer': 80,
  'Gas': 40,
  'Internet': 60,
  'Cleaning': 400,
  'Supplies / Consumables': 100,
  'Lawn / Pest': 100,
  'Repairs / Maintenance': 200,
  'Software / Subscriptions': 50,
  'HOA': 100,
  'Platform Fees': 200,
  'Other': 100
};

const DEFAULT_ASSUMPTIONS = {
  openOccupancy: 40,
  openAdr: 150,
  avgCleaningCost: 120,
  utilityBasis: 250,
  includeAccruals: true,
  includeVariable: true
};

const STANDARD_CATEGORIES = [
  'Mortgage Interest',
  'Property Taxes',
  'Insurance',
  'Electric',
  'Water / Sewer',
  'Gas',
  'Internet',
  'Cleaning',
  'Supplies / Consumables',
  'Lawn / Pest',
  'Repairs / Maintenance',
  'Software / Subscriptions',
  'HOA',
  'Platform Fees',
  'Other'
];

// --- HELPER FUNCTIONS ---
function safeNights(booking: Booking): number {
  if (booking.nights !== undefined && Number.isFinite(booking.nights) && booking.nights > 0) {
    return booking.nights;
  }
  if (!booking.start || !booking.end) return 0;
  const start = new Date(`${booking.start}T00:00:00`);
  const end = new Date(`${booking.end}T00:00:00`);
  const nights = Math.round((end.getTime() - start.getTime()) / 86400000);
  return Number.isFinite(nights) && nights > 0 ? nights : 0;
}

function getNightsInMonth(startStr: string, endStr: string, targetMonthStr: string): number {
  if (!startStr || !endStr || !targetMonthStr) return 0;
  const start = new Date(`${startStr}T12:00:00`);
  const end = new Date(`${endStr}T12:00:00`);
  const [year, month] = targetMonthStr.split('-').map(Number);
  const monthStart = new Date(year, month - 1, 1, 12, 0, 0);
  const monthEnd = new Date(year, month, 1, 12, 0, 0);

  let count = 0;
  const current = new Date(start);
  while (current < end) {
    if (current >= monthStart && current < monthEnd) {
      count++;
    }
    current.setDate(current.getDate() + 1);
  }
  return count;
}

function findStandardCategory(catName: string): string {
  const normalized = catName.trim().toLowerCase();
  if (normalized.includes('mortgage')) return 'Mortgage Interest';
  if (normalized.includes('tax')) return 'Property Taxes';
  if (normalized.includes('insurance')) return 'Insurance';
  if (normalized.includes('electric') || normalized.includes('power')) return 'Electric';
  if (normalized.includes('water') || normalized.includes('sewer') || normalized.includes('trash')) return 'Water / Sewer';
  if (normalized.includes('gas') || normalized.includes('heating')) return 'Gas';
  if (normalized.includes('internet') || normalized.includes('wifi')) return 'Internet';
  if (normalized.includes('cleaning') || normalized.includes('cleaner')) return 'Cleaning';
  if (normalized.includes('supply') || normalized.includes('supplies') || normalized.includes('consumables')) return 'Supplies / Consumables';
  if (normalized.includes('lawn') || normalized.includes('pest') || normalized.includes('garden')) return 'Lawn / Pest';
  if (normalized.includes('repair') || normalized.includes('maintenance')) return 'Repairs / Maintenance';
  if (normalized.includes('software') || normalized.includes('subscription') || normalized.includes('app')) return 'Software / Subscriptions';
  if (normalized.includes('hoa')) return 'HOA';
  if (normalized.includes('platform') || normalized.includes('fee') || normalized.includes('airbnb fee')) return 'Platform Fees';

  const found = STANDARD_CATEGORIES.find(c => c.toLowerCase() === normalized);
  if (found) return found;

  return 'Other';
}

function monthLabel(value: string): string {
  if (!/^\d{4}-\d{2}$/.test(value)) return value || 'No month selected';
  const [year, month] = value.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

// --- FINANCIAL FORMATTING ---
function formatFinancial(v: number, isNegativeCost: boolean = false): string {
  const rounded = Math.round(v);
  if (rounded < 0 || isNegativeCost) {
    return `($${Math.abs(rounded).toLocaleString()})`;
  }
  return `$${rounded.toLocaleString()}`;
}

function formatVarianceVal(v: number, isExpense: boolean): { text: string; textClass: string } {
  const rounded = Math.round(v);
  if (rounded === 0) {
    return { text: '$0', textClass: 'text-gray-400 font-mono text-right' };
  }

  if (isExpense) {
    // For expenses, positive diff (actual > budget) is bad (unfavorable), so red
    if (v > 0) {
      return { text: `-$${Math.abs(rounded).toLocaleString()}`, textClass: 'text-red-600 font-mono text-right font-semibold' };
    } else {
      return { text: `+$${Math.abs(rounded).toLocaleString()}`, textClass: 'text-emerald-600 font-mono text-right font-semibold' };
    }
  } else {
    // For revenue/income, positive diff is good (favorable), so green
    if (v > 0) {
      return { text: `+$${Math.abs(rounded).toLocaleString()}`, textClass: 'text-emerald-600 font-mono text-right font-semibold' };
    } else {
      return { text: `-$${Math.abs(rounded).toLocaleString()}`, textClass: 'text-red-600 font-mono text-right font-semibold' };
    }
  }
}

function formatVariancePct(pct: number, isExpense: boolean): { text: string; textClass: string } {
  const rounded = Math.round(pct * 10) / 10;
  if (Math.abs(rounded) < 0.05) {
    return { text: '0%', textClass: 'text-gray-400 font-mono text-right' };
  }

  if (isExpense) {
    if (pct > 0) {
      return { text: `-${Math.abs(rounded)}%`, textClass: 'text-red-600 font-mono text-right font-semibold' };
    } else {
      return { text: `+${Math.abs(rounded)}%`, textClass: 'text-emerald-600 font-mono text-right font-semibold' };
    }
  } else {
    if (pct > 0) {
      return { text: `+${Math.abs(rounded)}%`, textClass: 'text-emerald-600 font-mono text-right font-semibold' };
    } else {
      return { text: `-${Math.abs(rounded)}%`, textClass: 'text-red-600 font-mono text-right font-semibold' };
    }
  }
}

// --- MICRO SPARKLINE COMPONENTS ---
function CleanSparkline({ data, strokeColor, fillGradientId }: { data: number[]; strokeColor: string; fillGradientId: string }) {
  if (!data || data.length === 0) return <div className="h-[24px] w-full bg-gray-50 rounded" />;
  const width = 120;
  const height = 24;
  const padding = 2;

  const minVal = Math.min(...data);
  const maxVal = Math.max(...data);
  const range = maxVal - minVal;

  const points = data.map((val, idx) => {
    const x = (idx / (data.length - 1)) * width;
    const y = range === 0
      ? height / 2
      : height - padding - ((val - minVal) / range) * (height - 2 * padding);
    return { x, y };
  });

  const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
  const terminalDot = points[points.length - 1];

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="overflow-visible">
      <defs>
        <linearGradient id={fillGradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${fillGradientId})`} />
      <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={terminalDot.x} cy={terminalDot.y} r="2.5" fill={strokeColor} stroke="#ffffff" strokeWidth="0.75" />
    </svg>
  );
}

function MiniBarChart({ data }: { data: number[] }) {
  const maxVal = Math.max(...data, 1);
  return (
    <div className="flex items-end justify-between h-[24px] px-0.5 gap-1.5 w-full pt-1">
      {data.map((val, idx) => {
        const heightPct = (val / maxVal) * 100;
        return (
          <div key={idx} className="flex-1 bg-blue-100 hover:bg-blue-300 transition-all rounded-xs" style={{ height: `${Math.max(12, heightPct)}%` }} />
        );
      })}
    </div>
  );
}

// --- MAIN PAGE COMPONENT ---
export default function ReportsPage({ bookings, expenses }: { bookings: Booking[]; expenses: ExpenseEntry[] }) {
  const [accountingMethod, setAccountingMethod] = useState<'cash' | 'accrual'>('accrual');
  const [periodType, setPeriodType] = useState<'mtd' | 'qtd' | 'ytd'>('mtd');
  const [varianceVs, setVarianceVs] = useState<'budget' | 'prior'>('budget');

  // --- GET DYNAMIC LIST OF AVAILABLE MONTHS ---
  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    const today = new Date();
    const currentMonth = today.toISOString().slice(0, 7);
    months.add(currentMonth);

    bookings.forEach((b) => {
      if (b.start) {
        const key = b.start.slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(key)) {
          months.add(key);
        }
      }
    });

    expenses.forEach((e) => {
      if (e.date) {
        const key = e.date.slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(key)) {
          months.add(key);
        }
      }
    });

    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [bookings, expenses]);

  // --- GET DYNAMIC LIST OF AVAILABLE QUARTERS AND YEARS ---
  const availableQuarters = useMemo(() => {
    const quarters = new Set<string>();
    availableMonths.forEach((m) => {
      const [y, mStr] = m.split('-');
      const q = Math.ceil(Number(mStr) / 3);
      quarters.add(`${y}-Q${q}`);
    });
    return Array.from(quarters).sort((a, b) => b.localeCompare(a));
  }, [availableMonths]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    availableMonths.forEach((m) => {
      const [y] = m.split('-');
      years.add(y);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [availableMonths]);

  // --- CHOOSE ACTIVE BASE MONTH ---
  const [baseMonth, setBaseMonth] = useState(() => {
    const today = new Date();
    const currentMonth = today.toISOString().slice(0, 7);
    return availableMonths.includes(currentMonth) ? currentMonth : availableMonths[0] || '2026-06';
  });

  // Keep state matching baseMonth if availableMonths updates
  useEffect(() => {
    if (availableMonths.length > 0 && !availableMonths.includes(baseMonth)) {
      setBaseMonth(availableMonths[0]);
    }
  }, [availableMonths, baseMonth]);

  // --- MONTH LIST COMPILERS FOR TARGET PERIODS ---
  const selectedMonths = useMemo(() => {
    if (!baseMonth) return [];
    const [yearStr, monthStr] = baseMonth.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const quarter = Math.ceil(month / 3);

    if (periodType === 'mtd') {
      return [baseMonth];
    } else if (periodType === 'qtd') {
      const qtd: string[] = [];
      const startM = (quarter - 1) * 3 + 1;
      for (let m = startM; m <= month; m++) {
        qtd.push(`${year}-${String(m).padStart(2, '0')}`);
      }
      return qtd;
    } else {
      // ytd
      const ytd: string[] = [];
      for (let m = 1; m <= month; m++) {
        ytd.push(`${year}-${String(m).padStart(2, '0')}`);
      }
      return ytd;
    }
  }, [baseMonth, periodType]);

  const priorPeriodMonths = useMemo(() => {
    if (!baseMonth) return [];
    const [yearStr, monthStr] = baseMonth.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const quarter = Math.ceil(month / 3);

    if (periodType === 'mtd') {
      let pYear = year;
      let pMonth = month - 1;
      if (pMonth === 0) {
        pMonth = 12;
        pYear = year - 1;
      }
      return [`${pYear}-${String(pMonth).padStart(2, '0')}`];
    } else if (periodType === 'qtd') {
      let pQuarter = quarter - 1;
      let pYear = year;
      if (pQuarter === 0) {
        pQuarter = 4;
        pYear = year - 1;
      }
      const pStartM = (pQuarter - 1) * 3 + 1;
      const offset = month - ((quarter - 1) * 3 + 1);
      const pMonths: string[] = [];
      for (let i = 0; i <= offset; i++) {
        pMonths.push(`${pYear}-${String(pStartM + i).padStart(2, '0')}`);
      }
      return pMonths;
    } else {
      // Prior Year YTD
      const pMonths: string[] = [];
      for (let m = 1; m <= month; m++) {
        pMonths.push(`${year - 1}-${String(m).padStart(2, '0')}`);
      }
      return pMonths;
    }
  }, [baseMonth, periodType]);

  const priorPeriodLabel = useMemo(() => {
    if (!baseMonth) return 'Prior Period';
    const [yearStr, monthStr] = baseMonth.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const quarter = Math.ceil(month / 3);

    if (periodType === 'mtd') {
      let pMonth = month - 1;
      let pYear = year;
      if (pMonth === 0) {
        pMonth = 12;
        pYear = year - 1;
      }
      const monthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];
      return `${monthNames[pMonth - 1]} ${pYear}`;
    } else if (periodType === 'qtd') {
      let pQuarter = quarter - 1;
      let pYear = year;
      if (pQuarter === 0) {
        pQuarter = 4;
        pYear = year - 1;
      }
      return `Q${pQuarter} ${pYear}`;
    } else {
      // ytd
      return `${year - 1}`;
    }
  }, [baseMonth, periodType]);

  // --- LOCAL PERSISTENCE STATE ---
  const [monthlyBudgets, setMonthlyBudgets] = useState<Record<string, typeof DEFAULT_BUDGET>>(() => {
    try {
      const saved = localStorage.getItem('str_command_center_monthly_budgets');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, Record<string, number>>>(() => {
    try {
      const saved = localStorage.getItem('str_command_center_category_budgets');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  const [forecastAssumptions, setForecastAssumptions] = useState<typeof DEFAULT_ASSUMPTIONS>(() => {
    try {
      const saved = localStorage.getItem('str_command_center_forecast_assumptions');
      if (saved) return { ...DEFAULT_ASSUMPTIONS, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_ASSUMPTIONS;
  });

  useEffect(() => {
    localStorage.setItem('str_command_center_monthly_budgets', JSON.stringify(monthlyBudgets));
  }, [monthlyBudgets]);

  useEffect(() => {
    localStorage.setItem('str_command_center_category_budgets', JSON.stringify(categoryBudgets));
  }, [categoryBudgets]);

  useEffect(() => {
    localStorage.setItem('str_command_center_forecast_assumptions', JSON.stringify(forecastAssumptions));
  }, [forecastAssumptions]);

  // --- MODAL DIALOG STATE ---
  const [isEditBudgetOpen, setIsEditBudgetOpen] = useState(false);
  const [isAssumptionsOpen, setIsAssumptionsOpen] = useState(false);
  const [tempBudget, setTempBudget] = useState<typeof DEFAULT_BUDGET>(DEFAULT_BUDGET);
  const [tempCategoryBudgets, setTempCategoryBudgets] = useState<Record<string, number>>(DEFAULT_CATEGORY_BUDGETS);
  const [tempAssumptions, setTempAssumptions] = useState<typeof DEFAULT_ASSUMPTIONS>(DEFAULT_ASSUMPTIONS);

  const openEditBudgetModal = () => {
    const monthB = monthlyBudgets[baseMonth] || DEFAULT_BUDGET;
    const catB = categoryBudgets[baseMonth] || DEFAULT_CATEGORY_BUDGETS;
    setTempBudget(monthB);
    setTempCategoryBudgets(catB);
    setIsEditBudgetOpen(true);
  };

  const saveBudgetModal = () => {
    setMonthlyBudgets(prev => ({ ...prev, [baseMonth]: tempBudget }));
    setCategoryBudgets(prev => ({ ...prev, [baseMonth]: tempCategoryBudgets }));
    setIsEditBudgetOpen(false);
  };

  const openAssumptionsModal = () => {
    setTempAssumptions(forecastAssumptions);
    setIsAssumptionsOpen(true);
  };

  const saveAssumptionsModal = () => {
    setForecastAssumptions(tempAssumptions);
    setIsAssumptionsOpen(false);
  };

  // --- CORE INTEL METRICS COMPILER ---
  const aggregateMetrics = (monthsList: string[]) => {
    let revenue = 0;
    let bookedNights = 0;
    let totalDays = 0;
    let occupiedNights = 0;
    let expensesTotal = 0;
    let bookingsCount = 0;
    let nightlyRateIncome = 0;
    let cleaningFeesCollected = 0;
    let petFeesCollected = 0;

    const expensesByCategory: Record<string, number> = {};
    STANDARD_CATEGORIES.forEach(c => {
      expensesByCategory[c] = 0;
    });

    monthsList.forEach((mStr) => {
      const [y, m] = mStr.split('-').map(Number);
      const daysInMonth = new Date(y, m, 0).getDate();
      totalDays += daysInMonth;

      const eligibleBookings = bookings.filter(b => b.source !== 'blocked' && b.status !== 'cancelled' && b.start);

      if (accountingMethod === 'cash') {
        const curMonthBookings = eligibleBookings.filter(b => (b.start?.slice(0, 7) || '') === mStr);
        curMonthBookings.forEach((b) => {
          const totalPayout = bookingIncomeAmount(b);
          const bCleaning = b.cleaningFee || 0;
          const bPet = b.petFee || 0;
          const bNightly = Math.max(0, totalPayout - bCleaning - bPet);

          nightlyRateIncome += bNightly;
          cleaningFeesCollected += bCleaning;
          petFeesCollected += bPet;
          revenue += totalPayout;
          bookedNights += safeNights(b);
          bookingsCount += 1;
        });
      } else {
        // Accrual (Nights pro-rated)
        eligibleBookings.forEach((b) => {
          const nightsInMonth = getNightsInMonth(b.start, b.end, mStr);
          if (nightsInMonth > 0) {
            const totNights = safeNights(b);
            if (totNights > 0) {
              const ratio = nightsInMonth / totNights;
              const totalPayout = bookingIncomeAmount(b);
              const bCleaning = b.cleaningFee || 0;
              const bPet = b.petFee || 0;
              const bNightly = Math.max(0, totalPayout - bCleaning - bPet);

              nightlyRateIncome += bNightly * ratio;
              cleaningFeesCollected += bCleaning * ratio;
              petFeesCollected += bPet * ratio;
              revenue += totalPayout * ratio;
              bookedNights += nightsInMonth;
              bookingsCount += ratio;
            }
          }
        });
      }

      // Expenses
      const monthExpenses = expenses.filter(e => (e.date?.slice(0, 7) || '') === mStr);
      monthExpenses.forEach((exp) => {
        const amt = Math.max(exp.amount || 0, 0);
        expensesTotal += amt;
        const stdCat = findStandardCategory(exp.category || 'Other');
        expensesByCategory[stdCat] = (expensesByCategory[stdCat] || 0) + amt;
      });

      // Occupied Nights
      const startOfMonth = new Date(y, m - 1, 1);
      for (let dayOffset = 0; dayOffset < daysInMonth; dayOffset++) {
        const dayToCheck = new Date(startOfMonth);
        dayToCheck.setDate(startOfMonth.getDate() + dayOffset);
        dayToCheck.setHours(0, 0, 0, 0);

        const hasBooking = eligibleBookings.some(b => {
          if (!b.start || !b.end) return false;
          const bs = new Date(`${b.start}T00:00:00`);
          const be = new Date(`${b.end}T00:00:00`);
          return dayToCheck >= bs && dayToCheck < be;
        });
        if (hasBooking) occupiedNights++;
      }
    });

    const occupancy = totalDays > 0 ? (occupiedNights / totalDays) * 100 : 0;
    const adr = bookedNights > 0 ? revenue / bookedNights : 0;
    const revpar = totalDays > 0 ? revenue / totalDays : 0;
    const netProfit = revenue - expensesTotal;
    const netMargin = revenue > 0 ? (netProfit / revenue) * 100 : 0;

    return {
      revenue,
      bookedNights,
      totalDays,
      occupiedNights,
      expensesTotal,
      netProfit,
      netMargin,
      occupancy,
      adr,
      revpar,
      bookingsCount,
      nightlyRateIncome,
      cleaningFeesCollected,
      petFeesCollected,
      expensesByCategory
    };
  };

  // --- MONTHLY FORECAST PROJECTION CALCULATIONS ---
  const getForecastedMetricsForMonth = (mStr: string) => {
    const actuals = aggregateMetrics([mStr]);
    const today = new Date();
    const curMonth = today.toISOString().slice(0, 7);

    // Past months have NO remaining open nights, so forecast matches actuals exactly
    if (mStr < curMonth) {
      return {
        ...actuals,
        projectedNewRevenue: 0,
        openNightsRemaining: 0,
        forecastedNewNights: 0
      };
    }

    const totalDays = actuals.totalDays;
    const actualRevenue = actuals.revenue;
    const actualBookedNights = actuals.bookedNights;
    const openNights = Math.max(0, totalDays - actualBookedNights);

    const openOccupancy = forecastAssumptions.openOccupancy;
    const openAdr = forecastAssumptions.openAdr;
    const avgCleaningCost = forecastAssumptions.avgCleaningCost;
    const utilityBasis = forecastAssumptions.utilityBasis;
    const includeAccruals = forecastAssumptions.includeAccruals;
    const includeVariable = forecastAssumptions.includeVariable;

    const forecastedNewNights = openNights * (openOccupancy / 100);
    const forecastedBookedNights = actualBookedNights + forecastedNewNights;
    const forecastedOccupancy = totalDays > 0 ? (forecastedBookedNights / totalDays) * 100 : 0;

    const forecastedNewRevenue = forecastedNewNights * openAdr;
    const forecastedRevenue = actualRevenue + forecastedNewRevenue;

    const forecastedAdr = forecastedBookedNights > 0 ? forecastedRevenue / forecastedBookedNights : 0;
    const forecastedRevpar = totalDays > 0 ? forecastedRevenue / totalDays : 0;

    const forecastedNightlyRateIncome = actuals.nightlyRateIncome + forecastedNewRevenue;
    const forecastedCleaningFeesCollected = actuals.cleaningFeesCollected;
    const forecastedPetFeesCollected = actuals.petFeesCollected;

    // Expenses projection
    const forecastedExpensesByCategory: Record<string, number> = {};
    let forecastedExpensesTotal = 0;

    const budgetsForMonth = categoryBudgets[mStr] || DEFAULT_CATEGORY_BUDGETS;
    const avgStayLength = (actualBookedNights > 0 && actuals.bookingsCount > 0)
      ? (actualBookedNights / actuals.bookingsCount)
      : 3;
    const forecastedNewBookings = avgStayLength > 0 ? forecastedNewNights / avgStayLength : 0;

    STANDARD_CATEGORIES.forEach((cat) => {
      const actVal = actuals.expensesByCategory[cat] || 0;
      const bgtVal = budgetsForMonth[cat] || DEFAULT_CATEGORY_BUDGETS[cat] || 0;
      let fctVal = actVal;

      if (includeVariable && cat === 'Cleaning') {
        fctVal = actVal + (forecastedNewBookings * avgCleaningCost);
      } else if (includeVariable && cat === 'Platform Fees') {
        const actualRatio = actualRevenue > 0 ? actVal / actualRevenue : 0.03;
        fctVal = actVal + (forecastedNewRevenue * (actualRatio > 0 ? actualRatio : 0.03));
      } else if (includeAccruals && ['Electric', 'Water / Sewer', 'Gas'].includes(cat)) {
        if (actVal === 0) {
          fctVal = utilityBasis > 0 ? utilityBasis : bgtVal;
        }
      } else if (includeAccruals && ['Mortgage Interest', 'Property Taxes', 'Insurance', 'Internet', 'Software / Subscriptions', 'HOA', 'Lawn / Pest'].includes(cat)) {
        if (actVal === 0) {
          fctVal = bgtVal;
        }
      }

      forecastedExpensesByCategory[cat] = fctVal;
      forecastedExpensesTotal += fctVal;
    });

    const forecastedNetIncome = forecastedRevenue - forecastedExpensesTotal;
    const forecastedNetMargin = forecastedRevenue > 0 ? (forecastedNetIncome / forecastedRevenue) * 100 : 0;

    return {
      revenue: forecastedRevenue,
      bookedNights: forecastedBookedNights,
      occupancy: forecastedOccupancy,
      adr: forecastedAdr,
      revpar: forecastedRevpar,
      expensesTotal: forecastedExpensesTotal,
      netProfit: forecastedNetIncome,
      netMargin: forecastedNetMargin,
      expensesByCategory: forecastedExpensesByCategory,
      projectedNewRevenue: forecastedNewRevenue,
      openNightsRemaining: openNights,
      forecastedNewNights,
      nightlyRateIncome: forecastedNightlyRateIncome,
      cleaningFeesCollected: forecastedCleaningFeesCollected,
      petFeesCollected: forecastedPetFeesCollected,
      bookingsCount: actuals.bookingsCount + forecastedNewBookings,
      totalDays
    };
  };

  const aggregateForecast = (monthsList: string[]) => {
    let revenue = 0;
    let bookedNights = 0;
    let totalDays = 0;
    let expensesTotal = 0;
    let netProfit = 0;
    let nightlyRateIncome = 0;
    let cleaningFeesCollected = 0;
    let petFeesCollected = 0;
    let projectedNewRevenue = 0;
    let openNightsRemaining = 0;
    let forecastedNewNights = 0;

    const expensesByCategory: Record<string, number> = {};
    STANDARD_CATEGORIES.forEach(c => {
      expensesByCategory[c] = 0;
    });

    monthsList.forEach((mStr) => {
      const f = getForecastedMetricsForMonth(mStr);
      revenue += f.revenue;
      bookedNights += f.bookedNights;
      totalDays += f.totalDays;
      expensesTotal += f.expensesTotal;
      netProfit += f.netProfit;
      nightlyRateIncome += f.nightlyRateIncome;
      cleaningFeesCollected += f.cleaningFeesCollected;
      petFeesCollected += f.petFeesCollected;
      projectedNewRevenue += f.projectedNewRevenue;
      openNightsRemaining += f.openNightsRemaining;
      forecastedNewNights += f.forecastedNewNights;

      STANDARD_CATEGORIES.forEach(c => {
        expensesByCategory[c] = (expensesByCategory[c] || 0) + (f.expensesByCategory[c] || 0);
      });
    });

    const occupancy = totalDays > 0 ? (bookedNights / totalDays) * 100 : 0;
    const adr = bookedNights > 0 ? revenue / bookedNights : 0;
    const revpar = totalDays > 0 ? revenue / totalDays : 0;
    const netMargin = revenue > 0 ? (netProfit / revenue) * 100 : 0;

    return {
      revenue,
      bookedNights,
      totalDays,
      expensesTotal,
      netProfit,
      netMargin,
      occupancy,
      adr,
      revpar,
      nightlyRateIncome,
      cleaningFeesCollected,
      petFeesCollected,
      projectedNewRevenue,
      openNightsRemaining,
      forecastedNewNights,
      expensesByCategory
    };
  };

  // --- MONTHLY BUDGET COMPILERS ---
  const aggregateBudget = (monthsList: string[]) => {
    let revenue = 0;
    let bookedNights = 0;
    let expenses = 0;
    let netIncome = 0;
    let occupancySum = 0;
    let adrSum = 0;
    let revparSum = 0;

    const expensesByCategory: Record<string, number> = {};
    STANDARD_CATEGORIES.forEach(c => {
      expensesByCategory[c] = 0;
    });

    monthsList.forEach((mStr) => {
      const b = monthlyBudgets[mStr] || DEFAULT_BUDGET;
      revenue += b.revenue;
      bookedNights += b.bookedNights;
      expenses += b.expenses;
      netIncome += b.netIncome || (b.revenue - b.expenses);
      occupancySum += b.occupancy;
      adrSum += b.adr;
      revparSum += b.revpar;

      const catB = categoryBudgets[mStr] || DEFAULT_CATEGORY_BUDGETS;
      STANDARD_CATEGORIES.forEach(c => {
        expensesByCategory[c] = (expensesByCategory[c] || 0) + (catB[c] || DEFAULT_CATEGORY_BUDGETS[c] || 0);
      });
    });

    const count = monthsList.length || 1;
    return {
      revenue,
      bookedNights,
      expenses,
      netIncome,
      occupancy: occupancySum / count,
      adr: adrSum / count,
      revpar: revparSum / count,
      expensesByCategory
    };
  };

  // --- COMPILE THREE DATA CLUSTERS ---
  const actuals = useMemo(() => aggregateMetrics(selectedMonths), [selectedMonths, accountingMethod, bookings, expenses]);
  const forecasts = useMemo(() => aggregateForecast(selectedMonths), [selectedMonths, actuals, forecastAssumptions, categoryBudgets]);
  const budgets = useMemo(() => aggregateBudget(selectedMonths), [selectedMonths, monthlyBudgets, categoryBudgets]);
  const priorPeriodActuals = useMemo(() => aggregateMetrics(priorPeriodMonths), [priorPeriodMonths, accountingMethod, bookings, expenses]);

  // Target values used for calculating variance
  const targets = useMemo(() => {
    return varianceVs === 'budget' ? budgets : priorPeriodActuals;
  }, [varianceVs, budgets, priorPeriodActuals]);

  // --- P&L ROW VALUES GENERATOR ---
  function getRowValues(metrics: {
    revenue: number;
    nightlyRateIncome: number;
    cleaningFeesCollected: number;
    petFeesCollected: number;
    expensesByCategory: Record<string, number>;
    expensesTotal: number;
  }) {
    const nightly = metrics.nightlyRateIncome;
    const cleaningFees = metrics.cleaningFeesCollected;
    const petFees = metrics.petFeesCollected;
    const gross = nightly + cleaningFees + petFees;
    const ota = gross * 0.15;
    const hostFee = gross * 0.0383;
    const netRev = gross - ota - hostFee;

    // Expense breakdowns
    const expCleaning = metrics.expensesByCategory['Cleaning'] || 0;
    const expMaintenance = metrics.expensesByCategory['Repairs / Maintenance'] || 0;
    const expUtilities = (metrics.expensesByCategory['Electric'] || 0) +
                         (metrics.expensesByCategory['Water / Sewer'] || 0) +
                         (metrics.expensesByCategory['Gas'] || 0);
    const expInsurance = metrics.expensesByCategory['Insurance'] || 0;
    const expPropTax = metrics.expensesByCategory['Property Taxes'] || 0;
    const expSupplies = (metrics.expensesByCategory['Supplies / Consumables'] || 0) +
                        (metrics.expensesByCategory['Lawn / Pest'] || 0) +
                        (metrics.expensesByCategory['Software / Subscriptions'] || 0) +
                        (metrics.expensesByCategory['HOA'] || 0) +
                        (metrics.expensesByCategory['Other'] || 0);
    const expMortgage = metrics.expensesByCategory['Mortgage Interest'] || 0;

    const totalExp = expCleaning + expMaintenance + expUtilities + expInsurance + expPropTax + expSupplies + expMortgage;
    const noi = netRev - totalExp;

    return {
      nightly,
      cleaningFees,
      petFees,
      gross,
      ota,
      hostFee,
      netRev,
      expCleaning,
      expMaintenance,
      expUtilities,
      expInsurance,
      expPropTax,
      expSupplies,
      expMortgage,
      totalExp,
      noi
    };
  }

  const actRow = useMemo(() => getRowValues(actuals), [actuals]);
  const fctRow = useMemo(() => getRowValues(forecasts), [forecasts]);
  const tgtRow = useMemo(() => getRowValues(targets), [targets]);

  // --- COMPILE 6-MONTH SPARKLINE HISTORICAL PATHS ---
  const sparklineData = useMemo(() => {
    if (!baseMonth) return { occupancy: [], adr: [], revpar: [], nights: [], gross: [], net: [], expenses: [], noi: [] };
    const [yearStr, monthStr] = baseMonth.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);

    const historyMonths: string[] = [];
    for (let i = 5; i >= 0; i--) {
      let hYear = year;
      let hMonth = month - i;
      while (hMonth <= 0) {
        hMonth += 12;
        hYear -= 1;
      }
      historyMonths.push(`${hYear}-${String(hMonth).padStart(2, '0')}`);
    }

    const compiled = historyMonths.map(m => {
      const mActuals = aggregateMetrics([m]);
      const rows = getRowValues(mActuals);
      return {
        occupancy: mActuals.occupancy,
        adr: mActuals.adr,
        revpar: mActuals.revpar,
        nights: mActuals.bookedNights,
        gross: rows.gross,
        net: rows.netRev,
        expenses: rows.totalExp,
        noi: rows.noi
      };
    });

    return {
      occupancy: compiled.map(c => c.occupancy),
      adr: compiled.map(c => c.adr),
      revpar: compiled.map(c => c.revpar),
      nights: compiled.map(c => c.nights),
      gross: compiled.map(c => c.gross),
      net: compiled.map(c => c.net),
      expenses: compiled.map(c => c.expenses),
      noi: compiled.map(c => c.noi)
    };
  }, [baseMonth, bookings, expenses, accountingMethod]);

  // --- KPI CARD METRICS ---
  const kpiData = useMemo(() => {
    return {
      occupancy: {
        actual: actuals.occupancy,
        target: targets.occupancy || targets.revenue > 0 ? (targets.bookedNights / (targets.totalDays || 30)) * 100 : 0,
        ...getKpiVariance(actuals.occupancy, targets.occupancy, true, false, false)
      },
      adr: {
        actual: actuals.adr,
        target: targets.adr,
        ...getKpiVariance(actuals.adr, targets.adr, false, true, false)
      },
      revpar: {
        actual: actuals.revpar,
        target: targets.revpar,
        ...getKpiVariance(actuals.revpar, targets.revpar, false, true, false)
      },
      nights: {
        actual: actuals.bookedNights,
        total: actuals.totalDays || 31,
        target: targets.bookedNights,
        ...getKpiVariance(actuals.bookedNights, targets.bookedNights, false, false, true)
      },
      gross: {
        actual: actRow.gross,
        target: tgtRow.gross,
        ...getKpiVariance(actRow.gross, tgtRow.gross, false, false, false)
      },
      net: {
        actual: actRow.netRev,
        target: tgtRow.netRev,
        ...getKpiVariance(actRow.netRev, tgtRow.netRev, false, false, false)
      },
      expenses: {
        actual: actRow.totalExp,
        target: tgtRow.totalExp,
        ...getKpiVariance(actRow.totalExp, tgtRow.totalExp, false, false, false, true)
      },
      noi: {
        actual: actRow.noi,
        target: tgtRow.noi,
        ...getKpiVariance(actRow.noi, tgtRow.noi, false, false, false)
      }
    };
  }, [actuals, targets, actRow, tgtRow]);

  function getKpiVariance(actual: number, target: number, isPercentValue: boolean, isCurrencyValue: boolean, isNightsValue: boolean, reverseVariance: boolean = false) {
    const diff = actual - target;
    const isZero = Math.abs(diff) < 0.1;
    const isFavorable = reverseVariance ? diff <= 0 : diff >= 0;

    let label = '';
    if (isPercentValue) {
      label = `${Math.abs(Math.round(diff))}%`;
    } else if (isCurrencyValue) {
      label = `$${Math.abs(Math.round(diff))}`;
    } else if (isNightsValue) {
      label = `${Math.abs(Math.round(diff))} nts`;
    } else {
      const pct = target > 0 ? (diff / target) * 100 : 0;
      label = `${Math.abs(Math.round(pct))}%`;
    }

    return {
      isZero,
      isFavorable,
      text: isZero ? '0%' : `${isFavorable ? '▲' : '▼'} ${label}`,
      badgeClass: isZero
        ? 'bg-gray-100 text-gray-500'
        : isFavorable
          ? 'bg-[#e2f9f0] text-[#15803d]'
          : 'bg-[#fee2e2] text-[#b91c1c]'
    };
  }

  // Header Title
  const formattedPeriodHeader = useMemo(() => {
    if (!baseMonth) return '';
    const [yearStr, monthStr] = baseMonth.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const quarter = Math.ceil(month / 3);

    if (periodType === 'mtd') {
      return monthLabel(baseMonth).toUpperCase();
    } else if (periodType === 'qtd') {
      return `Q${quarter} ${year}`;
    } else {
      return `YTD ${year}`;
    }
  }, [baseMonth, periodType]);

  // Check warnings
  const warningCount = useMemo(() => {
    const safeSelected = baseMonth || '';
    const selectedBookings = bookings.filter(b => b.start && b.start.startsWith(safeSelected));
    const selectedExpenses = expenses.filter(e => e.date && e.date.startsWith(safeSelected));
    const bookingIds = new Set(bookings.map(b => b.id).filter(Boolean));

    const badPayouts = selectedBookings.filter(b => bookingIncomeAmount(b) <= 0).length;
    const badExpenses = selectedExpenses.filter(e => e.amount === undefined || !e.category).length;
    const badLinks = selectedExpenses.filter(e => e.relatedBookingId && !bookingIds.has(e.relatedBookingId)).length;

    return badPayouts + badExpenses + badLinks;
  }, [bookings, expenses, baseMonth]);

  return (
    <div className="absolute inset-0 p-3 sm:p-5 flex flex-col overflow-y-auto bg-[#fafafa] str-scroller">
      <div className="w-full mx-auto flex flex-col gap-4">
        
        {/* --- DYNAMIC CONSISTENT HEADER PANEL WITH INTEGRATED FILTERS --- */}
        <div className="bg-[#1a1d2e] text-white px-4 sm:px-5 py-4 rounded-xl border border-[#252a48] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#4263eb] flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black uppercase tracking-wider">Reports &amp; Performance</h2>
              <p className="text-[10px] text-[#8a90a6] mt-0.5 font-medium">
                {accountingMethod === 'accrual' ? 'Accrual Basis' : 'Cash Basis'} STR Analytics and financial forecasts
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 lg:gap-5 text-xs">
            {/* Period Selector */}
            <div className="flex items-center gap-2">
              <span className="text-[#8a90a6] font-bold uppercase tracking-wider text-[10px]">Period:</span>
              <div className="flex bg-[#252a48] rounded-full p-0.5 select-none transition-all">
                {(['mtd', 'qtd', 'ytd'] as const).map((t) => {
                  const isActive = periodType === t;
                  return (
                    <button
                      key={t}
                      onClick={() => setPeriodType(t)}
                      className={`px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold cursor-pointer transition-all duration-150 min-w-0 uppercase ${
                        isActive
                          ? 'bg-[#4263eb] text-white shadow-sm font-bold'
                          : 'text-[#8a90a6] hover:text-white bg-transparent'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Period Selector Dropdown */}
            <div className="flex items-center gap-2">
              <span className="text-[#8a90a6] font-bold uppercase tracking-wider text-[10px]">
                {periodType === 'mtd' ? 'Month:' : periodType === 'qtd' ? 'Quarter:' : 'Year:'}
              </span>
              {periodType === 'mtd' ? (
                <select
                  value={baseMonth}
                  onChange={(e) => setBaseMonth(e.target.value)}
                  className="bg-[#252a48] border border-[#3b4370] text-white rounded-full px-3 py-1 text-[11px] sm:text-xs font-bold outline-none cursor-pointer focus:ring-1 focus:ring-[#4263eb]"
                >
                  {availableMonths.map((m) => (
                    <option key={m} value={m} className="bg-[#1a1d2e] text-white">
                      {monthLabel(m)}
                    </option>
                  ))}
                </select>
              ) : periodType === 'qtd' ? (
                <select
                  value={(() => {
                    const [y, mStr] = baseMonth.split('-');
                    const q = Math.ceil(Number(mStr) / 3);
                    return `${y}-Q${q}`;
                  })()}
                  onChange={(e) => {
                    const val = e.target.value;
                    const [y, qStr] = val.split('-Q');
                    const q = Number(qStr);
                    const targetMonth = availableMonths.find(m => {
                      const [my, mm] = m.split('-').map(Number);
                      return my === Number(y) && Math.ceil(mm / 3) === q;
                    });
                    if (targetMonth) {
                      setBaseMonth(targetMonth);
                    } else {
                      setBaseMonth(`${y}-${String(q * 3).padStart(2, '0')}`);
                    }
                  }}
                  className="bg-[#252a48] border border-[#3b4370] text-white rounded-full px-3 py-1 text-[11px] sm:text-xs font-bold outline-none cursor-pointer focus:ring-1 focus:ring-[#4263eb]"
                >
                  {availableQuarters.map((q) => {
                    const [y, qStr] = q.split('-Q');
                    return (
                      <option key={q} value={q} className="bg-[#1a1d2e] text-white">
                        {`Q${qStr} ${y}`}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <select
                  value={baseMonth.split('-')[0]}
                  onChange={(e) => {
                    const y = e.target.value;
                    const targetMonth = availableMonths.find(m => m.startsWith(y));
                    if (targetMonth) {
                      setBaseMonth(targetMonth);
                    } else {
                      setBaseMonth(`${y}-12`);
                    }
                  }}
                  className="bg-[#252a48] border border-[#3b4370] text-white rounded-full px-3 py-1 text-[11px] sm:text-xs font-bold outline-none cursor-pointer focus:ring-1 focus:ring-[#4263eb]"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y} className="bg-[#1a1d2e] text-white">
                      {y}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Variance Selector */}
            <div className="flex items-center gap-2">
              <span className="text-[#8a90a6] font-bold uppercase tracking-wider text-[10px]">Variance vs:</span>
              <div className="flex bg-[#252a48] rounded-full p-0.5 select-none transition-all">
                {([
                  { key: 'budget', label: 'Budget' },
                  { key: 'prior', label: 'Prior Period' }
                ] as const).map((opt) => {
                  const isActive = varianceVs === opt.key;
                  return (
                    <button
                      key={opt.key}
                      onClick={() => setVarianceVs(opt.key)}
                      className={`px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold cursor-pointer transition-all duration-150 min-w-0 ${
                        isActive
                          ? 'bg-[#4263eb] text-white shadow-sm font-bold'
                          : 'text-[#8a90a6] hover:text-white bg-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Accounting Basis Toggle */}
            <div className="flex items-center gap-2">
              <span className="text-[#8a90a6] font-bold uppercase tracking-wider text-[10px]">Basis:</span>
              <div className="flex bg-[#252a48] rounded-full p-0.5 select-none transition-all">
                {([
                  { key: 'accrual', label: 'Accrual' },
                  { key: 'cash', label: 'Cash' }
                ] as const).map((opt) => {
                  const isActive = accountingMethod === opt.key;
                  return (
                    <button
                      key={opt.key}
                      onClick={() => setAccountingMethod(opt.key)}
                      className={`px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold cursor-pointer transition-all duration-150 min-w-0 ${
                        isActive
                          ? 'bg-[#4263eb] text-white shadow-sm font-bold'
                          : 'text-[#8a90a6] hover:text-white bg-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action buttons (Edit & Sliders) */}
            <div className="flex items-center gap-2 lg:border-l lg:border-[#252a48] lg:pl-3 lg:ml-1">
              <button
                onClick={openEditBudgetModal}
                title="Edit Budget Targets"
                className="p-1.5 bg-[#252a48] hover:bg-[#32385c] rounded-lg text-[#8a90a6] hover:text-white border border-[#3b4370] transition-colors cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={openAssumptionsModal}
                title="Forecast Assumptions"
                className="p-1.5 bg-[#252a48] hover:bg-[#32385c] rounded-lg text-[#8a90a6] hover:text-white border border-[#3b4370] transition-colors cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>


        {/* --- DUAL COLUMN CONTENT LAYOUT --- */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_2.1fr] gap-6 items-start">
          
          {/* --- LEFT COLUMN: PERFORMANCE KPIS --- */}
          <div className="flex flex-col gap-3">
            <h3 className="text-[11px] font-black tracking-wider text-gray-400 uppercase">Performance KPIs</h3>
            
            <div className="grid grid-cols-2 gap-3">
              
              {/* Card 1: Occupancy */}
              <div className="bg-white border border-[#eef0f4] rounded-xl p-3 flex flex-col justify-between h-[105px] shadow-xs select-none">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] text-[#8a90a6] font-medium block">Occupancy</span>
                    <span className="text-xl font-bold font-sans text-gray-900 tracking-tight block mt-0.5">
                      {Math.round(kpiData.occupancy.actual)}%
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-2 py-0.5 rounded-full ${kpiData.occupancy.badgeClass}`}>
                    {kpiData.occupancy.text}
                  </span>
                </div>
                <div className="mt-2 h-[24px] w-full">
                  <CleanSparkline data={sparklineData.occupancy} strokeColor="#3b82f6" fillGradientId="occ-grad" />
                </div>
              </div>

              {/* Card 2: ADR */}
              <div className="bg-white border border-[#eef0f4] rounded-xl p-3 flex flex-col justify-between h-[105px] shadow-xs select-none">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] text-[#8a90a6] font-medium block">ADR</span>
                    <span className="text-xl font-bold font-sans text-gray-900 tracking-tight block mt-0.5">
                      {formatFinancial(kpiData.adr.actual)}
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-2 py-0.5 rounded-full ${kpiData.adr.badgeClass}`}>
                    {kpiData.adr.text}
                  </span>
                </div>
                <div className="mt-2 h-[24px] w-full">
                  <CleanSparkline data={sparklineData.adr} strokeColor="#3b82f6" fillGradientId="adr-grad" />
                </div>
              </div>

              {/* Card 3: RevPAR */}
              <div className="bg-white border border-[#eef0f4] rounded-xl p-3 flex flex-col justify-between h-[105px] shadow-xs select-none">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] text-[#8a90a6] font-medium block">RevPAR</span>
                    <span className="text-xl font-bold font-sans text-gray-900 tracking-tight block mt-0.5">
                      {formatFinancial(kpiData.revpar.actual)}
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-2 py-0.5 rounded-full ${kpiData.revpar.badgeClass}`}>
                    {kpiData.revpar.text}
                  </span>
                </div>
                <div className="mt-2 h-[24px] w-full">
                  <CleanSparkline data={sparklineData.revpar} strokeColor="#3b82f6" fillGradientId="revpar-grad" />
                </div>
              </div>

              {/* Card 4: Nights Booked (Mini-Bar) */}
              <div className="bg-white border border-[#eef0f4] rounded-xl p-3 flex flex-col justify-between h-[105px] shadow-xs select-none">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] text-[#8a90a6] font-medium block">Nights Booked</span>
                    <span className="text-xl font-bold font-sans text-gray-900 tracking-tight block mt-0.5">
                      {Math.round(kpiData.nights.actual)} / {kpiData.nights.total}
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-2 py-0.5 rounded-full ${kpiData.nights.badgeClass}`}>
                    {kpiData.nights.text}
                  </span>
                </div>
                <div className="mt-2 h-[24px] w-full">
                  <MiniBarChart data={sparklineData.nights} />
                </div>
              </div>

              {/* Card 5: Gross Revenue */}
              <div className="bg-white border border-[#eef0f4] rounded-xl p-3 flex flex-col justify-between h-[105px] shadow-xs select-none">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] text-[#8a90a6] font-medium block">Gross Revenue</span>
                    <span className="text-xl font-bold font-sans text-gray-900 tracking-tight block mt-0.5">
                      {formatFinancial(kpiData.gross.actual)}
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-2 py-0.5 rounded-full ${kpiData.gross.badgeClass}`}>
                    {kpiData.gross.text}
                  </span>
                </div>
                <div className="mt-2 h-[24px] w-full">
                  <CleanSparkline data={sparklineData.gross} strokeColor="#10b981" fillGradientId="gross-grad" />
                </div>
              </div>

              {/* Card 6: Net Revenue */}
              <div className="bg-white border border-[#eef0f4] rounded-xl p-3 flex flex-col justify-between h-[105px] shadow-xs select-none">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] text-[#8a90a6] font-medium block">Net Revenue</span>
                    <span className="text-xl font-bold font-sans text-gray-900 tracking-tight block mt-0.5">
                      {formatFinancial(kpiData.net.actual)}
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-2 py-0.5 rounded-full ${kpiData.net.badgeClass}`}>
                    {kpiData.net.text}
                  </span>
                </div>
                <div className="mt-2 h-[24px] w-full">
                  <CleanSparkline data={sparklineData.net} strokeColor="#10b981" fillGradientId="net-grad" />
                </div>
              </div>

              {/* Card 7: Expenses */}
              <div className="bg-white border border-[#eef0f4] rounded-xl p-3 flex flex-col justify-between h-[105px] shadow-xs select-none">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] text-[#8a90a6] font-medium block">Expenses</span>
                    <span className="text-xl font-bold font-sans text-gray-900 tracking-tight block mt-0.5">
                      {formatFinancial(kpiData.expenses.actual)}
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-2 py-0.5 rounded-full ${kpiData.expenses.badgeClass}`}>
                    {kpiData.expenses.text}
                  </span>
                </div>
                <div className="mt-2 h-[24px] w-full">
                  <CleanSparkline data={sparklineData.expenses} strokeColor="#ef4444" fillGradientId="expenses-grad" />
                </div>
              </div>

              {/* Card 8: NOI */}
              <div className="bg-white border border-[#eef0f4] rounded-xl p-3 flex flex-col justify-between h-[105px] shadow-xs select-none">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] text-[#8a90a6] font-medium block">NOI</span>
                    <span className="text-xl font-bold font-sans text-gray-900 tracking-tight block mt-0.5">
                      {formatFinancial(kpiData.noi.actual)}
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-2 py-0.5 rounded-full ${kpiData.noi.badgeClass}`}>
                    {kpiData.noi.text}
                  </span>
                </div>
                <div className="mt-2 h-[24px] w-full">
                  <CleanSparkline data={sparklineData.noi} strokeColor="#10b981" fillGradientId="noi-grad" />
                </div>
              </div>

            </div>

            {/* Passive warn banner on anomalies */}
            {warningCount > 0 && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-3 text-xs flex gap-2 items-center font-medium mt-1">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>
                  Detected <strong>{warningCount}</strong> booking or expense anomalies for reconciliation in this base month.
                </span>
              </div>
            )}
          </div>

          {/* --- RIGHT COLUMN: COMPREHENSIVE P&L REPORT --- */}
          <div className="flex flex-col gap-3">
            <h3 className="text-[11px] font-black tracking-wider text-gray-400 uppercase">
              P&amp;L Report – {formattedPeriodHeader}
            </h3>

            <div className="bg-white border border-[#eef0f4] rounded-xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto str-scroller">
                <table className="w-full text-left text-xs min-w-[650px] border-collapse">
                  <thead>
                    <tr className="border-b border-gray-100 bg-gray-50/50 text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                      <th className="px-4 py-3 font-bold text-gray-500">Line Item</th>
                      <th className="px-4 py-3 text-right font-bold text-gray-500">Actuals</th>
                      <th className="px-4 py-3 text-right font-bold text-gray-500">Forecast</th>
                      <th className="px-4 py-3 text-right font-bold text-gray-500">
                        {varianceVs === 'budget' ? 'Budget' : priorPeriodLabel}
                      </th>
                      <th className="px-4 py-3 text-right font-bold text-gray-500">Variance $</th>
                      <th className="px-4 py-3 text-right font-bold text-gray-500">Var %</th>
                    </tr>
                  </thead>
                  
                  <tbody className="divide-y divide-gray-100 text-gray-700 font-medium font-sans">
                    
                    {/* --- REVENUE SECTION --- */}
                    <tr className="bg-gray-100/60">
                      <td colSpan={6} className="px-4 py-2 font-black text-[10px] text-gray-500 tracking-wider uppercase">
                        Revenue
                      </td>
                    </tr>
                    
                    {/* Nightly Rate Income */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-700">Nightly Rate Income</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(actRow.nightly)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(fctRow.nightly)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(tgtRow.nightly)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.nightly - tgtRow.nightly, false).textClass}>
                          {formatVarianceVal(actRow.nightly - tgtRow.nightly, false).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.nightly > 0 ? ((actRow.nightly - tgtRow.nightly) / tgtRow.nightly) * 100 : 0, false).textClass}>
                          {formatVariancePct(tgtRow.nightly > 0 ? ((actRow.nightly - tgtRow.nightly) / tgtRow.nightly) * 100 : 0, false).text}
                        </span>
                      </td>
                    </tr>

                    {/* Cleaning Fees */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-700">Cleaning Fees</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(actRow.cleaningFees)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(fctRow.cleaningFees)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(tgtRow.cleaningFees)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.cleaningFees - tgtRow.cleaningFees, false).textClass}>
                          {formatVarianceVal(actRow.cleaningFees - tgtRow.cleaningFees, false).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.cleaningFees > 0 ? ((actRow.cleaningFees - tgtRow.cleaningFees) / tgtRow.cleaningFees) * 100 : 0, false).textClass}>
                          {formatVariancePct(tgtRow.cleaningFees > 0 ? ((actRow.cleaningFees - tgtRow.cleaningFees) / tgtRow.cleaningFees) * 100 : 0, false).text}
                        </span>
                      </td>
                    </tr>

                    {/* Pet Fees */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-700">Pet Fees</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(actRow.petFees)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(fctRow.petFees)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(tgtRow.petFees)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.petFees - tgtRow.petFees, false).textClass}>
                          {formatVarianceVal(actRow.petFees - tgtRow.petFees, false).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.petFees > 0 ? ((actRow.petFees - tgtRow.petFees) / tgtRow.petFees) * 100 : 0, false).textClass}>
                          {formatVariancePct(tgtRow.petFees > 0 ? ((actRow.petFees - tgtRow.petFees) / tgtRow.petFees) * 100 : 0, false).text}
                        </span>
                      </td>
                    </tr>

                    {/* Gross Revenue Subtotal */}
                    <tr className="bg-blue-50/75 text-blue-900 font-bold border-y border-blue-100">
                      <td className="px-4 py-2.5 pl-6 text-blue-800 font-extrabold">Gross Revenue</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] font-bold">{formatFinancial(actRow.gross)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] font-bold">{formatFinancial(fctRow.gross)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-blue-700/70">{formatFinancial(tgtRow.gross)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.gross - tgtRow.gross, false).textClass}>
                          {formatVarianceVal(actRow.gross - tgtRow.gross, false).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.gross > 0 ? ((actRow.gross - tgtRow.gross) / tgtRow.gross) * 100 : 0, false).textClass}>
                          {formatVariancePct(tgtRow.gross > 0 ? ((actRow.gross - tgtRow.gross) / tgtRow.gross) * 100 : 0, false).text}
                        </span>
                      </td>
                    </tr>

                    {/* OTA Commission */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-500 italic">OTA Commission (15%)</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(actRow.ota, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(fctRow.ota, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-400">{formatFinancial(tgtRow.ota, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        {/* OTA commission increase is a negative impact, so isExpense=true */}
                        <span className={formatVarianceVal(actRow.ota - tgtRow.ota, true).textClass}>
                          {formatVarianceVal(actRow.ota - tgtRow.ota, true).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.ota > 0 ? ((actRow.ota - tgtRow.ota) / tgtRow.ota) * 100 : 0, true).textClass}>
                          {formatVariancePct(tgtRow.ota > 0 ? ((actRow.ota - tgtRow.ota) / tgtRow.ota) * 100 : 0, true).text}
                        </span>
                      </td>
                    </tr>

                    {/* Host Service Fee */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-500 italic">Host Service Fee</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(actRow.hostFee, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(fctRow.hostFee, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-400">{formatFinancial(tgtRow.hostFee, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.hostFee - tgtRow.hostFee, true).textClass}>
                          {formatVarianceVal(actRow.hostFee - tgtRow.hostFee, true).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.hostFee > 0 ? ((actRow.hostFee - tgtRow.hostFee) / tgtRow.hostFee) * 100 : 0, true).textClass}>
                          {formatVariancePct(tgtRow.hostFee > 0 ? ((actRow.hostFee - tgtRow.hostFee) / tgtRow.hostFee) * 100 : 0, true).text}
                        </span>
                      </td>
                    </tr>

                    {/* Net Revenue Subtotal */}
                    <tr className="bg-blue-50/75 text-blue-900 font-bold border-y border-blue-100">
                      <td className="px-4 py-2.5 pl-6 text-blue-800 font-extrabold">Net Revenue</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] font-bold">{formatFinancial(actRow.netRev)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] font-bold">{formatFinancial(fctRow.netRev)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-blue-700/70">{formatFinancial(tgtRow.netRev)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.netRev - tgtRow.netRev, false).textClass}>
                          {formatVarianceVal(actRow.netRev - tgtRow.netRev, false).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.netRev > 0 ? ((actRow.netRev - tgtRow.netRev) / tgtRow.netRev) * 100 : 0, false).textClass}>
                          {formatVariancePct(tgtRow.netRev > 0 ? ((actRow.netRev - tgtRow.netRev) / tgtRow.netRev) * 100 : 0, false).text}
                        </span>
                      </td>
                    </tr>

                    {/* --- EXPENSES SECTION --- */}
                    <tr className="bg-gray-100/60">
                      <td colSpan={6} className="px-4 py-2 font-black text-[10px] text-gray-500 tracking-wider uppercase">
                        Expenses
                      </td>
                    </tr>

                    {/* Cleaning & Laundry */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-700">Cleaning &amp; Laundry</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(actRow.expCleaning, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(fctRow.expCleaning, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(tgtRow.expCleaning, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.expCleaning - tgtRow.expCleaning, true).textClass}>
                          {formatVarianceVal(actRow.expCleaning - tgtRow.expCleaning, true).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.expCleaning > 0 ? ((actRow.expCleaning - tgtRow.expCleaning) / tgtRow.expCleaning) * 100 : 0, true).textClass}>
                          {formatVariancePct(tgtRow.expCleaning > 0 ? ((actRow.expCleaning - tgtRow.expCleaning) / tgtRow.expCleaning) * 100 : 0, true).text}
                        </span>
                      </td>
                    </tr>

                    {/* Maintenance & Repairs */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-700">Maintenance &amp; Repairs</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(actRow.expMaintenance, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(fctRow.expMaintenance, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(tgtRow.expMaintenance, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.expMaintenance - tgtRow.expMaintenance, true).textClass}>
                          {formatVarianceVal(actRow.expMaintenance - tgtRow.expMaintenance, true).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.expMaintenance > 0 ? ((actRow.expMaintenance - tgtRow.expMaintenance) / tgtRow.expMaintenance) * 100 : 0, true).textClass}>
                          {formatVariancePct(tgtRow.expMaintenance > 0 ? ((actRow.expMaintenance - tgtRow.expMaintenance) / tgtRow.expMaintenance) * 100 : 0, true).text}
                        </span>
                      </td>
                    </tr>

                    {/* Utilities */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-700">Utilities</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(actRow.expUtilities, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(fctRow.expUtilities, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(tgtRow.expUtilities, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.expUtilities - tgtRow.expUtilities, true).textClass}>
                          {formatVarianceVal(actRow.expUtilities - tgtRow.expUtilities, true).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.expUtilities > 0 ? ((actRow.expUtilities - tgtRow.expUtilities) / tgtRow.expUtilities) * 100 : 0, true).textClass}>
                          {formatVariancePct(tgtRow.expUtilities > 0 ? ((actRow.expUtilities - tgtRow.expUtilities) / tgtRow.expUtilities) * 100 : 0, true).text}
                        </span>
                      </td>
                    </tr>

                    {/* Insurance */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-700">Insurance</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(actRow.expInsurance, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(fctRow.expInsurance, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(tgtRow.expInsurance, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.expInsurance - tgtRow.expInsurance, true).textClass}>
                          {formatVarianceVal(actRow.expInsurance - tgtRow.expInsurance, true).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.expInsurance > 0 ? ((actRow.expInsurance - tgtRow.expInsurance) / tgtRow.expInsurance) * 100 : 0, true).textClass}>
                          {formatVariancePct(tgtRow.expInsurance > 0 ? ((actRow.expInsurance - tgtRow.expInsurance) / tgtRow.expInsurance) * 100 : 0, true).text}
                        </span>
                      </td>
                    </tr>

                    {/* Property Tax */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-700">Property Tax</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(actRow.expPropTax, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(fctRow.expPropTax, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(tgtRow.expPropTax, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.expPropTax - tgtRow.expPropTax, true).textClass}>
                          {formatVarianceVal(actRow.expPropTax - tgtRow.expPropTax, true).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.expPropTax > 0 ? ((actRow.expPropTax - tgtRow.expPropTax) / tgtRow.expPropTax) * 100 : 0, true).textClass}>
                          {formatVariancePct(tgtRow.expPropTax > 0 ? ((actRow.expPropTax - tgtRow.expPropTax) / tgtRow.expPropTax) * 100 : 0, true).text}
                        </span>
                      </td>
                    </tr>

                    {/* Supplies & Amenities */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-700">Supplies &amp; Amenities</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(actRow.expSupplies, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(fctRow.expSupplies, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(tgtRow.expSupplies, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.expSupplies - tgtRow.expSupplies, true).textClass}>
                          {formatVarianceVal(actRow.expSupplies - tgtRow.expSupplies, true).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.expSupplies > 0 ? ((actRow.expSupplies - tgtRow.expSupplies) / tgtRow.expSupplies) * 100 : 0, true).textClass}>
                          {formatVariancePct(tgtRow.expSupplies > 0 ? ((actRow.expSupplies - tgtRow.expSupplies) / tgtRow.expSupplies) * 100 : 0, true).text}
                        </span>
                      </td>
                    </tr>

                    {/* Mortgage / Debt Svc */}
                    <tr className="hover:bg-gray-50/40">
                      <td className="px-4 py-2.5 pl-6 text-gray-700">Mortgage / Debt Svc</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(actRow.expMortgage, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">{formatFinancial(fctRow.expMortgage, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-gray-500">{formatFinancial(tgtRow.expMortgage, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.expMortgage - tgtRow.expMortgage, true).textClass}>
                          {formatVarianceVal(actRow.expMortgage - tgtRow.expMortgage, true).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.expMortgage > 0 ? ((actRow.expMortgage - tgtRow.expMortgage) / tgtRow.expMortgage) * 100 : 0, true).textClass}>
                          {formatVariancePct(tgtRow.expMortgage > 0 ? ((actRow.expMortgage - tgtRow.expMortgage) / tgtRow.expMortgage) * 100 : 0, true).text}
                        </span>
                      </td>
                    </tr>

                    {/* Total Expenses Subtotal */}
                    <tr className="bg-blue-50/75 text-blue-900 font-bold border-y border-blue-100">
                      <td className="px-4 py-2.5 pl-6 text-blue-800 font-extrabold">Total Expenses</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] font-bold">{formatFinancial(actRow.totalExp, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] font-bold">{formatFinancial(fctRow.totalExp, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-blue-700/70">{formatFinancial(tgtRow.totalExp, true)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVarianceVal(actRow.totalExp - tgtRow.totalExp, true).textClass}>
                          {formatVarianceVal(actRow.totalExp - tgtRow.totalExp, true).text}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                        <span className={formatVariancePct(tgtRow.totalExp > 0 ? ((actRow.totalExp - tgtRow.totalExp) / tgtRow.totalExp) * 100 : 0, true).textClass}>
                          {formatVariancePct(tgtRow.totalExp > 0 ? ((actRow.totalExp - tgtRow.totalExp) / tgtRow.totalExp) * 100 : 0, true).text}
                        </span>
                      </td>
                    </tr>

                    {/* --- NET OPERATING INCOME (White-on-Dark Row) --- */}
                    <tr className="bg-slate-900 text-white font-extrabold border-t-2 border-slate-950">
                      <td className="px-4 py-3 pl-6 text-slate-100 uppercase tracking-wide font-black">Net Operating Income</td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-black text-slate-100">{formatFinancial(actRow.noi)}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-black text-slate-100">{formatFinancial(fctRow.noi)}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-black text-slate-300">{formatFinancial(tgtRow.noi)}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-black">
                        {/* NOI variance styling */}
                        {actRow.noi - tgtRow.noi > 0 ? (
                          <span className="text-emerald-400">+{Math.round(actRow.noi - tgtRow.noi).toLocaleString()}</span>
                        ) : actRow.noi - tgtRow.noi < 0 ? (
                          <span className="text-red-400">-{Math.abs(Math.round(actRow.noi - tgtRow.noi)).toLocaleString()}</span>
                        ) : (
                          <span className="text-slate-400">$0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-black">
                        {tgtRow.noi > 0 ? (
                          actRow.noi - tgtRow.noi > 0 ? (
                            <span className="text-emerald-400">+{Math.round(((actRow.noi - tgtRow.noi) / tgtRow.noi) * 100 * 10) / 10}%</span>
                          ) : (
                            <span className="text-red-400">-{Math.abs(Math.round(((actRow.noi - tgtRow.noi) / tgtRow.noi) * 100 * 10) / 10)}%</span>
                          )
                        ) : (
                          <span className="text-slate-400">0%</span>
                        )}
                      </td>
                    </tr>

                  </tbody>
                </table>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* --- EDIT BUDGET OVERLAY MODAL --- */}
      {isEditBudgetOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl border border-gray-100 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh] animate-in slide-in-from-bottom-4 duration-200">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-gray-900 font-display">
                  Edit Budget Targets
                </h3>
                <p className="text-[11px] text-gray-500 font-semibold mt-0.5">
                  Customize performance target parameters for {monthLabel(baseMonth)}
                </p>
              </div>
              <button
                onClick={() => setIsEditBudgetOpen(false)}
                className="text-gray-400 hover:text-gray-900 rounded-full p-1 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs str-scroller flex-1">
              <div>
                <h4 className="text-[10px] font-black uppercase tracking-wider text-blue-600 mb-2.5">
                  Core KPI Targets
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
                      Revenue Target ($)
                    </label>
                    <input
                      type="number"
                      value={tempBudget.revenue}
                      onChange={e => setTempBudget({ ...tempBudget, revenue: Number(e.target.value) })}
                      className="w-full border border-gray-200 rounded-lg p-2 font-mono font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
                      Occupancy Target (%)
                    </label>
                    <input
                      type="number"
                      value={tempBudget.occupancy}
                      onChange={e => setTempBudget({ ...tempBudget, occupancy: Number(e.target.value) })}
                      className="w-full border border-gray-200 rounded-lg p-2 font-mono font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
                      ADR Target ($/night)
                    </label>
                    <input
                      type="number"
                      value={tempBudget.adr}
                      onChange={e => setTempBudget({ ...tempBudget, adr: Number(e.target.value) })}
                      className="w-full border border-gray-200 rounded-lg p-2 font-mono font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
                      RevPAR Target ($/day)
                    </label>
                    <input
                      type="number"
                      value={tempBudget.revpar}
                      onChange={e => setTempBudget({ ...tempBudget, revpar: Number(e.target.value) })}
                      className="w-full border border-gray-200 rounded-lg p-2 font-mono font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
                      Booked Nights Target (n)
                    </label>
                    <input
                      type="number"
                      value={tempBudget.bookedNights}
                      onChange={e => setTempBudget({ ...tempBudget, bookedNights: Number(e.target.value) })}
                      className="w-full border border-gray-200 rounded-lg p-2 font-mono font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
                      Expenses Budget ($)
                    </label>
                    <input
                      type="number"
                      value={tempBudget.expenses}
                      onChange={e => setTempBudget({ ...tempBudget, expenses: Number(e.target.value) })}
                      className="w-full border border-gray-200 rounded-lg p-2 font-mono font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Category-Level Budget Targets */}
              <div className="border-t border-gray-100 pt-4">
                <div className="flex items-center justify-between mb-2.5">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-blue-600">
                    Expense Categories Budgets
                  </h4>
                  <button
                    onClick={() => {
                      const sum = Object.values(tempCategoryBudgets).reduce((s: number, v: number) => s + v, 0);
                      setTempBudget(prev => ({
                        ...prev,
                        expenses: sum,
                        netIncome: (prev.revenue as number) - (sum as number)
                      }));
                    }}
                    className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    Auto-sum Expenses Target
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 max-h-[220px] overflow-y-auto pr-1 str-scroller border border-gray-100 rounded-lg p-3 bg-gray-50/50">
                  {STANDARD_CATEGORIES.map((cat) => (
                    <div key={cat} className="flex items-center justify-between gap-2 py-0.5">
                      <span className="text-[10px] font-bold text-gray-600 truncate">{cat}</span>
                      <div className="flex items-center gap-0.5 border border-gray-200 bg-white rounded px-1.5 py-0.5 w-24">
                        <span className="text-gray-400 font-mono text-[9px]">$</span>
                        <input
                          type="number"
                          value={tempCategoryBudgets[cat] || 0}
                          onChange={e => {
                            const val = Number(e.target.value);
                            setTempCategoryBudgets(prev => ({ ...prev, [cat]: val }));
                          }}
                          className="w-full bg-transparent outline-none text-right font-mono font-bold text-[10px] text-gray-800"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-end gap-3 bg-gray-50">
              <button
                onClick={() => setIsEditBudgetOpen(false)}
                className="px-4 py-2 text-xs font-black uppercase tracking-wider text-gray-500 hover:text-gray-900 border border-transparent rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={saveBudgetModal}
                className="px-4 py-2 text-xs font-black uppercase tracking-wider text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Save Targets</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- FORECAST ASSUMPTIONS OVERLAY MODAL --- */}
      {isAssumptionsOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl border border-gray-100 shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[85vh] animate-in slide-in-from-bottom-4 duration-200">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-gray-900 font-display">
                  Forecast Assumptions
                </h3>
                <p className="text-[11px] text-gray-500 font-semibold mt-0.5">
                  Parameters used for projecting month-end performance
                </p>
              </div>
              <button
                onClick={() => setIsAssumptionsOpen(false)}
                className="text-gray-400 hover:text-gray-900 rounded-full p-1 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs str-scroller flex-1">
              <div>
                <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
                  Expected occupancy on remaining open nights (%)
                </label>
                <input
                  type="number"
                  value={tempAssumptions.openOccupancy}
                  onChange={e => setTempAssumptions({ ...tempAssumptions, openOccupancy: Number(e.target.value) })}
                  className="w-full border border-gray-200 rounded-lg p-2 font-mono font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
                  Expected ADR for remaining open nights ($)
                </label>
                <input
                  type="number"
                  value={tempAssumptions.openAdr}
                  onChange={e => setTempAssumptions({ ...tempAssumptions, openAdr: Number(e.target.value) })}
                  className="w-full border border-gray-200 rounded-lg p-2 font-mono font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
                  Average cleaning cost per stay ($)
                </label>
                <input
                  type="number"
                  value={tempAssumptions.avgCleaningCost}
                  onChange={e => setTempAssumptions({ ...tempAssumptions, avgCleaningCost: Number(e.target.value) })}
                  className="w-full border border-gray-200 rounded-lg p-2 font-mono font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
                  Utility estimate basis ($/month)
                </label>
                <input
                  type="number"
                  value={tempAssumptions.utilityBasis}
                  onChange={e => setTempAssumptions({ ...tempAssumptions, utilityBasis: Number(e.target.value) })}
                  className="w-full border border-gray-200 rounded-lg p-2 font-mono font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                />
              </div>

              {/* Forecasting Boolean options */}
              <div className="border-t border-gray-100 pt-4 space-y-3">
                <h4 className="text-[10px] font-black uppercase tracking-wider text-blue-600">
                  Forecasting Filters
                </h4>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-gray-700 block text-xs">Include Recurring Accruals</span>
                    <span className="text-[10px] text-gray-400 font-semibold block leading-tight mt-0.5">
                      Accrue budgeted fixed bills if actuals are $0
                    </span>
                  </div>
                  <button
                    onClick={() => setTempAssumptions({ ...tempAssumptions, includeAccruals: !tempAssumptions.includeAccruals })}
                    className={`w-11 h-6 rounded-full transition-colors relative flex items-center shrink-0 cursor-pointer ${tempAssumptions.includeAccruals ? 'bg-blue-600' : 'bg-gray-200'}`}
                  >
                    <span className={`w-4 h-4 rounded-full bg-white shadow absolute transition-all ${tempAssumptions.includeAccruals ? 'right-1' : 'left-1'}`} />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-gray-700 block text-xs">Include Variable Expenses</span>
                    <span className="text-[10px] text-gray-400 font-semibold block leading-tight mt-0.5">
                      Project cleaning and platform fees on forecasted stays
                    </span>
                  </div>
                  <button
                    onClick={() => setTempAssumptions({ ...tempAssumptions, includeVariable: !tempAssumptions.includeVariable })}
                    className={`w-11 h-6 rounded-full transition-colors relative flex items-center shrink-0 cursor-pointer ${tempAssumptions.includeVariable ? 'bg-blue-600' : 'bg-gray-200'}`}
                  >
                    <span className={`w-4 h-4 rounded-full bg-white shadow absolute transition-all ${tempAssumptions.includeVariable ? 'right-1' : 'left-1'}`} />
                  </button>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-end gap-3 bg-gray-50">
              <button
                onClick={() => setIsAssumptionsOpen(false)}
                className="px-4 py-2 text-xs font-black uppercase tracking-wider text-gray-500 hover:text-gray-900 border border-transparent rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={saveAssumptionsModal}
                className="px-4 py-2 text-xs font-black uppercase tracking-wider text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Save Assumptions</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
