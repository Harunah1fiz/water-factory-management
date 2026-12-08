import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  FileText,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useFactory } from '../context/FactoryContext';
import { ExpenseRecord } from '../types';
import { analyzeExpenseAnomalies } from '../utils/accounting';
import {
  exportRowsToCsv,
  formatLagosDate,
  formatNaira,
} from '../utils/formatters';
import { Modal } from '../components/ui/Modal';

export const ExpensesPage: React.FC = () => {
  const {
    state,
    focusedRecordId,
    clearFocusedRecord,
    setQuickModal,
    markExpensePaid,
  } = useFactory();

  const [activeTab, setActiveTab] = useState<'register' | 'fraud'>(
    'register'
  );
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [selectedExpense, setSelectedExpense] = useState<ExpenseRecord | null>(
    null
  );

  useEffect(() => {
    if (focusedRecordId) {
      const exp = state.expenses.find((e) => e.id === focusedRecordId);
      if (exp) {
        setSelectedExpense(exp);
      }
      clearFocusedRecord();
    }
  }, [focusedRecordId, state.expenses, clearFocusedRecord]);

  const anomalies = useMemo(
    () =>
      analyzeExpenseAnomalies(
        state.expenses,
        state.settings.highFuelAlertThreshold
      ),
    [state.expenses, state.settings.highFuelAlertThreshold]
  );

  const counts = useMemo(
    () => ({
      paid: state.expenses.filter((e) => e.status === 'paid').length,
      recorded: state.expenses.filter((e) => e.status !== 'paid').length,
    }),
    [state.expenses]
  );

  const filteredRegister = useMemo(() => {
    return state.expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.reference.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.recipient.toLowerCase().includes(q) ||
          e.receiptReference.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.expenses, categoryFilter, search]);

  // Keep selectedExpense synchronized with state updates
  const liveSelectedExpense = useMemo(() => {
    if (!selectedExpense) return null;
    return (
      state.expenses.find((e) => e.id === selectedExpense.id) ?? selectedExpense
    );
  }, [selectedExpense, state.expenses]);

  return (
    <div className="space-y-6">
      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Recorded Expenses
          </div>
          <div className="text-2xl font-bold font-mono text-amber-700 mt-1">
            {counts.recorded}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Totaling{' '}
            {formatNaira(
              state.expenses
                .reduce((s, e) => s + e.amount, 0)
            )}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Recorded (Unpaid)
          </div>
          <div className="text-2xl font-bold font-mono text-sky-700 mt-1">
            {counts.recorded}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Expense records not marked paid
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Paid Operating Expenses
          </div>
          <div className="text-2xl font-bold font-mono text-teal-700 mt-1">
            {formatNaira(
              state.expenses
                .filter((e) => e.status === 'paid')
                .reduce((s, e) => s + e.amount, 0)
            )}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Across {counts.paid} settled vouchers
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Spending Review Flags
          </div>
          <div className="text-2xl font-bold font-mono text-red-700 mt-1">
            {anomalies.length}
          </div>
          <div className="mt-2">
            <button
              type="button"
              onClick={() => setActiveTab('fraud')}
              className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
            >
              Open Anomaly Review →
            </button>
          </div>
        </div>
      </div>

      {/* Main Surface */}
      <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Expense Register ({state.expenses.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('fraud')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'fraud'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Anomaly &amp; Duplicate Analysis ({anomalies.length})
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  'Anasam_expenses.csv',
                  [
                    'Reference',
                    'Date',
                    'Category',
                    'Description',
                    'Amount',
                    'Recipient',
                    'Submitted By',
                    'Receipt Ref',
                    'Status',
                  ],
                  state.expenses.map((e) => [
                    e.reference,
                    e.date,
                    e.category,
                    e.description,
                    e.amount,
                    e.recipient,
                    e.submittedByName,
                    e.receiptReference || 'None',
                    e.status,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => setQuickModal('expense')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> Submit Expense
            </button>
          </div>
        </div>

        {/* TAB 1: EXPENSE REGISTER */}
        {activeTab === 'register' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search voucher ref, vendor, receipt..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
              >
                <option value="all">All 9 Expense Categories</option>
                <option value="Raw materials">Raw materials</option>
                <option value="Production wages">Production wages</option>
                <option value="Fuel and transport">Fuel and transport</option>
                <option value="Electricity and generator costs">
                  Electricity and generator costs
                </option>
                <option value="Repairs and maintenance">
                  Repairs and maintenance
                </option>
                <option value="Salaries">Salaries</option>
                <option value="Packaging and consumables">
                  Packaging and consumables
                </option>
                <option value="Rent and administration">
                  Rent and administration
                </option>
                <option value="Other expenses">Other expenses</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 pr-4">Reference</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Category &amp; Description</th>
                    <th className="py-3 px-3">Recipient</th>
                    <th className="py-3 px-3">Submitted By</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 pl-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredRegister.map((exp) => (
                    <tr
                      key={exp.id}
                      onClick={() => {
                        setSelectedExpense(exp);

                      }}
                      className="hover:bg-sky-50/40 cursor-pointer"
                    >
                      <td className="py-3 pr-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {exp.reference}
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        {formatLagosDate(exp.date)}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">
                          {exp.category}
                        </div>
                        <div className="text-slate-500 max-w-xs truncate">
                          {exp.description}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-700 max-w-[160px] truncate">
                        {exp.recipient}
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        {exp.submittedByName}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatNaira(exp.amount)}
                      </td>
                      <td className="py-3 px-3 capitalize whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            exp.status === 'paid'
                              ? 'text-teal-700' : 'text-slate-600'
                          }`}
                        >
                          {exp.status === 'paid' ? 'Paid' : 'Recorded'}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                          <Eye className="w-3.5 h-3.5" /> Open
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeTab === 'fraud' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-sky-50/75 border border-sky-200/80 text-xs text-slate-700 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-slate-900">
                  Expense Governance &amp; Review Recommendations
                </div>
                <p className="mt-0.5 leading-relaxed">
                  Flags below distinguish between an{' '}
                  <strong>Actual Duplicate Receipt Reference</strong>, a{' '}
                  <strong>Possible Duplicate</strong> (repeated identical spend),
                  and general <strong>Review Recommendations</strong> (elevated
                  diesel spend, category outliers, or missing receipts). Treat all
                  alerts as prompts for verification, not proof of wrongdoing.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {anomalies.map((flag) => {
                const exp = state.expenses.find((e) => e.id === flag.expenseId);
                return (
                  <div
                    key={flag.id}
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      flag.severity === 'critical'
                        ? 'bg-red-50/60 border-red-200'
                        : 'bg-amber-50/50 border-amber-200'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-bold ${
                            flag.severity === 'critical'
                              ? 'text-red-700'
                              : 'text-amber-800'
                          }`}
                        >
                          {flag.classification}
                        </span>
                        <span aria-hidden="true">?</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {flag.expenseRef}
                        </span>
                        <span aria-hidden="true">?</span>
                        <span className="text-slate-600">
                          Submitted by {flag.submittedBy} on{' '}
                          {formatLagosDate(flag.date)}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">
                        {flag.title} ? {formatNaira(flag.amount)}
                      </h4>
                      <p className="text-xs text-slate-600">{flag.explanation}</p>
                    </div>

                    {exp && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedExpense(exp);

                        }}
                        className="px-4 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        Inspect Voucher
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Expense Detail and Receipt Modal */}
      <Modal
        open={Boolean(liveSelectedExpense)}
        onClose={() => setSelectedExpense(null)}
        title={`Expense Voucher ? ${liveSelectedExpense?.reference || ''}`}
        subtitle={`${liveSelectedExpense?.category || ''} ? Status: ${
          liveSelectedExpense?.status.toUpperCase() || ''
        }`}
        maxWidthClass="max-w-2xl"
      >
        {liveSelectedExpense && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left: Voucher metadata */}
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Amount Claimed</span>
                    <span className="font-mono font-bold text-base text-slate-900">
                      {formatNaira(liveSelectedExpense.amount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Date</span>
                    <span className="font-medium text-slate-900">
                      {formatLagosDate(liveSelectedExpense.date)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Recipient / Vendor</span>
                    <span className="font-medium text-slate-900">
                      {liveSelectedExpense.recipient}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payment Method</span>
                    <span className="font-medium text-slate-900">
                      {liveSelectedExpense.paymentMethod}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Submitted By</span>
                    <span className="font-medium text-slate-900">
                      {liveSelectedExpense.submittedByName}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-slate-500 mb-1">Description &amp; Notes</div>
                  <div className="p-3 rounded-xl border border-slate-200/80 text-slate-800 space-y-1">
                    <div className="font-semibold">
                      {liveSelectedExpense.description}
                    </div>
                    {liveSelectedExpense.notes && (
                      <p className="text-slate-600">{liveSelectedExpense.notes}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Simulated Receipt Preview */}
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-sky-600" /> Receipt Preview
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {liveSelectedExpense.hasReceipt
                        ? liveSelectedExpense.receiptReference
                        : 'NO RECEIPT'}
                    </span>
                  </div>

                  {liveSelectedExpense.hasReceipt ? (
                    <div className="mt-3 p-3 bg-white rounded-lg border border-slate-200 font-mono text-[11px] space-y-1.5 text-slate-700">
                      <div className="text-center font-bold text-slate-900 pb-1 border-b border-slate-100">
                        {liveSelectedExpense.recipient.toUpperCase()}
                      </div>
                      <div className="flex justify-between">
                        <span>RECEIPT NO:</span>
                        <span>{liveSelectedExpense.receiptReference}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>DATE:</span>
                        <span>{liveSelectedExpense.date}</span>
                      </div>
                      <div className="py-1 border-y border-slate-100 text-slate-600">
                        {liveSelectedExpense.description}
                      </div>
                      <div className="flex justify-between font-bold text-slate-900 pt-1">
                        <span>TOTAL PAID:</span>
                        <span>{formatNaira(liveSelectedExpense.amount)}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="py-8 text-center text-amber-700 space-y-1">
                      <AlertTriangle className="w-6 h-6 mx-auto text-amber-500" />
                      <div className="font-semibold">
                        No Physical/Digital Receipt Attached
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Keep a copy of the receipt with the expense records.
                      </p>
                    </div>
                  )}
                </div>

              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              {liveSelectedExpense.status !== 'paid' && <button type="button" onClick={() => markExpensePaid(liveSelectedExpense.id)} className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 rounded-xl">Mark Paid</button>}
              <button type="button" onClick={() => setSelectedExpense(null)} className="px-4 py-2 text-xs text-slate-700 bg-slate-100 rounded-xl">Close</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
