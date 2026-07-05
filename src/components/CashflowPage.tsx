import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, Banknote, CreditCard, Loader2, Pencil, Plus, Save, Search, Sparkles, Trash2, X } from 'lucide-react';
import { Booking, ExpenseEntry, LedgerEntry } from '../types';
import { BUSINESS_CREDIT_CARD, CAPITAL_ONE_CHECKING, CASHFLOW_LEDGER_ACCOUNTS, CashflowLedgerAccount, calculateCashflowReport, getCashflowPeriodOptions, normalizeLedgerAccount } from '../cashflow';
import { LEDGER_ACCOUNTS, LEDGER_STATUSES, LEDGER_TRANSACTION_TYPES, LedgerCreateInput, LedgerEditInput } from '../operationsLogging';
import { formatCurrency } from '../bookingMetrics';

function formatAmount(value?: number) {
  return value === undefined ? '' : formatCurrency(value);
}

function formatLedgerCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

function ledgerTabLabel(account: CashflowLedgerAccount) {
  if (account === CAPITAL_ONE_CHECKING) return 'CapitalOne';
  if (account === BUSINESS_CREDIT_CARD) return 'Credit Card';
  return 'RBFCU';
}

function LedgerSelector({
  selectedLedger,
  onChange
}: {
  selectedLedger: CashflowLedgerAccount;
  onChange: (account: CashflowLedgerAccount) => void;
}) {
  return (
    <div className="grid grid-cols-3 bg-[#f0f2f8] rounded-full p-0.5 select-none transition-all shadow-sm flex-shrink-0">
      {CASHFLOW_LEDGER_ACCOUNTS.map((account) => {
        const isActive = selectedLedger === account;
        return (
          <button
            key={account}
            type="button"
            onClick={() => onChange(account)}
            className={`px-2 sm:px-4 py-1 rounded-full text-[11px] sm:text-xs font-semibold cursor-pointer transition-all duration-150 min-w-0 truncate ${
              isActive
                ? 'bg-[#4263eb] text-white shadow-sm font-bold'
                : 'text-[#8a90a6] hover:text-[#1a1a2e] bg-transparent'
            }`}
            title={account}
          >
            {ledgerTabLabel(account)}
          </button>
        );
      })}
    </div>
  );
}

function CashflowStat({
  label,
  value,
  icon: Icon,
  tone = 'default',
  onClick,
  active = false
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'default' | 'positive' | 'negative';
  onClick?: () => void;
  active?: boolean;
}) {
  const valueClass = tone === 'positive'
    ? 'text-[#2d7e5c]'
    : tone === 'negative'
      ? 'text-[#d94848]'
      : 'text-[#1a1a2e]';
  const content = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a90a6] truncate">{label}</span>
        <Icon className="w-4 h-4 text-[#4263eb] shrink-0" />
      </div>
      <div className={`mt-2 text-xl font-black tracking-tight ${valueClass}`}>{value}</div>
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`bg-white border rounded-lg p-4 shadow-xs min-w-0 text-left cursor-pointer transition-colors active:scale-[0.99] ${
          active ? 'border-[#4263eb] bg-[#f8f9ff]' : 'border-[#eef0f8] hover:border-[#cfd7ff] hover:bg-[#fbfbff]'
        }`}
      >
        {content}
      </button>
    );
  }
  return (
    <div className="bg-white border border-[#eef0f8] rounded-lg p-4 shadow-xs min-w-0">
      {content}
    </div>
  );
}

function SuggestionsDrawer({
  suggestions,
  canWriteLedger,
  onReview,
  onConfirm,
  onClose
}: {
  suggestions: ReturnType<typeof calculateCashflowReport>['suggestions'];
  canWriteLedger: boolean;
  onReview: (payload: LedgerCreateInput) => void;
  onConfirm: (payload: LedgerCreateInput) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-5 pointer-events-none">
      <div className="max-w-4xl mx-auto bg-white border border-[#dfe3f7] rounded-xl shadow-2xl overflow-hidden pointer-events-auto">
        <div className="bg-[#1a1d2e] text-white px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider">Suggested Transactions</h3>
            <p className="text-[10px] text-[#8a90a6] mt-0.5">{suggestions.length} open suggestions for the selected period</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[#8a90a6] hover:text-white" title="Close suggestions">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="max-h-[48vh] overflow-y-auto divide-y divide-[#eef0f8]">
          {suggestions.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#8a90a6] font-semibold">No unconfirmed booking or expense suggestions for this period.</p>
          ) : suggestions.map(suggestion => (
            <div key={suggestion.suggestionId} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-black text-[#1a1a2e] truncate">{suggestion.label}</div>
                  <div className="mt-1 text-[10px] font-bold text-[#8a90a6] uppercase tracking-wider truncate">
                    {suggestion.payload.type} · {suggestion.payload.date}
                  </div>
                  <p className="mt-1 text-[11px] text-[#7080b0] font-medium">{suggestion.reason}</p>
                </div>
                <div className="text-xs font-black text-[#4263eb] shrink-0">
                  {suggestion.payload.inflow ? formatCurrency(Number(suggestion.payload.inflow)) : formatCurrency(Number(suggestion.payload.outflow || 0))}
                </div>
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={() => onReview(suggestion.payload as LedgerCreateInput)} disabled={!canWriteLedger} className="px-3 py-1.5 border border-[#dfe3f7] text-[#4263eb] rounded text-[10px] font-black uppercase tracking-wider disabled:opacity-40">
                  Review
                </button>
                <button type="button" onClick={() => onConfirm(suggestion.payload as LedgerCreateInput)} disabled={!canWriteLedger} className="px-3 py-1.5 bg-[#4263eb] text-white rounded text-[10px] font-black uppercase tracking-wider disabled:opacity-40">
                  Confirm
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface RelatedRecordOption {
  id: string;
  label: string;
}

function RelatedRecordSearchSelect({
  value,
  options,
  emptyLabel,
  searchPlaceholder,
  onChange
}: {
  value: string;
  options: RelatedRecordOption[];
  emptyLabel: string;
  searchPlaceholder: string;
  onChange: (value: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selectedOption = options.find(option => option.id === value);
  const displayValue = isOpen ? query : selectedOption?.label || value || '';
  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions = normalizedQuery
    ? options.filter(option => `${option.label} ${option.id}`.toLowerCase().includes(normalizedQuery)).slice(0, 40)
    : options.slice(0, 40);
  const showClearOption = !normalizedQuery || emptyLabel.toLowerCase().includes(normalizedQuery);

  const closePicker = () => {
    setIsOpen(false);
    setQuery('');
  };

  const selectValue = (nextValue: string) => {
    onChange(nextValue);
    closePicker();
  };

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          closePicker();
        }
      }}
    >
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9aa0c8] pointer-events-none" />
        <input
          value={displayValue}
          onFocus={() => {
            setIsOpen(true);
            setQuery('');
          }}
          onChange={event => {
            setIsOpen(true);
            setQuery(event.target.value);
          }}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              event.preventDefault();
              closePicker();
            }
            if (event.key === 'Enter' && isOpen) {
              event.preventDefault();
              if (filteredOptions[0]) {
                selectValue(filteredOptions[0].id);
              } else if (showClearOption) {
                selectValue('');
              }
            }
          }}
          placeholder={value ? searchPlaceholder : emptyLabel}
          className="w-full bg-white border border-[#f0eee6] rounded p-2.5 pl-8 text-xs font-bold outline-none focus:border-[#4263eb] focus:ring-1 focus:ring-[#4263eb]"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
        />
      </div>
      {isOpen && (
        <div className="absolute z-50 mt-1 w-full max-h-56 overflow-y-auto bg-white border border-[#dfe3f7] rounded-lg shadow-xl py-1">
          {showClearOption && (
            <button
              type="button"
              onMouseDown={event => event.preventDefault()}
              onClick={() => selectValue('')}
              className={`w-full text-left px-3 py-2 text-xs font-bold hover:bg-[#f8f9ff] ${value === '' ? 'text-[#4263eb]' : 'text-[#1a1a2e]'}`}
            >
              {emptyLabel}
            </button>
          )}
          {filteredOptions.map(option => (
            <button
              key={option.id}
              type="button"
              onMouseDown={event => event.preventDefault()}
              onClick={() => selectValue(option.id)}
              className={`w-full text-left px-3 py-2 text-xs leading-snug hover:bg-[#f8f9ff] ${option.id === value ? 'text-[#4263eb] font-black' : 'text-[#1a1a2e] font-semibold'}`}
            >
              {option.label}
            </button>
          ))}
          {filteredOptions.length === 0 && !showClearOption && (
            <div className="px-3 py-3 text-xs font-semibold text-[#8a90a6]">No matches found.</div>
          )}
        </div>
      )}
    </div>
  );
}

function LedgerModal({
  canWriteLedger,
  bookings,
  expenses,
  entry,
  initialPayload,
  onSave,
  onClose
}: {
  canWriteLedger: boolean;
  bookings: Booking[];
  expenses: ExpenseEntry[];
  entry?: LedgerEntry | null;
  initialPayload?: Partial<LedgerCreateInput>;
  onSave: (payload: LedgerCreateInput | LedgerEditInput) => Promise<void>;
  onClose: () => void;
}) {
  const isEditing = Boolean(entry);
  const [draft, setDraft] = useState<LedgerCreateInput | LedgerEditInput>(() => ({
    date: entry?.date || initialPayload?.date || new Date().toISOString().slice(0, 10),
    account: entry?.account ? normalizeLedgerAccount(entry.account) : (initialPayload?.account || LEDGER_ACCOUNTS[0]),
    type: entry?.type || initialPayload?.type || LEDGER_TRANSACTION_TYPES[0],
    description: entry?.description || initialPayload?.description || '',
    inflow: entry?.inflow === undefined ? (initialPayload?.inflow || '') : String(entry.inflow),
    outflow: entry?.outflow === undefined ? (initialPayload?.outflow || '') : String(entry.outflow),
    relatedBookingId: entry?.relatedBookingId || initialPayload?.relatedBookingId || '',
    relatedExpenseId: entry?.relatedExpenseId || initialPayload?.relatedExpenseId || '',
    transferAccount: entry?.transferAccount ? normalizeLedgerAccount(entry.transferAccount) : (initialPayload?.transferAccount || ''),
    status: entry?.status || initialPayload?.status || 'confirmed',
    notes: entry?.notes || initialPayload?.notes || ''
  }));
  const [errors, setErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const bookingOptions = useMemo(() => {
    return [...bookings]
      .filter(booking => booking.id)
      .sort((a, b) => (b.start || '').localeCompare(a.start || '') || a.guest.localeCompare(b.guest))
      .map(booking => ({
        id: booking.id,
        label: `${booking.guest || 'Unnamed guest'} · ${booking.start || 'No check-in'} · ${booking.id}`
      }));
  }, [bookings]);
  const expenseOptions = useMemo(() => {
    return [...expenses]
      .filter(expense => expense.expenseId)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.vendor.localeCompare(b.vendor))
      .map(expense => ({
        id: expense.expenseId,
        label: `${expense.vendor || 'Unnamed expense'} · ${expense.date || 'No date'} · ${expense.amount !== undefined ? formatCurrency(expense.amount) : 'No amount'} · ${expense.expenseId}`
      }));
  }, [expenses]);
  const relatedBookingId = String(draft.relatedBookingId || '');
  const relatedExpenseId = String(draft.relatedExpenseId || '');

  const updateDraft = (key: keyof LedgerCreateInput, value: string) => {
    setDraft(current => ({ ...current, [key]: value }));
    setErrors([]);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canWriteLedger || isSaving) return;
    setIsSaving(true);
    setErrors([]);
    try {
      await onSave(draft);
      onClose();
    } catch (error: any) {
      setErrors([error.message || 'Could not save the ledger transaction.']);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-2xl border border-[#e8e4da] w-full max-w-3xl overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="bg-[#1a1d2e] px-6 py-4 flex justify-between items-center text-white">
          <div className="flex items-center gap-3">
            <Banknote className="w-4 h-4 text-[#8899cc]" />
            <span className="text-sm font-bold tracking-tight uppercase">{isEditing ? 'Edit Transaction' : 'Add Transaction'}</span>
          </div>
          <button type="button" onClick={onClose} className="text-[#8a90a6] hover:text-white cursor-pointer p-1 transition-colors" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 bg-[#fafaf8]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="date" value={draft.date} onChange={event => updateDraft('date', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-mono outline-none" />
            <select value={draft.account} onChange={event => updateDraft('account', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              {LEDGER_ACCOUNTS.map(account => <option key={account}>{account}</option>)}
            </select>
            <select value={draft.type} onChange={event => updateDraft('type', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              {LEDGER_TRANSACTION_TYPES.map(type => <option key={type}>{type}</option>)}
            </select>
            <select value={draft.status} onChange={event => updateDraft('status', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              {LEDGER_STATUSES.map(status => <option key={status}>{status}</option>)}
            </select>
            <input value={draft.description} onChange={event => updateDraft('description', event.target.value)} placeholder="Description" className="sm:col-span-2 bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none" />
            <input inputMode="decimal" value={draft.inflow} onChange={event => updateDraft('inflow', event.target.value)} placeholder="Inflow" className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-mono outline-none" />
            <input inputMode="decimal" value={draft.outflow} onChange={event => updateDraft('outflow', event.target.value)} placeholder="Outflow" className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-mono outline-none" />
            <RelatedRecordSearchSelect
              value={relatedBookingId}
              options={relatedBookingId && !bookingOptions.some(option => option.id === relatedBookingId) ? [{ id: relatedBookingId, label: relatedBookingId }, ...bookingOptions] : bookingOptions}
              emptyLabel="No related booking"
              searchPlaceholder="Search bookings..."
              onChange={value => updateDraft('relatedBookingId', value)}
            />
            <RelatedRecordSearchSelect
              value={relatedExpenseId}
              options={relatedExpenseId && !expenseOptions.some(option => option.id === relatedExpenseId) ? [{ id: relatedExpenseId, label: relatedExpenseId }, ...expenseOptions] : expenseOptions}
              emptyLabel="No related expense"
              searchPlaceholder="Search expenses..."
              onChange={value => updateDraft('relatedExpenseId', value)}
            />
            <select value={draft.transferAccount} onChange={event => updateDraft('transferAccount', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              <option value="">No transfer account</option>
              {LEDGER_ACCOUNTS.map(account => <option key={account}>{account}</option>)}
            </select>
            <textarea value={draft.notes} onChange={event => updateDraft('notes', event.target.value)} placeholder="Notes" className="sm:col-span-2 bg-white border border-[#f0eee6] rounded p-3 text-xs min-h-[72px] resize-none outline-none" />
          </div>
          {!canWriteLedger && (
            <div className="mt-4 bg-[#fff8e6] border border-[#f0d48a] p-3 rounded-lg flex items-start gap-2 text-xs text-[#7a5600] font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Reconnect Google Sheets to enable ledger changes.</span>
            </div>
          )}
          {errors.length > 0 && (
            <div className="mt-4 bg-[#fff5f5] border border-[#ffc9c9] p-3 rounded-lg flex items-start gap-2 text-xs text-[#ff6b6b] font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errors.join(' ')}</span>
            </div>
          )}
        </div>
        <div className="px-6 py-4 bg-[#f1efe8] border-t border-[#e8e4da] flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={isSaving} className="px-5 py-2 border border-gray-300 text-xs text-[#555] font-bold bg-white hover:bg-gray-100 disabled:opacity-50 rounded-lg cursor-pointer">Cancel</button>
          <button type="submit" disabled={!canWriteLedger || isSaving} className="px-5 py-2 bg-[#4263eb] hover:bg-[#3b5bdb] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg flex items-center gap-1.5">
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save
          </button>
        </div>
      </form>
    </div>
  );
}

export default function CashflowPage({
  ledger,
  bookings,
  expenses,
  canWriteLedger,
  onSave,
  onUpdate,
  onDelete
}: {
  ledger: LedgerEntry[];
  bookings: Booking[];
  expenses: ExpenseEntry[];
  canWriteLedger: boolean;
  onSave: (payload: LedgerCreateInput) => Promise<void>;
  onUpdate: (transactionId: string, payload: LedgerEditInput) => Promise<void>;
  onDelete: (transactionId: string) => Promise<void>;
}) {
  const periodOptions = useMemo(() => getCashflowPeriodOptions(ledger, bookings, expenses), [ledger, bookings, expenses]);
  const [period, setPeriod] = useState('all');
  const [selectedLedger, setSelectedLedger] = useState<CashflowLedgerAccount>(CAPITAL_ONE_CHECKING);
  const [status, setStatus] = useState('confirmed');
  const [showAdd, setShowAdd] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [suggestionPayload, setSuggestionPayload] = useState<Partial<LedgerCreateInput> | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const selectedPeriod = periodOptions.some(option => option.value === period) ? period : periodOptions[0]?.value || 'all';
  const report = useMemo(() => calculateCashflowReport(ledger, bookings, expenses, selectedPeriod), [ledger, bookings, expenses, selectedPeriod]);

  const filteredRows = report.ledgerRows.filter(({ entry, ledgerAccount }) => {
    if (ledgerAccount !== selectedLedger) return false;
    if (status !== 'all' && entry.status !== status) return false;
    return true;
  });

  const handleDelete = async (entry: LedgerEntry) => {
    if (!canWriteLedger || deletingId) return;
    const confirmed = window.confirm(`Delete ledger transaction ${entry.transactionId}? This removes the row from the Ledger tab.`);
    if (!confirmed) return;
    setActionError('');
    setDeletingId(entry.transactionId);
    try {
      await onDelete(entry.transactionId);
    } catch (error: any) {
      setActionError(error.message || 'Could not delete the transaction.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmSuggestion = async (payload: LedgerCreateInput) => {
    setActionError('');
    try {
      await onSave(payload);
    } catch (error: any) {
      setActionError(error.message || 'Could not confirm the suggestion.');
    }
  };

  const handleReviewSuggestion = (payload: LedgerCreateInput) => {
    setSuggestionPayload(payload);
    setShowSuggestions(false);
  };

  return (
    <div className="absolute inset-0 p-3 sm:p-5 overflow-y-auto bg-[#fafafa] str-scroller">
      <div className="max-w-7xl mx-auto flex flex-col gap-4">
        <div className="bg-[#1a1d2e] text-white px-4 sm:px-5 py-4 rounded-xl border border-[#252a48] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#4263eb] flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black uppercase tracking-wider">Cashflow</h2>
              <p className="text-[10px] text-[#8a90a6] mt-0.5 font-medium">Confirmed ledger balances and suggested cash movements</p>
            </div>
          </div>
          <button type="button" onClick={() => setShowAdd(true)} className="px-3 py-2 bg-[#4263eb] hover:bg-[#3b5bdb] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95">
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        {actionError && (
          <div className="bg-[#fff5f5] border border-[#ffc9c9] p-3 rounded-lg flex items-start gap-2 text-xs text-[#ff6b6b] font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <CashflowStat icon={Banknote} label="CapitalOne Checking" value={formatCurrency(report.capitalOneBalance)} tone={report.capitalOneBalance >= 0 ? 'positive' : 'negative'} />
          <CashflowStat icon={Banknote} label="RBFCU Checking" value={formatCurrency(report.rbfcuBalance)} tone={report.rbfcuBalance >= 0 ? 'positive' : 'negative'} />
          <CashflowStat icon={CreditCard} label="Card Balance Owed" value={formatCurrency(report.creditCardBalance)} tone={report.creditCardBalance <= 0 ? 'positive' : 'negative'} />
          <CashflowStat icon={report.periodNet >= 0 ? ArrowUpCircle : ArrowDownCircle} label={`${report.periodLabel} Net`} value={formatCurrency(report.periodNet)} tone={report.periodNet >= 0 ? 'positive' : 'negative'} />
          <CashflowStat
            icon={Sparkles}
            label="Suggestions"
            value={String(report.suggestions.length)}
            onClick={() => setShowSuggestions(current => !current)}
            active={showSuggestions}
          />
        </div>

        <div className="bg-white border border-[#eef0f8] rounded-lg shadow-xs p-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <LedgerSelector selectedLedger={selectedLedger} onChange={setSelectedLedger} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 lg:w-[420px]">
            <select value={selectedPeriod} onChange={event => setPeriod(event.target.value)} className="bg-[#fafaf8] border border-[#f0eee6] rounded px-2 py-1.5 text-[11px] font-bold outline-none min-w-0">
              {periodOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <select value={status} onChange={event => setStatus(event.target.value)} className="bg-[#fafaf8] border border-[#f0eee6] rounded px-2 py-1.5 text-[11px] font-bold outline-none min-w-0">
              <option value="all">All statuses</option>
              {LEDGER_STATUSES.map(value => <option key={value}>{value}</option>)}
            </select>
          </div>
        </div>

        <div className="bg-white border border-[#eef0f8] rounded-lg shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-[#eef0f8] flex items-center justify-between gap-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#1a1a2e]">{ledgerTabLabel(selectedLedger)} Ledger</h3>
            <span className="text-[10px] font-bold text-[#8a90a6]">{filteredRows.length} rows</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[820px]">
              <thead className="bg-[#f8f9ff] text-[10px] text-[#8a90a6] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-2 font-black">Date</th>
                  <th className="px-4 py-2 font-black">Description</th>
                  <th className="px-4 py-2 font-black">Account</th>
                  <th className="px-4 py-2 font-black">Category</th>
                  <th className="px-4 py-2 font-black text-right">Amount</th>
                  <th className="px-4 py-2 font-black text-right">Running Balance</th>
                  <th className="px-4 py-2 font-black text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef0f8] text-xs">
                {filteredRows.length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center text-[#8a90a6] font-semibold">No ledger transactions match the selected filters.</td></tr>
                ) : filteredRows.map(({ entry, ledgerAmount, ledgerRunningBalance }) => (
                  <tr key={entry.transactionId} className="hover:bg-[#fbfbff]">
                    <td className="px-4 py-3 font-mono text-[#6070b0]">{entry.date}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#1a1a2e]">{entry.description}</div>
                      <div className="text-[10px] font-bold text-[#9aa0c8] uppercase tracking-wider">{entry.status}</div>
                    </td>
                    <td className="px-4 py-3 font-bold">{normalizeLedgerAccount(entry.account)}</td>
                    <td className="px-4 py-3 font-bold text-[#6070b0]">{entry.type}</td>
                    <td className={`px-4 py-3 text-right font-black ${ledgerAmount >= 0 ? 'text-[#2d7e5c]' : 'text-[#d94848]'}`}>{formatLedgerCurrency(ledgerAmount)}</td>
                    <td className="px-4 py-3 text-right font-black">{formatLedgerCurrency(ledgerRunningBalance)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => setEditingEntry(entry)} disabled={!canWriteLedger} className="p-1.5 rounded border border-[#eef0f8] text-[#4263eb] hover:bg-[#f8f9ff] disabled:opacity-40">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDelete(entry)} disabled={!canWriteLedger || deletingId === entry.transactionId} className="p-1.5 rounded border border-[#eef0f8] text-[#ff6b6b] hover:bg-[#fff5f5] disabled:opacity-40">
                          {deletingId === entry.transactionId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showAdd && <LedgerModal canWriteLedger={canWriteLedger} bookings={bookings} expenses={expenses} onSave={onSave} onClose={() => setShowAdd(false)} />}
      {editingEntry && (
        <LedgerModal
          canWriteLedger={canWriteLedger}
          bookings={bookings}
          expenses={expenses}
          entry={editingEntry}
          onSave={payload => onUpdate(editingEntry.transactionId, payload)}
          onClose={() => setEditingEntry(null)}
        />
      )}
      {suggestionPayload && (
        <LedgerModal
          canWriteLedger={canWriteLedger}
          bookings={bookings}
          expenses={expenses}
          initialPayload={suggestionPayload}
          onSave={onSave}
          onClose={() => setSuggestionPayload(null)}
        />
      )}
      {showSuggestions && (
        <SuggestionsDrawer
          suggestions={report.suggestions}
          canWriteLedger={canWriteLedger}
          onReview={handleReviewSuggestion}
          onConfirm={handleConfirmSuggestion}
          onClose={() => setShowSuggestions(false)}
        />
      )}
    </div>
  );
}
