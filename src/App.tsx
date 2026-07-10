import React, { useState, useEffect } from 'react';
import { Booking, Turnover, CalendarImport, Task, SheetSettings, SheetWarning, SheetsDataResponse, DerivedTurnover, ChannelFilter, TurnoverChecklistPatch, HourEntry, ExpenseEntry, LedgerEntry } from './types';
import TopNav, { AppRoute } from './components/TopNav';
import StatusBanner from './components/StatusBanner';
import CalendarControls from './components/CalendarControls';
import CalendarGrid from './components/CalendarGrid';
import Footer from './components/Footer';
import BookingDetailsModal from './components/BookingDetailsModal';
import SettingsModal from './components/SettingsModal';
import TurnoverReadinessModal from './components/TurnoverReadinessModal';
import AddManualBookingModal from './components/AddManualBookingModal';
import HoursPage from './components/HoursPage';
import ExpensesPage from './components/ExpensesPage';
import ReportsPage from './components/ReportsPage';
import CashflowPage from './components/CashflowPage';
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Clock, Database, ListTodo, Loader2, Receipt, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { formatCurrency, isRevenueEligibleBooking } from './bookingMetrics';
import { nightsBetween } from './dateUtils';
import { matchesBookingControls } from './bookingFilters';
import { BookingCreateInput, BookingEditInput } from './bookingCreation';
import { ExpenseCreateInput, ExpenseEditInput, HoursCreateInput, LedgerCreateInput, LedgerEditInput } from './operationsLogging';

const ROUTE_PATHS: Record<AppRoute, string> = {
  calendar: '/calendar',
  tasks: '/tasks',
  hours: '/hours',
  expenses: '/expenses',
  reports: '/reports',
  cashflow: '/cashflow'
};

function routeFromPathname(pathname: string): AppRoute {
  const match = (Object.entries(ROUTE_PATHS) as [AppRoute, string][])
    .find(([, path]) => pathname === path || pathname.startsWith(`${path}/`));
  return match?.[0] || 'calendar';
}

function bookingSourceClasses(source: Booking['source']) {
  if (source === 'airbnb') return 'bg-[#ffdcdc] text-[#ff6b6b] border-[#ff6b6b]';
  if (source === 'vrbo') return 'bg-[#e0e8ff] text-[#5c7cfa] border-[#5c7cfa]';
  if (source === 'blocked') return 'bg-gray-150 text-[#888] border-gray-400';
  return 'bg-[#fff4d1] text-[#c47a3a] border-[#e8c97a]';
}

function bookingSourceLabel(source: Booking['source']) {
  return source === 'unknown' ? 'unknown' : source;
}

function WorkspacePanel({ tasks }: { tasks: Task[] }) {
  const meta = {
    icon: ListTodo,
    title: 'Tasks',
    eyebrow: `${tasks.length} sheet records`,
    detail: 'Task review and updates are next in the operations queue.'
  };
  const Icon = meta.icon;

  return (
    <div className="absolute inset-0 p-6 overflow-y-auto bg-[#fafafa]">
      <div className="w-full mx-auto bg-white border border-[#eef0f8] rounded-xl shadow-xs overflow-hidden">
        <div className="bg-[#1a1d2e] text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#4263eb] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold uppercase tracking-wider truncate">{meta.title}</h3>
              <p className="text-[10px] text-[#8a90a6] mt-0.5 font-medium">{meta.eyebrow}</p>
            </div>
          </div>
          <span className="text-[10px] font-black uppercase tracking-wider bg-[#252a48] border border-[#363c6a] text-[#8899cc] px-2.5 py-1 rounded-full">
            Planned
          </span>
        </div>
        <div className="p-10 text-center">
          <Icon className="w-10 h-10 mx-auto text-[#c5cae9] mb-3" />
          <p className="text-sm font-black text-[#1a1a2e] uppercase tracking-wider">{meta.title}</p>
          <p className="text-xs text-[#7080b0] mt-2 leading-relaxed">{meta.detail}</p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [turnovers, setTurnovers] = useState<Turnover[]>([]);
  const [calendarImports, setCalendarImports] = useState<CalendarImport[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [hours, setHours] = useState<HourEntry[]>([]);
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [settings, setSettings] = useState<SheetSettings>({ propertyName: "STR Command Center" });
  const [warnings, setWarnings] = useState<SheetWarning[]>([]);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);

  // Data Loading states
  const [isLoading, setIsLoading] = useState(true);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetErrorCode, setSheetErrorCode] = useState<string | null>(null);
  const [usingLiveData, setUsingLiveData] = useState(false);
  const [hasWriteScope, setHasWriteScope] = useState<boolean | null>(null);
  const [appMessage, setAppMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeRoute, setActiveRoute] = useState<AppRoute>(() => routeFromPathname(window.location.pathname));
  const [activeTab, setActiveTab] = useState<ChannelFilter>('all');
  const [viewFormat, setViewFormat] = useState<'calendar' | 'list'>('calendar');
  const [resSortField, setResSortField] = useState<keyof Booking | 'nights'>('start');
  const [resSortAscending, setResSortAscending] = useState<boolean>(false);
  
  // Modals state
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAddBookingModal, setShowAddBookingModal] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [selectedTurnover, setSelectedTurnover] = useState<DerivedTurnover | null>(null);

  const todayDate = new Date();
  todayDate.setHours(0, 0, 0, 0);

  // Load spreadsheet data on start
  async function loadAuthStatus() {
    try {
      const response = await fetch('/api/auth/status');
      const data = await response.json().catch(() => null) as { hasWriteScope?: boolean } | null;
      setHasWriteScope(data?.hasWriteScope === true);
    } catch {
      setHasWriteScope(false);
    }
  }

  async function loadSheetsData(options: { silent?: boolean; syncTurnovers?: boolean } = {}) {
    const silent = options.silent === true;
    const syncTurnovers = options.syncTurnovers !== false;
    if (!silent) {
      setIsLoading(true);
    }
    try {
      const response = await fetch(syncTurnovers ? '/api/data' : '/api/data?skipTurnoverSync=1');
      const data = await response.json().catch(() => null) as Partial<SheetsDataResponse> | null;
      if (response.status === 401) {
        setUsingLiveData(false);
        setSheetError(data?.error || "Google Sheets authentication required.");
        setSheetErrorCode(data?.code || "AUTH_REQUIRED");
        setBookings([]);
        setTurnovers([]);
        setCalendarImports([]);
        setTasks([]);
        setHours([]);
        setExpenses([]);
        setLedger([]);
        setWarnings(data?.warnings || []);
        return;
      }
      if (!response.ok) {
        const message = data?.error || `Server returned status ${response.status}`;
        const error = new Error(message) as Error & { code?: string; warnings?: SheetWarning[] };
        error.code = data?.code;
        error.warnings = data?.warnings;
        throw error;
      }
      if (data.success) {
        setBookings(data.bookings || []);
        setTurnovers(data.turnovers || []);
        setCalendarImports(data.calendarImports || []);
        setTasks(data.tasks || []);
        setHours(data.hours || []);
        setExpenses(data.expenses || []);
        setLedger(data.ledger || []);
        if (data.settings) {
          setSettings(data.settings);
        }
        setWarnings(data.warnings || []);
        setLoadedAt(data.loadedAt || new Date().toISOString());
        setUsingLiveData(true);
        setSheetError(null);
        setSheetErrorCode(null);
      } else {
        setSheetError(data.error || "Sheets parsing error.");
        setSheetErrorCode(data.code || "SHEETS_LOAD_FAILED");
        setUsingLiveData(false);
        setBookings([]);
        setTurnovers([]);
        setCalendarImports([]);
        setTasks([]);
        setHours([]);
        setExpenses([]);
        setLedger([]);
        setWarnings(data.warnings || []);
      }
    } catch (err: any) {
      console.warn("Could not fetch Google Sheets data.", err);
      setSheetError(err.message || "Failed to contact local sheets proxy.");
      setSheetErrorCode(err.code || "SHEETS_LOAD_FAILED");
      setUsingLiveData(false);
      setBookings([]);
      setTurnovers([]);
      setCalendarImports([]);
      setTasks([]);
      setHours([]);
      setExpenses([]);
      setLedger([]);
      setWarnings(err.warnings || []);
    } finally {
      await loadAuthStatus();
      if (!silent) {
        setIsLoading(false);
      }
    }
  }

  // Listen for login success from children popups like callback handles
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      if (!origin.endsWith('.run.app') && !origin.includes('localhost')) {
        return;
      }
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        loadSheetsData();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    loadSheetsData();
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setActiveRoute(routeFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const refreshInterval = window.setInterval(() => {
      if (!usingLiveData || document.hidden || showSettingsModal || showAddBookingModal || selectedBooking || selectedTurnover) {
        return;
      }
      loadSheetsData({ silent: true, syncTurnovers: false });
    }, 120000);

    return () => window.clearInterval(refreshInterval);
  }, [usingLiveData, showSettingsModal, showAddBookingModal, selectedBooking, selectedTurnover]);

  // Automatic scrolling on mount so today's week has focus
  useEffect(() => {
    if (activeRoute === 'calendar' && viewFormat === 'calendar') {
      setTimeout(() => {
        const todayWeekRow = document.getElementById('str-today-week');
        if (todayWeekRow) {
          todayWeekRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 500);
    }
  }, [activeRoute, viewFormat, isLoading]);

  const handleScrollToToday = () => {
    const todayWeekRow = document.getElementById('str-today-week');
    if (todayWeekRow) {
      todayWeekRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleResetData = () => {
    loadSheetsData();
  };

  const handleNavigate = (route: AppRoute) => {
    setActiveRoute(route);
    const nextPath = ROUTE_PATHS[route];
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  };

  const handleSaveTurnoverChecklist = async (payload: TurnoverChecklistPatch) => {
    const response = await fetch(`/api/turnovers/${encodeURIComponent(payload.expectedTurnoverId)}/checklist`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable turnover checklist updates.'
        : 'Could not save the turnover checklist.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setSelectedTurnover(null);
    setAppMessage({ type: 'success', text: 'Turnover checklist saved.' });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleCreateManualBooking = async (payload: BookingCreateInput) => {
    const response = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const responseText = await response.text();
    let result: { success?: boolean; error?: string; code?: string; bookingId?: string } | null = null;
    try {
      result = responseText ? JSON.parse(responseText) : null;
    } catch {
      result = null;
    }
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable booking creation.'
        : response.status === 404
          ? 'Booking creation is not available until the app server is restarted.'
          : responseText && responseText.trim().startsWith('<')
            ? 'Booking creation is not available from the running app server. Restart the app server and try again.'
            : 'Could not add the booking.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setShowAddBookingModal(false);
    setAppMessage({ type: 'success', text: `Booking added${result.bookingId ? `: ${result.bookingId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleEditBooking = async (booking: Booking, payload: BookingEditInput) => {
    const response = await fetch(`/api/bookings/${encodeURIComponent(booking.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; bookingId?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable booking edits.'
        : result?.code === 'PROTECTED_FIELD'
          ? 'That field is protected for this booking.'
          : 'Could not save the booking.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setSelectedBooking(null);
    setAppMessage({ type: 'success', text: `Booking saved${result.bookingId ? `: ${result.bookingId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleCreateHours = async (payload: HoursCreateInput) => {
    const response = await fetch('/api/hours', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; entryId?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable hours logging.'
        : 'Could not save the hours entry.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Hours saved${result.entryId ? `: ${result.entryId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleUpdateHours = async (entryId: string, payload: HoursCreateInput) => {
    const response = await fetch(`/api/hours/${encodeURIComponent(entryId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; entryId?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable hours edits.'
        : 'Could not update the hours entry.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Hours updated${result.entryId ? `: ${result.entryId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleDeleteHours = async (entryId: string) => {
    const response = await fetch(`/api/hours/${encodeURIComponent(entryId)}`, {
      method: 'DELETE'
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; entryId?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable hours deletes.'
        : 'Could not delete the hours entry.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Hours deleted${result.entryId ? `: ${result.entryId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleCreateExpense = async (payload: ExpenseCreateInput) => {
    const response = await fetch('/api/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; expenseId?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable expense logging.'
        : 'Could not save the expense.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Expense saved${result.expenseId ? `: ${result.expenseId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleUpdateExpense = async (expenseId: string, payload: ExpenseEditInput) => {
    const response = await fetch(`/api/expenses/${encodeURIComponent(expenseId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; expenseId?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable expense edits.'
        : 'Could not update the expense.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Expense updated${result.expenseId ? `: ${result.expenseId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleDeleteExpense = async (expenseId: string) => {
    const response = await fetch(`/api/expenses/${encodeURIComponent(expenseId)}`, {
      method: 'DELETE'
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; expenseId?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable expense deletes.'
        : 'Could not delete the expense.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Expense deleted${result.expenseId ? `: ${result.expenseId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleCreateLedger = async (payload: LedgerCreateInput) => {
    const response = await fetch('/api/ledger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; transactionId?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable ledger transactions.'
        : 'Could not save the ledger transaction.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Ledger saved${result.transactionId ? `: ${result.transactionId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleUpdateLedger = async (transactionId: string, payload: LedgerEditInput) => {
    const response = await fetch(`/api/ledger/${encodeURIComponent(transactionId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; transactionId?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable ledger edits.'
        : 'Could not update the ledger transaction.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Ledger updated${result.transactionId ? `: ${result.transactionId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleDeleteLedger = async (transactionId: string) => {
    const response = await fetch(`/api/ledger/${encodeURIComponent(transactionId)}`, {
      method: 'DELETE'
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; transactionId?: string } | null;
    if (!response.ok || !result?.success) {
      const fallback = result?.code === 'WRITE_SCOPE_REQUIRED'
        ? 'Reconnect Google Sheets to enable ledger deletes.'
        : 'Could not delete the ledger transaction.';
      throw new Error(result?.error || fallback);
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Ledger deleted${result.transactionId ? `: ${result.transactionId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleCreateTask = async (payload: any) => {
    if (!usingLiveData || !hasWriteScope) {
      const newId = `MOCK-TASK-${Date.now()}`;
      const newTask: Task = {
        taskId: newId,
        createdDate: payload.createdDate,
        dueDate: payload.dueDate,
        priority: payload.priority || 'Medium',
        status: payload.status || 'Open',
        owner: payload.owner || 'Sean',
        description: payload.description,
        notes: payload.notes || '',
        category: payload.category || 'Maintenance',
        relatedBookingId: payload.relatedBookingId || '',
        relatedTurnoverId: payload.relatedTurnoverId || '',
        blocksGuestReadiness: payload.blocksGuestReadiness === true,
        completedDate: payload.completedDate || ''
      };
      setTasks(prev => [...prev, newTask]);
      setAppMessage({ type: 'success', text: `Local Task saved.` });
      window.setTimeout(() => setAppMessage(null), 4000);
      return;
    }
    const response = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; taskId?: string } | null;
    if (!response.ok || !result?.success) {
      const newId = `MOCK-TASK-${Date.now()}`;
      const newTask: Task = {
        taskId: newId,
        createdDate: payload.createdDate,
        dueDate: payload.dueDate,
        priority: payload.priority || 'Medium',
        status: payload.status || 'Open',
        owner: payload.owner || 'Sean',
        description: payload.description,
        notes: payload.notes || '',
        category: payload.category || 'Maintenance',
        relatedBookingId: payload.relatedBookingId || '',
        relatedTurnoverId: payload.relatedTurnoverId || '',
        blocksGuestReadiness: payload.blocksGuestReadiness === true,
        completedDate: payload.completedDate || ''
      };
      setTasks(prev => [...prev, newTask]);
      setAppMessage({ type: 'success', text: `Task saved (local fallback).` });
      window.setTimeout(() => setAppMessage(null), 4000);
      return;
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Task saved${result.taskId ? `: ${result.taskId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleUpdateTask = async (taskId: string, payload: any) => {
    if (!usingLiveData || !hasWriteScope) {
      setTasks(prev => prev.map(t => t.taskId === taskId ? { ...t, ...payload } : t));
      setAppMessage({ type: 'success', text: `Local Task updated.` });
      window.setTimeout(() => setAppMessage(null), 4000);
      return;
    }
    const response = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; taskId?: string } | null;
    if (!response.ok || !result?.success) {
      setTasks(prev => prev.map(t => t.taskId === taskId ? { ...t, ...payload } : t));
      setAppMessage({ type: 'success', text: `Task updated (local fallback).` });
      window.setTimeout(() => setAppMessage(null), 4000);
      return;
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Task updated${result.taskId ? `: ${result.taskId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!usingLiveData || !hasWriteScope) {
      setTasks(prev => prev.filter(t => t.taskId !== taskId));
      setAppMessage({ type: 'success', text: `Local Task deleted.` });
      window.setTimeout(() => setAppMessage(null), 4000);
      return;
    }
    const response = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE'
    });
    const result = await response.json().catch(() => null) as { success?: boolean; error?: string; code?: string; taskId?: string } | null;
    if (!response.ok || !result?.success) {
      setTasks(prev => prev.filter(t => t.taskId !== taskId));
      setAppMessage({ type: 'success', text: `Task deleted (local fallback).` });
      window.setTimeout(() => setAppMessage(null), 4000);
      return;
    }
    await loadSheetsData();
    setAppMessage({ type: 'success', text: `Task deleted${result.taskId ? `: ${result.taskId}` : ''}.` });
    window.setTimeout(() => setAppMessage(null), 4000);
  };

  // Filter lists for the List text tab view fallback
  const filteredListBookings = bookings.filter((b) => matchesBookingControls(b, activeTab, searchQuery));

  const sortedListBookings = React.useMemo(() => {
    return [...filteredListBookings].sort((a, b) => {
      let valA: any;
      let valB: any;

      if (resSortField === 'nights') {
        valA = a.nights || nightsBetween(a.start, a.end);
        valB = b.nights || nightsBetween(b.start, b.end);
      } else {
        valA = a[resSortField];
        valB = b[resSortField];
      }

      // Handle nulls/undefineds
      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';

      if (typeof valA === 'string' && typeof valB === 'string') {
        return resSortAscending
          ? valA.localeCompare(valB)
          : valB.localeCompare(valA);
      }

      if (valA < valB) return resSortAscending ? -1 : 1;
      if (valA > valB) return resSortAscending ? 1 : -1;
      return 0;
    });
  }, [filteredListBookings, resSortField, resSortAscending]);

  const renderResSortHeader = (label: string, field: keyof Booking | 'nights', className = "") => {
    const isActive = resSortField === field;
    return (
      <button
        type="button"
        onClick={() => {
          if (resSortField === field) {
            setResSortAscending(!resSortAscending);
          } else {
            setResSortField(field);
            setResSortAscending(true);
          }
        }}
        className={`inline-flex items-center gap-1 hover:text-[#4263eb] transition-colors focus:outline-none cursor-pointer uppercase font-bold text-left ${className}`}
      >
        <span>{label}</span>
        <span className="shrink-0 text-gray-400">
          {isActive ? (
            resSortAscending ? <ArrowUp className="w-3 h-3 text-[#4263eb]" /> : <ArrowDown className="w-3 h-3 text-[#4263eb]" />
          ) : (
            <ArrowUpDown className="w-3 h-3 text-gray-300 opacity-40 hover:opacity-100" />
          )}
        </span>
      </button>
    );
  };

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden bg-white text-[#1a1a2e] font-sans">
      {/* ZONE 1: Navy App navigation header bar */}
      <TopNav 
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        activeRoute={activeRoute}
        onNavigate={handleNavigate}
        onOpenSettings={() => setShowSettingsModal(true)}
        usingLiveData={usingLiveData}
        sheetError={sheetError}
        propertyName={settings.propertyName || "STR Command Center"}
      />

      {/* Warning banner when Google Sheets data is unavailable */}
      {!usingLiveData && !isLoading && (
        <div className="bg-amber-50 border-b border-amber-200 px-3 sm:px-5 py-2 flex items-center justify-between gap-3 z-20 shrink-0 text-xs">
          <div className="flex items-center gap-2 text-amber-800 min-w-0">
            <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span className="truncate">
              <strong>Google Sheet unavailable:</strong> Reservation data is hidden until the Sheet connection is restored. {sheetErrorCode ? `(${sheetErrorCode}) ` : ''}{sheetError || "No data source is connected."}
            </span>
          </div>
          <button 
            onClick={handleResetData} 
            className="text-amber-900 hover:text-black font-bold uppercase text-[9px] tracking-wider bg-amber-200/50 hover:bg-amber-200 px-2.5 py-1 rounded transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {warnings.length > 0 && !isLoading && (
        <div className="bg-[#fff8e6] border-b border-[#f0d48a] px-3 sm:px-5 py-2 flex items-center justify-between gap-3 z-20 shrink-0 text-xs">
          <div className="flex items-center gap-2 text-[#7a5600] min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#c47a3a] flex-shrink-0" />
            <span className="truncate">
              <strong>Sheet warnings:</strong> {warnings.slice(0, 2).map(w => `${w.tab}: ${w.message}`).join(' · ')}
              {warnings.length > 2 ? ` · ${warnings.length - 2} more` : ''}
            </span>
          </div>
          <button onClick={() => setShowSettingsModal(true)} className="text-[#7a5600] hover:text-black font-bold uppercase text-[9px] tracking-wider bg-[#f1dfaa]/60 hover:bg-[#f1dfaa] px-2.5 py-1 rounded transition-colors">
            Review
          </button>
        </div>
      )}

      {appMessage && (
        <div className={`border-b px-3 sm:px-5 py-2 flex items-center justify-between gap-3 z-20 shrink-0 text-xs ${
          appMessage.type === 'success'
            ? 'bg-[#f0fbf5] border-[#bfe7cf] text-[#2d7e5c]'
            : 'bg-[#fff5f5] border-[#ffc9c9] text-[#ff6b6b]'
        }`}>
          <span className="font-bold">{appMessage.text}</span>
          <button onClick={() => setAppMessage(null)} className="font-black px-2">Dismiss</button>
        </div>
      )}

      {/* ZONE 2: High fidelity stay banners and checklists */}
      {activeRoute !== 'reports' && activeRoute !== 'cashflow' && activeRoute !== 'expenses' && activeRoute !== 'hours' && (
        <StatusBanner
          bookings={bookings}
          todayDate={todayDate}
          turnovers={turnovers}
          tasks={tasks}
          calendarImports={calendarImports}
          settings={settings}
          canWriteTurnovers={hasWriteScope === true}
          onTurnoverClick={setSelectedTurnover}
        />
      )}

      {/* ZONE 3: Segmented filtering tabs, view toggle controls */}
      {activeRoute === 'calendar' && (
        <CalendarControls
          activeTab={activeTab}
          onTabChange={setActiveTab}
          viewFormat={viewFormat}
          onViewFormatChange={setViewFormat}
          onRefreshClick={handleResetData}
          onAddBookingClick={() => setShowAddBookingModal(true)}
          isRefreshing={isLoading}
          readOnly
          canCreateBookings={usingLiveData && hasWriteScope === true}
          onTodayClick={handleScrollToToday}
        />
      )}

      {/* Secondary layout day-header labels (Sun - Sat) */}
      {activeRoute === 'calendar' && viewFormat === 'calendar' && (
        <div className="flex-shrink-0 bg-[#f8f9ff] border-b border-[#eef0f8] shadow-xs select-none">
          <div className="grid grid-cols-7 py-1">
            {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((day) => (
              <span
                key={day}
                className="text-center text-[10px] font-bold text-[#9aa0c8] tracking-wider py-1 font-mono"
              >
                {day}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Body Area */}
      <div className="flex-1 relative overflow-hidden min-h-0 bg-[#fafafa]">
        {isLoading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/80 backdrop-blur-xs z-50">
            <Loader2 className="w-8 h-8 text-[#4263eb] animate-spin" />
            <span className="text-xs font-bold text-[#7080b0] tracking-wide uppercase font-mono">Loading data source...</span>
          </div>
        ) : activeRoute === 'hours' ? (
          <HoursPage
            hours={hours}
            bookings={bookings}
            tasks={tasks}
            canWriteHours={usingLiveData && hasWriteScope === true}
            onSave={handleCreateHours}
            onUpdate={handleUpdateHours}
            onDelete={handleDeleteHours}
          />
        ) : activeRoute === 'expenses' ? (
          <ExpensesPage
            expenses={expenses}
            bookings={bookings}
            canWriteExpenses={usingLiveData && hasWriteScope === true}
            onSave={handleCreateExpense}
            onUpdate={handleUpdateExpense}
            onDelete={handleDeleteExpense}
          />
        ) : activeRoute === 'reports' ? (
          <ReportsPage bookings={bookings} expenses={expenses} />
        ) : activeRoute === 'cashflow' ? (
          <CashflowPage
            ledger={ledger}
            bookings={bookings}
            expenses={expenses}
            canWriteLedger={usingLiveData && hasWriteScope === true}
            onSave={handleCreateLedger}
            onUpdate={handleUpdateLedger}
            onDelete={handleDeleteLedger}
          />
        ) : activeRoute !== 'calendar' ? (
          <WorkspacePanel tasks={tasks} />
        ) : viewFormat === 'calendar' ? (
          /* ZONE 4 + 5: Multiweek scrollable visual calendar command grid */
          <CalendarGrid 
            bookings={bookings}
            turnovers={turnovers}
            tasks={tasks}
            canWriteTasks={true}
            onSaveTask={handleCreateTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            searchQuery={searchQuery}
            activeTab={activeTab}
            todayDate={todayDate}
            settings={settings}
            onBookingClick={setSelectedBooking}
            onTurnoverClick={setSelectedTurnover}
          />
        ) : (
          /* Clean fully functional alternate List View table with live status actions */
          <div className="absolute inset-0 p-2 sm:p-6 overflow-y-auto overflow-x-hidden str-scroller bg-[#fafafa]">
            <div className="w-full bg-white rounded-xl shadow-xs border border-[#eef0f8] overflow-hidden">
              <div className="bg-[#1a1d2e] px-3 py-3 sm:px-6 sm:py-4 flex justify-between items-center gap-3 text-white">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold uppercase tracking-wider">Reservation List</h3>
                  <p className="text-[10px] text-[#8a90a6] mt-0.5 font-medium truncate">Booking records sorted by check-in date</p>
                </div>
                <div className="text-[10px] sm:text-[11px] bg-[#4263eb] text-white px-2 sm:px-3 py-1 rounded-full font-bold whitespace-nowrap">
                  {filteredListBookings.length} bookings found
                </div>
              </div>

              {filteredListBookings.length === 0 ? (
                <div className="p-12 text-center text-[#8a90a6]">
                  <Search className="w-10 h-10 mx-auto text-[#c5cae9] mb-3" />
                  <p className="text-sm font-bold">No active reservations match your selected parameters.</p>
                  <p className="text-xs mt-1">Try resetting filters or searching with different keyphrases.</p>
                </div>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-[#eef0f8]">
                    {sortedListBookings.map((bk) => {
                      const nightsCount = bk.nights || nightsBetween(bk.start, bk.end);
                      const showEstimatedPayout = isRevenueEligibleBooking(bk) && bk.estPayout !== undefined;
                      const partyLabel = bk.source !== 'blocked'
                        ? `${bk.guests > 0 ? `${bk.guests} guests` : 'Not listed'}${bk.pets > 0 ? ` · ${bk.pets} pets` : ''}`
                        : 'Maintenance';
                      return (
                        <button
                          key={bk.id}
                          type="button"
                          onClick={() => setSelectedBooking(bk)}
                          className="w-full text-left p-3 bg-white hover:bg-[#fbfbff] transition-colors"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-black text-[13px] text-[#1a1a2e] truncate">{bk.guest}</span>
                                <span className={`shrink-0 text-[8px] font-extrabold uppercase px-1.5 py-0.5 rounded tracking-wider border ${bookingSourceClasses(bk.source)}`}>
                                  {bookingSourceLabel(bk.source)}
                                </span>
                              </div>
                              <div className="mt-1 text-[10px] font-bold text-[#6070b0] truncate">
                                {bk.start} to {bk.end} · {nightsCount}n
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-[11px] font-black text-[#4263eb]">
                                {showEstimatedPayout ? formatCurrency(bk.estPayout || 0) : 'No payout'}
                              </div>
                              <div className="text-[9px] font-black uppercase text-[#9aa0c8] mt-0.5">
                                Inspect
                              </div>
                            </div>
                          </div>
                          <div className="mt-2 grid grid-cols-[1fr_auto] gap-2 items-end">
                            <div className="min-w-0">
                              <div className="text-[10px] font-bold text-[#1a1a2e] truncate">{partyLabel}</div>
                              {bk.notes && (
                                <p className="text-[10px] text-[#8a90a6] truncate font-medium italic mt-0.5">
                                  "{bk.notes}"
                                </p>
                              )}
                            </div>
                            <span className="text-[9px] font-bold text-[#8a90a6] bg-[#f8f9ff] border border-[#eef0f8] px-2 py-1 rounded">
                              {bk.status}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="hidden md:block overflow-x-auto text-[11px] str-scroller">
                  <table className="w-full min-w-[860px] text-left border-collapse">
                    <thead>
                      <tr className="bg-[#f8f9ff] text-[#9aa0c8] uppercase font-bold border-b border-[#eef0f8]">
                        <th className="p-4 py-3">{renderResSortHeader('Guest / Action', 'guest')}</th>
                        <th className="p-4 py-3">{renderResSortHeader('Channel', 'source')}</th>
                        <th className="p-4 py-3">{renderResSortHeader('Dates', 'start')}</th>
                        <th className="p-4 py-3">{renderResSortHeader('Nights', 'nights')}</th>
                        <th className="p-4 py-3 text-center">{renderResSortHeader('Party Class', 'guests', 'justify-center w-full')}</th>
                        <th className="p-4 py-3 text-right">{renderResSortHeader('Est. Payout', 'estPayout', 'justify-end w-full')}</th>
                        <th className="p-4 py-3 text-right pr-6">Operations</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0f8] text-[#1a1a2e] font-medium">
                      {sortedListBookings.map((bk) => {
                        const nightsCount = bk.nights || nightsBetween(bk.start, bk.end);
                        const showEstimatedPayout = isRevenueEligibleBooking(bk) && bk.estPayout !== undefined;
                        return (
                          <tr key={bk.id} className="hover:bg-gray-50/70 transition-colors">
                            <td className="p-4 py-3.5">
                              <span 
                                onClick={() => setSelectedBooking(bk)}
                                className="font-bold hover:text-[#4263eb] hover:underline cursor-pointer"
                              >
                                {bk.guest}
                              </span>
                              {bk.notes && (
                                <p className="text-[10px] text-[#8a90a6] truncate font-medium max-w-[200px] italic mt-0.5">
                                  “{bk.notes}”
                                </p>
                              )}
                            </td>
                            <td className="p-4 py-3.5 select-none">
                              <span className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded tracking-wider border ${bookingSourceClasses(bk.source)}`}>
                                {bookingSourceLabel(bk.source)}
                              </span>
                            </td>
                            <td className="p-4 py-3.5 font-mono text-[#1a1a2e]">
                              {bk.start} → {bk.end}
                            </td>
                            <td className="p-4 py-3.5 font-bold">{nightsCount}n</td>
                            <td className="p-4 py-3.5 text-center text-[#555]">
                              {bk.source !== 'blocked' ? (
                                <span>{bk.guests > 0 ? `${bk.guests} g` : 'Not listed'} {bk.pets > 0 ? `· ${bk.pets}p` : ''}</span>
                              ) : (
                                <span className="text-[#8a90a6] font-semibold uppercase text-[10px]">Maintenance</span>
                              )}
                            </td>
                            <td className="p-4 py-3.5 text-right font-bold text-[#4263eb]">
                              {showEstimatedPayout ? formatCurrency(bk.estPayout || 0) : <span className="text-[#b0b4c8]">—</span>}
                            </td>
                            <td className="p-4 py-3.5 text-right select-none">
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => setSelectedBooking(bk)}
                                  className="px-2.5 py-1 bg-[#f0f2f8] hover:bg-[#e4e8f5] rounded-md font-bold text-[#6070b0] cursor-pointer"
                                  title="Inspect Details"
                                >
                                  Inspect
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </div>
          </div>
        )}

        {!isLoading && !usingLiveData && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#fafafa]">
            <div className="bg-white border border-[#eef0f8] rounded-xl shadow-sm max-w-md mx-4 p-6 text-center">
              <Database className="w-10 h-10 text-[#4263eb] mx-auto mb-3" />
              <h3 className="text-sm font-black text-[#1a1a2e] uppercase tracking-wider">Connect Google Sheets</h3>
              <p className="text-xs text-[#7080b0] mt-2 leading-relaxed">
                No reservation records are shown without a successful connection to the STR Command Center Sheet.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button onClick={() => setShowSettingsModal(true)} className="px-4 py-2 bg-[#4263eb] hover:bg-[#3b5bdb] text-white rounded-lg text-xs font-bold">
                  Connection Settings
                </button>
                <button onClick={handleResetData} className="px-4 py-2 border border-[#d4dcf8] bg-[#f8f9ff] hover:bg-[#eef1ff] text-[#4263eb] rounded-lg text-xs font-bold flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ZONE 6: Base footer occupancy rates percentages tracker and color legends */}
      {activeRoute === 'calendar' && (
        <Footer 
          bookings={bookings}
          todayDate={todayDate}
        />
      )}

      {selectedBooking && (
        <BookingDetailsModal
          booking={selectedBooking}
          turnovers={turnovers}
          tasks={tasks}
          calendarImports={calendarImports}
          canEditBookings={usingLiveData && hasWriteScope === true}
          onSave={handleEditBooking}
          onClose={() => setSelectedBooking(null)}
        />
      )}

      {selectedTurnover && (
        <TurnoverReadinessModal
          turnover={selectedTurnover}
          canWriteTurnovers={hasWriteScope === true}
          writeScopeKnown={hasWriteScope !== null}
          onSave={handleSaveTurnoverChecklist}
          onClose={() => setSelectedTurnover(null)}
        />
      )}

      {showAddBookingModal && (
        <AddManualBookingModal
          bookings={bookings}
          canWriteBookings={usingLiveData && hasWriteScope === true}
          onSave={handleCreateManualBooking}
          onClose={() => setShowAddBookingModal(false)}
        />
      )}

      {/* MODAL 3: Host Settings Config */}
      {showSettingsModal && (
        <SettingsModal 
          onClose={() => setShowSettingsModal(false)}
          settings={settings}
          warnings={warnings}
          loadedAt={loadedAt}
          onRefresh={handleResetData}
        />
      )}
    </div>
  );
}
