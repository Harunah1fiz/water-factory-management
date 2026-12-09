import React, { useEffect, useState } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { useFactory } from '../../context/FactoryContext';
import { DirectSale, ExpenseCategory } from '../../types';
import { CURRENT_LAGOS_DATE, formatNaira, formatNumber } from '../../utils/formatters';
import { Modal } from './Modal';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Fuel and transport',
  'Electricity and generator costs',
  'Repairs and maintenance',
  'Packaging and consumables',
  'Salaries',
  'Rent and administration',
  'Production wages',
  'Raw materials',
  'Other expenses',
];

export const QuickActionModals: React.FC = () => {
  const {
    state,
    quickModal,
    setQuickModal,
    currentFinishedStock,
    recordPurchase,
    createProductionBatch,
    recordPackingSession,
    submitExpense,
    dispatchTruck,
    recordDirectSale,
  } = useFactory();

  // 1. Purchase form state
  const [purSupplier, setPurSupplier] = useState('Zatzuuru investment');
  const [purDate, setPurDate] = useState(CURRENT_LAGOS_DATE);
  const [purInvoice, setPurInvoice] = useState('INV-PP-8945');
  const [purSpec, setPurSpec] = useState(
    state.settings.leatherSpecs[0]?.name || '38 Micron 50cl Virgin LDPE'
  );
  const [purCost, setPurCost] = useState('212000');
  const [purPayment, setPurPayment] = useState<
    'Bank Transfer' | 'Cash' | 'Supplier Credit'
  >('Bank Transfer');
  const [purRolls, setPurRolls] = useState([
    { rollCode: 'RL-2026-104A', weightKg: '25.5' },
    { rollCode: 'RL-2026-104B', weightKg: '25.2' },
    { rollCode: 'RL-2026-104C', weightKg: '26.0' },
  ]);
  const [purReceiptName, setPurReceiptName] = useState('');
  const [purNotes, setPurNotes] = useState('');
  const [purError, setPurError] = useState('');
  const [purSaving, setPurSaving] = useState(false);

  // 2. Production batch form state
  const availableRolls = state.rolls.filter((r) => r.remainingWeightKg > 0);
  const [prdDate, setPrdDate] = useState(CURRENT_LAGOS_DATE);
  const [prdShift, setPrdShift] = useState<
    'Morning (6am - 2pm)' | 'Afternoon (2pm - 10pm)' | 'Night (10pm - 6am)'
  >('Afternoon (2pm - 10pm)');
  const [prdRollId, setPrdRollId] = useState(availableRolls[0]?.id || '');
  const [prdIssuedKg, setPrdIssuedKg] = useState('10');
  const [prdReturnedKg, setPrdReturnedKg] = useState('0');
  const [prdWasteKg, setPrdWasteKg] = useState('0.2');
  const [prdMachine, setPrdMachine] = useState('Koyo Auto-Pack Line 01');
  const [prdOperator, setPrdOperator] = useState('Musa Abdullahi');
  const [prdYieldStd, setPrdYieldStd] = useState('1000');
  const [prdProduced, setPrdProduced] = useState('10000');
  const [prdAccepted, setPrdAccepted] = useState('9880');
  const [prdNotes, setPrdNotes] = useState('');
  const [prdError, setPrdError] = useState('');
  const [prdSaving, setPrdSaving] = useState(false);

  useEffect(() => {
    const selectedRoll = state.rolls.find((r) => r.id === prdRollId);
    if (selectedRoll) {
      const specCfg = state.settings.leatherSpecs.find(
        (s) => s.name === selectedRoll.specification
      );
      if (specCfg) {
        setPrdYieldStd(String(specCfg.expectedYieldPerKg));
      }
    }
  }, [prdRollId, state.rolls, state.settings.leatherSpecs]);

  // 3. Packing form state
  const [pckBatchId, setPckBatchId] = useState(state.batches[0]?.id || '');
  const [pckDate, setPckDate] = useState(CURRENT_LAGOS_DATE);
  const [pckTeam, setPckTeam] = useState('Team Alpha (Blessing & 3 Packers)');
  const [pckBags, setPckBags] = useState('2420');
  const [pckRejected, setPckRejected] = useState('10');
  const [pckRate, setPckRate] = useState(
    String(state.settings.defaultPackingRatePerBag)
  );
  const [pckStatus, setPckStatus] = useState<'unpaid' | 'paid'>('unpaid');
  const [pckNotes, setPckNotes] = useState('');
  const [pckError, setPckError] = useState('');

  useEffect(() => {
    setPckRate(String(state.settings.defaultPackingRatePerBag));
  }, [state.settings.defaultPackingRatePerBag]);

  // 4. Expense form state
  const [expDate, setExpDate] = useState(CURRENT_LAGOS_DATE);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>(
    'Fuel and transport'
  );
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expRecipient, setExpRecipient] = useState('');
  const [expMethod, setExpMethod] = useState<
    'Bank Transfer' | 'Cash' | 'POS / Corporate Card' | 'Petty Cash'
  >('Bank Transfer');
  const [expReceiptRef, setExpReceiptRef] = useState('');
  const [expNotes, setExpNotes] = useState('');
  const [expError, setExpError] = useState('');

  // 5. Dispatch form state
  const [dspDateTime, setDspDateTime] = useState(`${CURRENT_LAGOS_DATE}T08:30`);
  const [dspTruckId, setDspTruckId] = useState(state.trucks[0]?.id || '');
  const [dspDriverId, setDspDriverId] = useState(state.drivers[0]?.id || '');
  const [dspBags, setDspBags] = useState('950');
  const [dspDest, setDspDest] = useState('Agege / Pen Cinema Route');
  const [dspCustSummary, setDspCustSummary] = useState(
    'Route Cooler & Depot Customers'
  );
  const [dspPrice, setDspPrice] = useState(
    String(state.settings.standardBagSellingPrice)
  );
  const [dspFuel, setDspFuel] = useState('18000');
  const [dspOverride, setDspOverride] = useState('');
  const [dspError, setDspError] = useState('');

  // 6. Direct sale form state
  const [salDate, setSalDate] = useState(CURRENT_LAGOS_DATE);
  const [salCustomerId, setSalCustomerId] = useState(state.customers[0]?.id || '');
  const [salQty, setSalQty] = useState('500');
  const [salPrice, setSalPrice] = useState(
    String(state.settings.standardBagSellingPrice)
  );
  const [salDiscount, setSalDiscount] = useState('0');
  const [salIsReturn, setSalIsReturn] = useState(false);
  const [salMethod, setSalMethod] =
    useState<DirectSale['paymentMethod']>('Bank Transfer');
  const [salPaid, setSalPaid] = useState('175000');
  const [salNotes, setSalNotes] = useState('');
  const [salError, setSalError] = useState('');

  const close = () => setQuickModal(null);

  // Derived production preview
  const selectedRoll = state.rolls.find((r) => r.id === prdRollId);
  const netKg = Math.max(
    0,
    (Number(prdIssuedKg) || 0) - (Number(prdReturnedKg) || 0)
  );
  const expectedOutputBags = Math.round(netKg * (Number(prdYieldStd) || 0));
  const acceptedNum = Number(prdAccepted) || 0;
  const producedNum = Number(prdProduced) || 0;
  const rejectedCalc = Math.max(0, producedNum - acceptedNum);
  const shortfallBags = expectedOutputBags - acceptedNum;

  // Derived packing preview
  const selectedBatch = state.batches.find((b) => b.id === pckBatchId);
  const availableUnpackedInBatch = selectedBatch
    ? Math.max(0, selectedBatch.acceptedBags - selectedBatch.packedBagsSoFar)
    : 0;
  const pckBagsNum = Number(pckBags) || 0;
  const pckTotalWage = Math.round(pckBagsNum * (Number(pckRate) || 0));
  const exceedsBatchAvailable =
    selectedBatch !== undefined && pckBagsNum > availableUnpackedInBatch;

  // Derived dispatch preview
  const selectedTruck = state.trucks.find((t) => t.id === dspTruckId);
  const dspBagsNum = Number(dspBags) || 0;
  const exceedsCapacity = selectedTruck
    ? dspBagsNum > selectedTruck.capacityBags
    : false;
  const exceedsStock = dspBagsNum > currentFinishedStock;

  // Derived direct sale preview
  const salGross = (Number(salQty) || 0) * (Number(salPrice) || 0);
  const salTotal = Math.max(0, salGross - (Number(salDiscount) || 0));
  const salBalance = Math.max(0, salTotal - (Number(salPaid) || 0));

  return (
    <>
      {/* 1. RECORD PURCHASE MODAL */}
      <Modal
        open={quickModal === 'purchase'}
        onClose={close}
        title="Record Raw Material Purchase"
        subtitle="Add multi-roll LDPE sachet film deliveries directly into raw inventory"
        maxWidthClass="max-w-2xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPurError('');
            if (!purSupplier.trim() || !purInvoice.trim()) {
              setPurError('Supplier and invoice number are required.');
              return;
            }
            const parsedRolls = purRolls
              .map((r) => ({
                rollCode: r.rollCode.trim(),
                weightKg: Number(r.weightKg),
              }))
              .filter((r) => r.weightKg > 0);
            if (parsedRolls.length === 0) {
              setPurError('Add at least one roll with a valid weight in kg.');
              return;
            }
            if ((Number(purCost) || 0) <= 0) {
              setPurError('Enter a valid total purchase cost in Naira.');
              return;
            }
            setPurSaving(true);
            try {
              await recordPurchase({
                supplier: purSupplier.trim(),
                purchaseDate: purDate,
                invoiceNumber: purInvoice.trim(),
                specification: purSpec,
                totalCost: Number(purCost),
                paymentMethod: purPayment,
                rolls: parsedRolls,
                notes: purNotes,
                receiptName: purReceiptName || undefined,
              });
              close();
            } catch (error) {
              setPurError(error instanceof Error ? error.message : 'Purchase could not be saved.');
            } finally {
              setPurSaving(false);
            }
          }}
          className="space-y-4"
        >
          {purError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {purError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Supplier Name
              </label>
              <input
                type="text"
                value={purSupplier}
                onChange={(e) => setPurSupplier(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-sky-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Invoice Number
              </label>
              <input
                type="text"
                value={purInvoice}
                onChange={(e) => setPurInvoice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 focus:outline-none focus:border-sky-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Purchase Date
              </label>
              <input
                type="date"
                value={purDate}
                onChange={(e) => setPurDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-sky-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Leather Specification
              </label>
              <select
                value={purSpec}
                onChange={(e) => setPurSpec(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
              >
                {state.settings.leatherSpecs.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Total Purchase Cost (₦)
              </label>
              <input
                type="number"
                min="1"
                value={purCost}
                onChange={(e) => setPurCost(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 focus:outline-none focus:border-sky-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={purPayment}
                onChange={(e) =>
                  setPurPayment(
                    e.target.value as 'Bank Transfer' | 'Cash' | 'Supplier Credit'
                  )
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Supplier Credit">Supplier Credit</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800">
                Individual Roll Weights ({purRolls.length} rolls · Total{' '}
                {purRolls
                  .reduce((s, r) => s + (Number(r.weightKg) || 0), 0)
                  .toFixed(1)}{' '}
                kg)
              </span>
              <button
                type="button"
                onClick={() =>
                  setPurRolls((prev) => [
                    ...prev,
                    {
                      rollCode: `RL-2026-104${String.fromCharCode(65 + prev.length)}`,
                      weightKg: '25.0',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Roll
              </button>
            </div>
            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              {purRolls.map((roll, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Roll ID"
                    value={roll.rollCode}
                    onChange={(e) =>
                      setPurRolls((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, rollCode: e.target.value } : item
                        )
                      )
                    }
                    className="flex-1 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200"
                  />
                  <div className="relative w-36">
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      value={roll.weightKg}
                      onChange={(e) =>
                        setPurRolls((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, weightKg: e.target.value }
                              : item
                          )
                        )
                      }
                      className="w-full px-3 py-1.5 pr-8 text-xs font-mono rounded-lg border border-slate-200"
                    />
                    <span className="absolute right-2.5 top-1.5 text-xs text-slate-400">
                      kg
                    </span>
                  </div>
                  {purRolls.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPurRolls((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Remove roll"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Receipt Attachment Filename (Demo)
              </label>
              <input
                type="text"
                placeholder="e.g. polypack_waybill_8945.pdf"
                value={purReceiptName}
                onChange={(e) => setPurReceiptName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Delivery Notes
              </label>
              <input
                type="text"
                placeholder="Scale verification, core condition..."
                value={purNotes}
                onChange={(e) => setPurNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={close}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs cursor-pointer"
            >
              {purSaving ? 'Saving…' : 'Save Purchase'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 2. START PRODUCTION BATCH MODAL */}
      <Modal
        open={quickModal === 'production'}
        onClose={close}
        title="Log Production Batch"
        subtitle="Issue raw sachet leather, compute expected yield, and record accepted output"
        maxWidthClass="max-w-2xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPrdError('');
            if (!prdRollId) {
              setPrdError('Select an available raw material roll.');
              return;
            }
            const issued = Number(prdIssuedKg);
            if (issued <= 0) {
              setPrdError('Issued kilograms must be greater than zero.');
              return;
            }
            if (selectedRoll && issued > selectedRoll.remainingWeightKg) {
              setPrdError(
                `Issued weight (${issued} kg) exceeds roll remaining balance (${selectedRoll.remainingWeightKg} kg).`
              );
              return;
            }
            if (acceptedNum > producedNum) {
              setPrdError('Accepted bags cannot exceed actual produced bags.');
              return;
            }
            setPrdSaving(true);
            try {
              await createProductionBatch({
                date: prdDate,
                shift: prdShift,
                specification: selectedRoll?.specification || '38 Micron 50cl Virgin LDPE',
                rollId: prdRollId,
                issuedKg: issued,
                usableReturnedKg: Number(prdReturnedKg) || 0,
                wasteKg: Number(prdWasteKg) || 0,
                machine: prdMachine,
                operator: prdOperator,
                expectedYieldPerKg: Number(prdYieldStd) || 1000,
                actualProducedBags: producedNum,
                acceptedBags: acceptedNum,
                rejectedBags: rejectedCalc,
                supervisorNotes: prdNotes,
              });
              close();
            } catch (error) {
              setPrdError(error instanceof Error ? error.message : 'Production could not be saved.');
            } finally {
              setPrdSaving(false);
            }
          }}
          className="space-y-4"
        >
          {prdError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {prdError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Production Date
              </label>
              <input
                type="date"
                value={prdDate}
                onChange={(e) => setPrdDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Shift
              </label>
              <select
                value={prdShift}
                onChange={(e) =>
                  setPrdShift(
                    e.target.value as
                      | 'Morning (6am - 2pm)'
                      | 'Afternoon (2pm - 10pm)'
                      | 'Night (10pm - 6am)'
                  )
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="Morning (6am - 2pm)">Morning (6am - 2pm)</option>
                <option value="Afternoon (2pm - 10pm)">Afternoon (2pm - 10pm)</option>
                <option value="Night (10pm - 6am)">Night (10pm - 6am)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Raw Material Roll
              </label>
              <select
                value={prdRollId}
                onChange={(e) => setPrdRollId(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
              >
                {availableRolls.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.rollCode} ({r.remainingWeightKg} kg)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Kg Issued
              </label>
              <input
                type="number"
                step="0.1"
                min="0.5"
                value={prdIssuedKg}
                onChange={(e) => {
                  setPrdIssuedKg(e.target.value);
                  const exp = Math.round(
                    Math.max(0, (Number(e.target.value) || 0) - (Number(prdReturnedKg) || 0)) *
                      (Number(prdYieldStd) || 1000)
                  );
                  setPrdProduced(String(exp));
                  setPrdAccepted(String(Math.max(0, exp - 100)));
                }}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Usable Returned (kg)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={prdReturnedKg}
                onChange={(e) => setPrdReturnedKg(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Film Waste (kg)
              </label>
              <input
                type="number"
                step="0.05"
                min="0"
                value={prdWasteKg}
                onChange={(e) => setPrdWasteKg(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Yield Std (bags/kg)
              </label>
              <input
                type="number"
                min="1"
                value={prdYieldStd}
                onChange={(e) => setPrdYieldStd(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Machine Line
              </label>
              <select
                value={prdMachine}
                onChange={(e) => setPrdMachine(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option>Koyo Auto-Pack Line 01</option>
                <option>Koyo Auto-Pack Line 02</option>
                <option>Koyo Auto-Pack Line 03</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Machine Operator
              </label>
              <input
                type="text"
                value={prdOperator}
                onChange={(e) => setPrdOperator(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Actual Produced Bags
              </label>
              <input
                type="number"
                min="0"
                value={prdProduced}
                onChange={(e) => setPrdProduced(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Accepted Good Bags
              </label>
              <input
                type="number"
                min="0"
                value={prdAccepted}
                onChange={(e) => setPrdAccepted(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Supervisor Notes
              </label>
              <input
                type="text"
                placeholder="Pressure, sealing temperature, power notes..."
                value={prdNotes}
                onChange={(e) => setPrdNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>

          {/* Live Expected Yield Summary */}
          <div
            className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
              shortfallBags > expectedOutputBags * 0.05
                ? 'bg-amber-50/80 border-amber-300 text-amber-900'
                : 'bg-sky-50/70 border-sky-200/80 text-slate-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                Net Film Consumed: <strong className="font-mono">{netKg.toFixed(1)} kg</strong> ·
                Expected Output:{' '}
                <strong className="font-mono">
                  {formatNumber(expectedOutputBags)} bags
                </strong>
              </span>
              <span>
                Rejected Bags:{' '}
                <strong className="font-mono">{formatNumber(rejectedCalc)}</strong>
              </span>
            </div>
            {shortfallBags > 0 && (
              <div className="flex items-center gap-1.5 font-medium">
                {shortfallBags > expectedOutputBags * 0.05 && (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span>
                  Shortfall vs standard:{' '}
                  <strong className="font-mono">
                    {formatNumber(shortfallBags)} bags
                  </strong>{' '}
                  (
                  {expectedOutputBags > 0
                    ? ((shortfallBags / expectedOutputBags) * 100).toFixed(1)
                    : '0'}
                  % below expected yield — will be logged for operational review if &gt;5%).
                </span>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={close}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              {prdSaving ? 'Saving…' : 'Save Production Batch'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 3. RECORD PACKING MODAL */}
      <Modal
        open={quickModal === 'packing'}
        onClose={close}
        title="Record Packing & Piece-Rate Wages"
        subtitle="Calculate wage pay from accepted bags packed and move finished stock to store"
        maxWidthClass="max-w-xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPckError('');
            if (!selectedBatch) {
              setPckError('Select a production batch.');
              return;
            }
            if (pckBagsNum <= 0) {
              setPckError('Enter accepted bags packed greater than zero.');
              return;
            }
            if (exceedsBatchAvailable) {
              setPckError(
                `Cannot pack ${formatNumber(
                  pckBagsNum
                )} bags; batch ${selectedBatch.batchCode} only has ${formatNumber(
                  availableUnpackedInBatch
                )} unpacked accepted bags remaining.`
              );
              return;
            }
            try {
              await recordPackingSession({
                batchId: selectedBatch.id,
                date: pckDate,
                workerOrTeam: pckTeam.trim(),
                acceptedBagsPacked: pckBagsNum,
                rejectedBagsFound: Number(pckRejected) || 0,
                ratePerBag: Number(pckRate) || 7,
                paymentStatus: pckStatus,
                notes: pckNotes,
              });
            } catch (error) {
              setPckError(error instanceof Error ? error.message : 'Could not save packing record.');
              return;
            }
            close();
          }}
          className="space-y-4"
        >
          {pckError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {pckError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Source Production Batch
              </label>
              <select
                value={pckBatchId}
                onChange={(e) => {
                  setPckBatchId(e.target.value);
                  const b = state.batches.find((item) => item.id === e.target.value);
                  if (b) {
                    const rem = Math.max(0, b.acceptedBags - b.packedBagsSoFar);
                    setPckBags(String(rem || 500));
                  }
                }}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
              >
                {state.batches.map((b) => {
                  const rem = Math.max(0, b.acceptedBags - b.packedBagsSoFar);
                  return (
                    <option key={b.id} value={b.id}>
                      {b.batchCode} ({b.date}) — {formatNumber(rem)} unpacked bags avail.
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Packing Date
              </label>
              <input
                type="date"
                value={pckDate}
                onChange={(e) => setPckDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Worker or Packing Team
              </label>
              <input
                type="text"
                value={pckTeam}
                onChange={(e) => setPckTeam(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Accepted Bags Packed
              </label>
              <input
                type="number"
                min="1"
                value={pckBags}
                onChange={(e) => setPckBags(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Rejected / Leaking Bags Pulled
              </label>
              <input
                type="number"
                min="0"
                value={pckRejected}
                onChange={(e) => setPckRejected(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Rate per Bag (₦)
              </label>
              <input
                type="number"
                step="0.5"
                min="1"
                value={pckRate}
                onChange={(e) => setPckRate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Wage Payment Status
              </label>
              <select
                value={pckStatus}
                onChange={(e) => setPckStatus(e.target.value as 'unpaid' | 'paid')}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="unpaid">Unpaid (Accrued)</option>
                <option value="paid">Paid Immediately</option>
              </select>
            </div>
          </div>

          {exceedsBatchAvailable && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Entered quantity ({formatNumber(pckBagsNum)}) exceeds the{' '}
                {formatNumber(availableUnpackedInBatch)} unpacked accepted bags
                available on {selectedBatch?.batchCode}.
              </span>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200/80 flex items-center justify-between">
            <span className="text-xs text-slate-700">
              Calculated Packing Wage ({formatNumber(pckBagsNum)} × ₦{pckRate})
            </span>
            <span className="text-base font-bold font-mono text-slate-900">
              {formatNaira(pckTotalWage)}
            </span>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={close}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              Save Packing Record
            </button>
          </div>
        </form>
      </Modal>

      {/* 4. SUBMIT EXPENSE MODAL */}
      <Modal
        open={quickModal === 'expense'}
        onClose={close}
        title="Record Operational Expense"
        subtitle="Record supplier, amount, date and receipt details"
        maxWidthClass="max-w-xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setExpError('');
            if (!expDesc.trim() || !expRecipient.trim()) {
              setExpError('Description and recipient/supplier are required.');
              return;
            }
            if ((Number(expAmount) || 0) <= 0) {
              setExpError('Enter a valid amount greater than ₦0.');
              return;
            }
            await submitExpense({
              date: expDate,
              category: expCategory,
              description: expDesc.trim(),
              amount: Number(expAmount),
              recipient: expRecipient.trim(),
              paymentMethod: expMethod,
              receiptReference: expReceiptRef.trim(),
              hasReceipt: Boolean(expReceiptRef.trim()),
              notes: expNotes.trim(),
            });
            setExpDesc('');
            setExpAmount('');
            setExpRecipient('');
            setExpReceiptRef('');
            setExpNotes('');
            close();
          }}
          className="space-y-4"
        >
          {expError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {expError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Expense Date
              </label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Category
              </label>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Description
              </label>
              <input
                type="text"
                placeholder="e.g. 100L Automotive Diesel for Generator 1"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Amount (₦)
              </label>
              <input
                type="number"
                min="1"
                placeholder="45000"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Supplier or Recipient
              </label>
              <input
                type="text"
                placeholder="Vendor or staff name"
                value={expRecipient}
                onChange={(e) => setExpRecipient(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={expMethod}
                onChange={(e) =>
                  setExpMethod(
                    e.target.value as
                      | 'Bank Transfer'
                      | 'Cash'
                      | 'POS / Corporate Card'
                      | 'Petty Cash'
                  )
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="POS / Corporate Card">POS / Corporate Card</option>
                <option value="Petty Cash">Petty Cash</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Receipt / Invoice Ref (Leave blank if none)
              </label>
              <input
                type="text"
                placeholder="e.g. RCP-NNPC-912"
                value={expReceiptRef}
                onChange={(e) => setExpReceiptRef(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Supporting Notes
              </label>
              <input
                type="text"
                placeholder="Optional operational context..."
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={close}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              Submit for Approval
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. DISPATCH TRUCK MODAL */}
      <Modal
        open={quickModal === 'dispatch'}
        onClose={close}
        title="Dispatch Distribution Truck"
        subtitle={`Available Finished Stock: ${formatNumber(currentFinishedStock)} bags`}
        maxWidthClass="max-w-xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setDspError('');
            if (dspBagsNum <= 0) {
              setDspError('Enter bags loaded greater than zero.');
              return;
            }
            if (exceedsStock) {
              setDspError('Loaded quantity exceeds available finished stock. Reduce the quantity before dispatching.');
              return;
            }
            if (exceedsCapacity && !dspOverride.trim()) {
              setDspError(
                'Quantity exceeds truck capacity. Enter a mandatory authorised override explanation below.'
              );
              return;
            }
            const ok = await dispatchTruck({
              dateTime: dspDateTime,
              driverId: dspDriverId,
              truckId: dspTruckId,
              bagsLoaded: dspBagsNum,
              capacityOverrideReason: dspOverride.trim() || undefined,
              destination: dspDest.trim(),
              customerSummary: dspCustSummary.trim(),
              sellingPricePerBag: Number(dspPrice) || 350,
              estimatedFuelAndTripExpense: Number(dspFuel) || 0,
            });
            if (ok) {
              setDspOverride('');
              close();
            }
          }}
          className="space-y-4"
        >
          {dspError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {dspError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Dispatch Date & Time
              </label>
              <input
                type="datetime-local"
                value={dspDateTime}
                onChange={(e) => setDspDateTime(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Truck (Capacity)
              </label>
              <select
                value={dspTruckId}
                onChange={(e) => {
                  setDspTruckId(e.target.value);
                  const trk = state.trucks.find((t) => t.id === e.target.value);
                  if (trk) setDspDriverId(trk.assignedDriverId);
                }}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                {state.trucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.truckCode} ({t.registrationNumber}) — Cap:{' '}
                    {formatNumber(t.capacityBags)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assigned Driver
              </label>
              <select
                value={dspDriverId}
                onChange={(e) => setDspDriverId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                {state.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Bags Loaded
              </label>
              <input
                type="number"
                min="1"
                value={dspBags}
                onChange={(e) => setDspBags(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Route / Destination
              </label>
              <input
                type="text"
                value={dspDest}
                onChange={(e) => setDspDest(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Route Selling Price / Bag (₦)
              </label>
              <input
                type="number"
                min="50"
                value={dspPrice}
                onChange={(e) => setDspPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fuel & Route Allowance (₦)
              </label>
              <input
                type="number"
                min="0"
                value={dspFuel}
                onChange={(e) => setDspFuel(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Target Customers / Delivery Notes
              </label>
              <input
                type="text"
                value={dspCustSummary}
                onChange={(e) => setDspCustSummary(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>

          {(exceedsCapacity || exceedsStock) && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
              <div className="flex items-start gap-2 text-xs text-amber-900 font-medium">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  {exceedsCapacity &&
                    `Loaded quantity (${formatNumber(
                      dspBagsNum
                    )}) exceeds ${selectedTruck?.truckCode} single-load capacity (${formatNumber(
                      selectedTruck?.capacityBags || 0
                    )} bags). `}
                  {exceedsStock &&
                    `Loaded quantity exceeds current finished stock (${formatNumber(
                      currentFinishedStock
                    )} bags). `}
                  {exceedsStock ? 'Stock shortages cannot be overridden.' : 'Authorised capacity override reason required:'}
                </span>
              </div>
              {exceedsCapacity && <input
                type="text"
                placeholder="e.g. Multi-shuttle route sheet (2 turns) authorised by Factory Manager"
                value={dspOverride}
                onChange={(e) => setDspOverride(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white rounded-lg border border-amber-300"
                required
              />}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={close}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              Confirm Dispatch
            </button>
          </div>
        </form>
      </Modal>

      {/* 6. RECORD DIRECT SALE MODAL */}
      <Modal
        open={quickModal === 'sale'}
        onClose={close}
        title="Record Direct Factory Gate Sale"
        subtitle="For self-pickup depots, walk-in buyers, and customer returns (separate from truck dispatches)"
        maxWidthClass="max-w-xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSalError('');
            if (!salCustomerId) {
              setSalError('Select a customer account.');
              return;
            }
            if ((Number(salQty) || 0) <= 0) {
              setSalError('Quantity must be greater than zero.');
              return;
            }
            const ok = await recordDirectSale({
              date: salDate,
              customerId: salCustomerId,
              quantityBags: Number(salQty),
              pricePerBag: Number(salPrice) || 350,
              discount: Number(salDiscount) || 0,
              isReturnOrRefund: salIsReturn,
              paymentMethod: salMethod,
              amountPaid: Number(salPaid) || 0,
              notes: salNotes,
            });
            if (ok) close();
          }}
          className="space-y-4"
        >
          {salError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {salError}
            </div>
          )}

          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-100/80">
            <button
              type="button"
              onClick={() => setSalIsReturn(false)}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                !salIsReturn
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Direct Factory Sale
            </button>
            <button
              type="button"
              onClick={() => {
                setSalIsReturn(true);
                setSalPaid('0');
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                salIsReturn
                  ? 'bg-white text-amber-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Customer Return / Refund Credit
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Customer
              </label>
              <select
                value={salCustomerId}
                onChange={(e) => setSalCustomerId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                {state.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.category})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Transaction Date
              </label>
              <input
                type="date"
                value={salDate}
                onChange={(e) => setSalDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quantity (Bags)
              </label>
              <input
                type="number"
                min="1"
                value={salQty}
                onChange={(e) => {
                  setSalQty(e.target.value);
                  const nextTot = Math.max(
                    0,
                    (Number(e.target.value) || 0) * (Number(salPrice) || 0) -
                      (Number(salDiscount) || 0)
                  );
                  if (!salIsReturn && salMethod !== 'Credit') {
                    setSalPaid(String(nextTot));
                  }
                }}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Price per Bag (₦)
              </label>
              <input
                type="number"
                min="50"
                value={salPrice}
                onChange={(e) => setSalPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Volume Discount (₦)
              </label>
              <input
                type="number"
                min="0"
                value={salDiscount}
                onChange={(e) => setSalDiscount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={salMethod}
                onChange={(e) => {
                  const m = e.target.value as DirectSale['paymentMethod'];
                  setSalMethod(m);
                  if (m === 'Credit') setSalPaid('0');
                }}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="POS">POS</option>
                <option value="Split Payment">Split / Partial Payment</option>
                <option value="Credit">Full Credit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {salIsReturn ? 'Cash Refunded Immediately (₦)' : 'Amount Paid Now (₦)'}
              </label>
              <input
                type="number"
                min="0"
                max={salTotal}
                value={salPaid}
                onChange={(e) => setSalPaid(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sale Notes
              </label>
              <input
                type="text"
                placeholder="Gate pass or transfer ref..."
                value={salNotes}
                onChange={(e) => setSalNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="text-slate-600">Net Sale Value: </span>
              <strong className="font-mono text-sm text-slate-900">
                {formatNaira(salTotal)}
              </strong>
            </div>
            <div>
              <span className="text-slate-600">
                {salIsReturn ? 'Credit Note to Account: ' : 'Outstanding Balance: '}
              </span>
              <strong
                className={`font-mono text-sm ${
                  salBalance > 0 ? 'text-amber-700' : 'text-teal-700'
                }`}
              >
                {formatNaira(salBalance)}
              </strong>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={close}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              {salIsReturn ? 'Record Return' : 'Save Sale'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
};
