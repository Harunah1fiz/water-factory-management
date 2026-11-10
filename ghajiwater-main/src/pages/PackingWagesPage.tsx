import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Download,
  PackageCheck,
  Plus,
  Settings2,
} from 'lucide-react';
import { useFactory } from '../context/FactoryContext';
import {
  exportRowsToCsv,
  formatLagosDate,
  formatNaira,
  formatNumber,
} from '../utils/formatters';
import { ConfirmDialog } from '../components/ui/Modal';

export const PackingWagesPage: React.FC = () => {
  const {
    state,
    setQuickModal,
    markPackingWagePaid,
    markAllUnpaidWagesPaid,
    updateSettings,
  } = useFactory();

  const [workerFilter, setWorkerFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'paid'>(
    'all'
  );
  const [futureRate, setFutureRate] = useState(
    String(state.settings.defaultPackingRatePerBag)
  );
  const [confirmPayAll, setConfirmPayAll] = useState(false);

  const summary = useMemo(() => {
    const totalPacked = state.packingSessions.reduce(
      (s, p) => s + p.acceptedBagsPacked,
      0
    );
    const totalWages = state.packingSessions.reduce((s, p) => s + p.totalWage, 0);
    const unpaidWages = state.packingSessions
      .filter((p) => p.paymentStatus === 'unpaid')
      .reduce((s, p) => s + p.totalWage, 0);
    const paidWages = state.packingSessions
      .filter((p) => p.paymentStatus === 'paid')
      .reduce((s, p) => s + p.totalWage, 0);
    return { totalPacked, totalWages, unpaidWages, paidWages };
  }, [state.packingSessions]);

  const workerNames = useMemo(
    () => Array.from(new Set(state.packingSessions.map((p) => p.workerOrTeam))),
    [state.packingSessions]
  );

  const workerBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { sessions: number; bags: number; totalWage: number; unpaid: number }
    >();
    for (const s of state.packingSessions) {
      const cur = map.get(s.workerOrTeam) ?? {
        sessions: 0,
        bags: 0,
        totalWage: 0,
        unpaid: 0,
      };
      cur.sessions += 1;
      cur.bags += s.acceptedBagsPacked;
      cur.totalWage += s.totalWage;
      if (s.paymentStatus === 'unpaid') cur.unpaid += s.totalWage;
      map.set(s.workerOrTeam, cur);
    }
    return Array.from(map.entries()).map(([team, data]) => ({ team, ...data }));
  }, [state.packingSessions]);

  const dailyTotals = useMemo(() => {
    const map = new Map<string, { bags: number; wages: number }>();
    for (const s of state.packingSessions) {
      const cur = map.get(s.date) ?? { bags: 0, wages: 0 };
      cur.bags += s.acceptedBagsPacked;
      cur.wages += s.totalWage;
      map.set(s.date, cur);
    }
    return Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([date, vals]) => ({ date, ...vals }));
  }, [state.packingSessions]);

  const filteredSessions = useMemo(() => {
    return state.packingSessions.filter((s) => {
      if (workerFilter !== 'all' && s.workerOrTeam !== workerFilter) return false;
      if (statusFilter !== 'all' && s.paymentStatus !== statusFilter)
        return false;
      return true;
    });
  }, [state.packingSessions, workerFilter, statusFilter]);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Total Accepted Bags Packed
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNumber(summary.totalPacked)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Across {state.packingSessions.length} recorded packing sessions
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Total Piece-Rate Wages
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNaira(summary.totalWages)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Default rate: ₦{state.settings.defaultPackingRatePerBag}/bag
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Unpaid Accrued Wages
          </div>
          <div className="text-2xl font-bold font-mono text-amber-700 mt-1">
            {formatNaira(summary.unpaidWages)}
          </div>
          <div className="mt-2">
            {summary.unpaidWages > 0 ? (
              <button
                type="button"
                onClick={() => setConfirmPayAll(true)}
                className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
              >
                Settle All Unpaid Wages →
              </button>
            ) : (
              <span className="text-xs text-teal-700">All wages settled</span>
            )}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Paid Packing Wages
          </div>
          <div className="text-2xl font-bold font-mono text-teal-700 mt-1">
            {formatNaira(summary.paidWages)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Disbursed &amp; reflected in cash flow
          </div>
        </div>
      </div>

      {/* Configurable Future Wage Rate Bar */}
      <div className="data-surface rounded-2xl p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-sky-50 text-sky-700 shrink-0">
            <Settings2 className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900">
              Future Packing Piece-Rate Configuration
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Changing this rate updates future packing sessions (e.g. 10,000 bags × ₦
              {futureRate || 7} ={' '}
              {formatNaira(10000 * (Number(futureRate) || 7))}) without altering
              historical wage records.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const val = Number(futureRate);
            if (val > 0) {
              updateSettings({
                ...state.settings,
                defaultPackingRatePerBag: val,
              });
            }
          }}
          className="flex items-center gap-2 shrink-0"
        >
          <div className="relative w-28">
            <span className="absolute left-3 top-2 text-xs font-mono text-slate-400">
              ₦
            </span>
            <input
              type="number"
              step="0.5"
              min="1"
              value={futureRate}
              onChange={(e) => setFutureRate(e.target.value)}
              className="w-full pl-7 pr-3 py-1.5 text-xs font-mono rounded-xl border border-slate-200"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer whitespace-nowrap"
          >
            Update Rate
          </button>
        </form>
      </div>

      {/* Worker Summary + Daily/Monthly Totals */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 data-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Packing Output by Worker / Team
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Cumulative packed volume and accrued piece-rate balances
              </p>
            </div>
            <PackageCheck className="w-4 h-4 text-sky-600" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Worker / Team</th>
                  <th className="py-2.5 px-3 text-right">Sessions</th>
                  <th className="py-2.5 px-3 text-right">Accepted Bags</th>
                  <th className="py-2.5 px-3 text-right">Total Earned</th>
                  <th className="py-2.5 pl-3 text-right">Unpaid Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {workerBreakdown.map((w) => (
                  <tr key={w.team}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {w.team}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      {w.sessions}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold">
                      {formatNumber(w.bags)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      {formatNaira(w.totalWage)}
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-mono font-semibold ${
                        w.unpaid > 0 ? 'text-amber-700' : 'text-teal-700'
                      }`}
                    >
                      {formatNaira(w.unpaid)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="data-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Daily &amp; Monthly Totals
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                October 2026 total: {formatNumber(summary.totalPacked)} bags
              </p>
            </div>
            <Coins className="w-4 h-4 text-sky-600" />
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {dailyTotals.map((d) => (
              <div
                key={d.date}
                className="py-2.5 flex items-center justify-between"
              >
                <div>
                  <div className="font-semibold text-slate-800">
                    {formatLagosDate(d.date)}
                  </div>
                  <div className="text-slate-500 font-mono">
                    {formatNumber(d.bags)} bags
                  </div>
                </div>
                <div className="font-mono font-bold text-slate-900">
                  {formatNaira(d.wages)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Detailed Packing Sessions Ledger */}
      <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Packing Sessions Register
            </h3>
            <p className="text-xs text-slate-500">
              Linked to source production batches to prevent over-packing
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={workerFilter}
              onChange={(e) => setWorkerFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
            >
              <option value="all">All Packing Teams</option>
              {workerNames.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'unpaid' | 'paid')
              }
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="unpaid">Unpaid</option>
              <option value="paid">Paid</option>
            </select>
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  'Anasam_packing_wages.csv',
                  [
                    'Session',
                    'Batch',
                    'Date',
                    'Worker/Team',
                    'Accepted Bags',
                    'Rate',
                    'Total Wage',
                    'Status',
                  ],
                  filteredSessions.map((s) => [
                    s.sessionCode,
                    s.batchCode,
                    s.date,
                    s.workerOrTeam,
                    s.acceptedBagsPacked,
                    s.ratePerBag,
                    s.totalWage,
                    s.paymentStatus,
                  ])
                )
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => setQuickModal('packing')}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> Record Packing
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-3 pr-4">Session</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Batch</th>
                <th className="py-3 px-3">Worker / Team</th>
                <th className="py-3 px-3 text-right">Accepted Packed</th>
                <th className="py-3 px-3 text-right">Rate</th>
                <th className="py-3 px-3 text-right">Total Wage</th>
                <th className="py-3 px-3">Payment Status</th>
                <th className="py-3 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredSessions.map((s) => (
                <tr key={s.id} className="hover:bg-sky-50/40">
                  <td className="py-3 pr-4 font-mono font-semibold text-slate-900">
                    {s.sessionCode}
                  </td>
                  <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                    {formatLagosDate(s.date)}
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-700">
                    {s.batchCode}
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-800">
                    {s.workerOrTeam}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                    {formatNumber(s.acceptedBagsPacked)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-600">
                    ₦{s.ratePerBag}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                    {formatNaira(s.totalWage)}
                  </td>
                  <td className="py-3 px-3">
                    {s.paymentStatus === 'paid' ? (
                      <span className="inline-flex items-center gap-1 text-teal-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Paid
                      </span>
                    ) : (
                      <span className="text-amber-700 font-medium">Unpaid</span>
                    )}
                  </td>
                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                    {s.paymentStatus === 'unpaid' ? (
                      <button
                        type="button"
                        onClick={() => markPackingWagePaid(s.id)}
                        className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                      >
                        Mark Paid
                      </button>
                    ) : (
                      <span className="text-slate-400">Settled</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={confirmPayAll}
        onClose={() => setConfirmPayAll(false)}
        onConfirm={markAllUnpaidWagesPaid}
        title="Settle All Unpaid Packing Wages"
        description={`Disburse ${formatNaira(
          summary.unpaidWages
        )} across all currently unpaid packing sessions?`}
        confirmLabel="Confirm Wage Payout"
      />
    </div>
  );
};
