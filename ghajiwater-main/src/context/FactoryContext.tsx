import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createInitialSeedState } from "../data/seedData";
import {
  DateFilterState,
  Customer,
  CustomerPayment,
  DispatchTrip,
  DirectSale,
  Driver,
  ExpenseCategory,
  FactorySettings,
  FactoryState,
  FinishedMovementType,
  PageId,
  PettyCashClaimItem,
  PettyCashAdvance,
  StaffMember,
  TripReconciliation,
  Truck,
  AuthenticatedUser,
  DriverCommission,
} from "../types";
import { CURRENT_LAGOS_DATE, getPresetDateRange } from "../utils/formatters";
import { createDriverCommission, createRawMovement, createRawPurchase, getDriverCommissions, getFleetDrivers, getRawMaterials, saveFleetDriver, createProductionBatch as createProductionBatchApi, getProductionBatches, createPackingSession as createPackingSessionApi, getPackingSessions, getFinishedStockLedger, createFinishedStockMovement as createFinishedStockMovementApi, updatePackingSessionPayment, getExpenses, createExpense as createExpenseApi, markExpensePaidApi, getTrucks, saveTruckApi, getDispatches, createDispatch, reconcileDispatchApi, getCustomers, saveCustomerApi, getDirectSales, createDirectSale, getCustomerPayments, createCustomerPayment, getFactorySettings, saveFactorySettings, getFactoryNotifications, saveFactoryNotification, markFactoryNotificationRead, getPettyCashAdvances, createPettyCashAdvance, reconcilePettyCashAdvanceApi } from "../services/api";

const STORAGE_KEY = "Anasam_factory_manager_v1";

export interface ToastMessage {
  id: string;
  type: "success" | "warning" | "error" | "info";
  title: string;
  description?: string;
}

export type QuickModalType =
  | null
  | "purchase"
  | "production"
  | "packing"
  | "expense"
  | "dispatch"
  | "sale";

interface NewRollInput {
  rollCode: string;
  weightKg: number;
}

interface PurchaseInput {
  supplier: string;
  purchaseDate: string;
  invoiceNumber: string;
  specification: string;
  totalCost: number;
  paymentMethod: "Bank Transfer" | "Cash" | "Supplier Credit";
  rolls: NewRollInput[];
  notes: string;
  receiptName?: string;
}

interface RawAdjustmentInput {
  rollId: string;
  type: "returned_usable" | "waste" | "adjustment";
  weightDeltaKg: number;
  notes: string;
}

interface ProductionBatchInput {
  date: string;
  shift:
    | "Morning (6am - 2pm)"
    | "Afternoon (2pm - 10pm)"
    | "Night (10pm - 6am)";
  specification: string;
  rollId: string;
  issuedKg: number;
  usableReturnedKg: number;
  wasteKg: number;
  machine: string;
  operator: string;
  expectedYieldPerKg: number;
  actualProducedBags: number;
  acceptedBags: number;
  rejectedBags: number;
  supervisorNotes: string;
}

interface PackingInput {
  batchId: string;
  date: string;
  workerOrTeam: string;
  acceptedBagsPacked: number;
  rejectedBagsFound: number;
  ratePerBag: number;
  paymentStatus: "paid" | "unpaid";
  notes: string;
}

interface ExpenseInput {
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  recipient: string;
  paymentMethod:
    | "Bank Transfer"
    | "Cash"
    | "POS / Corporate Card"
    | "Petty Cash";
  receiptReference: string;
  hasReceipt: boolean;
  notes: string;
}

interface DispatchInput {
  dateTime: string;
  driverId: string;
  truckId: string;
  bagsLoaded: number;
  capacityOverrideReason?: string;
  destination: string;
  customerSummary: string;
  sellingPricePerBag: number;
  estimatedFuelAndTripExpense: number;
}

interface DirectSaleInput {
  date: string;
  customerId: string;
  quantityBags: number;
  pricePerBag: number;
  discount: number;
  isReturnOrRefund: boolean;
  paymentMethod: DirectSale["paymentMethod"];
  amountPaid: number;
  notes: string;
}

interface FactoryContextValue {
  state: FactoryState;
  rawMaterialsLoading: boolean;
  driverCommissions: DriverCommission[];
  activeUser: StaffMember;
  currentPage: PageId;
  canAccessPage: (page: PageId) => boolean;
  focusedRecordId: string | null;
  navigateTo: (page: PageId, recordId?: string | null) => void;
  clearFocusedRecord: () => void;
  dateFilter: DateFilterState;
  setDatePreset: (preset: DateFilterState["preset"]) => void;
  setCustomDateRange: (startDate: string, endDate: string) => void;
  quickModal: QuickModalType;
  setQuickModal: (modal: QuickModalType) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;

  //computed live stock balances
  currentFinishedStock: number;
  totalRawLeatherKg: number;

  // Domain actions
  switchActiveUser: (staffId: string) => void;
  recordPurchase: (input: PurchaseInput) => Promise<void>;
  adjustRawMaterialRoll: (input: RawAdjustmentInput) => Promise<void>;
  createProductionBatch: (input: ProductionBatchInput) => Promise<string>;
  recordPackingSession: (input: PackingInput) => Promise<void>;
  markPackingWagePaid: (sessionId: string) => Promise<void>;
  markAllUnpaidWagesPaid: () => Promise<void>;
  recordFinishedStockMovement: (
    type: FinishedMovementType,
    quantityChange: number,
    reason: string,
    reference?: string,
  ) => Promise<boolean>;
  reconcilePhysicalFinishedStock: (
    physicalCount: number,
    reason: string,
  ) => Promise<void>;
  submitExpense: (input: ExpenseInput) => Promise<void>;
  markExpensePaid: (expenseId: string) => Promise<void>;
  issuePettyCashAdvance: (
    recipient: string,
    date: string,
    purpose: string,
    cashIssued: number,
    notes: string,
  ) => Promise<void>;
  reconcilePettyCashAdvance: (
    advanceId: string,
    claims: PettyCashClaimItem[],
    authorisedDeductions: number,
    cashReturned: number,
    markClosed: boolean,
    notes: string,
  ) => Promise<void>;
  saveTruck: (truck: Omit<Truck, "id"> & { id?: string }) => Promise<void>;
  saveDriver: (driver: Omit<Driver, "id"> & { id?: string }) => Promise<void>;
  dispatchTruck: (input: DispatchInput) => Promise<boolean>;
  reconcileDispatchTrip: (
    dispatchId: string,
    rec: Omit<
      TripReconciliation,
      "reconciledAt" | "stockDifference" | "cashDifference"
    >,
  ) => Promise<void>;
  recordDirectSale: (input: DirectSaleInput) => Promise<boolean>;
  recordCustomerPayment: (
    customerId: string,
    date: string,
    amount: number,
    paymentMethod: "Cash" | "Bank Transfer" | "POS",
    notes: string,
  ) => Promise<void>;
  saveCustomer: (
    name: string,
    category:
      | "Wholesale Depot"
      | "Retail Cooler"
      | "Event & Catering"
      | "Walk-in Buyer",
    phone: string,
    location: string,
    openingBalance: number,
  ) => Promise<string>;
  saveStaffMember: (member: Omit<StaffMember, "id"> & { id?: string }) => void;
  updateSettings: (next: FactorySettings) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  resetDemoData: () => void;
}

const FactoryContext = createContext<FactoryContextValue | null>(null);

export const FactoryProvider: React.FC<{ children: React.ReactNode; authenticatedUser: AuthenticatedUser; }> = ({
  children, authenticatedUser
}) => {
  const [state, setState] = useState<FactoryState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FactoryState;
        if (parsed && parsed.settings && Array.isArray(parsed.batches)) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupted local storage
    }
    return createInitialSeedState();
  });
  const [rawMaterialsLoading, setRawMaterialsLoading] = useState(true);
  const [driverCommissions, setDriverCommissions] = useState<DriverCommission[]>([]);

  const [currentPage, setCurrentPage] = useState<PageId>("dashboard");
  const [focusedRecordId, setFocusedRecordId] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<DateFilterState>(() => {
    const range = getPresetDateRange("month");
    return { preset: "month", ...range };
  });
  const [quickModal, setQuickModal] = useState<QuickModalType>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const pushToast = (toast: Omit<ToastMessage, "id">) => {
    const id = `tst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    let active = true;
    getRawMaterials().then((snapshot) => {
      if (!active) return;
      setState((prev) => ({ ...prev, purchases: snapshot.purchases, rolls: snapshot.rolls, rawMovements: snapshot.movements }));
    }).catch((error: unknown) => {
      if (active) pushToast({ type: "error", title: "Raw materials could not be loaded", description: error instanceof Error ? error.message : "Check the Django API and try again." });
    }).finally(() => {
      if (active) setRawMaterialsLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    getExpenses().then((expenses) => { if (active) setState((prev) => ({ ...prev, expenses })); })
      .catch((error: unknown) => { if (active) pushToast({ type: "error", title: "Expenses could not be loaded", description: error instanceof Error ? error.message : "Check the Django API and try again." }); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([getProductionBatches(), getPackingSessions(), getFinishedStockLedger()])
      .then(([batches, packingSessions, stock]) => {
        if (!active) return;
        setState((prev) => ({ ...prev, batches, packingSessions, finishedOpeningStock: stock.openingStock, finishedMovements: stock.movements }));
      })
      .catch((error: unknown) => {
        if (active) pushToast({ type: "error", title: "Production and finished stock could not be loaded", description: error instanceof Error ? error.message : "Check the Django API and try again." });
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([getFleetDrivers(), getDriverCommissions()]).then(([drivers, commissions]) => {
      if (!active) return;
      setState((prev) => {
        const byId = new Map(prev.drivers.map((driver) => [driver.id, driver]));
        drivers.forEach((driver) => byId.set(driver.id, { ...byId.get(driver.id), ...driver }));
        return { ...prev, drivers: Array.from(byId.values()) };
      });
      setDriverCommissions(commissions);
    }).catch((error: unknown) => {
      if (active) pushToast({ type: "error", title: "Driver commission records could not be loaded", description: error instanceof Error ? error.message : "Check the Django API and try again." });
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([getTrucks(), getDispatches(), getCustomers(), getDirectSales(), getCustomerPayments(), getPettyCashAdvances()])
      .then(([trucks, dispatches, customers, directSales, customerPayments, pettyCash]) => {
        if (!active) return;
        setState((prev) => ({ ...prev, trucks, dispatches, customers, directSales, customerPayments, pettyCash }));
      })
      .catch((error: unknown) => {
        if (active) pushToast({ type: "error", title: "Sales and dispatch data could not be loaded", description: error instanceof Error ? error.message : "Check the Django API and try again." });
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([getFactorySettings(), getFactoryNotifications()]).then(([settings, notifications]) => {
      if (active) setState((prev) => ({ ...prev, ...(settings ? { settings } : {}), notifications }));
    }).catch((error: unknown) => {
      if (active) pushToast({ type: "error", title: "Settings and notifications could not be loaded", description: error instanceof Error ? error.message : "Check the Django API and try again." });
    });
    return () => { active = false; };
  }, []);

  const canAccessPage = (page: PageId) => {
    const rolePages: Record<StaffMember["role"], PageId[]> = {
      owner: ["dashboard", "raw-materials", "production", "packing-wages", "finished-stock", "trucks-dispatch", "sales-customers", "expenses", "petty-cash", "reports", "users-staff", "notifications", "settings"],
      manager: ["dashboard", "raw-materials", "production", "packing-wages", "finished-stock", "trucks-dispatch", "sales-customers", "expenses", "petty-cash", "reports", "notifications", "settings"],
      accountant: ["dashboard", "sales-customers", "expenses", "petty-cash", "reports", "notifications"],
      supervisor: ["dashboard", "raw-materials", "production", "packing-wages", "finished-stock", "notifications"],
      dispatch: ["dashboard", "finished-stock", "trucks-dispatch", "sales-customers", "notifications"],
    };
    return rolePages[authenticatedUser.role]?.includes(page) ?? false;
  };

  const navigateTo = (page: PageId, recordId: string | null = null) => {
    if (!canAccessPage(page)) return;
    setCurrentPage(page);
    setFocusedRecordId(recordId);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const clearFocusedRecord = () => setFocusedRecordId(null);

  const setDatePreset = (preset: DateFilterState["preset"]) => {
    const range = getPresetDateRange(preset);
    setDateFilter({ preset, ...range });
  };

  const setCustomDateRange = (startDate: string, endDate: string) => {
    setDateFilter({ preset: "custom", startDate, endDate });
  };

const activeUser = useMemo<StaffMember>(() => {
  return {
    id: String(authenticatedUser.id),
    name: authenticatedUser.name,
    role: authenticatedUser.role,
    roleLabel: authenticatedUser.role_label,
    phone: "",
    email: authenticatedUser.email,
    department: "",
    status: "active",
    joinedDate: "",
  };
}, [authenticatedUser]);

  const currentFinishedStock = useMemo(() => {
    return state.finishedMovements.reduce(
      (bal, m) => bal + m.quantityChange,
      state.finishedOpeningStock,
    );
  }, [state.finishedMovements, state.finishedOpeningStock]);

  const totalRawLeatherKg = useMemo(() => {
    return Number(
      state.rolls.reduce((sum, r) => sum + r.remainingWeightKg, 0).toFixed(2),
    );
  }, [state.rolls]);

  const switchActiveUser = (staffId: string) => {
    const found = state.staff.find((s) => s.id === staffId);
    if (!found) return;
    setState((prev) => ({ ...prev, activeUserId: staffId }));
    pushToast({
      type: "info",
      title: `Switched demo role to ${found.name}`,
      description: `Now viewing permissions as ${found.roleLabel}.`,
    });
  };

  const recordPurchase = async (input: PurchaseInput) => {
    const totalWeightKg = Number(input.rolls.reduce((sum, r) => sum + Number(r.weightKg), 0).toFixed(2));
    await createRawPurchase({ ...input, recordedBy: activeUser.name });
    const snapshot = await getRawMaterials();
    setState((prev) => ({ ...prev, purchases: snapshot.purchases, rolls: snapshot.rolls, rawMovements: snapshot.movements }));
    pushToast({ type: "success", title: "Purchase & rolls added to inventory", description: `${input.rolls.length} roll(s) totaling ${totalWeightKg} kg recorded under ${input.invoiceNumber}.` });
  };

  const adjustRawMaterialRoll = async (input: RawAdjustmentInput) => {
    const roll = state.rolls.find((item) => item.id === input.rollId);
    if (!roll) throw new Error("The selected roll could not be found. Refresh and try again.");
    const reference = `ADJ-${Date.now().toString().slice(-4)}`;
    await createRawMovement({
      rollId: roll.id,
      type: input.type,
      weightChangeKg: input.weightDeltaKg,
      reference,
      notes: input.notes,
      recordedBy: activeUser.name,
    });
    const snapshot = await getRawMaterials();
    setState((prev) => ({ ...prev, purchases: snapshot.purchases, rolls: snapshot.rolls, rawMovements: snapshot.movements }));
    pushToast({ type: "success", title: `Updated roll ${roll.rollCode}`, description: "The new balance and stock ledger entry were saved." });
  };

  const createProductionBatch = async (input: ProductionBatchInput): Promise<string> => {
    const roll = state.rolls.find((r) => r.id === input.rollId);
    const netConsumedKg = Math.max(
      0.1,
      Number((input.issuedKg - input.usableReturnedKg).toFixed(2)),
    );
    const expectedBags = Math.round(netConsumedKg * input.expectedYieldPerKg);
    const variancePct =
      expectedBags > 0
        ? ((input.acceptedBags - expectedBags) / expectedBags) * 100
        : 0;
    const isShortfall = variancePct < -5; // More than 5% shortfall triggers review

    const nextSeq = 413 + state.batches.length;
    const batchCode = `PRD-2026-0${nextSeq}`;

    if (!roll) throw new Error("The selected raw material roll could not be found.");
    const savedBatch = await createProductionBatchApi({
      batchCode, ...input, rollId: roll.id, recordedBy: activeUser.name,
    });
    const batchId = savedBatch.id;
    const rawSnapshot = await getRawMaterials();
    let savedVarianceNotification: FactoryState["notifications"][number] | undefined;
    if (isShortfall && state.settings.notifications.productionVariance) {
      const notification = { id: `ntf-${Date.now()}`, createdAt: `${input.date} 14:00`, category: "production_variance" as const, severity: "warning" as const, title: `Yield variance on ${batchCode} (${variancePct.toFixed(1)}%)`, message: `Expected ${expectedBags.toLocaleString()} bags from ${netConsumedKg} kg; ${input.acceptedBags.toLocaleString()} accepted bags recorded. Flagged for operational review.`, targetPage: "production" as const, targetRecordId: batchId, read: false };
      try { savedVarianceNotification = await saveFactoryNotification(notification); }
      catch (error) { pushToast({ type: "warning", title: "Variance alert was not saved", description: error instanceof Error ? error.message : "Please refresh notifications." }); }
    }

    setState((prev) => {
      const newNotifications = [...prev.notifications];
      if (savedVarianceNotification) newNotifications.unshift(savedVarianceNotification);

      return {
        ...prev,
        rolls: rawSnapshot.rolls,
        rawMovements: rawSnapshot.movements,
        batches: [
          savedBatch,
          ...prev.batches,
        ],
        notifications: newNotifications,
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: `${input.date} 14:05`,
            category: "production",
            title: `Production batch ${batchCode} logged`,
            description: `${netConsumedKg} kg consumed -> ${input.acceptedBags.toLocaleString()} accepted bags (${input.machine}).`,
            actor: activeUser.name,
            amountOrQty: `${input.acceptedBags.toLocaleString()} bags`,
            targetPage: "production",
          },
          ...prev.activities,
        ],
      };
    });

    pushToast({
      type: isShortfall ? "warning" : "success",
      title: `Batch ${batchCode} recorded`,
      description: isShortfall
        ? `Recorded with ${(expectedBags - input.acceptedBags).toLocaleString()}-bag yield shortfall flagged for review.`
        : `${input.acceptedBags.toLocaleString()} accepted bags ready for packing.`,
    });

    return batchId;
  };

  const recordPackingSession = async (input: PackingInput) => {
    const batch = state.batches.find((b) => b.id === input.batchId);
    if (!batch) return;
    const totalWage = Math.round(input.acceptedBagsPacked * input.ratePerBag);
    const sessionCode = `PCK-2026-${206 + state.packingSessions.length}`;
    const savedSession = await createPackingSessionApi({ ...input, sessionCode, recordedBy: activeUser.name });
    const newBalance = currentFinishedStock + input.acceptedBagsPacked;

    setState((prev) => ({
      ...prev,
      batches: prev.batches.map((b) =>
        b.id === batch.id
          ? {
              ...b,
              packedBagsSoFar: b.packedBagsSoFar + input.acceptedBagsPacked,
            }
          : b,
      ),
      packingSessions: [
        savedSession,
        ...prev.packingSessions,
      ],
      finishedMovements: [
        {
          id: `fsm-${Date.now()}`,
          date: input.date,
          type: "production_in",
          quantityChange: input.acceptedBagsPacked,
          balanceAfter: newBalance,
          reference: sessionCode,
          reason: `Packed from ${batch.batchCode} by ${input.workerOrTeam}`,
          recordedBy: activeUser.name,
        },
        ...prev.finishedMovements,
      ],
      settings: {
        ...prev.settings,
        outerPackingBagsStock: Math.max(
          0,
          prev.settings.outerPackingBagsStock - input.acceptedBagsPacked,
        ),
      },
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: `${input.date} 15:20`,
          category: "packing",
          title: `Packing session ${sessionCode}`,
          description: `${input.workerOrTeam} packed ${input.acceptedBagsPacked.toLocaleString()} bags (${batch.batchCode}).`,
          actor: activeUser.name,
          amountOrQty: `₦${totalWage.toLocaleString()}`,
          targetPage: "packing-wages",
        },
        ...prev.activities,
      ],
    }));

    pushToast({
      type: "success",
      title: `Packing session ${sessionCode} saved`,
      description: `${input.acceptedBagsPacked.toLocaleString()} bags added to Finished Stock · Wage: ₦${totalWage.toLocaleString()}.`,
    });
  };

  const markPackingWagePaid = async (sessionId: string) => {
    try {
      await updatePackingSessionPayment(sessionId, "paid");
    } catch (error) {
      pushToast({ type: "error", title: "Could not save payment status", description: error instanceof Error ? error.message : "Please retry." });
      return;
    }
    setState((prev) => ({
      ...prev,
      packingSessions: prev.packingSessions.map((s) =>
        s.id === sessionId ? { ...s, paymentStatus: "paid" } : s,
      ),
    }));
    pushToast({
      type: "success",
      title: "Packing wage marked as paid",
    });
  };

  const markAllUnpaidWagesPaid = async () => {
    const unpaidCount = state.packingSessions.filter(
      (s) => s.paymentStatus === "unpaid",
    ).length;
    if (unpaidCount === 0) return;
    try {
      await Promise.all(state.packingSessions.filter((s) => s.paymentStatus === "unpaid").map((s) => updatePackingSessionPayment(s.id, "paid")));
    } catch (error) {
      pushToast({ type: "error", title: "Could not settle packing wages", description: error instanceof Error ? error.message : "Please retry." });
      return;
    }
    setState((prev) => ({
      ...prev,
      packingSessions: prev.packingSessions.map((s) => ({
        ...s,
        paymentStatus: "paid",
      })),
    }));
    pushToast({
      type: "success",
      title: `Settled ${unpaidCount} unpaid packing session(s)`,
      description: "Cash-flow wage disbursements updated.",
    });
  };

  const recordFinishedStockMovement = async (
    type: FinishedMovementType,
    quantityChange: number,
    reason: string,
    reference?: string,
  ): Promise<boolean> => {
    if (quantityChange < 0 && currentFinishedStock + quantityChange < 0) {
      pushToast({
        type: "error",
        title: "Insufficient finished stock",
        description: `Cannot deduct ${Math.abs(
          quantityChange,
        ).toLocaleString()} bags when only ${currentFinishedStock.toLocaleString()} bags are in stock.`,
      });
      return Promise.resolve(false);
    }

    const refCode =
      reference?.trim() || `STK-${Date.now().toString().slice(-5)}`;
    // Prevent duplicate reference on same movement type
    const duplicate = state.finishedMovements.some(
      (m) =>
        m.reference.toLowerCase() === refCode.toLowerCase() && m.type === type,
    );
    if (duplicate) {
      pushToast({
        type: "error",
        title: "Duplicate stock movement prevented",
        description: `Reference ${refCode} has already been posted to the stock ledger.`,
      });
      return Promise.resolve(false);
    }

    let savedMovement;
    try {
      savedMovement = await createFinishedStockMovementApi({ date: CURRENT_LAGOS_DATE, type, quantityChange, reason, reference: refCode, recordedBy: activeUser.name });
    } catch (error) {
      pushToast({ type: "error", title: "Could not save finished stock movement", description: error instanceof Error ? error.message : "Please retry." });
      return false;
    }
    const nextBalance = savedMovement.balanceAfter;
    setState((prev) => ({
      ...prev,
      finishedMovements: [
        {
          ...savedMovement,
        },
        ...prev.finishedMovements,
      ],
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: `${CURRENT_LAGOS_DATE} 15:45`,
          category: "stock",
          title: `Finished stock movement (${refCode})`,
          description: `${reason} (${quantityChange > 0 ? "+" : ""}${quantityChange.toLocaleString()} bags)`,
          actor: activeUser.name,
          amountOrQty: `${nextBalance.toLocaleString()} bal`,
          targetPage: "finished-stock",
        },
        ...prev.activities,
      ],
    }));

    pushToast({
      type: "success",
      title: "Finished stock ledger updated",
      description: `Closing stock is now ${nextBalance.toLocaleString()} bags.`,
    });
    return true;
  };

  const reconcilePhysicalFinishedStock = async (
    physicalCount: number,
    reason: string,
  ) => {
    const difference = physicalCount - currentFinishedStock;
    if (difference === 0) {
      pushToast({
        type: "info",
        title: "Physical count matches ledger",
        description: `Both physical count and book stock stand at ${physicalCount.toLocaleString()} bags.`,
      });
      return;
    }
    await recordFinishedStockMovement(
      "reconciliation_adjustment",
      difference,
      `Physical count reconciliation: ${reason}`,
      `REC-${Date.now().toString().slice(-4)}`,
    );
  };

  const submitExpense = async (input: ExpenseInput) => {
    const ref = `EXP-2026-0${84 + state.expenses.length}`;
    let savedExpense;
    try {
      savedExpense = await createExpenseApi({
        id: "", reference: ref, date: input.date, category: input.category,
        description: input.description, amount: input.amount, recipient: input.recipient,
        paymentMethod: input.paymentMethod, submittedById: activeUser.id,
        submittedByName: activeUser.name, receiptReference: input.receiptReference,
        hasReceipt: input.hasReceipt, notes: input.notes, status: "recorded",
        history: [{ date: `${input.date} 12:30`, actorName: activeUser.name, actorRole: activeUser.roleLabel, action: "submitted" }],
      });
    } catch (error) {
      pushToast({ type: "error", title: "Expense could not be saved", description: error instanceof Error ? error.message : "Please retry." });
      return;
    }
    setState((prev) => ({
      ...prev,
      expenses: [savedExpense, ...prev.expenses],
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: `${input.date} 12:30`,
          category: "expense",
          title: `Expense ${ref} submitted`,
          description: `${input.category}: ${input.description}`,
          actor: activeUser.name,
          amountOrQty: `₦${input.amount.toLocaleString()}`,
          targetPage: "expenses",
        },
        ...prev.activities,
      ],
    }));

    pushToast({
      type: "success",
      title: `Expense ${ref} recorded`,
      description: "Added to the expense register.",
    });
  };

  const markExpensePaid = async (expenseId: string) => {
    const target = state.expenses.find((e) => e.id === expenseId);
    if (!target || target.status === "paid") return;
    let savedExpense;
    try {
      savedExpense = await markExpensePaidApi(expenseId, activeUser.name, activeUser.roleLabel, `${CURRENT_LAGOS_DATE} 16:00`);
    } catch (error) {
      pushToast({ type: "error", title: "Expense payment could not be saved", description: error instanceof Error ? error.message : "Please retry." });
      return;
    }

    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => e.id === expenseId ? savedExpense : e),
    }));

    pushToast({
      type: "success",
      title: `${target.reference} marked as disbursed`,
      description: `₦${target.amount.toLocaleString()} recorded in cash outflows.`,
    });
  };

  const issuePettyCashAdvance = async (
    recipient: string,
    date: string,
    purpose: string,
    cashIssued: number,
    notes: string,
  ): Promise<void> => {
    const reference = `PC-2026-0${20 + state.pettyCash.length}`;
    const candidate: PettyCashAdvance = { id: `pc-${Date.now()}`, reference, date, recipient, purpose, cashIssued, expensesClaimed: [], authorisedDeductions: 0, cashReturned: 0, status: "open", notes };
    let savedAdvance: PettyCashAdvance;
    try { savedAdvance = await createPettyCashAdvance(candidate); }
    catch (error) { pushToast({ type: "error", title: "Petty cash advance could not be issued", description: error instanceof Error ? error.message : "Please retry." }); return; }
    setState((prev) => ({
      ...prev,
      pettyCash: [savedAdvance, ...prev.pettyCash],
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: `${date} 10:30`,
          category: "expense",
          title: `Petty cash advance ${reference}`,
          description: `Issued to ${recipient} for ${purpose}`,
          actor: activeUser.name,
          amountOrQty: `₦${cashIssued.toLocaleString()}`,
          targetPage: "petty-cash",
        },
        ...prev.activities,
      ],
    }));

    pushToast({
      type: "success",
      title: `Petty cash ${reference} issued`,
      description: `₦${cashIssued.toLocaleString()} advanced to ${recipient}.`,
    });
  };

  const reconcilePettyCashAdvance = async (
    advanceId: string,
    claims: PettyCashClaimItem[],
    authorisedDeductions: number,
    cashReturned: number,
    markClosed: boolean,
    notes: string,
  ): Promise<void> => {
    const previous = state.pettyCash.find((pc) => pc.id === advanceId);
    if (!previous) return;
    let savedAdvance: PettyCashAdvance;
    try {
      savedAdvance = await reconcilePettyCashAdvanceApi({ ...previous, expensesClaimed: claims, authorisedDeductions, cashReturned, status: markClosed ? "reconciled" : "open", notes });
    } catch (error) {
      pushToast({ type: "error", title: "Petty cash reconciliation could not be saved", description: error instanceof Error ? error.message : "Please retry." });
      return;
    }
    setState((prev) => ({
      ...prev,
      pettyCash: prev.pettyCash.map((pc) => pc.id === advanceId ? savedAdvance : pc),
    }));

    pushToast({
      type: "success",
      title: markClosed
        ? "Petty cash advance reconciled & closed"
        : "Petty cash advance updated",
    });
  };

  const saveTruck = async (truckInput: Omit<Truck, "id"> & { id?: string }) => {
    const candidate = { ...truckInput, id: truckInput.id ?? `trk-${Date.now()}` } as Truck;
    let savedTruck: Truck;
    try {
      savedTruck = await saveTruckApi(candidate);
    } catch (error) {
      pushToast({ type: "error", title: "Truck could not be saved", description: error instanceof Error ? error.message : "Please retry." });
      return;
    }
    setState((prev) => {
      if (prev.trucks.some((t) => t.id === savedTruck.id)) {
        return {
          ...prev,
          trucks: prev.trucks.map((t) =>
            t.id === savedTruck.id ? savedTruck : t,
          ),
        };
      }
      return {
        ...prev,
        trucks: [
          ...prev.trucks,
          savedTruck,
        ],
      };
    });
    pushToast({
      type: "success",
      title: `Saved truck ${truckInput.truckCode}`,
    });
  };

  const saveDriver = async (driverInput: Omit<Driver, "id"> & { id?: string }) => {
    const driver = await saveFleetDriver({ ...driverInput, id: driverInput.id ?? `drv-${Date.now()}`, commissionRatePerBag: driverInput.commissionRatePerBag ?? 4 });
    setState((prev) => {
      if (prev.drivers.some((item) => item.id === driver.id)) {
        return {
          ...prev,
          drivers: prev.drivers.map((d) =>
            d.id === driver.id
              ? driver
              : d,
          ),
        };
      }
      return {
        ...prev,
        drivers: [
          ...prev.drivers,
          driver,
        ],
      };
    });
    pushToast({
      type: "success",
      title: `Saved driver ${driverInput.name}`,
    });
  };

  const dispatchTruck = async (input: DispatchInput): Promise<boolean> => {
    const truck = state.trucks.find((t) => t.id === input.truckId);
    const driver = state.drivers.find((d) => d.id === input.driverId);
    if (!truck || !driver) return false;

    if (input.bagsLoaded > currentFinishedStock) {
      pushToast({
        type: "error",
        title: "Exceeds available finished stock",
        description:
          "Reduce the bags loaded to match available finished stock.",
      });
      return false;
    }

    if (
      input.bagsLoaded > truck.capacityBags &&
      !input.capacityOverrideReason?.trim()
    ) {
      pushToast({
        type: "error",
        title: "Exceeds truck carrying capacity",
        description: `${truck.truckCode} capacity is ${truck.capacityBags.toLocaleString()} bags. Enter mandatory override explanation to proceed.`,
      });
      return false;
    }

    const dispatchNumber = `DSP-2026-0${90 + state.dispatches.length}`;
    const datePart = input.dateTime.slice(0, 10) || CURRENT_LAGOS_DATE;
    let savedDispatch: DispatchTrip;
    let finishedLedger;
    try {
      savedDispatch = await createDispatch({
        dispatchNumber, dateTime: input.dateTime, date: datePart, driverId: driver.id,
        driverName: driver.name, truckId: truck.id, bagsLoaded: input.bagsLoaded,
        capacityOverrideReason: input.capacityOverrideReason, destination: input.destination,
        customerSummary: input.customerSummary, sellingPricePerBag: input.sellingPricePerBag,
        estimatedFuelAndTripExpense: input.estimatedFuelAndTripExpense, recordedBy: activeUser.name,
      });
      finishedLedger = await getFinishedStockLedger();
    } catch (error) {
      pushToast({ type: "error", title: "Truck dispatch could not be saved", description: error instanceof Error ? error.message : "Please retry." });
      return false;
    }

    setState((prev) => ({
      ...prev,
      trucks: prev.trucks.map((t) =>
        t.id === truck.id ? { ...t, status: "on_trip" } : t,
      ),
      dispatches: [savedDispatch, ...prev.dispatches.filter((item) => item.id !== savedDispatch.id)],
      finishedMovements: finishedLedger.movements,
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: `${datePart} 08:30`,
          category: "dispatch",
          title: `Truck ${truck.truckCode} dispatched (${dispatchNumber})`,
          description: `${driver.name} loaded ${input.bagsLoaded.toLocaleString()} bags for ${input.destination}.`,
          actor: activeUser.name,
          amountOrQty: `${input.bagsLoaded.toLocaleString()} bags`,
          targetPage: "trucks-dispatch",
        },
        ...prev.activities,
      ],
    }));

    pushToast({
      type: "success",
      title: `${dispatchNumber} dispatched`,
      description: `${input.bagsLoaded.toLocaleString()} bags deducted from Finished Stock.`,
    });
    return true;
  };

  const reconcileDispatchTrip = async (
    dispatchId: string,
    rec: Omit<
      TripReconciliation,
      "reconciledAt" | "stockDifference" | "cashDifference"
    >,
  ) => {
    const trip = state.dispatches.find((d) => d.id === dispatchId);
    if (!trip) return;

    if (rec.bagsSold > 0 && !state.drivers.some((item) => item.id === trip.driverId)) throw new Error("The driver assigned to this trip could not be found.");

    const totalAccountedBags =
      rec.bagsSold +
      rec.goodBagsReturned +
      rec.damagedBags +
      rec.otherAdjustments;
    const stockDifference = trip.bagsLoaded - totalAccountedBags;

    const expectedSalesValue = rec.bagsSold * trip.sellingPricePerBag;
    const totalMoneyAccounted =
      rec.cashCollected + rec.bankTransfersReceived + rec.creditSalesAmount;
    const cashDifference = expectedSalesValue - totalMoneyAccounted;

    const hasDiscrepancy = stockDifference !== 0 || cashDifference !== 0;
    let savedTrip: DispatchTrip;
    let finishedLedger;
    let commissions;
    try {
      savedTrip = await reconcileDispatchApi(dispatchId, { ...rec, reconciledAt: `${CURRENT_LAGOS_DATE}T17:30:00+01:00`, stockDifference, cashDifference });
      finishedLedger = await getFinishedStockLedger();
      commissions = await getDriverCommissions();
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : "Could not save dispatch reconciliation.");
    }
    setDriverCommissions(commissions);
    let savedDispatchNotification: FactoryState["notifications"][number] | undefined;
    if (hasDiscrepancy && state.settings.notifications.unreconciledDispatch) {
      const notification = { id: `ntf-${Date.now()}`, createdAt: `${CURRENT_LAGOS_DATE} 17:30`, category: "truck_discrepancy" as const, severity: "critical" as const, title: `Trip discrepancy on ${trip.dispatchNumber}`, message: `Stock diff: ${stockDifference} bags · Cash diff: ₦${cashDifference.toLocaleString()}. Review with ${trip.driverName}.`, targetPage: "trucks-dispatch" as const, targetRecordId: trip.id, read: false };
      try { savedDispatchNotification = await saveFactoryNotification(notification); }
      catch (error) { pushToast({ type: "warning", title: "Trip discrepancy alert was not saved", description: error instanceof Error ? error.message : "Please refresh notifications." }); }
    }

    setState((prev) => {
      const nextMovements = finishedLedger.movements;

      const nextNotifications = [...prev.notifications];
      if (savedDispatchNotification) nextNotifications.unshift(savedDispatchNotification);

      return {
        ...prev,
        trucks: prev.trucks.map((t) =>
          t.id === trip.truckId ? { ...t, status: "available" } : t,
        ),
        dispatches: prev.dispatches.map((d) => d.id === dispatchId ? savedTrip : d),
        finishedMovements: nextMovements,
        notifications: nextNotifications,
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: `${CURRENT_LAGOS_DATE} 17:30`,
            category: "dispatch",
            title: `Trip ${trip.dispatchNumber} reconciled`,
            description: `${rec.bagsSold.toLocaleString()} sold, ${rec.goodBagsReturned} returned, ${rec.damagedBags} damaged.`,
            actor: activeUser.name,
            amountOrQty: `₦${(rec.cashCollected + rec.bankTransfersReceived).toLocaleString()}`,
            targetPage: "trucks-dispatch",
          },
          ...prev.activities,
        ],
      };
    });

    pushToast({
      type: hasDiscrepancy ? "warning" : "success",
      title: hasDiscrepancy
        ? `${trip.dispatchNumber} saved with discrepancy alert`
        : `${trip.dispatchNumber} reconciled cleanly`,
      description: hasDiscrepancy
        ? `Stock variance: ${stockDifference} bags · Cash variance: ₦${cashDifference.toLocaleString()}`
        : `Quantities and collections balanced.`,
    });
  };

  const recordDirectSale = async (input: DirectSaleInput): Promise<boolean> => {
    const customer = state.customers.find((c) => c.id === input.customerId);
    if (!customer) return false;

    if (!input.isReturnOrRefund && input.quantityBags > currentFinishedStock) {
      pushToast({
        type: "error",
        title: "Insufficient finished bags in store",
        description: `Only ${currentFinishedStock.toLocaleString()} bags available for direct gate sale.`,
      });
      return false;
    }

    const gross = input.quantityBags * input.pricePerBag;
    const totalValue = Math.max(0, gross - input.discount);
    const reference = `SAL-2026-${305 + state.directSales.length}`;
    let savedSale: DirectSale;
    let finishedLedger;
    try {
      savedSale = await createDirectSale({ id: "", reference, date: input.date, customerId: customer.id, customerName: customer.name, quantityBags: input.quantityBags, pricePerBag: input.pricePerBag, discount: input.discount, isReturnOrRefund: input.isReturnOrRefund, totalValue, paymentMethod: input.paymentMethod, amountPaid: input.amountPaid, outstandingBalance: 0, responsibleStaff: activeUser.name, notes: input.notes });
      finishedLedger = await getFinishedStockLedger();
    } catch (error) {
      pushToast({ type: "error", title: "Sale could not be saved", description: error instanceof Error ? error.message : "Please retry." });
      return false;
    }

    setState((prev) => ({
      ...prev,
      directSales: [savedSale, ...prev.directSales],
      finishedMovements: finishedLedger.movements,
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: `${input.date} 13:15`,
          category: "sale",
          title: `${input.isReturnOrRefund ? "Sales return" : "Direct sale"} ${reference}`,
          description: `${customer.name} · ${input.quantityBags.toLocaleString()} bags`,
          actor: activeUser.name,
          amountOrQty: `₦${totalValue.toLocaleString()}`,
          targetPage: "sales-customers",
        },
        ...prev.activities,
      ],
    }));

    pushToast({
      type: "success",
      title: `${reference} recorded`,
      description: `${input.quantityBags.toLocaleString()} bags · Total ₦${totalValue.toLocaleString()}.`,
    });
    return true;
  };

  const recordCustomerPayment = async (
    customerId: string,
    date: string,
    amount: number,
    paymentMethod: "Cash" | "Bank Transfer" | "POS",
    notes: string,
  ): Promise<void> => {
    const customer = state.customers.find((c) => c.id === customerId);
    if (!customer) return;
    const reference = `PMT-2026-0${42 + state.customerPayments.length}`;

    let savedPayment: CustomerPayment;
    try {
      savedPayment = await createCustomerPayment({ id: "", reference, date, customerId, customerName: customer.name, amount, paymentMethod, notes, recordedBy: activeUser.name });
    } catch (error) {
      pushToast({ type: "error", title: "Customer payment could not be saved", description: error instanceof Error ? error.message : "Please retry." });
      return;
    }
    setState((prev) => ({
      ...prev,
      customerPayments: [
        savedPayment,
        ...prev.customerPayments,
      ],
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: `${date} 14:40`,
          category: "payment",
          title: `Customer payment ${reference}`,
          description: `Received from ${customer.name} via ${paymentMethod}`,
          actor: activeUser.name,
          amountOrQty: `₦${amount.toLocaleString()}`,
          targetPage: "sales-customers",
        },
        ...prev.activities,
      ],
    }));

    pushToast({
      type: "success",
      title: `Payment ${reference} logged`,
      description: `₦${amount.toLocaleString()} credited to ${customer.name}'s account.`,
    });
  };

  const saveCustomer = async (
    name: string,
    category:
      | "Wholesale Depot"
      | "Retail Cooler"
      | "Event & Catering"
      | "Walk-in Buyer",
    phone: string,
    location: string,
    openingBalance: number,
  ): Promise<string> => {
    const id = `cus-${Date.now()}`;
    let savedCustomer: Customer;
    try {
      savedCustomer = await saveCustomerApi({ id, name, category, phone, location, openingBalance });
    } catch (error) {
      pushToast({ type: "error", title: "Customer could not be saved", description: error instanceof Error ? error.message : "Please retry." });
      return "";
    }
    setState((prev) => ({
      ...prev,
      customers: [
        savedCustomer,
        ...prev.customers,
      ],
    }));
    pushToast({
      type: "success",
      title: `Customer ${name} added`,
    });
    return id;
  };

  const saveStaffMember = (
    member: Omit<StaffMember, "id"> & { id?: string },
  ) => {
    setState((prev) => {
      if (member.id) {
        return {
          ...prev,
          staff: prev.staff.map((s) =>
            s.id === member.id ? ({ ...member, id: s.id } as StaffMember) : s,
          ),
        };
      }
      return {
        ...prev,
        staff: [
          ...prev.staff,
          { ...member, id: `stf-${Date.now()}` } as StaffMember,
        ],
      };
    });
    pushToast({
      type: "success",
      title: `Saved staff profile for ${member.name}`,
    });
  };

  const updateSettings = async (next: FactorySettings) => {
    let savedSettings: FactorySettings;
    try {
      savedSettings = await saveFactorySettings(next);
    } catch (error) {
      pushToast({ type: "error", title: "Factory settings could not be saved", description: error instanceof Error ? error.message : "Please retry." });
      return;
    }
    setState((prev) => ({
      ...prev,
      settings: savedSettings,
    }));
    pushToast({
      type: "success",
      title: "Factory settings updated",
      description: "New rates and thresholds apply to future records.",
    });
  };

  const markNotificationRead = async (id: string) => {
    let notifications;
    try { notifications = await markFactoryNotificationRead(id); }
    catch (error) { pushToast({ type: "error", title: "Notification update could not be saved", description: error instanceof Error ? error.message : "Please retry." }); return; }
    setState((prev) => ({
      ...prev,
      notifications,
    }));
  };

  const markAllNotificationsRead = async () => {
    let notifications;
    try { notifications = await markFactoryNotificationRead(); }
    catch (error) { pushToast({ type: "error", title: "Notifications could not be updated", description: error instanceof Error ? error.message : "Please retry." }); return; }
    setState((prev) => ({
      ...prev,
      notifications,
    }));
    pushToast({
      type: "info",
      title: "All notifications marked as read",
    });
  };

  const resetDemoData = () => {
    const fresh = createInitialSeedState();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    setState(fresh);
    setDatePreset("month");
    pushToast({
      type: "success",
      title: "Demo dataset restored",
      description: "All sample factory records have been reset to defaults.",
    });
  };

  return (
    <FactoryContext.Provider
      value={{
        state,
        rawMaterialsLoading,
        driverCommissions,
        activeUser,
        currentPage,
        canAccessPage,
        focusedRecordId,
        navigateTo,
        clearFocusedRecord,
        dateFilter,
        setDatePreset,
        setCustomDateRange,
        quickModal,
        setQuickModal,
        toasts,
        pushToast,
        dismissToast,
        currentFinishedStock,
        totalRawLeatherKg,
        switchActiveUser,
        recordPurchase,
        adjustRawMaterialRoll,
        createProductionBatch,
        recordPackingSession,
        markPackingWagePaid,
        markAllUnpaidWagesPaid,
        recordFinishedStockMovement,
        reconcilePhysicalFinishedStock,
        submitExpense,
        markExpensePaid,
        issuePettyCashAdvance,
        reconcilePettyCashAdvance,
        saveTruck,
        saveDriver,
        dispatchTruck,
        reconcileDispatchTrip,
        recordDirectSale,
        recordCustomerPayment,
        saveCustomer,
        saveStaffMember,
        updateSettings,
        markNotificationRead,
        markAllNotificationsRead,
        resetDemoData,
      }}
    >
      {children}
    </FactoryContext.Provider>
  );
};

export function useFactory(): FactoryContextValue {
  const ctx = useContext(FactoryContext);
  if (!ctx) {
    throw new Error("useFactory must be used inside FactoryProvider");
  }
  return ctx;
}
