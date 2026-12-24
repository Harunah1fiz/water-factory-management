import React, { useState } from "react";
import { Distribution } from "./Distribution";
import { AlertTriangle, CheckCircle2, ClipboardCheck } from "lucide-react";
import { useFactory } from "../context/FactoryContext";
import { DispatchTrip } from "../types";
import { formatNaira, formatNumber } from "../utils/formatters";
import { Modal } from "../components/ui/Modal";

export const TrucksDispatchPage: React.FC = () => {
  const { state, reconcileDispatchTrip } = useFactory();
  // Trip reconciliation modal state
  const [reconTrip, setReconTrip] = useState<DispatchTrip | null>(null);
  const [bagsSold, setBagsSold] = useState("0");
  const [goodReturned, setGoodReturned] = useState("0");
  const [damagedBags, setDamagedBags] = useState("0");
  const [otherAdj, setOtherAdj] = useState("0");
  const [adjNotes, setAdjNotes] = useState("");
  const [cashCollected, setCashCollected] = useState("0");
  const [transfersReceived, setTransfersReceived] = useState("0");
  const [creditSales, setCreditSales] = useState("0");
  const [creditCustomerId, setCreditCustomerId] = useState("");
  const [tripExpenses, setTripExpenses] = useState("0");
  const [tripNotes, setTripNotes] = useState("");
  const [reconError, setReconError] = useState("");
  const [reconSaving, setReconSaving] = useState(false);
  const openReconciliation = (trip: DispatchTrip) => {
    setReconTrip(trip);
    if (trip.reconciliation) {
      const r = trip.reconciliation;
      setBagsSold(String(r.bagsSold));
      setGoodReturned(String(r.goodBagsReturned));
      setDamagedBags(String(r.damagedBags));
      setOtherAdj(String(r.otherAdjustments));
      setAdjNotes(r.adjustmentNotes);
      setCashCollected(String(r.cashCollected));
      setTransfersReceived(String(r.bankTransfersReceived));
      setCreditSales(String(r.creditSalesAmount));
      setCreditCustomerId(r.creditCustomerId || "");
      setTripExpenses(String(r.actualTripExpenses));
      setTripNotes(r.notes);
    } else {
      const defaultSold = trip.bagsLoaded;
      setBagsSold(String(defaultSold));
      setGoodReturned("0");
      setDamagedBags("0");
      setOtherAdj("0");
      setAdjNotes("");
      setCashCollected(String(defaultSold * trip.sellingPricePerBag));
      setTransfersReceived("0");
      setCreditSales("0");
      setCreditCustomerId("");
      setTripExpenses(String(trip.estimatedFuelAndTripExpense));
      setTripNotes("");
    }
  };
  const accountedBags =
    (Number(bagsSold) || 0) +
    (Number(goodReturned) || 0) +
    (Number(damagedBags) || 0) +
    (Number(otherAdj) || 0);
  const stockVariance = reconTrip ? reconTrip.bagsLoaded - accountedBags : 0;

  const expectedSalesMoney = reconTrip
    ? (Number(bagsSold) || 0) * reconTrip.sellingPricePerBag
    : 0;
  const accountedMoney =
    (Number(cashCollected) || 0) +
    (Number(transfersReceived) || 0) +
    (Number(creditSales) || 0);
  const cashVariance = expectedSalesMoney - accountedMoney;
  return (
    <>
      <Distribution legacy={openReconciliation} />
      <Modal
        open={Boolean(reconTrip)}
        busy={reconSaving}
        footer={
          <div className="flex justify-end gap-2 flex-wrap">
            <button
              type="button"
              disabled={reconSaving}
              onClick={() => setReconTrip(null)}
              className="min-h-11 px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="legacy-trip"
              disabled={reconSaving}
              className="min-h-11 px-5 py-2 font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              {reconSaving ? "Saving…" : "Save Trip Reconciliation"}
            </button>
          </div>
        }
        onClose={() => setReconTrip(null)}
        title={`Trip Reconciliation · ${reconTrip?.dispatchNumber || ""}`}
        subtitle={`${reconTrip?.truckCode || ""} (${
          reconTrip?.driverName || ""
        }) · Loaded: ${formatNumber(reconTrip?.bagsLoaded || 0)} bags @ ₦${
          reconTrip?.sellingPricePerBag || 0
        }/bag`}
        maxWidthClass="max-w-2xl"
      >
        {reconTrip && (
          <form
            id="legacy-trip"
            onSubmit={async (e) => {
              e.preventDefault();
              setReconError("");
              setReconSaving(true);
              try {
                await reconcileDispatchTrip(reconTrip.id, {
                  bagsSold: Number(bagsSold) || 0,
                  goodBagsReturned: Number(goodReturned) || 0,
                  damagedBags: Number(damagedBags) || 0,
                  otherAdjustments: Number(otherAdj) || 0,
                  adjustmentNotes: adjNotes.trim(),
                  cashCollected: Number(cashCollected) || 0,
                  bankTransfersReceived: Number(transfersReceived) || 0,
                  creditSalesAmount: Number(creditSales) || 0,
                  creditCustomerId: creditCustomerId || undefined,
                  actualTripExpenses: Number(tripExpenses) || 0,
                  notes: tripNotes.trim(),
                });
                setReconTrip(null);
              } catch (error) {
                setReconError(
                  error instanceof Error
                    ? error.message
                    : "Trip commission could not be saved.",
                );
              } finally {
                setReconSaving(false);
              }
            }}
            className="space-y-5 text-base leading-relaxed"
          >
            {reconError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {reconError}
              </div>
            )}
            {/* Section A: Physical Bag Reconciliation */}
            <div className="space-y-3">
              <div className="font-bold text-slate-900">
                1. Physical Stock Reconciliation (Loaded:{" "}
                {formatNumber(reconTrip.bagsLoaded)} bags)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">
                    Bags Sold / Delivered
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={bagsSold}
                    onChange={(e) => setBagsSold(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Good Bags Returned
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={goodReturned}
                    onChange={(e) => setGoodReturned(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Damaged Bags
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={damagedBags}
                    onChange={(e) => setDamagedBags(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Other Adjustments
                  </label>
                  <input
                    type="number"
                    value={otherAdj}
                    onChange={(e) => setOtherAdj(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  stockVariance === 0
                    ? "bg-teal-50/70 border-teal-200 text-teal-900"
                    : "bg-red-50 border-red-300 text-red-900"
                }`}
              >
                <span>
                  Loaded ({formatNumber(reconTrip.bagsLoaded)}) = Sold (
                  {formatNumber(Number(bagsSold) || 0)}) + Returned (
                  {formatNumber(Number(goodReturned) || 0)}) + Damaged (
                  {formatNumber(Number(damagedBags) || 0)}) + Adj (
                  {formatNumber(Number(otherAdj) || 0)})
                </span>
                <strong className="font-mono">
                  {stockVariance === 0
                    ? "Quantities Reconcile"
                    : `Discrepancy: ${stockVariance} bags unaccounted`}
                </strong>
              </div>

              {(Number(damagedBags) || 0) > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                  <strong>Gate Quality Flag:</strong>{" "}
                  {formatNumber(Number(damagedBags) || 0)} damaged bag(s) will
                  be flagged separately for supervisor inspection even when
                  total quantities reconcile.
                </div>
              )}
            </div>

            {/* Section B: Financial Cash Reconciliation */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 flex items-center justify-between gap-3">
                <div className="text-teal-900">
                  Driver commission on {formatNumber(Number(bagsSold) || 0)}{" "}
                  delivered bags ×{" "}
                  {formatNaira(
                    state.drivers.find(
                      (driver) => driver.id === reconTrip.driverId,
                    )?.commissionRatePerBag ?? 4,
                  )}{" "}
                  per bag
                </div>
                <strong className="font-mono text-sm text-teal-800">
                  {formatNaira(
                    (Number(bagsSold) || 0) *
                      (state.drivers.find(
                        (driver) => driver.id === reconTrip.driverId,
                      )?.commissionRatePerBag ?? 4),
                  )}
                </strong>
              </div>
              <div className="font-bold text-slate-900">
                2. Financial Collection Reconciliation (Expected Sales:{" "}
                {formatNaira(expectedSalesMoney)})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">
                    Physical Cash Handed In (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={cashCollected}
                    onChange={(e) => setCashCollected(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Bank Transfers Verified (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={transfersReceived}
                    onChange={(e) => setTransfersReceived(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Approved Route Credit Sales (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={creditSales}
                    onChange={(e) => setCreditSales(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              {(Number(creditSales) || 0) > 0 && (
                <div>
                  <label className="block text-slate-600 mb-1">
                    Assign Route Credit Balance to Customer Account
                  </label>
                  <select
                    value={creditCustomerId}
                    onChange={(e) => setCreditCustomerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="">Select Customer Account...</option>
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  cashVariance === 0
                    ? "bg-teal-50/70 border-teal-200 text-teal-900"
                    : "bg-red-50 border-red-300 text-red-900"
                }`}
              >
                <span>
                  Expected ({formatNaira(expectedSalesMoney)}) vs Accounted (
                  {formatNaira(accountedMoney)})
                </span>
                <strong className="font-mono">
                  {cashVariance === 0
                    ? "Money Reconciles"
                    : `Cash Variance: ${formatNaira(cashVariance)}`}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-slate-600 mb-1">
                  Actual Trip Fuel &amp; Route Expenses (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  value={tripExpenses}
                  onChange={(e) => setTripExpenses(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">
                  Reconciliation / Waybill Notes
                </label>
                <input
                  type="text"
                  value={tripNotes}
                  onChange={(e) => setTripNotes(e.target.value)}
                  placeholder="Driver explanation or waybill ref..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
};
