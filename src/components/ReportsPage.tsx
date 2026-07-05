import React, { useMemo, useState } from 'react';
import { AlertTriangle, BarChart3, CalendarDays } from 'lucide-react';
import { Booking, ExpenseEntry } from '../types';
import { calculateFinancialReport, FinancialBreakdown, FinancialPeriodSummary, getFinancialReportPeriodOptions } from '../financialReports';
import { formatCurrency } from '../bookingMetrics';

function currentMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

function formatPercent(value: number | null) {
  if (value === null) return 'N/A';
  return `${Math.round(value * 100)}%`;
}

function sourceClasses(source: Booking['source']) {
  if (source === 'airbnb') return 'bg-[#ffdcdc] text-[#ff6b6b] border-[#ff6b6b]';
  if (source === 'vrbo') return 'bg-[#e0e8ff] text-[#5c7cfa] border-[#5c7cfa]';
  if (source === 'manual') return 'bg-[#fff4d1] text-[#c47a3a] border-[#e8c97a]';
  return 'bg-gray-100 text-gray-600 border-gray-300';
}

function MetricRow({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'positive' | 'negative' }) {
  const valueClass = tone === 'positive'
    ? 'text-[#2d7e5c]'
    : tone === 'negative'
      ? 'text-[#d94848]'
      : 'text-[#1a1a2e]';
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#f1f2f8] last:border-b-0 py-1.5">
      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a90a6] truncate">{label}</span>
      <span className={`text-sm font-black tabular-nums ${valueClass}`}>{value}</span>
    </div>
  );
}

function SummaryPanel({
  title,
  detail,
  summary
}: {
  title: string;
  detail: string;
  summary: FinancialPeriodSummary;
}) {
  return (
    <div className="bg-white border border-[#eef0f8] rounded-lg shadow-xs overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#eef0f8]">
        <h3 className="text-xs font-black uppercase tracking-wider text-[#1a1a2e]">{title}</h3>
        <p className="text-[10px] text-[#8a90a6] font-semibold mt-0.5 truncate">{detail}</p>
      </div>
      <div className="px-4 py-2">
        <MetricRow label="Income" value={formatCurrency(summary.income)} />
        <MetricRow label="Expenses" value={formatCurrency(summary.expenses)} />
        <MetricRow label="Net" value={formatCurrency(summary.net)} tone={summary.net >= 0 ? 'positive' : 'negative'} />
        <MetricRow label="Expense %" value={formatPercent(summary.expenseRatio)} />
        <MetricRow label="Bookings" value={String(summary.bookingCount)} />
        <MetricRow label="Avg / Night" value={summary.averagePayoutPerBookedNight === null ? 'N/A' : formatCurrency(summary.averagePayoutPerBookedNight)} />
      </div>
    </div>
  );
}

function BreakdownList({ title, items }: { title: string; items: FinancialBreakdown[] }) {
  const maxAmount = Math.max(...items.map(item => item.amount), 0);
  return (
    <div className="bg-white border border-[#eef0f8] rounded-lg shadow-xs overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#eef0f8] flex items-center justify-between gap-3">
        <h3 className="text-xs font-black uppercase tracking-wider text-[#1a1a2e]">{title}</h3>
        <span className="text-[10px] font-bold text-[#8a90a6]">{items.length} groups</span>
      </div>
      <div className="p-3 space-y-2">
        {items.length === 0 ? (
          <p className="text-xs font-semibold text-[#8a90a6] py-1">No records for this month.</p>
        ) : items.map(item => (
          <div key={item.key}>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-bold text-[#1a1a2e] truncate">{item.label}</span>
              <span className="font-black text-[#4263eb] shrink-0">{formatCurrency(item.amount)}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-[#eef0f8] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#4263eb]"
                style={{ width: `${maxAmount > 0 ? Math.max(6, (item.amount / maxAmount) * 100) : 0}%` }}
              />
            </div>
            <div className="mt-0.5 text-[9px] text-[#9aa0c8] font-bold uppercase tracking-wider">{item.count} records</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ReportsPage({ bookings, expenses }: { bookings: Booking[]; expenses: ExpenseEntry[] }) {
  const periodOptions = useMemo(() => getFinancialReportPeriodOptions(bookings, expenses), [bookings, expenses]);
  const [period, setPeriod] = useState(() => {
    const currentMonth = currentMonthKey();
    return periodOptions.some(option => option.value === currentMonth) ? currentMonth : periodOptions[0]?.value || 'all';
  });
  const selectedPeriod = periodOptions.some(option => option.value === period) ? period : periodOptions[0]?.value || 'all';
  const report = useMemo(() => calculateFinancialReport(bookings, expenses, selectedPeriod), [bookings, expenses, selectedPeriod]);
  const warningGroups = [
    report.warnings.missingPayoutBookings,
    report.warnings.invalidStartBookings,
    report.warnings.missingAmountExpenses,
    report.warnings.missingCategoryExpenses,
    report.warnings.unknownBookingExpenses
  ];
  const warningCount = warningGroups.reduce((sum, items) => sum + items.length, 0);
  const warningItems = [
    ...report.warnings.missingPayoutBookings.map(booking => `Missing payout: ${booking.guest || booking.id}`),
    ...report.warnings.invalidStartBookings.map(booking => `Invalid start date: ${booking.guest || booking.id}`),
    ...report.warnings.missingAmountExpenses.map(expense => `Missing amount: ${expense.vendor || expense.expenseId}`),
    ...report.warnings.missingCategoryExpenses.map(expense => `Missing category: ${expense.vendor || expense.expenseId}`),
    ...report.warnings.unknownBookingExpenses.map(expense => `Unknown booking link: ${expense.relatedBookingId}`)
  ];

  return (
    <div className="absolute inset-0 p-3 sm:p-5 overflow-y-auto bg-[#fafafa] str-scroller">
      <div className="max-w-7xl mx-auto flex flex-col gap-4">
        <div className="bg-[#1a1d2e] text-white px-4 sm:px-5 py-4 rounded-xl border border-[#252a48] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#4263eb] flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black uppercase tracking-wider">Reports</h2>
              <p className="text-[10px] text-[#8a90a6] mt-0.5 font-medium">Monthly and year-to-date P&amp;L from booking payouts and expenses</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#8899cc]" />
            <select
              value={selectedPeriod}
              onChange={event => setPeriod(event.target.value)}
              className="bg-[#252a48] border border-[#363c6a] text-white rounded-lg px-3 py-2 text-xs font-bold outline-none"
            >
              {periodOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1.05fr_0.95fr_0.95fr] gap-3">
          <SummaryPanel
            title={report.periodLabel}
            detail={report.periodDetail}
            summary={report.selected}
          />
          <SummaryPanel
            title={report.comparisonLabel}
            detail={report.comparisonDetail}
            summary={report.comparison}
          />
          <BreakdownList title="Income by Source" items={report.incomeBySource} />
          <BreakdownList title="Expenses by Category" items={report.expensesByCategory} />
        </div>

        {warningCount > 0 && (
          <div className="bg-[#fff8e6] border border-[#f0d48a] rounded-lg px-3 py-2 flex flex-col lg:flex-row lg:items-center gap-2 text-[#7a5600]">
            <div className="flex items-center gap-2 shrink-0">
              <AlertTriangle className="w-4 h-4" />
              <h3 className="text-[11px] font-black uppercase tracking-wider">Reconciliation</h3>
              <span className="text-[10px] font-black bg-[#f1dfaa] rounded-full px-2 py-0.5">{warningCount}</span>
            </div>
            <div className="min-w-0 text-xs font-semibold truncate">
              {warningItems.slice(0, 4).join(' · ')}
              {warningItems.length > 4 ? ` · ${warningItems.length - 4} more` : ''}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_0.9fr] gap-4">
          <div className="bg-white border border-[#eef0f8] rounded-lg shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-[#eef0f8] flex items-center justify-between gap-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#1a1a2e]">Booking Income</h3>
              <span className="text-[10px] font-bold text-[#8a90a6]">{report.bookingIncomeRows.length} stays</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[640px]">
                <thead className="bg-[#f8f9ff] text-[10px] text-[#8a90a6] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-2 font-black">Guest</th>
                    <th className="px-4 py-2 font-black">Source</th>
                    <th className="px-4 py-2 font-black">Start</th>
                    <th className="px-4 py-2 font-black text-right">Nights</th>
                    <th className="px-4 py-2 font-black text-right">Payout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef0f8] text-xs">
                  {report.bookingIncomeRows.length === 0 ? (
                    <tr><td colSpan={5} className="p-8 text-center text-[#8a90a6] font-semibold">No eligible booking income for this month.</td></tr>
                  ) : report.bookingIncomeRows.map(({ booking, amount, nights }) => (
                    <tr key={booking.id} className="hover:bg-[#fbfbff]">
                      <td className="px-4 py-3 font-bold text-[#1a1a2e]">{booking.guest || booking.id}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex border rounded px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${sourceClasses(booking.source)}`}>
                          {booking.source}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[#6070b0]">{booking.start}</td>
                      <td className="px-4 py-3 text-right font-mono">{nights}</td>
                      <td className="px-4 py-3 text-right font-black text-[#4263eb]">{formatCurrency(amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#eef0f8] rounded-lg shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-[#eef0f8] flex items-center justify-between gap-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#1a1a2e]">Top Expenses</h3>
              <span className="text-[10px] font-bold text-[#8a90a6]">{report.topExpenses.length} shown</span>
            </div>
            <div className="divide-y divide-[#eef0f8]">
              {report.topExpenses.length === 0 ? (
                <p className="p-8 text-center text-xs text-[#8a90a6] font-semibold">No expenses for this month.</p>
              ) : report.topExpenses.map(expense => (
                <div key={expense.expenseId} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-black text-[#1a1a2e] truncate">{expense.vendor || expense.expenseId}</div>
                    <div className="mt-1 text-[10px] font-bold text-[#8a90a6] uppercase tracking-wider truncate">
                      {expense.category || 'Not listed'} · {expense.date}
                    </div>
                  </div>
                  <div className="text-xs font-black text-[#d94848] shrink-0">{formatCurrency(expense.amount || 0)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
