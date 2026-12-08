import { ClipboardCheck, Download, MinusCircle, Search } from "lucide-react";
import React, { useMemo, useState } from "react";
import { ConfirmDialog, Modal } from "../components/ui/Modal";
import { useFactory } from "../context/FactoryContext";
import { FinishedMovementType } from "../types";
import {
  exportRowsToCsv,
  formatLagosDate,
  formatNumber,
} from "../utils/formatters";

export const FinishedStockPage: React.FC = () => {
  const {
    state,
    currentFinishedStock,
    reconcilePhysicalFinishedStock,
    recordFinishedStockMovement,
  } = useFactory();

  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  // Physical stock reconciliation modal
  const [reconModalOpen, setReconModalOpen] = useState(false);
  const [physicalCount, setPhysicalCount] = useState(
    String(currentFinishedStock),
  );
  const [reconReason, setReconReason] = useState("");
  const [confirmRecon, setConfirmRecon] = useState(false);

  // Manual damaged / return stock entry modal
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualType, setManualType] = useState<"damaged" | "good_return">(
    "damaged",
  );
  const [manualQty, setManualQty] = useState("15");
  const [manualRef, setManualRef] = useState("");
  const [manualReason, setManualReason] = useState("");

  const breakdown = useMemo(() => {
    let prodIn = 0;
    let truckOut = 0;
    let directOut = 0;
    let goodReturn = 0;
    let damaged = 0;
    let adjustments = 0;

    for (const m of state.finishedMovements) {
      if (m.type === "production_in") prodIn += m.quantityChange;
      else if (m.type === "truck_dispatch")
        truckOut += Math.abs(m.quantityChange);
      else if (m.type === "direct_sale")
        directOut += Math.abs(m.quantityChange);
      else if (m.type === "good_return") goodReturn += m.quantityChange;
      else if (m.type === "damaged") damaged += Math.abs(m.quantityChange);
      else if (m.type === "reconciliation_adjustment")
        adjustments += m.quantityChange;
    }

    return {
      opening: state.finishedOpeningStock,
      prodIn,
      truckOut,
      directOut,
      goodReturn,
      damaged,
      adjustments,
      closing: currentFinishedStock,
    };
  }, [
    state.finishedMovements,
    state.finishedOpeningStock,
    currentFinishedStock,
  ]);

  const filteredMovements = useMemo(() => {
    return state.finishedMovements.filter((m) => {
      if (typeFilter !== "all" && m.type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          m.reference.toLowerCase().includes(q) ||
          m.reason.toLowerCase().includes(q) ||
          m.recordedBy.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.finishedMovements, typeFilter, search]);

  const countDifference = (Number(physicalCount) || 0) - currentFinishedStock;

  const formatMovementLabel = (t: FinishedMovementType) => {
    switch (t) {
      case "production_in":
        return "Received from Production";
      case "truck_dispatch":
        return "Dispatched to Truck";
      case "direct_sale":
        return "Direct Factory Sale";
      case "good_return":
        return "Good Bags Returned";
      case "damaged":
        return "Damaged / Burst";
      case "reconciliation_adjustment":
        return "Physical Count Adjustment";
    }
  };

  return (
    <div className="space-y-6">
      {/* 8-Metric Finished Stock Balance Strip */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Finished Water Bags Stock Summary
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Every bag entering or leaving the Store requires an audited ledger
              movement
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setManualQty("15");
                setManualReason("");
                setManualRef(`DMG-${Date.now().toString().slice(-4)}`);
                setManualModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl cursor-pointer whitespace-nowrap"
            >
              <MinusCircle className="w-3.5 h-3.5 text-red-600" /> Log Damaged /
              Return
            </button>
            <button
              type="button"
              onClick={() => {
                setPhysicalCount(String(currentFinishedStock));
                setReconReason("");
                setReconModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            >
              <ClipboardCheck className="w-4 h-4" /> Physical Stock
              Reconciliation
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-white/80 border border-slate-200/70">
            <div className="text-slate-500">Opening Stock</div>
            <div className="text-base font-bold font-mono text-slate-900 mt-1">
              {formatNumber(breakdown.opening)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/80 border border-slate-200/70">
            <div className="text-slate-500">+ Production In</div>
            <div className="text-base font-bold font-mono text-teal-700 mt-1">
              +{formatNumber(breakdown.prodIn)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/80 border border-slate-200/70">
            <div className="text-slate-500">- Truck Dispatch</div>
            <div className="text-base font-bold font-mono text-slate-800 mt-1">
              -{formatNumber(breakdown.truckOut)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/80 border border-slate-200/70">
            <div className="text-slate-500">- Direct Sales</div>
            <div className="text-base font-bold font-mono text-slate-800 mt-1">
              -{formatNumber(breakdown.directOut)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/80 border border-slate-200/70">
            <div className="text-slate-500">+ Returned Good</div>
            <div className="text-base font-bold font-mono text-teal-700 mt-1">
              +{formatNumber(breakdown.goodReturn)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/80 border border-slate-200/70">
            <div className="text-slate-500">- Damaged Bags</div>
            <div className="text-base font-bold font-mono text-red-700 mt-1">
              -{formatNumber(breakdown.damaged)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/80 border border-slate-200/70">
            <div className="text-slate-500">Adjustments</div>
            <div className="text-base font-bold font-mono text-slate-800 mt-1">
              {breakdown.adjustments >= 0 ? "+" : ""}
              {formatNumber(breakdown.adjustments)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-sky-600 text-white shadow-xs">
            <div className="text-sky-100">Closing Stock</div>
            <div className="text-base font-bold font-mono mt-1">
              {formatNumber(breakdown.closing)}
            </div>
          </div>
        </div>
      </div>

      {/* Stock Movement Ledger */}
      <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Finished Goods Movement Ledger
            </h3>
            <p className="text-xs text-slate-500">
              Duplicate movement references are automatically blocked
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search reference or reason..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
            >
              <option value="all">All Movement Types</option>
              <option value="production_in">Received from Production</option>
              <option value="truck_dispatch">Truck Dispatches</option>
              <option value="direct_sale">Direct Sales</option>
              <option value="good_return">Good Returns</option>
              <option value="damaged">Damaged Bags</option>
              <option value="reconciliation_adjustment">Adjustments</option>
            </select>
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  "Anasam_finished_stock_ledger.csv",
                  [
                    "Date",
                    "Reference",
                    "Movement Type",
                    "Quantity Change",
                    "Balance After",
                    "Reason",
                    "Recorded By",
                  ],
                  filteredMovements.map((m) => [
                    m.date,
                    m.reference,
                    formatMovementLabel(m.type),
                    m.quantityChange,
                    m.balanceAfter,
                    m.reason,
                    m.recordedBy,
                  ]),
                )
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-3 pr-4">Date</th>
                <th className="py-3 px-3">Reference</th>
                <th className="py-3 px-3">Movement Category</th>
                <th className="py-3 px-3 text-right">Qty Change</th>
                <th className="py-3 px-3 text-right">Running Balance</th>
                <th className="py-3 px-3">Recorded Reason</th>
                <th className="py-3 pl-3">Staff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredMovements.map((m) => (
                <tr key={m.id} className="hover:bg-sky-50/40">
                  <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">
                    {formatLagosDate(m.date)}
                  </td>
                  <td className="py-3 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {m.reference}
                  </td>
                  <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                    {formatMovementLabel(m.type)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono font-bold ${
                      m.quantityChange >= 0 ? "text-teal-700" : "text-slate-900"
                    }`}
                  >
                    {m.quantityChange >= 0 ? "+" : ""}
                    {formatNumber(m.quantityChange)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-600">
                    {formatNumber(m.balanceAfter)}
                  </td>
                  <td className="py-3 px-3 text-slate-600">{m.reason}</td>
                  <td className="py-3 pl-3 text-slate-500 whitespace-nowrap">
                    {m.recordedBy}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Physical Count Reconciliation Modal */}
      <Modal
        open={reconModalOpen}
        onClose={() => setReconModalOpen(false)}
        title="Physical Finished Stock Reconciliation"
        subtitle={`Current Ledger Closing Stock: ${formatNumber(currentFinishedStock)} bags`}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reconReason.trim()) return;
            setConfirmRecon(true);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Physical Counted Bags in Store
            </label>
            <input
              type="number"
              min="0"
              value={physicalCount}
              onChange={(e) => setPhysicalCount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              required
            />
          </div>

          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
              countDifference === 0
                ? "bg-teal-50/70 border-teal-200 text-teal-900"
                : "bg-amber-50/80 border-amber-300 text-amber-900"
            }`}
          >
            <span>Resulting Stock Variance:</span>
            <strong className="font-mono text-sm">
              {countDifference >= 0 ? "+" : ""}
              {formatNumber(countDifference)} bags
            </strong>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Mandatory Reconciliation Explanation
            </label>
            <input
              type="text"
              placeholder="e.g. End-of-shift cold room floor count by Supervisor & Manager"
              value={reconReason}
              onChange={(e) => setReconReason(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setReconModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              Verify &amp; Post Adjustment
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmRecon}
        onClose={() => setConfirmRecon(false)}
        onConfirm={async () => {
          await reconcilePhysicalFinishedStock(
            Number(physicalCount) || 0,
            reconReason.trim(),
          );
          setReconModalOpen(false);
        }}
        title="Confirm Stock Reconciliation"
        description={`Adjust finished stock from ${formatNumber(
          currentFinishedStock,
        )} bags to ${formatNumber(
          Number(physicalCount) || 0,
        )} bags (difference: ${
          countDifference >= 0 ? "+" : ""
        }${formatNumber(countDifference)} bags)?`}
        confirmLabel="Post Reconciliation"
      />

      {/* Manual Damaged / Return Modal */}
      <Modal
        open={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title="Record Damaged or Returned Bags"
        subtitle="Logs an audited stock movement with duplicate reference protection"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const qty = Math.abs(Number(manualQty) || 0);
            if (qty <= 0 || !manualReason.trim()) return;
            const delta = manualType === "damaged" ? -qty : qty;
            const ok = await recordFinishedStockMovement(
              manualType,
              delta,
              manualReason.trim(),
              manualRef.trim(),
            );
            if (ok) setManualModalOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Movement Type
            </label>
            <select
              value={manualType}
              onChange={(e) =>
                setManualType(e.target.value as "damaged" | "good_return")
              }
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            >
              <option value="damaged">
                Damaged / Leaking Bags Deduction (-)
              </option>
              <option value="good_return">Good Unsold Bags Returned (+)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quantity (Bags)
              </label>
              <input
                type="number"
                min="1"
                value={manualQty}
                onChange={(e) => setManualQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Unique Reference
              </label>
              <input
                type="text"
                value={manualRef}
                onChange={(e) => setManualRef(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Reason / Inspection Note
            </label>
            <input
              type="text"
              placeholder="e.g. Torn outer bundle during forklift transfer"
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setManualModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              Save Stock Entry
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
