import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  FileText,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useFactory } from '../context/FactoryContext';
import { RawMaterialMovement, RawMaterialRoll } from '../types';
import {
  exportRowsToCsv,
  formatKg,
  formatLagosDate,
  formatNaira,
  formatTonnes,
} from '../utils/formatters';
import { ConfirmDialog, Modal } from '../components/ui/Modal';

export const RawMaterialsPage: React.FC = () => {
  const {
    state,
    rawMaterialsLoading,
    totalRawLeatherKg,
    setQuickModal,
    adjustRawMaterialRoll,
  } = useFactory();

  const [activeTab, setActiveTab] = useState<'rolls' | 'purchases' | 'movements'>(
    'rolls'
  );
  const [search, setSearch] = useState('');
  const [specFilter, setSpecFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Movement detail modal
  const [selectedMovement, setSelectedMovement] =
    useState<RawMaterialMovement | null>(null);

  // Roll stock adjustment modal + confirm dialog
  const [adjustingRoll, setAdjustingRoll] = useState<RawMaterialRoll | null>(null);
  const [adjType, setAdjType] = useState<
    'returned_usable' | 'waste' | 'adjustment'
  >('adjustment');
  const [adjDelta, setAdjDelta] = useState('-0.5');
  const [adjNotes, setAdjNotes] = useState('');
  const [confirmAdjOpen, setConfirmAdjOpen] = useState(false);
  const [adjError, setAdjError] = useState('');
  const [adjSaving, setAdjSaving] = useState(false);

  const filteredRolls = useMemo(() => {
    return state.rolls.filter((r) => {
      if (specFilter !== 'all' && r.specification !== specFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.rollCode.toLowerCase().includes(q) ||
          r.supplier.toLowerCase().includes(q) ||
          r.invoiceNumber.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.rolls, specFilter, statusFilter, search]);

  const totalInventoryValue = useMemo(
    () =>
      state.rolls.reduce(
        (sum, r) => sum + r.remainingWeightKg * r.costPerKg,
        0
      ),
    [state.rolls]
  );

  const usableRollsCount = state.rolls.filter(
    (r) => r.remainingWeightKg > 0
  ).length;

  return (
    <div className="space-y-6">
      {rawMaterialsLoading && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-800" role="status">
          Loading saved raw material purchases, rolls, and stock movements…
        </div>
      )}
      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Usable Leather Remaining
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatKg(totalRawLeatherKg)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Equivalent to{' '}
            <span className="font-mono font-semibold text-slate-700">
              {formatTonnes(totalRawLeatherKg)}
            </span>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Individual Rolls Available
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {usableRollsCount}{' '}
            <span className="text-sm font-normal text-slate-500">
              / {state.rolls.length} total
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Tracked individually by roll weight
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Raw Inventory Valuation
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNaira(Math.round(totalInventoryValue))}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Held as asset until issued &amp; sold
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Reorder Status
            </span>
            {totalRawLeatherKg < state.settings.lowStockLeatherKg && (
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            )}
          </div>
          <div
            className={`text-base font-bold mt-1 ${
              totalRawLeatherKg < state.settings.lowStockLeatherKg
                ? 'text-amber-700'
                : 'text-teal-700'
            }`}
          >
            {totalRawLeatherKg < state.settings.lowStockLeatherKg
              ? 'Below Threshold — Restock Soon'
              : 'Adequate Film Buffer'}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Alert threshold: {formatKg(state.settings.lowStockLeatherKg)}
          </div>
        </div>
      </div>

      {/* Main Workspace Surface */}
      <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-5">
        {/* Tabs + Primary Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 self-start">
            {(
              [
                { id: 'rolls', label: `Roll Inventory (${state.rolls.length})` },
                {
                  id: 'purchases',
                  label: `Purchases (${state.purchases.length})`,
                },
                {
                  id: 'movements',
                  label: `Stock Ledger (${state.rawMovements.length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  'Anasam_raw_rolls.csv',
                  [
                    'Roll ID',
                    'Specification',
                    'Original Kg',
                    'Remaining Kg',
                    'Cost/Kg',
                    'Supplier',
                    'Purchase Date',
                    'Status',
                  ],
                  filteredRolls.map((r) => [
                    r.rollCode,
                    r.specification,
                    r.originalWeightKg,
                    r.remainingWeightKg,
                    r.costPerKg,
                    r.supplier,
                    r.purchaseDate,
                    r.status,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => setQuickModal('purchase')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> Record Purchase
            </button>
          </div>
        </div>

        {/* TAB 1: ROLL INVENTORY */}
        {activeTab === 'rolls' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search roll ID, invoice, supplier..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200"
                />
              </div>
              <select
                value={specFilter}
                onChange={(e) => setSpecFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
              >
                <option value="all">All Specifications</option>
                {state.settings.leatherSpecs.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
              >
                <option value="all">All Roll Statuses</option>
                <option value="available">Available (Unopened)</option>
                <option value="in_use">Partially Used (In Use)</option>
                <option value="depleted">Depleted (0 kg)</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 pr-4">Roll ID</th>
                    <th className="py-3 px-3">Leather Specification</th>
                    <th className="py-3 px-3 text-right">Original</th>
                    <th className="py-3 px-3 text-right">Remaining</th>
                    <th className="py-3 px-3 text-right">Roll Cost</th>
                    <th className="py-3 px-3">Supplier</th>
                    <th className="py-3 px-3">Purchased</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredRolls.map((roll) => (
                    <tr
                      key={roll.id}
                      className="hover:bg-sky-50/40 transition-colors"
                    >
                      <td className="py-3 pr-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {roll.rollCode}
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {roll.specification}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        {formatKg(roll.originalWeightKg)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatKg(roll.remainingWeightKg)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatNaira(roll.totalRollCost)}
                      </td>
                      <td className="py-3 px-3 text-slate-600 max-w-[180px] truncate">
                        {roll.supplier}
                      </td>
                      <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                        {formatLagosDate(roll.purchaseDate)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            roll.status === 'available'
                              ? 'text-teal-700'
                              : roll.status === 'in_use'
                              ? 'text-sky-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {roll.status === 'available'
                            ? 'Available'
                            : roll.status === 'in_use'
                            ? 'In Use'
                            : 'Depleted'}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustingRoll(roll);
                            setAdjDelta('-0.5');
                            setAdjNotes('');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" /> Adjust
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredRolls.length === 0 && (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-10 text-center text-xs text-slate-400"
                      >
                        No raw material rolls match your current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* TAB 2: PURCHASES HISTORY */}
        {activeTab === 'purchases' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 pr-4">Invoice</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Supplier</th>
                  <th className="py-3 px-3">Specification</th>
                  <th className="py-3 px-3 text-right">Rolls</th>
                  <th className="py-3 px-3 text-right">Total Weight</th>
                  <th className="py-3 px-3 text-right">Purchase Cost</th>
                  <th className="py-3 pl-3">Payment &amp; Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {state.purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-sky-50/40">
                    <td className="py-3 pr-4 font-mono font-semibold text-slate-900">
                      {p.invoiceNumber}
                    </td>
                    <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                      {formatLagosDate(p.purchaseDate)}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-800">
                      {p.supplier}
                    </td>
                    <td className="py-3 px-3 text-slate-600">{p.specification}</td>
                    <td className="py-3 px-3 text-right font-mono">
                      {p.rollsCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold">
                      {formatKg(p.totalWeightKg)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                      {formatNaira(p.totalCost)}
                    </td>
                    <td className="py-3 pl-3 text-slate-600">
                      {p.paymentMethod}
                      {p.receiptName && (
                        <span className="text-sky-700 ml-1.5 inline-flex items-center gap-0.5">
                          · <FileText className="w-3 h-3 inline" /> {p.receiptName}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: STOCK MOVEMENTS LEDGER */}
        {activeTab === 'movements' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 px-3">Roll ID</th>
                  <th className="py-3 px-3">Movement Type</th>
                  <th className="py-3 px-3 text-right">Weight Change</th>
                  <th className="py-3 px-3 text-right">Roll Balance</th>
                  <th className="py-3 px-3">Reference</th>
                  <th className="py-3 px-3">Recorded By</th>
                  <th className="py-3 pl-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {state.rawMovements.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedMovement(m)}
                    className="hover:bg-sky-50/40 cursor-pointer"
                  >
                    <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">
                      {formatLagosDate(m.date)}
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-900">
                      {m.rollCode}
                    </td>
                    <td className="py-3 px-3 text-slate-700 capitalize">
                      {m.type.replace(/_/g, ' ')}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono font-semibold ${
                        m.weightChangeKg >= 0 ? 'text-teal-700' : 'text-slate-800'
                      }`}
                    >
                      {m.weightChangeKg >= 0 ? '+' : ''}
                      {m.weightChangeKg} kg
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-600">
                      {m.balanceAfterKg} kg
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600">
                      {m.reference}
                    </td>
                    <td className="py-3 px-3 text-slate-600">{m.recordedBy}</td>
                    <td className="py-3 pl-3 text-right">
                      <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                        <Eye className="w-3.5 h-3.5" /> View
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Movement Detail Modal */}
      <Modal
        open={Boolean(selectedMovement)}
        onClose={() => setSelectedMovement(null)}
        title={`Raw Material Movement · ${selectedMovement?.rollCode || ''}`}
        subtitle={`Reference: ${selectedMovement?.reference || ''}`}
        maxWidthClass="max-w-md"
      >
        {selectedMovement && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
              <div>
                <div className="text-slate-500">Date</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {formatLagosDate(selectedMovement.date)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Movement Type</div>
                <div className="font-semibold text-slate-900 capitalize mt-0.5">
                  {selectedMovement.type.replace(/_/g, ' ')}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Weight Delta</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {selectedMovement.weightChangeKg >= 0 ? '+' : ''}
                  {selectedMovement.weightChangeKg} kg
                </div>
              </div>
              <div>
                <div className="text-slate-500">Roll Balance After</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {selectedMovement.balanceAfterKg} kg
                </div>
              </div>
            </div>
            <div>
              <div className="text-slate-500 mb-1">Specification</div>
              <div className="font-medium text-slate-800">
                {selectedMovement.specification}
              </div>
            </div>
            <div>
              <div className="text-slate-500 mb-1">Ledger Notes</div>
              <p className="text-slate-700 bg-sky-50/50 p-3 rounded-xl border border-sky-100">
                {selectedMovement.notes || 'No additional notes recorded.'}
              </p>
            </div>
            <div className="text-slate-500 pt-2 border-t border-slate-100">
              Recorded by <strong>{selectedMovement.recordedBy}</strong>
            </div>
          </div>
        )}
      </Modal>

      {/* Adjust Roll Weight Modal */}
      <Modal
        open={Boolean(adjustingRoll)}
        onClose={() => setAdjustingRoll(null)}
        title={`Adjust Roll Weight · ${adjustingRoll?.rollCode || ''}`}
        subtitle={`Current remaining balance: ${adjustingRoll?.remainingWeightKg ?? 0} kg`}
        maxWidthClass="max-w-md"
      >
        {adjustingRoll && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!adjNotes.trim() || (Number(adjDelta) || 0) === 0) return;
              setAdjError('');
              setConfirmAdjOpen(true);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Adjustment Classification
              </label>
              <select
                value={adjType}
                onChange={(e) =>
                  setAdjType(
                    e.target.value as 'returned_usable' | 'waste' | 'adjustment'
                  )
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="adjustment">Scale Verification Adjustment</option>
                <option value="returned_usable">Usable Film Returned (+kg)</option>
                <option value="waste">Damaged / Core Waste Deduction (-kg)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Weight Change in kg (use negative to deduct, positive to add)
              </label>
              <input
                type="number"
                step="0.1"
                value={adjDelta}
                onChange={(e) => setAdjDelta(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mandatory Audit Reason
              </label>
              <input
                type="text"
                placeholder="e.g. Digital scale re-weighing variance"
                value={adjNotes}
                onChange={(e) => setAdjNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAdjustingRoll(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
              >
                Review &amp; Confirm
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmAdjOpen}
        onClose={() => setConfirmAdjOpen(false)}
        onConfirm={async () => {
          if (!adjustingRoll) return;
          setAdjSaving(true);
          try {
            await adjustRawMaterialRoll({
              rollId: adjustingRoll.id,
              type: adjType,
              weightDeltaKg: Number(adjDelta),
              notes: adjNotes.trim(),
            });
            setConfirmAdjOpen(false);
            setAdjustingRoll(null);
          } catch (error) {
            setAdjError(error instanceof Error ? error.message : 'Stock adjustment could not be saved.');
            return false;
          } finally {
            setAdjSaving(false);
          }
        }}
        title="Confirm Raw Material Adjustment"
        confirmLabel={adjSaving ? 'Saving…' : 'Post Stock Adjustment'}
        description={adjError || `Apply ${Number(adjDelta) >= 0 ? '+' : ''}${adjDelta} kg adjustment to roll ${adjustingRoll?.rollCode}? This will be permanently logged in the raw material stock ledger.`}
      />
    </div>
  );
};
