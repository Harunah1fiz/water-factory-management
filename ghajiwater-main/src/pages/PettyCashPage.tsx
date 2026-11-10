import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Plus,
  Trash2,
} from 'lucide-react';
import { useFactory } from '../context/FactoryContext';
import { PettyCashAdvance, PettyCashClaimItem } from '../types';
import {
  DEMO_TODAY,
  formatLagosDate,
  formatNaira,
} from '../utils/formatters';
import { Modal } from '../components/ui/Modal';

export const PettyCashPage: React.FC = () => {
  const {
    state,
    issuePettyCashAdvance,
    reconcilePettyCashAdvance,
  } = useFactory();

  // Issue advance modal
  const [issueOpen, setIssueOpen] = useState(false);
  const [recipient, setRecipient] = useState('Segun Balogun');
  const [date, setDate] = useState(DEMO_TODAY);
  const [purpose, setPurpose] = useState('');
  const [cashIssued, setCashIssued] = useState('35000');
  const [notes, setNotes] = useState('');

  // Reconcile modal
  const [reconciling, setReconciling] = useState<PettyCashAdvance | null>(null);
  const [claims, setClaims] = useState<PettyCashClaimItem[]>([]);
  const [deductions, setDeductions] = useState('0');
  const [cashReturned, setCashReturned] = useState('0');
  const [reconNotes, setReconNotes] = useState('');

  const openReconcileModal = (pc: PettyCashAdvance) => {
    setReconciling(pc);
    setClaims(pc.expensesClaimed.map((c) => ({ ...c })));
    setDeductions(String(pc.authorisedDeductions));
    setCashReturned(String(pc.cashReturned));
    setReconNotes(pc.notes);
  };

  const summary = useMemo(() => {
    let totalIssued = 0;
    let totalApprovedSpent = 0;
    let totalReturned = 0;
    let unreconciledBalance = 0;

    for (const pc of state.pettyCash) {
      totalIssued += pc.cashIssued;
      const approved = pc.expensesClaimed
        .filter((c) => c.approved)
        .reduce((s, c) => s + c.amount, 0);
      totalApprovedSpent += approved;
      totalReturned += pc.cashReturned;

      // Remaining balance = cash issued - approved expenses - authorised deductions
      const remainingBeforeReturn =
        pc.cashIssued - approved - pc.authorisedDeductions;
      const netUnaccounted = Math.max(
        0,
        remainingBeforeReturn - pc.cashReturned
      );
      if (pc.status === 'open') {
        unreconciledBalance += netUnaccounted;
      }
    }

    return {
      totalIssued,
      totalApprovedSpent,
      totalReturned,
      unreconciledBalance,
    };
  }, [state.pettyCash]);

  // Modal live math
  const modalApprovedExpenses = claims
    .filter((c) => c.approved)
    .reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const modalRemainingBalance = reconciling
    ? reconciling.cashIssued -
      modalApprovedExpenses -
      (Number(deductions) || 0)
    : 0;
  const modalUnaccountedAfterReturn =
    modalRemainingBalance - (Number(cashReturned) || 0);

  return (
    <div className="space-y-6">
      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Total Cash Advances Issued
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNaira(summary.totalIssued)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Across {state.pettyCash.length} imprest vouchers
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Approved Petty Expenses
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNaira(summary.totalApprovedSpent)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Receipt-verified minor factory spend
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Physical Cash Returned to Safe
          </div>
          <div className="text-2xl font-bold font-mono text-teal-700 mt-1">
            {formatNaira(summary.totalReturned)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Tracked separately in reconciliation
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Unreconciled Cash Held by Staff
          </div>
          <div
            className={`text-2xl font-bold font-mono mt-1 ${
              summary.unreconciledBalance > 0
                ? 'text-amber-700'
                : 'text-teal-700'
            }`}
          >
            {formatNaira(summary.unreconciledBalance)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {state.pettyCash.filter((p) => p.status === 'open').length} open
            advance(s)
          </div>
        </div>
      </div>

      {/* Petty Cash Register */}
      <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Petty Cash Advances &amp; Imprest Reconciliation
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Remaining balance = Cash issued − Approved expenses − Authorised
              deductions (with Cash returned reconciled separately)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIssueOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Issue Cash Advance
          </button>
        </div>

        <div className="space-y-4">
          {state.pettyCash.map((pc) => {
            const approvedSpend = pc.expensesClaimed
              .filter((c) => c.approved)
              .reduce((s, c) => s + c.amount, 0);
            const remainingBal =
              pc.cashIssued - approvedSpend - pc.authorisedDeductions;
            const netUnaccounted = remainingBal - pc.cashReturned;

            return (
              <div
                key={pc.id}
                className="p-4 sm:p-5 rounded-2xl border border-slate-200/90 bg-white space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-sky-700">
                        {pc.reference}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-500">
                        {formatLagosDate(pc.date)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-800">
                        Recipient: {pc.recipient}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-1">
                      {pc.purpose}
                    </h4>
                  </div>

                  <div className="flex items-center gap-3">
                    {pc.status === 'reconciled' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
                        <CheckCircle2 className="w-4 h-4" /> Reconciled
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-amber-700">
                        Open Advance
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => openReconcileModal(pc)}
                      className="px-3.5 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-xl cursor-pointer"
                    >
                      {pc.status === 'open'
                        ? 'Reconcile Advance'
                        : 'View / Edit'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-500">Cash Issued</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {formatNaira(pc.cashIssued)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Approved Expenses</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {formatNaira(approvedSpend)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Remaining Balance</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {formatNaira(remainingBal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Cash Returned</div>
                    <div className="font-mono font-bold text-teal-700 mt-0.5">
                      {formatNaira(pc.cashReturned)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Unreturned Diff</div>
                    <div
                      className={`font-mono font-bold mt-0.5 ${
                        netUnaccounted > 0 ? 'text-amber-700' : 'text-teal-700'
                      }`}
                    >
                      {formatNaira(netUnaccounted)}
                    </div>
                  </div>
                </div>

                {pc.expensesClaimed.length > 0 && (
                  <div className="text-xs text-slate-600 space-y-1">
                    {pc.expensesClaimed.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0"
                      >
                        <span>
                          {item.description}{' '}
                          <span className="font-mono text-slate-400">
                            ({item.receiptRef || 'No receipt'})
                          </span>
                        </span>
                        <span className="font-mono font-semibold text-slate-800">
                          {formatNaira(item.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Issue Advance Modal */}
      <Modal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        title="Issue Petty Cash Advance"
        subtitle="Record cash disbursed from the factory imprest box"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!purpose.trim() || (Number(cashIssued) || 0) <= 0) return;
            issuePettyCashAdvance(
              recipient,
              date,
              purpose.trim(),
              Number(cashIssued),
              notes.trim()
            );
            setPurpose('');
            setNotes('');
            setIssueOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Recipient Staff
              </label>
              <select
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                {state.staff.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Issue Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Cash Amount Issued (₦)
            </label>
            <input
              type="number"
              min="500"
              value={cashIssued}
              onChange={(e) => setCashIssued(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Purpose of Advance
            </label>
            <input
              type="text"
              placeholder="e.g. Borehole PVC fittings, gate union tickets..."
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIssueOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              Disburse Advance
            </button>
          </div>
        </form>
      </Modal>

      {/* Reconcile Petty Cash Modal */}
      <Modal
        open={Boolean(reconciling)}
        onClose={() => setReconciling(null)}
        title={`Reconcile Advance · ${reconciling?.reference || ''}`}
        subtitle={`Issued to ${reconciling?.recipient || ''} · Cash Issued: ${formatNaira(
          reconciling?.cashIssued || 0
        )}`}
        maxWidthClass="max-w-2xl"
      >
        {reconciling && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              reconcilePettyCashAdvance(
                reconciling.id,
                claims,
                Number(deductions) || 0,
                Number(cashReturned) || 0,
                modalUnaccountedAfterReturn === 0,
                reconNotes
              );
              setReconciling(null);
            }}
            className="space-y-4 text-xs"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-slate-800">
                  Itemised Expenses Claimed Against Advance
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setClaims((prev) => [
                      ...prev,
                      {
                        id: `pci-${Date.now()}`,
                        description: '',
                        amount: 0,
                        receiptRef: '',
                        approved: true,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-sky-700 font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Claim Line
                </button>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {claims.map((c, idx) => (
                  <div key={c.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={c.approved}
                      onChange={(e) =>
                        setClaims((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, approved: e.target.checked }
                              : item
                          )
                        )
                      }
                      title="Approved"
                    />
                    <input
                      type="text"
                      placeholder="Item description"
                      value={c.description}
                      onChange={(e) =>
                        setClaims((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, description: e.target.value }
                              : item
                          )
                        )
                      }
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Receipt #"
                      value={c.receiptRef}
                      onChange={(e) =>
                        setClaims((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, receiptRef: e.target.value }
                              : item
                          )
                        )
                      }
                      className="w-28 px-2.5 py-1.5 font-mono rounded-lg border border-slate-200"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="₦"
                      value={c.amount}
                      onChange={(e) =>
                        setClaims((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, amount: Number(e.target.value) }
                              : item
                          )
                        )
                      }
                      className="w-28 px-2.5 py-1.5 font-mono rounded-lg border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setClaims((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Other Authorised Deductions (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  value={deductions}
                  onChange={(e) => setDeductions(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Physical Cash Returned to Safe (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  value={cashReturned}
                  onChange={(e) => setCashReturned(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-sky-50/75 border border-sky-200 space-y-1.5">
              <div className="flex justify-between">
                <span>
                  Remaining Balance (Issued − Approved Spend − Deductions):
                </span>
                <strong className="font-mono">
                  {formatNaira(modalRemainingBalance)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Less Physical Cash Returned:</span>
                <strong className="font-mono text-teal-700">
                  {formatNaira(Number(cashReturned) || 0)}
                </strong>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-sky-200 font-bold">
                <span>Unreconciled Cash Still Outstanding:</span>
                <span
                  className={`font-mono ${
                    modalUnaccountedAfterReturn === 0
                      ? 'text-teal-700'
                      : 'text-amber-700'
                  }`}
                >
                  {formatNaira(modalUnaccountedAfterReturn)}
                </span>
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Reconciliation Notes
              </label>
              <input
                type="text"
                value={reconNotes}
                onChange={(e) => setReconNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReconciling(null)}
                className="px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
              >
                {modalUnaccountedAfterReturn === 0
                  ? 'Save & Close Advance'
                  : 'Save Partial Reconciliation'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
