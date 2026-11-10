import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  PackageCheck,
  Plus,
  Search,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFactory } from '../context/FactoryContext';
import { ProductionBatch } from '../types';
import {
  exportRowsToCsv,
  formatKg,
  formatLagosDate,
  formatNaira,
  formatNumber,
} from '../utils/formatters';
import { Modal } from '../components/ui/Modal';

export const ProductionPage: React.FC = () => {
  const {
    state,
    focusedRecordId,
    clearFocusedRecord,
    setQuickModal,
    navigateTo,
  } = useFactory();

  const [tab, setTab] = useState<'history' | 'analytics'>('history');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'normal' | 'review_required'>('all');
  const [machineFilter, setMachineFilter] = useState('all');
  const [selectedBatch, setSelectedBatch] = useState<ProductionBatch | null>(
    null
  );

  useEffect(() => {
    if (focusedRecordId) {
      const match = state.batches.find((b) => b.id === focusedRecordId);
      if (match) setSelectedBatch(match);
      clearFocusedRecord();
    }
  }, [focusedRecordId, state.batches, clearFocusedRecord]);

  const filteredBatches = useMemo(() => {
    return state.batches.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (machineFilter !== 'all' && b.machine !== machineFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          b.batchCode.toLowerCase().includes(q) ||
          b.operator.toLowerCase().includes(q) ||
          b.rollCode.toLowerCase().includes(q) ||
          b.specification.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.batches, statusFilter, machineFilter, search]);

  const totals = useMemo(() => {
    const consumedKg = state.batches.reduce((s, b) => s + b.netConsumedKg, 0);
    const expected = state.batches.reduce((s, b) => s + b.expectedBags, 0);
    const accepted = state.batches.reduce((s, b) => s + b.acceptedBags, 0);
    const rejected = state.batches.reduce((s, b) => s + b.rejectedBags, 0);
    const wasteKg = state.batches.reduce((s, b) => s + b.wasteKg, 0);
    const avgYield = consumedKg > 0 ? accepted / consumedKg : 0;
    return { consumedKg, expected, accepted, rejected, wasteKg, avgYield };
  }, [state.batches]);

  const chartData = useMemo(() => {
    return [...state.batches].reverse().map((b) => ({
      batch: b.batchCode.replace('PRD-2026-', '#'),
      date: b.date.slice(5),
      expected: b.expectedBags,
      accepted: b.acceptedBags,
      rejected: b.rejectedBags,
      yieldPerKg:
        b.netConsumedKg > 0
          ? Math.round(b.acceptedBags / b.netConsumedKg)
          : 0,
      standardYield: b.expectedYieldPerKg,
      consumedKg: b.netConsumedKg,
      wasteKg: b.wasteKg,
    }));
  }, [state.batches]);

  return (
    <div className="space-y-6">
      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Total Net Leather Consumed
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatKg(totals.consumedKg)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Across {state.batches.length} logged batches · Waste:{' '}
            {formatKg(totals.wasteKg)}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Accepted Sachet Bags
          </div>
          <div className="text-2xl font-bold font-mono text-teal-700 mt-1">
            {formatNumber(totals.accepted)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Expected standard: {formatNumber(totals.expected)} bags
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Realised Yield per Kilogram
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNumber(Math.round(totals.avgYield))}{' '}
            <span className="text-xs font-normal text-slate-500">bags/kg</span>
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Configurable per film specification
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Batches Flagged for Review
          </div>
          <div className="text-2xl font-bold font-mono text-amber-700 mt-1">
            {state.batches.filter((b) => b.status === 'review_required').length}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Rejected bags total: {formatNumber(totals.rejected)}
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 self-start">
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                tab === 'history'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Production History ({state.batches.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('analytics')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                tab === 'analytics'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yield &amp; Waste Analytics
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  'Anasam_production_batches.csv',
                  [
                    'Batch ID',
                    'Date',
                    'Shift',
                    'Roll',
                    'Net Kg',
                    'Expected Bags',
                    'Accepted Bags',
                    'Rejected Bags',
                    'Status',
                  ],
                  filteredBatches.map((b) => [
                    b.batchCode,
                    b.date,
                    b.shift,
                    b.rollCode,
                    b.netConsumedKg,
                    b.expectedBags,
                    b.acceptedBags,
                    b.rejectedBags,
                    b.status,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => setQuickModal('production')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> Start Production Batch
            </button>
          </div>
        </div>

        {tab === 'history' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search batch ID, operator, roll..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200"
                />
              </div>
              <select
                value={machineFilter}
                onChange={(e) => setMachineFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
              >
                <option value="all">All Packaging Machines</option>
                <option value="Koyo Auto-Pack Line 01">Koyo Auto-Pack Line 01</option>
                <option value="Koyo Auto-Pack Line 02">Koyo Auto-Pack Line 02</option>
                <option value="Koyo Auto-Pack Line 03">Koyo Auto-Pack Line 03</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as 'all' | 'normal' | 'review_required'
                  )
                }
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
              >
                <option value="all">All Yield Statuses</option>
                <option value="normal">Within Expected Yield</option>
                <option value="review_required">Flagged for Investigation</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 pr-4">Batch ID</th>
                    <th className="py-3 px-3">Date &amp; Machine</th>
                    <th className="py-3 px-3 text-right">Net Film</th>
                    <th className="py-3 px-3 text-right">Expected</th>
                    <th className="py-3 px-3 text-right">Accepted</th>
                    <th className="py-3 px-3 text-right">Variance</th>
                    <th className="py-3 px-3 text-right">Rejected</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 pl-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredBatches.map((batch) => {
                    const diff = batch.acceptedBags - batch.expectedBags;
                    const pct =
                      batch.expectedBags > 0
                        ? (diff / batch.expectedBags) * 100
                        : 0;
                    return (
                      <tr
                        key={batch.id}
                        onClick={() => setSelectedBatch(batch)}
                        className="hover:bg-sky-50/40 transition-colors cursor-pointer"
                      >
                        <td className="py-3 pr-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {batch.batchCode}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-800">
                            {formatLagosDate(batch.date)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {batch.machine} · {batch.operator}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {formatKg(batch.netConsumedKg)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                          {formatNumber(batch.expectedBags)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatNumber(batch.acceptedBags)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${
                            pct < -5 ? 'text-amber-700' : 'text-teal-700'
                          }`}
                        >
                          {diff >= 0 ? '+' : ''}
                          {formatNumber(diff)} ({pct.toFixed(1)}%)
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700">
                          {formatNumber(batch.rejectedBags)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {batch.status === 'review_required' ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5" /> Review
                              Required
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-teal-700 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Normal
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                            <Eye className="w-3.5 h-3.5" /> Open
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'analytics' && (
          <div className="space-y-6">
            <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200/70 text-xs text-slate-700">
              <strong>Operational Review Note:</strong> Yield shortfalls highlight
              batches where accepted bag output fell below the configured film
              standard (e.g. due to heater relay drift, power changeover, or film
              thickness variation) so supervisors can investigate objectively.
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Expected vs Actual Output */}
              <div className="p-4 rounded-2xl border border-slate-200/80 bg-white">
                <h4 className="text-sm font-bold text-slate-900 mb-1">
                  Expected vs Accepted Output by Batch
                </h4>
                <p className="text-xs text-slate-500 mb-4">
                  Compares configured standard yield against accepted good bags
                </p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="batch" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(val) =>
                          formatNumber(Number(val ?? 0)) + ' bags'
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="expected"
                        name="Expected Bags"
                        fill="#94a3b8"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="accepted"
                        name="Accepted Bags"
                        fill="#0284c7"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Yield per Kg Trend */}
              <div className="p-4 rounded-2xl border border-slate-200/80 bg-white">
                <h4 className="text-sm font-bold text-slate-900 mb-1">
                  Realised Yield per Kilogram (Bags / kg)
                </h4>
                <p className="text-xs text-slate-500 mb-4">
                  Tracks film conversion efficiency across recent production shifts
                </p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="batch" tick={{ fontSize: 11 }} />
                      <YAxis domain={[700, 1150]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Line
                        type="monotone"
                        dataKey="standardYield"
                        name="Configured Standard"
                        stroke="#64748b"
                        strokeDasharray="5 5"
                        strokeWidth={2}
                      />
                      <Line
                        type="monotone"
                        dataKey="yieldPerKg"
                        name="Realised Yield (bags/kg)"
                        stroke="#0d9488"
                        strokeWidth={2.5}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Detailed Production Batch Record Modal */}
      <Modal
        open={Boolean(selectedBatch)}
        onClose={() => setSelectedBatch(null)}
        title={`Production Record · ${selectedBatch?.batchCode || ''}`}
        subtitle={`${selectedBatch?.specification || ''} · ${
          selectedBatch?.shift || ''
        }`}
        maxWidthClass="max-w-2xl"
      >
        {selectedBatch && (
          <div className="space-y-4 text-xs">
            {selectedBatch.status === 'review_required' && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">
                    Variance Investigation Recommended
                  </div>
                  <p className="mt-0.5">
                    Accepted output ({formatNumber(selectedBatch.acceptedBags)}{' '}
                    bags) fell{' '}
                    <strong>
                      {formatNumber(
                        selectedBatch.expectedBags - selectedBatch.acceptedBags
                      )}{' '}
                      bags
                    </strong>{' '}
                    short of the {formatNumber(selectedBatch.expectedYieldPerKg)}{' '}
                    bags/kg expected yield standard.
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-100">
              <div>
                <div className="text-slate-500">Roll Used</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {selectedBatch.rollCode}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Issued / Returned</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {selectedBatch.issuedKg} kg / {selectedBatch.usableReturnedKg} kg
                </div>
              </div>
              <div>
                <div className="text-slate-500">Net Consumed</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {selectedBatch.netConsumedKg} kg
                </div>
              </div>
              <div>
                <div className="text-slate-500">Recorded Waste</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {selectedBatch.wasteKg} kg
                </div>
              </div>
              <div>
                <div className="text-slate-500">Expected Output</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {formatNumber(selectedBatch.expectedBags)} bags
                </div>
              </div>
              <div>
                <div className="text-slate-500">Accepted Output</div>
                <div className="font-mono font-bold text-teal-700 mt-0.5">
                  {formatNumber(selectedBatch.acceptedBags)} bags
                </div>
              </div>
              <div>
                <div className="text-slate-500">Rejected Bags</div>
                <div className="font-mono font-bold text-red-700 mt-0.5">
                  {formatNumber(selectedBatch.rejectedBags)} bags
                </div>
              </div>
              <div>
                <div className="text-slate-500">Film Cost / Bag</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {formatNaira(
                    selectedBatch.acceptedBags > 0
                      ? (selectedBatch.netConsumedKg *
                          selectedBatch.rawMaterialCostPerKg) /
                          selectedBatch.acceptedBags
                      : 0,
                    true
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-slate-200/80">
                <div className="text-slate-500">Machine &amp; Operator</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {selectedBatch.machine} · {selectedBatch.operator}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-slate-200/80">
                <div className="text-slate-500">Packing Progress</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {formatNumber(selectedBatch.packedBagsSoFar)} /{' '}
                  {formatNumber(selectedBatch.acceptedBags)} bags packed
                </div>
              </div>
            </div>

            <div>
              <div className="text-slate-500 mb-1">Supervisor Shift Notes</div>
              <p className="p-3.5 rounded-xl bg-sky-50/50 border border-sky-100 text-slate-800 leading-relaxed">
                {selectedBatch.supervisorNotes || 'No supervisor notes entered.'}
              </p>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setSelectedBatch(null);
                  navigateTo('packing-wages');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
              >
                <PackageCheck className="w-4 h-4" /> View Packing Sessions
              </button>
              <button
                type="button"
                onClick={() => setSelectedBatch(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded-xl cursor-pointer"
              >
                Close Record
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
