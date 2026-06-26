import React, { useMemo, useState } from 'react';
import { AlertTriangle, ExternalLink, ListFilter, Loader2, Pencil, Plus, Receipt, Save, Trash2, X } from 'lucide-react';
import { Booking, ExpenseEntry } from '../types';
import { formatCurrency } from '../bookingMetrics';
import { EXPENSE_CATEGORIES, ExpenseCreateInput, ExpenseEditInput, PAYMENT_METHODS } from '../operationsLogging';

function monthKey(date: string) {
  return date ? date.slice(0, 7) : '';
}

function currentMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

function currentYear() {
  return new Date().getFullYear();
}

function display(value: string | number | undefined) {
  return value !== undefined && value !== null && String(value).trim() !== '' ? String(value) : 'Not listed';
}

function formatAmount(value?: number) {
  return value === undefined ? 'Not listed' : formatCurrency(value);
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-[#eef0f8] rounded-lg px-4 py-3 shadow-xs flex items-center justify-between gap-3">
      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a90a6]">{label}</span>
      <div className="text-base font-black text-[#1a1a2e] text-right">{value}</div>
    </div>
  );
}

function AddExpenseModal({
  canWriteExpenses,
  expense,
  onSave,
  onClose
}: {
  canWriteExpenses: boolean;
  expense?: ExpenseEntry | null;
  onSave: (payload: ExpenseCreateInput | ExpenseEditInput) => Promise<void>;
  onClose: () => void;
}) {
  const isEditing = Boolean(expense);
  const [draft, setDraft] = useState<ExpenseCreateInput | ExpenseEditInput>(() => ({
    date: expense?.date || new Date().toISOString().slice(0, 10),
    vendor: expense?.vendor || '',
    category: expense?.category || EXPENSE_CATEGORIES[0],
    amount: expense?.amount === undefined ? '' : String(expense.amount),
    paymentMethod: expense?.paymentMethod || PAYMENT_METHODS[0],
    relatedBookingId: expense?.relatedBookingId || '',
    receiptLink: expense?.receiptLink || '',
    notes: expense?.notes || ''
  }));
  const [errors, setErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const updateDraft = (key: keyof ExpenseCreateInput, value: string) => {
    setDraft(current => ({ ...current, [key]: value }));
    setErrors([]);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canWriteExpenses || isSaving) return;
    setIsSaving(true);
    setErrors([]);
    try {
      await onSave(draft);
      onClose();
    } catch (error: any) {
      setErrors([error.message || 'Could not save the expense.']);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-2xl border border-[#e8e4da] w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="bg-[#1a1d2e] px-6 py-4 flex justify-between items-center text-white">
          <div className="flex items-center gap-3">
            <Receipt className="w-4 h-4 text-[#8899cc]" />
            <span className="text-sm font-bold tracking-tight uppercase">{isEditing ? 'Edit Expense' : 'Add Expense'}</span>
          </div>
          <button type="button" onClick={onClose} className="text-[#8a90a6] hover:text-white cursor-pointer p-1 transition-colors" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 bg-[#fafaf8]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="date" value={draft.date} onChange={event => updateDraft('date', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-mono outline-none" />
            <input value={draft.vendor} onChange={event => updateDraft('vendor', event.target.value)} placeholder="Vendor" className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none" />
            <select value={draft.category} onChange={event => updateDraft('category', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              {EXPENSE_CATEGORIES.map(category => <option key={category}>{category}</option>)}
            </select>
            <input inputMode="decimal" value={draft.amount} onChange={event => updateDraft('amount', event.target.value)} placeholder="Amount" className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-mono outline-none" />
            <select value={draft.paymentMethod} onChange={event => updateDraft('paymentMethod', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              {PAYMENT_METHODS.map(method => <option key={method}>{method}</option>)}
            </select>
            <input value={draft.relatedBookingId} onChange={event => updateDraft('relatedBookingId', event.target.value)} placeholder="Related Booking ID" className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-mono outline-none" />
            <input value={draft.receiptLink} onChange={event => updateDraft('receiptLink', event.target.value)} placeholder="Receipt Link" className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs outline-none" />
            <textarea value={draft.notes} onChange={event => updateDraft('notes', event.target.value)} placeholder="Notes" className="sm:col-span-2 bg-white border border-[#f0eee6] rounded p-3 text-xs min-h-[76px] resize-none outline-none" />
          </div>
          {!canWriteExpenses && (
            <div className="mt-4 bg-[#fff8e6] border border-[#f0d48a] p-3 rounded-lg flex items-start gap-2 text-xs text-[#7a5600] font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Reconnect Google Sheets to enable expense changes.</span>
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
          <button type="submit" disabled={!canWriteExpenses || isSaving} className="px-5 py-2 bg-[#4263eb] hover:bg-[#3b5bdb] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg flex items-center gap-1.5">
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {isEditing ? 'Save Changes' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function ExpensesPage({
  expenses,
  bookings,
  canWriteExpenses,
  onSave,
  onUpdate,
  onDelete
}: {
  expenses: ExpenseEntry[];
  bookings: Booking[];
  canWriteExpenses: boolean;
  onSave: (payload: ExpenseCreateInput) => Promise<void>;
  onUpdate: (expenseId: string, payload: ExpenseEditInput) => Promise<void>;
  onDelete: (expenseId: string) => Promise<void>;
}) {
  const [month, setMonth] = useState(currentMonthKey());
  const [category, setCategory] = useState('all');
  const [paymentMethod, setPaymentMethod] = useState('all');
  const [relatedBooking, setRelatedBooking] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseEntry | null>(null);
  const [deletingExpenseId, setDeletingExpenseId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const year = currentYear();

  const monthOptions = useMemo(() => {
    const months = new Set([currentMonthKey(), ...expenses.map(entry => monthKey(entry.date)).filter(Boolean)]);
    return [...months].sort().reverse();
  }, [expenses]);
  const categories = useMemo(() => [...new Set(expenses.map(entry => entry.category).filter(Boolean))].sort(), [expenses]);
  const paymentMethods = useMemo(() => [...new Set(expenses.map(entry => entry.paymentMethod).filter(Boolean))].sort(), [expenses]);

  const filteredExpenses = expenses.filter(entry => {
    if (month !== 'all' && monthKey(entry.date) !== month) return false;
    if (category !== 'all' && entry.category !== category) return false;
    if (paymentMethod !== 'all' && entry.paymentMethod !== paymentMethod) return false;
    if (relatedBooking !== 'all' && entry.relatedBookingId !== relatedBooking) return false;
    return true;
  });

  const monthEntries = expenses.filter(entry => monthKey(entry.date) === currentMonthKey());
  const yearEntries = expenses.filter(entry => entry.date.startsWith(String(year)));
  const sumAmount = (entries: ExpenseEntry[]) => entries.reduce((sum, entry) => sum + (entry.amount || 0), 0);

  const handleDelete = async (entry: ExpenseEntry) => {
    if (!canWriteExpenses || deletingExpenseId) return;
    const confirmed = window.confirm(`Delete expense ${entry.expenseId}? This removes the row from the Expenses tab.`);
    if (!confirmed) return;
    setActionError('');
    setDeletingExpenseId(entry.expenseId);
    try {
      await onDelete(entry.expenseId);
    } catch (error: any) {
      setActionError(error.message || 'Could not delete the expense.');
    } finally {
      setDeletingExpenseId(null);
    }
  };

  return (
    <div className="absolute inset-0 p-5 overflow-y-auto bg-[#fafafa]">
      <div className="max-w-7xl mx-auto flex flex-col gap-3">
        <div className="bg-[#1a1d2e] text-white px-5 py-4 rounded-xl border border-[#252a48] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#4263eb] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black uppercase tracking-wider">Expenses</h2>
              <p className="text-[10px] text-[#8a90a6] mt-0.5 font-medium">Operational costs, receipt references, and booking context</p>
            </div>
          </div>
          <button type="button" onClick={() => setShowAdd(true)} className="px-3 py-2 bg-[#4263eb] hover:bg-[#3b5bdb] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95">
            <Plus className="w-3.5 h-3.5" />
            Add Expense
          </button>
        </div>

        {actionError && (
          <div className="bg-[#fff5f5] border border-[#ffc9c9] p-3 rounded-lg flex items-start gap-2 text-xs text-[#ff6b6b] font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <StatCard label="Expenses this month" value={formatCurrency(sumAmount(monthEntries))} />
          <StatCard label="Expenses this year" value={formatCurrency(sumAmount(yearEntries))} />
        </div>

        <div className="bg-white border border-[#eef0f8] rounded-lg shadow-xs px-2.5 py-1.5">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 shrink-0 w-[68px]">
              <ListFilter className="w-3 h-3 text-[#4263eb]" />
              <span className="text-[9px] font-bold text-[#c47a3a] uppercase tracking-wider">Filters</span>
            </div>
            <div className="grid grid-cols-[0.75fr_1fr_1.1fr_1fr] gap-1.5 flex-1 min-w-0">
              <select value={month} onChange={event => setMonth(event.target.value)} className="bg-[#fafaf8] border border-[#f0eee6] rounded px-2 py-1 text-[11px] font-bold outline-none min-w-0">
                <option value="all">All months</option>
                {monthOptions.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
              <select value={category} onChange={event => setCategory(event.target.value)} className="bg-[#fafaf8] border border-[#f0eee6] rounded px-2 py-1 text-[11px] font-bold outline-none min-w-0">
                <option value="all">All categories</option>
                {categories.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
              <select value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)} className="bg-[#fafaf8] border border-[#f0eee6] rounded px-2 py-1 text-[11px] font-bold outline-none min-w-0">
                <option value="all">All payment methods</option>
                {paymentMethods.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
              <select value={relatedBooking} onChange={event => setRelatedBooking(event.target.value)} className="bg-[#fafaf8] border border-[#f0eee6] rounded px-2 py-1 text-[11px] font-bold outline-none min-w-0">
                <option value="all">All bookings</option>
                {[...new Set([...expenses.map(entry => entry.relatedBookingId), ...bookings.map(booking => booking.id)].filter(Boolean))].sort().map(value => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#eef0f8] rounded-xl shadow-xs overflow-x-auto">
          <table className="w-full min-w-[980px] text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#f8f9ff] text-[#9aa0c8] uppercase font-bold border-b border-[#eef0f8]">
                <th className="p-3">Date</th>
                <th className="p-3">Vendor</th>
                <th className="p-3">Category</th>
                <th className="p-3 text-right">Amount</th>
                <th className="p-3">Payment method</th>
                <th className="p-3">Related booking</th>
                <th className="p-3">Receipt</th>
                <th className="p-3">Notes</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef0f8] text-[#1a1a2e] font-medium">
              {filteredExpenses.length === 0 ? (
                <tr><td colSpan={9} className="p-8 text-center text-[#8a90a6] font-semibold">No expenses match the selected filters.</td></tr>
              ) : filteredExpenses.map(entry => (
                <tr key={`${entry.expenseId}-${entry.rowIndex}`} className="hover:bg-gray-50/70">
                  <td className="p-3 font-mono">{display(entry.date)}</td>
                  <td className="p-3 font-bold">{display(entry.vendor)}</td>
                  <td className="p-3">{display(entry.category)}</td>
                  <td className="p-3 text-right font-mono font-bold">{formatAmount(entry.amount)}</td>
                  <td className="p-3">{display(entry.paymentMethod)}</td>
                  <td className="p-3 font-mono">{display(entry.relatedBookingId)}</td>
                  <td className="p-3">
                    {entry.receiptLink ? (
                      <a href={entry.receiptLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#4263eb] hover:underline font-bold">
                        Open <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : 'Not listed'}
                  </td>
                  <td className="p-3 max-w-[220px] truncate">{display(entry.notes)}</td>
                  <td className="p-3">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActionError('');
                          setEditingExpense(entry);
                        }}
                        disabled={!canWriteExpenses}
                        className="p-1.5 rounded border border-[#e4e7f5] text-[#4263eb] hover:bg-[#f8f9ff] disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Edit expense"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(entry)}
                        disabled={!canWriteExpenses || deletingExpenseId === entry.expenseId}
                        className="p-1.5 rounded border border-[#ffe0e0] text-[#ff6b6b] hover:bg-[#fff5f5] disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Delete expense"
                      >
                        {deletingExpenseId === entry.expenseId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {showAdd && <AddExpenseModal canWriteExpenses={canWriteExpenses} onSave={onSave} onClose={() => setShowAdd(false)} />}
      {editingExpense && (
        <AddExpenseModal
          canWriteExpenses={canWriteExpenses}
          expense={editingExpense}
          onSave={payload => onUpdate(editingExpense.expenseId, payload)}
          onClose={() => setEditingExpense(null)}
        />
      )}
    </div>
  );
}
