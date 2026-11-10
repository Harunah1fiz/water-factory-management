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
  DirectSale,
  Driver,
  ExpenseCategory,
  FactorySettings,
  FactoryState,
  FinishedMovementType,
  PageId,
  PettyCashClaimItem,
  StaffMember,
  TripReconciliation,
  Truck,
  AuthenticatedUser,
} from "../types";
import { DEMO_TODAY, getPresetDateRange } from "../utils/formatters";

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
  activeUser: StaffMember;
  currentPage: PageId;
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
  recordPurchase: (input: PurchaseInput) => void;
  adjustRawMaterialRoll: (input: RawAdjustmentInput) => void;
  createProductionBatch: (input: ProductionBatchInput) => string;
  recordPackingSession: (input: PackingInput) => void;
  markPackingWagePaid: (sessionId: string) => void;
  markAllUnpaidWagesPaid: () => void;
  recordFinishedStockMovement: (
    type: FinishedMovementType,
    quantityChange: number,
    reason: string,
    reference?: string,
  ) => boolean;
  reconcilePhysicalFinishedStock: (
    physicalCount: number,
    reason: string,
  ) => void;
  submitExpense: (input: ExpenseInput) => void;
  approveOrRejectExpense: (
    expenseId: string,
    decision: "approved" | "rejected",
    reason?: string,
  ) => boolean;
  markExpensePaid: (expenseId: string) => void;
  issuePettyCashAdvance: (
    recipient: string,
    date: string,
    purpose: string,
    cashIssued: number,
    notes: string,
  ) => void;
  reconcilePettyCashAdvance: (
    advanceId: string,
    claims: PettyCashClaimItem[],
    authorisedDeductions: number,
    cashReturned: number,
    markClosed: boolean,
    notes: string,
  ) => void;
  saveTruck: (truck: Omit<Truck, "id"> & { id?: string }) => void;
  saveDriver: (driver: Omit<Driver, "id"> & { id?: string }) => void;
  dispatchTruck: (input: DispatchInput) => boolean;
  reconcileDispatchTrip: (
    dispatchId: string,
    rec: Omit<
      TripReconciliation,
      "reconciledAt" | "stockDifference" | "cashDifference"
    >,
  ) => void;
  recordDirectSale: (input: DirectSaleInput) => boolean;
  recordCustomerPayment: (
    customerId: string,
    date: string,
    amount: number,
    paymentMethod: "Cash" | "Bank Transfer" | "POS",
    notes: string,
  ) => void;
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
  ) => string;
  saveStaffMember: (member: Omit<StaffMember, "id"> & { id?: string }) => void;
  updateSettings: (next: FactorySettings) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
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

  const navigateTo = (page: PageId, recordId: string | null = null) => {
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

  const recordPurchase = (input: PurchaseInput) => {
    const totalWeightKg = Number(
      input.rolls.reduce((sum, r) => sum + Number(r.weightKg), 0).toFixed(2),
    );
    const costPerKg = totalWeightKg > 0 ? input.totalCost / totalWeightKg : 0;
    const purchaseId = `pur-${Date.now()}`;

    const newRolls = input.rolls.map((r, idx) => ({
      id: `roll-${Date.now()}-${idx}`,
      rollCode:
        r.rollCode.trim() || `RL-${Date.now().toString().slice(-4)}-${idx + 1}`,
      purchaseId,
      invoiceNumber: input.invoiceNumber,
      supplier: input.supplier,
      purchaseDate: input.purchaseDate,
      specification: input.specification,
      originalWeightKg: Number(r.weightKg),
      remainingWeightKg: Number(r.weightKg),
      costPerKg: Math.round(costPerKg),
      totalRollCost: Math.round(Number(r.weightKg) * costPerKg),
      status: "available" as const,
    }));

    const newMovements = newRolls.map((r, idx) => ({
      id: `rm-${Date.now()}-${idx}`,
      date: input.purchaseDate,
      rollCode: r.rollCode,
      specification: r.specification,
      type: "received" as const,
      weightChangeKg: r.originalWeightKg,
      balanceAfterKg: r.originalWeightKg,
      reference: input.invoiceNumber,
      notes: input.notes || `Purchased from ${input.supplier}`,
      recordedBy: activeUser.name,
    }));

    setState((prev) => ({
      ...prev,
      purchases: [
        {
          id: purchaseId,
          invoiceNumber: input.invoiceNumber,
          supplier: input.supplier,
          purchaseDate: input.purchaseDate,
          specification: input.specification,
          totalWeightKg,
          totalCost: input.totalCost,
          paymentMethod: input.paymentMethod,
          rollsCount: newRolls.length,
          notes: input.notes,
          receiptName: input.receiptName,
          recordedBy: activeUser.name,
        },
        ...prev.purchases,
      ],
      rolls: [...newRolls, ...prev.rolls],
      rawMovements: [...newMovements, ...prev.rawMovements],
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: `${input.purchaseDate} 11:00`,
          category: "purchase",
          title: `Raw material purchase ${input.invoiceNumber}`,
          description: `Received ${newRolls.length} roll(s) (${totalWeightKg} kg) from ${input.supplier}.`,
          actor: activeUser.name,
          amountOrQty: `₦${input.totalCost.toLocaleString()}`,
          targetPage: "raw-materials",
        },
        ...prev.activities,
      ],
    }));

    pushToast({
      type: "success",
      title: "Purchase & rolls added to inventory",
      description: `${newRolls.length} roll(s) totaling ${totalWeightKg} kg recorded under ${input.invoiceNumber}.`,
    });
  };

  const adjustRawMaterialRoll = (input: RawAdjustmentInput) => {
    const roll = state.rolls.find((r) => r.id === input.rollId);
    if (!roll) return;
    const nextRemaining = Math.max(
      0,
      Number((roll.remainingWeightKg + input.weightDeltaKg).toFixed(2)),
    );
    const nextStatus =
      nextRemaining <= 0
        ? "depleted"
        : nextRemaining < roll.originalWeightKg
          ? "in_use"
          : "available";

    setState((prev) => ({
      ...prev,
      rolls: prev.rolls.map((r) =>
        r.id === roll.id
          ? { ...r, remainingWeightKg: nextRemaining, status: nextStatus }
          : r,
      ),
      rawMovements: [
        {
          id: `rm-${Date.now()}`,
          date: DEMO_TODAY,
          rollCode: roll.rollCode,
          specification: roll.specification,
          type: input.type,
          weightChangeKg: input.weightDeltaKg,
          balanceAfterKg: nextRemaining,
          reference: `ADJ-${Date.now().toString().slice(-4)}`,
          notes: input.notes,
          recordedBy: activeUser.name,
        },
        ...prev.rawMovements,
      ],
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: `${DEMO_TODAY} 12:00`,
          category: "stock",
          title: `Roll ${roll.rollCode} adjusted`,
          description: `${input.weightDeltaKg > 0 ? "+" : ""}${input.weightDeltaKg} kg (${input.notes})`,
          actor: activeUser.name,
          amountOrQty: `${nextRemaining} kg bal`,
          targetPage: "raw-materials",
        },
        ...prev.activities,
      ],
    }));

    pushToast({
      type: "success",
      title: `Updated roll ${roll.rollCode}`,
      description: `Remaining roll weight is now ${nextRemaining} kg.`,
    });
  };

  const createProductionBatch = (input: ProductionBatchInput): string => {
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
    const batchId = `bat-${Date.now()}`;

    const rollRemainingAfter = roll
      ? Math.max(0, Number((roll.remainingWeightKg - netConsumedKg).toFixed(2)))
      : 0;

    setState((prev) => {
      const updatedRolls = prev.rolls.map((r) => {
        if (r.id !== input.rollId) return r;
        return {
          ...r,
          remainingWeightKg: rollRemainingAfter,
          status:
            rollRemainingAfter <= 0
              ? ("depleted" as const)
              : ("in_use" as const),
        };
      });

      const newMovements = [...prev.rawMovements];
      if (roll) {
        newMovements.unshift({
          id: `rm-iss-${Date.now()}`,
          date: input.date,
          rollCode: roll.rollCode,
          specification: roll.specification,
          type: "issued_to_production",
          weightChangeKg: -input.issuedKg,
          balanceAfterKg: Math.max(
            0,
            Number((roll.remainingWeightKg - input.issuedKg).toFixed(2)),
          ),
          reference: batchCode,
          notes: `Issued to ${input.machine} (${input.shift})`,
          recordedBy: activeUser.name,
        });
        if (input.usableReturnedKg > 0) {
          newMovements.unshift({
            id: `rm-ret-${Date.now() + 1}`,
            date: input.date,
            rollCode: roll.rollCode,
            specification: roll.specification,
            type: "returned_usable",
            weightChangeKg: input.usableReturnedKg,
            balanceAfterKg: rollRemainingAfter,
            reference: batchCode,
            notes: `Usable leather returned from ${batchCode}`,
            recordedBy: activeUser.name,
          });
        }
      }

      const newNotifications = [...prev.notifications];
      if (isShortfall && prev.settings.notifications.productionVariance) {
        newNotifications.unshift({
          id: `ntf-${Date.now()}`,
          createdAt: `${input.date} 14:00`,
          category: "production_variance",
          severity: "warning",
          title: `Yield variance on ${batchCode} (${variancePct.toFixed(1)}%)`,
          message: `Expected ${expectedBags.toLocaleString()} bags from ${netConsumedKg} kg; ${input.acceptedBags.toLocaleString()} accepted bags recorded. Flagged for operational review.`,
          targetPage: "production",
          targetRecordId: batchId,
          read: false,
        });
      }

      return {
        ...prev,
        rolls: updatedRolls,
        rawMovements: newMovements,
        batches: [
          {
            id: batchId,
            batchCode,
            date: input.date,
            shift: input.shift,
            specification: input.specification,
            rollId: input.rollId,
            rollCode: roll ? roll.rollCode : "MANUAL",
            issuedKg: input.issuedKg,
            usableReturnedKg: input.usableReturnedKg,
            wasteKg: input.wasteKg,
            netConsumedKg,
            rawMaterialCostPerKg: roll ? roll.costPerKg : 2750,
            machine: input.machine,
            operator: input.operator,
            expectedYieldPerKg: input.expectedYieldPerKg,
            expectedBags,
            actualProducedBags: input.actualProducedBags,
            acceptedBags: input.acceptedBags,
            rejectedBags: input.rejectedBags,
            packedBagsSoFar: 0,
            supervisorNotes: input.supervisorNotes,
            status: isShortfall ? "review_required" : "normal",
          },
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

  const recordPackingSession = (input: PackingInput) => {
    const batch = state.batches.find((b) => b.id === input.batchId);
    if (!batch) return;
    const totalWage = Math.round(input.acceptedBagsPacked * input.ratePerBag);
    const sessionCode = `PCK-2026-${206 + state.packingSessions.length}`;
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
        {
          id: `pck-${Date.now()}`,
          sessionCode,
          batchId: batch.id,
          batchCode: batch.batchCode,
          date: input.date,
          workerOrTeam: input.workerOrTeam,
          acceptedBagsPacked: input.acceptedBagsPacked,
          rejectedBagsFound: input.rejectedBagsFound,
          ratePerBag: input.ratePerBag,
          totalWage,
          paymentStatus: input.paymentStatus,
          notes: input.notes,
        },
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

  const markPackingWagePaid = (sessionId: string) => {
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

  const markAllUnpaidWagesPaid = () => {
    const unpaidCount = state.packingSessions.filter(
      (s) => s.paymentStatus === "unpaid",
    ).length;
    if (unpaidCount === 0) return;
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

  const recordFinishedStockMovement = (
    type: FinishedMovementType,
    quantityChange: number,
    reason: string,
    reference?: string,
  ): boolean => {
    if (quantityChange < 0 && currentFinishedStock + quantityChange < 0) {
      pushToast({
        type: "error",
        title: "Insufficient finished stock",
        description: `Cannot deduct ${Math.abs(
          quantityChange,
        ).toLocaleString()} bags when only ${currentFinishedStock.toLocaleString()} bags are in stock.`,
      });
      return false;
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
      return false;
    }

    const nextBalance = currentFinishedStock + quantityChange;
    setState((prev) => ({
      ...prev,
      finishedMovements: [
        {
          id: `fsm-${Date.now()}`,
          date: DEMO_TODAY,
          type,
          quantityChange,
          balanceAfter: nextBalance,
          reference: refCode,
          reason,
          recordedBy: activeUser.name,
        },
        ...prev.finishedMovements,
      ],
      activities: [
        {
          id: `act-${Date.now()}`,
          timestamp: `${DEMO_TODAY} 15:45`,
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

  const reconcilePhysicalFinishedStock = (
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
    recordFinishedStockMovement(
      "reconciliation_adjustment",
      difference,
      `Physical count reconciliation: ${reason}`,
      `REC-${Date.now().toString().slice(-4)}`,
    );
  };

  const submitExpense = (input: ExpenseInput) => {
    const ref = `EXP-2026-0${84 + state.expenses.length}`;
    const expId = `exp-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      expenses: [
        {
          id: expId,
          reference: ref,
          date: input.date,
          category: input.category,
          description: input.description,
          amount: input.amount,
          recipient: input.recipient,
          paymentMethod: input.paymentMethod,
          submittedById: activeUser.id,
          submittedByName: activeUser.name,
          receiptReference: input.receiptReference,
          hasReceipt: input.hasReceipt,
          notes: input.notes,
          status: "pending",
          history: [
            {
              date: `${input.date} 12:30`,
              actorName: activeUser.name,
              actorRole: activeUser.roleLabel,
              action: "submitted",
            },
          ],
        },
        ...prev.expenses,
      ],
      notifications: prev.settings.notifications.pendingApprovals
        ? [
            {
              id: `ntf-${Date.now()}`,
              createdAt: `${input.date} 12:30`,
              category: "expense_approval",
              severity: "info",
              title: `New expense ${ref} awaiting approval`,
              message: `${activeUser.name} submitted ${input.description} for ₦${input.amount.toLocaleString()}.`,
              targetPage: "expenses",
              targetRecordId: expId,
              read: false,
            },
            ...prev.notifications,
          ]
        : prev.notifications,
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
      title: `Expense ${ref} submitted for approval`,
      description: "Added to the pending approval queue.",
    });
  };

  const approveOrRejectExpense = (
    expenseId: string,
    decision: "approved" | "rejected",
    reason?: string,
  ): boolean => {
    const target = state.expenses.find((e) => e.id === expenseId);
    if (!target) return false;

    if (target.submittedById === activeUser.id) {
      pushToast({
        type: "error",
        title: "Self-approval blocked",
        description:
          "Separation of duties prevents approving or rejecting an expense you submitted yourself. Switch role in the top bar to test sign-off.",
      });
      return false;
    }

    if (
      activeUser.role !== "owner" &&
      activeUser.role !== "manager" &&
      activeUser.role !== "accountant"
    ) {
      pushToast({
        type: "error",
        title: "Insufficient role permissions",
        description:
          "Only Owner, Factory Manager, or Accountant roles can review expenses.",
      });
      return false;
    }

    if (
      decision === "approved" &&
      target.amount > state.settings.expenseApprovalLimit &&
      activeUser.role !== "owner"
    ) {
      pushToast({
        type: "warning",
        title: "Owner sign-off required above approval limit",
        description: `Expenses over ₦${state.settings.expenseApprovalLimit.toLocaleString()} require Factory Owner approval.`,
      });
      return false;
    }

    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) =>
        e.id === expenseId
          ? {
              ...e,
              status: decision,
              rejectionReason: decision === "rejected" ? reason : undefined,
              history: [
                ...e.history,
                {
                  date: `${DEMO_TODAY} 14:15`,
                  actorName: activeUser.name,
                  actorRole: activeUser.roleLabel,
                  action: decision,
                  note: reason,
                },
              ],
            }
          : e,
      ),
    }));

    pushToast({
      type: decision === "approved" ? "success" : "info",
      title: `Expense ${target.reference} ${decision}`,
      description:
        decision === "rejected" && reason
          ? `Reason logged: ${reason}`
          : `Signed off by ${activeUser.name}.`,
    });
    return true;
  };

  const markExpensePaid = (expenseId: string) => {
    const target = state.expenses.find((e) => e.id === expenseId);
    if (!target || target.status !== "approved") return;

    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) =>
        e.id === expenseId
          ? {
              ...e,
              status: "paid",
              history: [
                ...e.history,
                {
                  date: `${DEMO_TODAY} 16:00`,
                  actorName: activeUser.name,
                  actorRole: activeUser.roleLabel,
                  action: "paid",
                },
              ],
            }
          : e,
      ),
    }));

    pushToast({
      type: "success",
      title: `${target.reference} marked as disbursed`,
      description: `₦${target.amount.toLocaleString()} recorded in cash outflows.`,
    });
  };

  const issuePettyCashAdvance = (
    recipient: string,
    date: string,
    purpose: string,
    cashIssued: number,
    notes: string,
  ) => {
    const reference = `PC-2026-0${20 + state.pettyCash.length}`;
    setState((prev) => ({
      ...prev,
      pettyCash: [
        {
          id: `pc-${Date.now()}`,
          reference,
          date,
          recipient,
          purpose,
          cashIssued,
          expensesClaimed: [],
          authorisedDeductions: 0,
          cashReturned: 0,
          status: "open",
          notes,
        },
        ...prev.pettyCash,
      ],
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

  const reconcilePettyCashAdvance = (
    advanceId: string,
    claims: PettyCashClaimItem[],
    authorisedDeductions: number,
    cashReturned: number,
    markClosed: boolean,
    notes: string,
  ) => {
    setState((prev) => ({
      ...prev,
      pettyCash: prev.pettyCash.map((pc) =>
        pc.id === advanceId
          ? {
              ...pc,
              expensesClaimed: claims,
              authorisedDeductions,
              cashReturned,
              status: markClosed ? "reconciled" : "open",
              notes,
            }
          : pc,
      ),
    }));

    pushToast({
      type: "success",
      title: markClosed
        ? "Petty cash advance reconciled & closed"
        : "Petty cash advance updated",
    });
  };

  const saveTruck = (truckInput: Omit<Truck, "id"> & { id?: string }) => {
    setState((prev) => {
      if (truckInput.id) {
        return {
          ...prev,
          trucks: prev.trucks.map((t) =>
            t.id === truckInput.id ? ({ ...truckInput, id: t.id } as Truck) : t,
          ),
        };
      }
      return {
        ...prev,
        trucks: [
          ...prev.trucks,
          { ...truckInput, id: `trk-${Date.now()}` } as Truck,
        ],
      };
    });
    pushToast({
      type: "success",
      title: `Saved truck ${truckInput.truckCode}`,
    });
  };

  const saveDriver = (driverInput: Omit<Driver, "id"> & { id?: string }) => {
    setState((prev) => {
      if (driverInput.id) {
        return {
          ...prev,
          drivers: prev.drivers.map((d) =>
            d.id === driverInput.id
              ? ({ ...driverInput, id: d.id } as Driver)
              : d,
          ),
        };
      }
      return {
        ...prev,
        drivers: [
          ...prev.drivers,
          { ...driverInput, id: `drv-${Date.now()}` } as Driver,
        ],
      };
    });
    pushToast({
      type: "success",
      title: `Saved driver ${driverInput.name}`,
    });
  };

  const dispatchTruck = (input: DispatchInput): boolean => {
    const truck = state.trucks.find((t) => t.id === input.truckId);
    const driver = state.drivers.find((d) => d.id === input.driverId);
    if (!truck || !driver) return false;

    if (
      input.bagsLoaded > currentFinishedStock &&
      !input.capacityOverrideReason?.trim()
    ) {
      pushToast({
        type: "error",
        title: "Exceeds available finished stock",
        description:
          "Provide an authorised override explanation or reduce bags loaded.",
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
    const datePart = input.dateTime.slice(0, 10) || DEMO_TODAY;
    const nextBalance = currentFinishedStock - input.bagsLoaded;

    setState((prev) => ({
      ...prev,
      trucks: prev.trucks.map((t) =>
        t.id === truck.id ? { ...t, status: "on_trip" } : t,
      ),
      dispatches: [
        {
          id: `dsp-${Date.now()}`,
          dispatchNumber,
          dateTime: input.dateTime,
          date: datePart,
          driverId: driver.id,
          driverName: driver.name,
          truckId: truck.id,
          truckCode: truck.truckCode,
          truckCapacity: truck.capacityBags,
          bagsLoaded: input.bagsLoaded,
          capacityOverrideReason: input.capacityOverrideReason,
          destination: input.destination,
          customerSummary: input.customerSummary,
          sellingPricePerBag: input.sellingPricePerBag,
          estimatedFuelAndTripExpense: input.estimatedFuelAndTripExpense,
          status: "dispatched",
        },
        ...prev.dispatches,
      ],
      finishedMovements: [
        {
          id: `fsm-${Date.now()}`,
          date: datePart,
          type: "truck_dispatch",
          quantityChange: -input.bagsLoaded,
          balanceAfter: nextBalance,
          reference: dispatchNumber,
          reason: `Dispatched ${truck.truckCode} (${driver.name}) to ${input.destination}`,
          recordedBy: activeUser.name,
        },
        ...prev.finishedMovements,
      ],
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

  const reconcileDispatchTrip = (
    dispatchId: string,
    rec: Omit<
      TripReconciliation,
      "reconciledAt" | "stockDifference" | "cashDifference"
    >,
  ) => {
    const trip = state.dispatches.find((d) => d.id === dispatchId);
    if (!trip) return;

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

    setState((prev) => {
      const nextMovements = [...prev.finishedMovements];
      let runningBal = prev.finishedMovements.reduce(
        (b, m) => b + m.quantityChange,
        prev.finishedOpeningStock,
      );

      if (rec.goodBagsReturned > 0 && !trip.reconciliation) {
        runningBal += rec.goodBagsReturned;
        nextMovements.unshift({
          id: `fsm-ret-${Date.now()}`,
          date: DEMO_TODAY,
          type: "good_return",
          quantityChange: rec.goodBagsReturned,
          balanceAfter: runningBal,
          reference: trip.dispatchNumber,
          reason: `Good unsold bags returned from ${trip.dispatchNumber}`,
          recordedBy: activeUser.name,
        });
      }

      const nextNotifications = [...prev.notifications];
      if (hasDiscrepancy && prev.settings.notifications.unreconciledDispatch) {
        nextNotifications.unshift({
          id: `ntf-${Date.now()}`,
          createdAt: `${DEMO_TODAY} 17:30`,
          category: "truck_discrepancy",
          severity: "critical",
          title: `Trip discrepancy on ${trip.dispatchNumber}`,
          message: `Stock diff: ${stockDifference} bags · Cash diff: ₦${cashDifference.toLocaleString()}. Review with ${trip.driverName}.`,
          targetPage: "trucks-dispatch",
          targetRecordId: trip.id,
          read: false,
        });
      }

      return {
        ...prev,
        trucks: prev.trucks.map((t) =>
          t.id === trip.truckId ? { ...t, status: "available" } : t,
        ),
        dispatches: prev.dispatches.map((d) =>
          d.id === dispatchId
            ? {
                ...d,
                status: hasDiscrepancy ? "discrepancy" : "reconciled",
                reconciliation: {
                  ...rec,
                  reconciledAt: `${DEMO_TODAY}T17:30:00+01:00`,
                  stockDifference,
                  cashDifference,
                },
              }
            : d,
        ),
        finishedMovements: nextMovements,
        notifications: nextNotifications,
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: `${DEMO_TODAY} 17:30`,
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

  const recordDirectSale = (input: DirectSaleInput): boolean => {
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
    const outstandingBalance = input.isReturnOrRefund
      ? -(totalValue - input.amountPaid)
      : Math.max(0, totalValue - input.amountPaid);

    const reference = `SAL-2026-${305 + state.directSales.length}`;
    const stockDelta = input.isReturnOrRefund
      ? input.quantityBags
      : -input.quantityBags;
    const nextStockBal = currentFinishedStock + stockDelta;

    setState((prev) => ({
      ...prev,
      directSales: [
        {
          id: `sal-${Date.now()}`,
          reference,
          date: input.date,
          customerId: customer.id,
          customerName: customer.name,
          quantityBags: input.quantityBags,
          pricePerBag: input.pricePerBag,
          discount: input.discount,
          isReturnOrRefund: input.isReturnOrRefund,
          totalValue,
          paymentMethod: input.paymentMethod,
          amountPaid: input.amountPaid,
          outstandingBalance,
          responsibleStaff: activeUser.name,
          notes: input.notes,
        },
        ...prev.directSales,
      ],
      finishedMovements: [
        {
          id: `fsm-${Date.now()}`,
          date: input.date,
          type: input.isReturnOrRefund ? "good_return" : "direct_sale",
          quantityChange: stockDelta,
          balanceAfter: nextStockBal,
          reference,
          reason: input.isReturnOrRefund
            ? `Customer return / credit note (${customer.name})`
            : `Direct factory sale to ${customer.name}`,
          recordedBy: activeUser.name,
        },
        ...prev.finishedMovements,
      ],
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

  const recordCustomerPayment = (
    customerId: string,
    date: string,
    amount: number,
    paymentMethod: "Cash" | "Bank Transfer" | "POS",
    notes: string,
  ) => {
    const customer = state.customers.find((c) => c.id === customerId);
    if (!customer) return;
    const reference = `PMT-2026-0${42 + state.customerPayments.length}`;

    setState((prev) => ({
      ...prev,
      customerPayments: [
        {
          id: `pay-${Date.now()}`,
          reference,
          date,
          customerId,
          customerName: customer.name,
          amount,
          paymentMethod,
          notes,
          recordedBy: activeUser.name,
        },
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

  const saveCustomer = (
    name: string,
    category:
      | "Wholesale Depot"
      | "Retail Cooler"
      | "Event & Catering"
      | "Walk-in Buyer",
    phone: string,
    location: string,
    openingBalance: number,
  ): string => {
    const id = `cus-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      customers: [
        { id, name, category, phone, location, openingBalance },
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

  const updateSettings = (next: FactorySettings) => {
    setState((prev) => ({
      ...prev,
      settings: next,
    }));
    pushToast({
      type: "success",
      title: "Factory settings updated",
      description: "New rates and thresholds apply to future records.",
    });
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n,
      ),
    }));
  };

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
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
        activeUser,
        currentPage,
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
        approveOrRejectExpense,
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
