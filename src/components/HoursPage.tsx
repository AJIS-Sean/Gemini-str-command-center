import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, ListFilter, Loader2, Plus, Save, X } from 'lucide-react';
import { Booking, HourEntry, Task } from '../types';
import { HOUR_CATEGORIES, HoursCreateInput } from '../operationsLogging';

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

function formatHours(value?: number) {
  if (value === undefined) return 'Not listed';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
}

function mostCommon(values: string[]) {
  const counts = new Map<string, number>();
  values.filter(Boolean).forEach(value => counts.set(value, (counts.get(value) || 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Not listed';
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-[#eef0f8] rounded-lg p-4 shadow-xs">
      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a90a6]">{label}</span>
      <div className="mt-1 text-lg font-black text-[#1a1a2e]">{value}</div>
    </div>
  );
}

function AddHoursModal({
  canWriteHours,
  onSave,
  onClose
}: {
  canWriteHours: boolean;
  onSave: (payload: HoursCreateInput) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<HoursCreateInput>({
    date: new Date().toISOString().slice(0, 10),
    person: 'Sean',
    category: HOUR_CATEGORIES[0],
    hours: '',
    relatedBookingId: '',
    relatedTaskId: '',
    description: '',
    notes: ''
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const updateDraft = (key: keyof HoursCreateInput, value: string) => {
    setDraft(current => ({ ...current, [key]: value }));
    setErrors([]);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canWriteHours || isSaving) return;
    setIsSaving(true);
    setErrors([]);
    try {
      await onSave(draft);
      onClose();
    } catch (error: any) {
      setErrors([error.message || 'Could not save the hours entry.']);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-2xl border border-[#e8e4da] w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="bg-[#1a1d2e] px-6 py-4 flex justify-between items-center text-white">
          <div className="flex items-center gap-3">
            <Clock className="w-4 h-4 text-[#8899cc]" />
            <span className="text-sm font-bold tracking-tight uppercase">Add Hours</span>
          </div>
          <button type="button" onClick={onClose} className="text-[#8a90a6] hover:text-white cursor-pointer p-1 transition-colors" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 bg-[#fafaf8]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="date" value={draft.date} onChange={event => updateDraft('date', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-mono outline-none" />
            <select value={draft.person} onChange={event => updateDraft('person', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              <option>Sean</option>
              <option>Anneza</option>
            </select>
            <select value={draft.category} onChange={event => updateDraft('category', event.target.value)} className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              {HOUR_CATEGORIES.map(category => <option key={category}>{category}</option>)}
            </select>
            <input inputMode="decimal" value={draft.hours} onChange={event => updateDraft('hours', event.target.value)} placeholder="Hours, e.g. 0.5" className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-mono outline-none" />
            <input value={draft.relatedBookingId} onChange={event => updateDraft('relatedBookingId', event.target.value)} placeholder="Related Booking ID" className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-mono outline-none" />
            <input value={draft.relatedTaskId} onChange={event => updateDraft('relatedTaskId', event.target.value)} placeholder="Related Task ID" className="bg-white border border-[#f0eee6] rounded p-2.5 text-xs font-mono outline-none" />
            <input value={draft.description} onChange={event => updateDraft('description', event.target.value)} placeholder="Description" className="sm:col-span-2 bg-white border border-[#f0eee6] rounded p-2.5 text-xs outline-none" />
            <textarea value={draft.notes} onChange={event => updateDraft('notes', event.target.value)} placeholder="Notes" className="sm:col-span-2 bg-white border border-[#f0eee6] rounded p-3 text-xs min-h-[76px] resize-none outline-none" />
          </div>
          {!canWriteHours && (
            <div className="mt-4 bg-[#fff8e6] border border-[#f0d48a] p-3 rounded-lg flex items-start gap-2 text-xs text-[#7a5600] font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Reconnect Google Sheets to enable hours logging.</span>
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
          <button type="submit" disabled={!canWriteHours || isSaving} className="px-5 py-2 bg-[#4263eb] hover:bg-[#3b5bdb] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg flex items-center gap-1.5">
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save
          </button>
        </div>
      </form>
    </div>
  );
}

export default function HoursPage({
  hours,
  bookings,
  tasks,
  canWriteHours,
  onSave
}: {
  hours: HourEntry[];
  bookings: Booking[];
  tasks: Task[];
  canWriteHours: boolean;
  onSave: (payload: HoursCreateInput) => Promise<void>;
}) {
  const [month, setMonth] = useState(currentMonthKey());
  const [person, setPerson] = useState('all');
  const [category, setCategory] = useState('all');
  const [related, setRelated] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const year = currentYear();

  const monthOptions = useMemo(() => {
    const months = new Set([currentMonthKey(), ...hours.map(entry => monthKey(entry.date)).filter(Boolean)]);
    return [...months].sort().reverse();
  }, [hours]);
  const categories = useMemo(() => [...new Set(hours.map(entry => entry.category).filter(Boolean))].sort(), [hours]);
  const relatedOptions = useMemo(() => [...new Set(hours.flatMap(entry => [entry.relatedBookingId, entry.relatedTaskId]).filter(Boolean))].sort(), [hours]);

  const filteredHours = hours.filter(entry => {
    if (month !== 'all' && monthKey(entry.date) !== month) return false;
    if (person !== 'all' && entry.person !== person) return false;
    if (category !== 'all' && entry.category !== category) return false;
    if (related !== 'all' && entry.relatedBookingId !== related && entry.relatedTaskId !== related) return false;
    return true;
  });

  const monthEntries = hours.filter(entry => monthKey(entry.date) === currentMonthKey());
  const yearEntries = hours.filter(entry => entry.date.startsWith(String(year)));
  const sumHours = (entries: HourEntry[]) => entries.reduce((sum, entry) => sum + (entry.hours || 0), 0);

  return (
    <div className="absolute inset-0 p-3 sm:p-5 overflow-y-auto bg-[#fafafa]">
      <div className="max-w-7xl mx-auto flex flex-col gap-4">
        <div className="bg-[#1a1d2e] text-white px-4 sm:px-5 py-4 rounded-xl border border-[#252a48] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#4263eb] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black uppercase tracking-wider">Hours</h2>
              <p className="text-[10px] text-[#8a90a6] mt-0.5 font-medium">Owner/operator participation for Sean and Anneza</p>
            </div>
          </div>
          <button type="button" onClick={() => setShowAdd(true)} className="px-3 py-2 bg-[#4263eb] hover:bg-[#3b5bdb] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95">
            <Plus className="w-3.5 h-3.5" />
            Add Hours
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          <StatCard label="Hours this month" value={formatHours(sumHours(monthEntries))} />
          <StatCard label="Hours this year" value={formatHours(sumHours(yearEntries))} />
          <StatCard label="Anneza this month" value={formatHours(sumHours(monthEntries.filter(entry => entry.person.toLowerCase() === 'anneza')))} />
          <StatCard label="Sean this month" value={formatHours(sumHours(monthEntries.filter(entry => entry.person.toLowerCase() === 'sean')))} />
          <StatCard label="Most common category" value={mostCommon(hours.map(entry => entry.category))} />
        </div>

        <div className="bg-white border border-[#eef0f8] rounded-xl shadow-xs p-4">
          <div className="flex items-center gap-2 mb-3">
            <ListFilter className="w-4 h-4 text-[#4263eb]" />
            <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider">Filters</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select value={month} onChange={event => setMonth(event.target.value)} className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              <option value="all">All months</option>
              {monthOptions.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
            <select value={person} onChange={event => setPerson(event.target.value)} className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              <option value="all">All people</option>
              <option value="Sean">Sean</option>
              <option value="Anneza">Anneza</option>
            </select>
            <select value={category} onChange={event => setCategory(event.target.value)} className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              <option value="all">All categories</option>
              {categories.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
            <select value={related} onChange={event => setRelated(event.target.value)} className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2.5 text-xs font-bold outline-none">
              <option value="all">All related records</option>
              {[...new Set([...relatedOptions, ...bookings.map(booking => booking.id), ...tasks.map(task => task.taskId)].filter(Boolean))].sort().map(value => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-white border border-[#eef0f8] rounded-xl shadow-xs overflow-x-auto">
          <table className="w-full min-w-[920px] text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#f8f9ff] text-[#9aa0c8] uppercase font-bold border-b border-[#eef0f8]">
                <th className="p-3">Date</th>
                <th className="p-3">Person</th>
                <th className="p-3">Category</th>
                <th className="p-3 text-right">Hours</th>
                <th className="p-3">Related booking</th>
                <th className="p-3">Related task</th>
                <th className="p-3">Description</th>
                <th className="p-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef0f8] text-[#1a1a2e] font-medium">
              {filteredHours.length === 0 ? (
                <tr><td colSpan={8} className="p-8 text-center text-[#8a90a6] font-semibold">No hours entries match the selected filters.</td></tr>
              ) : filteredHours.map(entry => (
                <tr key={`${entry.entryId}-${entry.rowIndex}`} className="hover:bg-gray-50/70">
                  <td className="p-3 font-mono">{display(entry.date)}</td>
                  <td className="p-3 font-bold">{display(entry.person)}</td>
                  <td className="p-3">{display(entry.category)}</td>
                  <td className="p-3 text-right font-mono font-bold">{formatHours(entry.hours)}</td>
                  <td className="p-3 font-mono">{display(entry.relatedBookingId)}</td>
                  <td className="p-3 font-mono">{display(entry.relatedTaskId)}</td>
                  <td className="p-3 max-w-[220px] truncate">{display(entry.description)}</td>
                  <td className="p-3 max-w-[220px] truncate">{display(entry.notes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {showAdd && <AddHoursModal canWriteHours={canWriteHours} onSave={onSave} onClose={() => setShowAdd(false)} />}
    </div>
  );
}
