import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Plus,
  Truck as TruckIcon,
  UserPlus,
} from 'lucide-react';
import { useFactory } from '../context/FactoryContext';
import { DispatchTrip, Truck } from '../types';
import {
  formatLagosDateTime,
  formatNaira,
  formatNumber,
} from '../utils/formatters';
import { Modal } from '../components/ui/Modal';

export const TrucksDispatchPage: React.FC = () => {
  const {
    state,
    driverCommissions,
    focusedRecordId,
    clearFocusedRecord,
    setQuickModal,
    reconcileDispatchTrip,
    saveTruck,
    saveDriver,
  } = useFactory();

  const [tab, setTab] = useState<'dispatches' | 'trucks' | 'drivers'>(
    'dispatches'
  );

  // Trip reconciliation modal state
  const [reconTrip, setReconTrip] = useState<DispatchTrip | null>(null);
  const [bagsSold, setBagsSold] = useState('0');
  const [goodReturned, setGoodReturned] = useState('0');
  const [damagedBags, setDamagedBags] = useState('0');
  const [otherAdj, setOtherAdj] = useState('0');
  const [adjNotes, setAdjNotes] = useState('');
  const [cashCollected, setCashCollected] = useState('0');
  const [transfersReceived, setTransfersReceived] = useState('0');
  const [creditSales, setCreditSales] = useState('0');
  const [creditCustomerId, setCreditCustomerId] = useState('');
  const [tripExpenses, setTripExpenses] = useState('0');
  const [tripNotes, setTripNotes] = useState('');
  const [reconError, setReconError] = useState('');
  const [reconSaving, setReconSaving] = useState(false);

  // Add/Edit Truck modal
  const [truckModalOpen, setTruckModalOpen] = useState(false);
  const [editingTruckId, setEditingTruckId] = useState<string | undefined>();
  const [trkCode, setTrkCode] = useState('TRK-05');
  const [trkReg, setTrkReg] = useState('EPE-410-KL');
  const [trkModel, setTrkModel] = useState('Mitsubishi Canter 4T');
  const [trkCap, setTrkCap] = useState('1100');
  const [trkDriverId, setTrkDriverId] = useState(state.drivers[0]?.id || '');
  const [trkStatus, setTrkStatus] = useState<
    'available' | 'on_trip' | 'maintenance'
  >('available');
  const [trkMaint, setTrkMaint] = useState('Routine inspection passed.');

  // Add Driver modal
  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [editingDriverId, setEditingDriverId] = useState<string | undefined>();
  const [drvRate, setDrvRate] = useState('4');
  const [drvError, setDrvError] = useState('');
  const [drvSaving, setDrvSaving] = useState(false);
  const [performanceDriver, setPerformanceDriver] = useState('all');
  const [performanceStart, setPerformanceStart] = useState('');
  const [performanceEnd, setPerformanceEnd] = useState('');
  const [drvName, setDrvName] = useState('');
  const [drvPhone, setDrvPhone] = useState('+234 80');
  const [drvLicense, setDrvLicense] = useState('LAS-DR-');
  const [drvTruckId, setDrvTruckId] = useState(state.trucks[0]?.id || '');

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
      setCreditCustomerId(r.creditCustomerId || '');
      setTripExpenses(String(r.actualTripExpenses));
      setTripNotes(r.notes);
    } else {
      const defaultSold = Math.max(0, trip.bagsLoaded - 80);
      setBagsSold(String(defaultSold));
      setGoodReturned('75');
      setDamagedBags('5');
      setOtherAdj('0');
      setAdjNotes('');
      setCashCollected(String(defaultSold * trip.sellingPricePerBag));
      setTransfersReceived('0');
      setCreditSales('0');
      setCreditCustomerId('');
      setTripExpenses(String(trip.estimatedFuelAndTripExpense));
      setTripNotes('');
    }
  };

  useEffect(() => {
    if (focusedRecordId) {
      const found = state.dispatches.find((d) => d.id === focusedRecordId);
      if (found) openReconciliation(found);
      clearFocusedRecord();
    }
  }, [focusedRecordId, state.dispatches, clearFocusedRecord]);

  // Driver aggregated performance stats
  const driverStats = useMemo(() => {
    return state.drivers.filter((driver) => performanceDriver === 'all' || driver.id === performanceDriver).map((drv) => {
      const trips = state.dispatches.filter((d) => d.driverId === drv.id && (!performanceStart || d.date >= performanceStart) && (!performanceEnd || d.date <= performanceEnd));
      const commissions = driverCommissions.filter((record) => record.driverId === drv.id && (!performanceStart || record.deliveryDate >= performanceStart) && (!performanceEnd || record.deliveryDate <= performanceEnd));
      let sold = 0;
      let revenue = 0;
      let cashAndTransfer = 0;
      let returns = 0;
      let unreconciledCount = 0;

      for (const t of trips) {
        if (t.status !== 'reconciled') unreconciledCount += 1;
        if (t.reconciliation) {
          sold += t.reconciliation.bagsSold;
          revenue += t.reconciliation.bagsSold * t.sellingPricePerBag;
          cashAndTransfer +=
            t.reconciliation.cashCollected +
            t.reconciliation.bankTransfersReceived;
          returns += t.reconciliation.goodBagsReturned;
        }
      }

      const truck = state.trucks.find((tr) => tr.id === drv.assignedTruckId);
      return {
        ...drv,
        truckCode: truck?.truckCode || 'Unassigned',
        tripsCount: trips.length,
        sold,
        revenue,
        cashAndTransfer,
        returns,
        unreconciledCount,
        deliveredBags: commissions.reduce((sum, record) => sum + record.bagsDelivered, 0),
        commissionTotal: commissions.reduce((sum, record) => sum + record.totalCommission, 0),
        commissionRate: drv.commissionRatePerBag ?? 4,
      };
    });
  }, [state.drivers, state.dispatches, state.trucks, driverCommissions, performanceDriver, performanceStart, performanceEnd]);

  // Live Trip Reconciliation Math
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

  const openEditTruck = (t: Truck) => {
    setEditingTruckId(t.id);
    setTrkCode(t.truckCode);
    setTrkReg(t.registrationNumber);
    setTrkModel(t.model);
    setTrkCap(String(t.capacityBags));
    setTrkDriverId(t.assignedDriverId);
    setTrkStatus(t.status);
    setTrkMaint(t.maintenanceNotes);
    setTruckModalOpen(true);
  };

  const openEditDriver = (driverId: string) => {
    const driver = state.drivers.find((item) => item.id === driverId);
    if (!driver) return;
    setEditingDriverId(driver.id);
    setDrvName(driver.name);
    setDrvPhone(driver.phone);
    setDrvLicense(driver.licenseNumber);
    setDrvTruckId(driver.assignedTruckId);
    setDrvRate(String(driver.commissionRatePerBag ?? 4));
    setDrvError('');
    setDriverModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Fleet KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Active Fleet Status
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {state.trucks.filter((t) => t.status !== 'maintenance').length}{' '}
            <span className="text-sm font-normal text-slate-500">
              / {state.trucks.length} operational
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {state.trucks.filter((t) => t.status === 'on_trip').length} currently
            out on route
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Total Fleet Bags Sold
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNumber(
              state.dispatches.reduce(
                (s, d) => s + (d.reconciliation?.bagsSold ?? 0),
                0
              )
            )}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Across {state.dispatches.length} logged route dispatches
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Route Cash &amp; Transfers Collected
          </div>
          <div className="text-2xl font-bold font-mono text-teal-700 mt-1">
            {formatNaira(
              state.dispatches.reduce(
                (s, d) =>
                  s +
                  (d.reconciliation
                    ? d.reconciliation.cashCollected +
                      d.reconciliation.bankTransfersReceived
                    : 0),
                0
              )
            )}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Verified against waybill reconciliations
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Open or Discrepancy Trips
          </div>
          <div className="text-2xl font-bold font-mono text-amber-700 mt-1">
            {state.dispatches.filter((d) => d.status !== 'reconciled').length}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Requires Dispatch Officer &amp; Accountant sign-off
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 self-start">
            <button
              type="button"
              onClick={() => setTab('dispatches')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                tab === 'dispatches'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dispatches &amp; Reconciliation ({state.dispatches.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('trucks')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                tab === 'trucks'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Truck Register ({state.trucks.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('drivers')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                tab === 'drivers'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Driver Performance ({state.drivers.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            {tab === 'trucks' && (
              <button
                type="button"
                onClick={() => {
                  setEditingTruckId(undefined);
                  setTrkCode(`TRK-0${state.trucks.length + 1}`);
                  setTrkReg('');
                  setTruckModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                <TruckIcon className="w-3.5 h-3.5" /> Add Truck
              </button>
            )}
            {tab === 'drivers' && (
              <button
                type="button"
              onClick={() => {
                setEditingDriverId(undefined);
                setDrvName('');
                setDrvRate('4');
                setDrvError('');
                setDriverModalOpen(true);
              }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" /> Add Driver
              </button>
            )}
            <button
              type="button"
              onClick={() => setQuickModal('dispatch')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> Dispatch Truck
            </button>
          </div>
        </div>

        {/* TAB 1: DISPATCHES & RECONCILIATIONS */}
        {tab === 'dispatches' && (
          <div className="space-y-4">
            {state.dispatches.map((trip) => {
              const rec = trip.reconciliation;
              return (
                <div
                  key={trip.id}
                  className={`p-4 sm:p-5 rounded-2xl border bg-white space-y-3 ${
                    trip.status === 'discrepancy'
                      ? 'border-red-300'
                      : trip.status === 'dispatched'
                      ? 'border-sky-300'
                      : 'border-slate-200/90'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-900">
                          {trip.dispatchNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-sky-700">
                          {trip.truckCode} ({trip.driverName})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-500">
                          {formatLagosDateTime(trip.dateTime)}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-1">
                        {trip.destination} —{' '}
                        <span className="font-normal text-slate-600">
                          {trip.customerSummary}
                        </span>
                      </h4>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {trip.status === 'reconciled' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
                          <CheckCircle2 className="w-4 h-4" /> Reconciled
                        </span>
                      )}
                      {trip.status === 'discrepancy' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                          <AlertTriangle className="w-4 h-4" /> Discrepancy Flagged
                        </span>
                      )}
                      {trip.status === 'dispatched' && (
                        <span className="text-xs font-semibold text-sky-700">
                          Out on Route
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => openReconciliation(trip)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        {trip.status === 'dispatched'
                          ? 'Reconcile Trip'
                          : 'Inspect / Update'}
                      </button>
                    </div>
                  </div>

                  {trip.capacityOverrideReason && (
                    <div className="text-[11px] text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                      <strong>Authorised Load Note:</strong>{' '}
                      {trip.capacityOverrideReason}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div>
                      <div className="text-slate-500">Bags Loaded</div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {formatNumber(trip.bagsLoaded)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Sold / Delivered</div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {rec ? formatNumber(rec.bagsSold) : 'Pending'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Good Returned</div>
                      <div className="font-mono font-bold text-teal-700 mt-0.5">
                        {rec ? formatNumber(rec.goodBagsReturned) : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Damaged (Review)</div>
                      <div
                        className={`font-mono font-bold mt-0.5 ${
                          rec && rec.damagedBags > 0
                            ? 'text-amber-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {rec ? formatNumber(rec.damagedBags) : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Cash + Transfer</div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {rec
                          ? formatNaira(
                              rec.cashCollected + rec.bankTransfersReceived
                            )
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Stock / Cash Diff</div>
                      <div
                        className={`font-mono font-bold mt-0.5 ${
                          rec &&
                          (rec.stockDifference !== 0 || rec.cashDifference !== 0)
                            ? 'text-red-700'
                            : 'text-teal-700'
                        }`}
                      >
                        {rec
                          ? `${rec.stockDifference} bags / ${formatNaira(
                              rec.cashDifference
                            )}`
                          : 'Open'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: TRUCK REGISTER */}
        {tab === 'trucks' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 pr-4">Truck ID</th>
                  <th className="py-3 px-3">Registration &amp; Model</th>
                  <th className="py-3 px-3 text-right">Capacity (Bags)</th>
                  <th className="py-3 px-3">Assigned Driver</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Maintenance Notes</th>
                  <th className="py-3 pl-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {state.trucks.map((trk) => {
                  const drv = state.drivers.find(
                    (d) => d.id === trk.assignedDriverId
                  );
                  return (
                    <tr key={trk.id} className="hover:bg-sky-50/40">
                      <td className="py-3 pr-4 font-mono font-bold text-slate-900">
                        {trk.truckCode}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono font-semibold text-slate-900">
                          {trk.registrationNumber}
                        </div>
                        <div className="text-slate-500">{trk.model}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold">
                        {formatNumber(trk.capacityBags)}
                      </td>
                      <td className="py-3 px-3 text-slate-800">
                        {drv?.name || 'Unassigned'}
                      </td>
                      <td className="py-3 px-3 capitalize">
                        <span
                          className={`font-semibold ${
                            trk.status === 'available'
                              ? 'text-teal-700'
                              : trk.status === 'on_trip'
                              ? 'text-sky-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {trk.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600 max-w-xs">
                        {trk.maintenanceNotes}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditTruck(trk)}
                          className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-900 font-medium cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: DRIVER PERFORMANCE */}
        {tab === 'drivers' && (
          <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={performanceDriver} onChange={(e) => setPerformanceDriver(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white">
              <option value="all">All drivers</option>
              {state.drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
            </select>
            <input aria-label="Performance start date" type="date" value={performanceStart} onChange={(e) => setPerformanceStart(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <input aria-label="Performance end date" type="date" value={performanceEnd} onChange={(e) => setPerformanceEnd(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-200" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 pr-4">Driver Name</th>
                  <th className="py-3 px-3">Truck</th>
                  <th className="py-3 px-3">Contact (Demo)</th>
                  <th className="py-3 px-3 text-right">Trips</th>
                    <th className="py-3 px-3 text-right">Delivered Bags</th>
                  <th className="py-3 px-3 text-right">Commission / Bag</th>
                  <th className="py-3 px-3 text-right">Commission Earned</th>
                  <th className="py-3 px-3 text-right">Sales Value</th>
                  <th className="py-3 px-3 text-right">Cash/Transfer</th>
                  <th className="py-3 px-3 text-right">Returns</th>
                  <th className="py-3 pl-3 text-right">Unreconciled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {driverStats.map((d) => (
                  <tr key={d.id} className="hover:bg-sky-50/40">
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {d.name}
                      <button type="button" onClick={() => openEditDriver(d.id)} className="ml-2 text-sky-700 hover:text-sky-900" aria-label={`Edit commission rate for ${d.name}`} title="Change commission rate"><Edit3 className="inline w-3.5 h-3.5" /></button>
                    </td>
                    <td className="py-3 px-3 font-mono text-sky-700 font-semibold">
                      {d.truckCode}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600">
                      {d.phone}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      {d.tripsCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold">
                      {formatNumber(d.deliveredBags)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">{formatNaira(d.commissionRate)}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-teal-700">{formatNaira(d.commissionTotal)}</td>
                    <td className="py-3 px-3 text-right font-mono">
                      {formatNaira(d.revenue)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-teal-700">
                      {formatNaira(d.cashAndTransfer)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      {formatNumber(d.returns)}
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-mono font-bold ${
                        d.unreconciledCount > 0
                          ? 'text-red-700'
                          : 'text-teal-700'
                      }`}
                    >
                      {d.unreconciledCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Delivery Commission History</h3>
            <table className="w-full text-left border-collapse">
              <thead><tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500"><th className="py-2 pr-3">Delivery Date</th><th className="py-2 px-3">Dispatch</th><th className="py-2 px-3">Driver</th><th className="py-2 px-3 text-right">Delivered Bags</th><th className="py-2 px-3 text-right">Rate / Bag</th><th className="py-2 pl-3 text-right">Commission</th></tr></thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {driverCommissions.filter((record) => (performanceDriver === 'all' || record.driverId === performanceDriver) && (!performanceStart || record.deliveryDate >= performanceStart) && (!performanceEnd || record.deliveryDate <= performanceEnd)).map((record) => <tr key={record.id}><td className="py-2 pr-3">{record.deliveryDate}</td><td className="py-2 px-3 font-mono">{record.dispatchNumber}</td><td className="py-2 px-3">{record.driverName}</td><td className="py-2 px-3 text-right font-mono">{formatNumber(record.bagsDelivered)}</td><td className="py-2 px-3 text-right font-mono">{formatNaira(record.ratePerBag)}</td><td className="py-2 pl-3 text-right font-mono font-semibold">{formatNaira(record.totalCommission)}</td></tr>)}
                {driverCommissions.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-400">No completed delivery commissions in this date range.</td></tr>}
              </tbody>
            </table>
          </div>
          </div>
        )}
      </div>

      {/* TRIP RECONCILIATION MODAL */}
      <Modal
        open={Boolean(reconTrip)}
        onClose={() => setReconTrip(null)}
        title={`Trip Reconciliation · ${reconTrip?.dispatchNumber || ''}`}
        subtitle={`${reconTrip?.truckCode || ''} (${
          reconTrip?.driverName || ''
        }) · Loaded: ${formatNumber(reconTrip?.bagsLoaded || 0)} bags @ ₦${
          reconTrip?.sellingPricePerBag || 0
        }/bag`}
        maxWidthClass="max-w-2xl"
      >
        {reconTrip && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setReconError('');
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
                setReconError(error instanceof Error ? error.message : 'Trip commission could not be saved.');
              } finally {
                setReconSaving(false);
              }
            }}
            className="space-y-5 text-xs"
          >
            {reconError && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{reconError}</div>}
            {/* Section A: Physical Bag Reconciliation */}
            <div className="space-y-3">
              <div className="font-bold text-slate-900">
                1. Physical Stock Reconciliation (Loaded:{' '}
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
                    ? 'bg-teal-50/70 border-teal-200 text-teal-900'
                    : 'bg-red-50 border-red-300 text-red-900'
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
                    ? 'Quantities Reconcile'
                    : `Discrepancy: ${stockVariance} bags unaccounted`}
                </strong>
              </div>

              {(Number(damagedBags) || 0) > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                  <strong>Gate Quality Flag:</strong>{' '}
                  {formatNumber(Number(damagedBags) || 0)} damaged bag(s) will be
                  flagged separately for supervisor inspection even when total
                  quantities reconcile.
                </div>
              )}
            </div>

            {/* Section B: Financial Cash Reconciliation */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 flex items-center justify-between gap-3">
                <div className="text-teal-900">Driver commission on {formatNumber(Number(bagsSold) || 0)} delivered bags × {formatNaira(state.drivers.find((driver) => driver.id === reconTrip.driverId)?.commissionRatePerBag ?? 4)} per bag</div>
                <strong className="font-mono text-sm text-teal-800">{formatNaira((Number(bagsSold) || 0) * (state.drivers.find((driver) => driver.id === reconTrip.driverId)?.commissionRatePerBag ?? 4))}</strong>
              </div>
              <div className="font-bold text-slate-900">
                2. Financial Collection Reconciliation (Expected Sales:{' '}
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
                    ? 'bg-teal-50/70 border-teal-200 text-teal-900'
                    : 'bg-red-50 border-red-300 text-red-900'
                }`}
              >
                <span>
                  Expected ({formatNaira(expectedSalesMoney)}) vs Accounted (
                  {formatNaira(accountedMoney)})
                </span>
                <strong className="font-mono">
                  {cashVariance === 0
                    ? 'Money Reconciles'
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

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReconTrip(null)}
                className="px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
              >
                {reconSaving ? 'Saving…' : 'Save Trip Reconciliation'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ADD / EDIT TRUCK MODAL */}
      <Modal
        open={truckModalOpen}
        onClose={() => setTruckModalOpen(false)}
        title={editingTruckId ? 'Edit Fleet Truck' : 'Add Distribution Truck'}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await saveTruck({
              id: editingTruckId,
              truckCode: trkCode.trim(),
              registrationNumber: trkReg.trim(),
              model: trkModel.trim(),
              capacityBags: Number(trkCap) || 1000,
              assignedDriverId: trkDriverId,
              status: trkStatus,
              maintenanceNotes: trkMaint.trim(),
            });
            setTruckModalOpen(false);
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Truck ID
              </label>
              <input
                type="text"
                value={trkCode}
                onChange={(e) => setTrkCode(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Registration Plate
              </label>
              <input
                type="text"
                value={trkReg}
                onChange={(e) => setTrkReg(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Vehicle Model
              </label>
              <input
                type="text"
                value={trkModel}
                onChange={(e) => setTrkModel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Carrying Capacity (Bags)
              </label>
              <input
                type="number"
                min="100"
                value={trkCap}
                onChange={(e) => setTrkCap(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Assigned Driver
              </label>
              <select
                value={trkDriverId}
                onChange={(e) => setTrkDriverId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              >
                {state.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Status
              </label>
              <select
                value={trkStatus}
                onChange={(e) =>
                  setTrkStatus(
                    e.target.value as 'available' | 'on_trip' | 'maintenance'
                  )
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              >
                <option value="available">Available</option>
                <option value="on_trip">On Trip</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Maintenance Notes
            </label>
            <input
              type="text"
              value={trkMaint}
              onChange={(e) => setTrkMaint(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setTruckModalOpen(false)}
              className="px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              Save Truck
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD DRIVER MODAL */}
      <Modal
        open={driverModalOpen}
        onClose={() => setDriverModalOpen(false)}
        title={editingDriverId ? 'Update Driver Commission Rate' : 'Register Fleet Driver'}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!drvName.trim()) return;
            setDrvSaving(true);
            setDrvError('');
            try {
              await saveDriver({
                id: editingDriverId,
                name: drvName.trim(),
                phone: drvPhone.trim(),
                licenseNumber: drvLicense.trim(),
                assignedTruckId: drvTruckId,
                commissionRatePerBag: Number(drvRate),
              });
              setDrvName('');
              setEditingDriverId(undefined);
              setDriverModalOpen(false);
            } catch (error) {
              setDrvError(error instanceof Error ? error.message : 'Driver settings could not be saved.');
            } finally {
              setDrvSaving(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          {drvError && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{drvError}</div>}
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={drvName}
              onChange={(e) => setDrvName(e.target.value)}
              placeholder="e.g. Rasheed Afolabi"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Phone Number (Demo)
              </label>
              <input
                type="text"
                value={drvPhone}
                onChange={(e) => setDrvPhone(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                License Ref
              </label>
              <input
                type="text"
                value={drvLicense}
                onChange={(e) => setDrvLicense(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Assigned Truck
            </label>
            <select
              value={drvTruckId}
              onChange={(e) => setDrvTruckId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
            >
              {state.trucks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.truckCode} ({t.registrationNumber})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Commission Rate per Delivered Bag (₦)</label>
            <input type="number" min="0" step="0.01" value={drvRate} onChange={(e) => setDrvRate(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200" required />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setDriverModalOpen(false)}
              className="px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              {drvSaving ? 'Saving…' : 'Save Driver'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
