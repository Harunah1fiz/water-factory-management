import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Plus,
  Trash2,
} from 'lucide-react';
import { useFactory } from '../context/FactoryContext';
import { PettyCashAdvance, PettyCashClaimItem } from '../types';
import {
  CURRENT_LAGOS_DATE,
  formatLagosDate,
  formatNaira,
} from '../utils/formatters';
import { Modal } from '../components/ui/Modal';
import { getPettyCashLedger, PettyCashLedgerSnapshot, recordPettyCashTransaction } from '../services/api';

export const PettyCashPage: React.FC = () => {
  const {
    state,
    activeUser,
    issuePettyCashAdvance,
    reconcilePettyCashAdvance,
  } = useFactory();

  // Issue advance modal
  const [issueOpen, setIssueOpen] = useState(false);
  const [recipient, setRecipient] = useState('Segun Balogun');
  const [date, setDate] = useState(CURRENT_LAGOS_DATE);
  const [purpose, setPurpose] = useState('');
  const [cashIssued, setCashIssued] = useState('35000');
  const [notes, setNotes] = useState('');

  // Reconcile modal
  const [reconciling, setReconciling] = useState<PettyCashAdvance | null>(null);
  const [claims, setClaims] = useState<PettyCashClaimItem[]>([]);
  const [deductions, setDeductions] = useState('0');
  const [cashReturned, setCashReturned] = useState('0');
  const [reconNotes, setReconNotes] = useState('');
  const [ledger, setLedger] = useState<PettyCashLedgerSnapshot | null>(null);
  const [ledgerError, setLedgerError] = useState('');
  const [ledgerLoading, setLedgerLoading] = useState(true);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerType, setLedgerType] = useState<'opening' | 'replenishment' | 'expense'>('opening');
  const [ledgerDate, setLedgerDate] = useState(CURRENT_LAGOS_DATE);
  const [ledgerCategory, setLedgerCategory] = useState('Other expenses');
  const [ledgerDescription, setLedgerDescription] = useState('');
  const [ledgerAmount, setLedgerAmount] = useState('');
  const [ledgerReference, setLedgerReference] = useState('');
  const [ledgerSaving, setLedgerSaving] = useState(false);
  const [ledgerStartDate, setLedgerStartDate] = useState('');
  const [ledgerEndDate, setLedgerEndDate] = useState('');

  const refreshLedger = async () => {
    setLedgerLoading(true);
    try { setLedger(await getPettyCashLedger()); setLedgerError(''); }
    catch (error) { setLedgerError(error instanceof Error ? error.message : 'Could not load petty cash ledger.'); }
    finally { setLedgerLoading(false); }
  };
  useEffect(() => { void refreshLedger(); }, []);

  const saveLedgerTransaction = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ledgerDescription.trim() || Number(ledgerAmount) <= 0) return;
    setLedgerSaving(true);
    try {
      await recordPettyCashTransaction({ transaction_type: ledgerType, date: ledgerDate, category: ledgerCategory, description: ledgerDescription.trim(), amount: ledgerAmount, reference: ledgerReference.trim() || null, recorded_by: activeUser.name });
      setLedgerDescription(''); setLedgerAmount(''); setLedgerReference(''); setLedgerOpen(false);
      await refreshLedger();
    } catch (error) { setLedgerError(error instanceof Error ? error.message : 'Could not save transaction.'); }
    finally { setLedgerSaving(false); }
  };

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
      <section className="data-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-base font-bold text-slate-900">Petty Cash Ledger</h2><p className="text-xs text-slate-500 mt-1">Balance is calculated from the opening amount, replenishments and recorded spending. Do not enter the same cash payment again in the general Expenses register.</p></div>
          <button type="button" onClick={() => { setLedgerType(ledger?.transactions.length ? 'replenishment' : 'opening'); setLedgerOpen(true); }} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 rounded-xl"><Plus className="w-4 h-4"/> Record Ledger Entry</button>
        </div>
        {ledgerError && <div role="alert" className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">{ledgerError} <button onClick={() => void refreshLedger()} className="font-semibold underline ml-2">Retry</button></div>}
        {ledgerLoading ? <p className="text-xs text-slate-500">Loading ledger…</p> : ledger && <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 p-4"><div className="text-xs text-slate-500">Opening balance</div><div className="mt-1 font-mono font-bold">{formatNaira(Number(ledger.opening_balance))}</div></div>
            <div className="rounded-xl bg-slate-50 p-4"><div className="text-xs text-slate-500">Available balance</div><div className="mt-1 font-mono font-bold text-teal-700">{formatNaira(Number(ledger.current_balance))}</div></div>
            <div className="rounded-xl bg-slate-50 p-4"><div className="text-xs text-slate-500">Ledger transactions</div><div className="mt-1 font-mono font-bold">{ledger.transactions.length}</div></div>
          </div>
          <div className="flex flex-wrap gap-2"><label className="text-xs text-slate-500">From <input type="date" value={ledgerStartDate} onChange={(e) => setLedgerStartDate(e.target.value)} className="ml-1 px-2 py-1 rounded-lg border"/></label><label className="text-xs text-slate-500">To <input type="date" value={ledgerEndDate} onChange={(e) => setLedgerEndDate(e.target.value)} className="ml-1 px-2 py-1 rounded-lg border"/></label><button onClick={() => { setLedgerStartDate(''); setLedgerEndDate(''); }} className="text-xs text-sky-700">Clear dates</button></div>
          {ledger.transactions.filter((entry) => (!ledgerStartDate || entry.date >= ledgerStartDate) && (!ledgerEndDate || entry.date <= ledgerEndDate)).length ? <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b text-slate-500"><th className="py-2">Date</th><th>Type</th><th>Category / description</th><th>Recorded by</th><th className="text-right">Amount</th></tr></thead><tbody className="divide-y">{ledger.transactions.filter((entry) => (!ledgerStartDate || entry.date >= ledgerStartDate) && (!ledgerEndDate || entry.date <= ledgerEndDate)).map((entry) => <tr key={entry.id}><td className="py-2">{formatLagosDate(entry.date)}</td><td className="capitalize">{entry.transaction_type.replace('_', ' ')}</td><td>{entry.category && <b>{entry.category}: </b>}{entry.description}</td><td>{entry.recorded_by}</td><td className={`text-right font-mono font-semibold ${entry.transaction_type === 'expense' ? 'text-red-700' : 'text-teal-700'}`}>{entry.transaction_type === 'expense' ? '−' : '+'}{formatNaira(Number(entry.amount))}</td></tr>)}</tbody></table></div> : <p className="py-4 text-center text-xs text-slate-500">No ledger entries match this date range.</p>}
        </>}
      </section>
      <Modal open={ledgerOpen} onClose={() => setLedgerOpen(false)} title="Record Petty Cash Ledger Entry" subtitle="Ledger transactions update the calculated balance." maxWidthClass="max-w-lg"><form onSubmit={saveLedgerTransaction} className="space-y-3 text-xs">
        <label className="block">Entry type<select value={ledgerType} onChange={(e) => setLedgerType(e.target.value as typeof ledgerType)} className="mt-1 w-full rounded-xl border p-2 bg-white" disabled={!ledger?.transactions.length}><option value="opening">Opening balance</option><option value="replenishment">Cash received / replenishment</option><option value="expense">Cash expense</option></select></label>
        <label className="block">Date<input type="date" value={ledgerDate} onChange={(e) => setLedgerDate(e.target.value)} className="mt-1 w-full rounded-xl border p-2" required/></label>
        <label className="block">Category<input value={ledgerCategory} onChange={(e) => setLedgerCategory(e.target.value)} className="mt-1 w-full rounded-xl border p-2"/></label>
        <label className="block">Description<input value={ledgerDescription} onChange={(e) => setLedgerDescription(e.target.value)} className="mt-1 w-full rounded-xl border p-2" required/></label>
        <label className="block">Amount<input type="number" min="0.01" step="0.01" value={ledgerAmount} onChange={(e) => setLedgerAmount(e.target.value)} className="mt-1 w-full rounded-xl border p-2" required/></label>
        <label className="block">Reference (optional)<input value={ledgerReference} onChange={(e) => setLedgerReference(e.target.value)} className="mt-1 w-full rounded-xl border p-2"/></label>
        <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setLedgerOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100">Cancel</button><button disabled={ledgerSaving} className="px-4 py-2 rounded-xl bg-sky-600 text-white disabled:opacity-50">{ledgerSaving ? 'Saving…' : 'Save Entry'}</button></div>
      </form></Modal>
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
                  <div className="max-h-40 space-y-1 overflow-y-auto overscroll-contain pr-2 text-xs text-slate-600">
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
          onSubmit={async (e) => {
            e.preventDefault();
            if (!purpose.trim() || (Number(cashIssued) || 0) <= 0) return;
            await issuePettyCashAdvance(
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
            onSubmit={async (e) => {
              e.preventDefault();
              await reconcilePettyCashAdvance(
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
