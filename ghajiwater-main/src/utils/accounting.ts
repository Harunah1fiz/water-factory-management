import {
  DateFilterState,
  ExpenseRecord,
  FactoryState,
} from '../types';
import { isWithinDateFilter } from './formatters';

export interface FinancialSummary {
  grossDirectSales: number;
  grossTruckSales: number;
  grossSales: number;
  discounts: number;
  salesReturns: number;
  netSales: number;
  directBagsSold: number;
  truckBagsSold: number;
  totalBagsSold: number;
  unitProductionCostEstimate: number;
  rawCostPerBag: number;
  packingCostPerBag: number;
  cogs: number;
  grossProfit: number;
  grossMarginPct: number;
  operatingExpenses: number;
  legacyCashExpenses: number;
  tripFuelExpenses: number;
  totalOperatingExpenses: number;
  estimatedNetProfit: number;
  netMarginPct: number;
  // Cash flow (explicitly separated from accrual profit)
  cashInDirect: number;
  cashInTrucks: number;
  cashInCustomerPayments: number;
  totalCashIn: number;
  cashOutRawPurchases: number;
  cashOutPackingWagesPaid: number;
  cashOutOperatingPaid: number;
  cashOutPettyNet: number;
  totalCashOut: number;
  netCashFlow: number;
}

/**
 * Computes unit cost of production from batches & packing sessions,
 * then applies proper accounting separation:
 * - Net Sales = Gross Sales - Discounts - Sales Returns
 * - COGS = Finished Bags Sold * Weighted Production Cost per Bag
 *   (Raw material purchases stay in inventory until consumed & sold)
 * - Gross Profit = Net Sales - COGS
 * - Net Profit = Gross Profit - Operating Expenses
 * - Cash Flow = Actual Cash/Transfer Inflows - Actual Cash/Transfer Outflows
 */
export function computeFinancialSummary(
  state: FactoryState,
  filter: DateFilterState
): FinancialSummary {
  // 1. Estimate production cost per accepted bag across factory batches
  const totalRawValueConsumed = state.batches.reduce(
    (sum, b) => sum + b.netConsumedKg * b.rawMaterialCostPerKg,
    0
  );
  const totalAcceptedProduced = state.batches.reduce((sum, b) => sum + b.acceptedBags, 0);
  const rawCostPerBag =
    totalAcceptedProduced > 0 ? totalRawValueConsumed / totalAcceptedProduced : 128;

  const totalWagesAll = state.packingSessions.reduce((sum, s) => sum + s.totalWage, 0);
  const totalPackedAll = state.packingSessions.reduce(
    (sum, s) => sum + s.acceptedBagsPacked,
    0
  );
  const packingCostPerBag =
    totalPackedAll > 0
      ? totalWagesAll / totalPackedAll
      : state.settings.defaultPackingRatePerBag;

  // Water treatment, filtration & outer bundle bag overhead allowance (~₦18/bag illustrative)
  const treatmentAndOuterBagPerUnit = 18;
  const unitProductionCostEstimate =
    rawCostPerBag + packingCostPerBag + treatmentAndOuterBagPerUnit;

  // 2. Period Direct Factory Sales (never double-counting truck dispatches)
  const periodDirectSales = state.directSales.filter((s) =>
    isWithinDateFilter(s.date, filter)
  );

  let grossDirectSales = 0;
  let discounts = 0;
  let salesReturns = 0;
  let directBagsSold = 0;
  let cashInDirect = 0;

  for (const sale of periodDirectSales) {
    if (sale.isReturnOrRefund) {
      salesReturns += Math.abs(sale.totalValue);
      directBagsSold -= sale.quantityBags;
      cashInDirect -= sale.amountPaid;
    } else {
      grossDirectSales += sale.quantityBags * sale.pricePerBag;
      discounts += sale.discount;
      directBagsSold += sale.quantityBags;
      cashInDirect += sale.amountPaid;
    }
  }

  // 3. Period Reconciled Truck Sales
  const periodDispatches = state.dispatches.filter((d) =>
    isWithinDateFilter(d.date, filter)
  );

  let grossTruckSales = 0;
  let truckBagsSold = 0;
  let cashInTrucks = 0;
  let tripFuelExpenses = 0;

  for (const trip of periodDispatches) {
    if (trip.reconciliation) {
      const rev = trip.reconciliation.bagsSold * trip.sellingPricePerBag;
      grossTruckSales += rev;
      truckBagsSold += trip.reconciliation.bagsSold;
      cashInTrucks +=
        trip.reconciliation.cashCollected + trip.reconciliation.bankTransfersReceived;
      tripFuelExpenses += trip.reconciliation.actualTripExpenses;
    }
  }
  const legacyCashExpenses = tripFuelExpenses;
  for (const row of state.settlements || []) {
    if (row.status !== 'finalized' || !isWithinDateFilter(row.date, filter)) continue;
    grossTruckSales += Number(row.gross);
    truckBagsSold += row.sold;
    cashInTrucks += Number(row.actual) + Number(row.transfer);
    tripFuelExpenses += Number(row.deductions);
  }

  const grossSales = grossDirectSales + grossTruckSales;
  const netSales = Math.max(0, grossSales - discounts - salesReturns);
  const totalBagsSold = Math.max(0, directBagsSold + truckBagsSold);

  // 4. Cost of Goods Sold (only for bags actually sold in period)
  const cogs = Math.round(totalBagsSold * unitProductionCostEstimate);
  const grossProfit = netSales - cogs;
  const grossMarginPct = netSales > 0 ? (grossProfit / netSales) * 100 : 0;

  // 5. Operating Expenses (Approved or Paid in period, excluding Raw Materials & Production Wages which are in COGS)
  const periodExpenses = state.expenses.filter((e) =>
    isWithinDateFilter(e.date, filter)
  );

  const operatingExpenses = periodExpenses
    .filter(
      (e) =>
        e.status !== 'rejected' &&
        e.category !== 'Raw materials' &&
        e.category !== 'Production wages'
    )
    .reduce((sum, e) => sum + e.amount, 0);

  const totalOperatingExpenses = operatingExpenses + tripFuelExpenses;
  const estimatedNetProfit = grossProfit - totalOperatingExpenses;
  const netMarginPct = netSales > 0 ? (estimatedNetProfit / netSales) * 100 : 0;

  // 6. Cash Flow Statement (Actual cash in/out during period)
  const cashInCustomerPayments = state.customerPayments
    .filter((p) => isWithinDateFilter(p.date, filter))
    .reduce((sum, p) => sum + p.amount, 0);

  const totalCashIn = cashInDirect + cashInTrucks + cashInCustomerPayments;

  const cashOutRawPurchases = state.purchases
    .filter(
      (p) =>
        isWithinDateFilter(p.purchaseDate, filter) &&
        p.paymentMethod !== 'Supplier Credit'
    )
    .reduce((sum, p) => sum + p.totalCost, 0);

  const cashOutPackingWagesPaid = state.packingSessions
    .filter((s) => isWithinDateFilter(s.date, filter) && s.paymentStatus === 'paid')
    .reduce((sum, s) => sum + s.totalWage, 0);

  const cashOutOperatingPaid = periodExpenses
    .filter(
      (e) =>
        e.status === 'paid' &&
        e.category !== 'Raw materials' &&
        e.category !== 'Production wages'
    )
    .reduce((sum, e) => sum + e.amount, 0);

  const cashOutPettyNet = state.pettyCash
    .filter((pc) => isWithinDateFilter(pc.date, filter))
    .reduce((sum, pc) => sum + (pc.cashIssued - pc.cashReturned), 0);

  const totalCashOut =
    cashOutRawPurchases +
    cashOutPackingWagesPaid +
    cashOutOperatingPaid +
    legacyCashExpenses +
    cashOutPettyNet;

  const netCashFlow = totalCashIn - totalCashOut;

  return {
    grossDirectSales,
    grossTruckSales,
    grossSales,
    discounts,
    salesReturns,
    netSales,
    directBagsSold,
    truckBagsSold,
    totalBagsSold,
    unitProductionCostEstimate,
    rawCostPerBag,
    packingCostPerBag,
    cogs,
    grossProfit,
    grossMarginPct,
    operatingExpenses,
    legacyCashExpenses,
    tripFuelExpenses,
    totalOperatingExpenses,
    estimatedNetProfit,
    netMarginPct,
    cashInDirect,
    cashInTrucks,
    cashInCustomerPayments,
    totalCashIn,
    cashOutRawPurchases,
    cashOutPackingWagesPaid,
    cashOutOperatingPaid,
    cashOutPettyNet,
    totalCashOut,
    netCashFlow,
  };
}

export interface ExpenseAnomalyFlag {
  id: string;
  expenseId: string;
  expenseRef: string;
  type:
    | 'exact_duplicate_receipt'
    | 'possible_duplicate_amount'
    | 'high_fuel_spend'
    | 'above_category_average'
    | 'missing_receipt';
  classification: 'Actual Duplicate Ref' | 'Possible Duplicate' | 'Review Recommendation';
  severity: 'warning' | 'critical';
  title: string;
  explanation: string;
  amount: number;
  submittedBy: string;
  date: string;
  relatedExpenseIds: string[];
}

/**
 * Generates review recommendations for unusual expenses without accusing staff of fraud.
 */
export function analyzeExpenseAnomalies(
  expenses: ExpenseRecord[],
  highFuelThreshold: number
): ExpenseAnomalyFlag[] {
  const flags: ExpenseAnomalyFlag[] = [];
  const active = expenses;
  const normalized = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const related = (exp: ExpenseRecord) => ({
    id: `expense-${exp.id}`,
    expenseId: exp.id,
    expenseRef: exp.reference,
    amount: exp.amount,
    submittedBy: exp.submittedByName,
    date: exp.date,
    relatedExpenseIds: [] as string[],
  });

  // 1. Exact duplicate receipt references
  const receiptMap = new Map<string, ExpenseRecord[]>();
  for (const exp of active) {
    const ref = exp.receiptReference.trim().toUpperCase();
    if (ref) {
      const list = receiptMap.get(ref) ?? [];
      list.push(exp);
      receiptMap.set(ref, list);
    }
  }
  for (const [ref, group] of receiptMap.entries()) {
    if (group.length > 1) {
      for (const exp of group.slice(1)) {
        flags.push({
          ...related(exp),
          id: `dup-rcp-${exp.id}`,
          type: 'exact_duplicate_receipt',
          classification: 'Actual Duplicate Ref',
          severity: 'critical',
          title: `Duplicate receipt reference (${ref})`,
          explanation: `Receipt ${ref} appears on ${group.length} expense records (${group
            .map((g) => g.reference)
            .join(', ')}). Verify physical invoice before payment.`,
          relatedExpenseIds: group.filter((g) => g.id !== exp.id).map((g) => g.id),
        });
      }
    }
  }

  // 2. Possible duplicate (repeated identical amount + category within 5 days, different or blank receipt)
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const sameReceipt =
        a.receiptReference &&
        a.receiptReference.trim().toUpperCase() ===
          b.receiptReference.trim().toUpperCase();
      const sameSupplier = normalized(a.recipient) === normalized(b.recipient);
      const similarDescription = normalized(a.description).split(' ').filter((word) => word.length > 3 && normalized(b.description).includes(word)).length > 0;
      if (!sameReceipt && a.amount === b.amount && sameSupplier && similarDescription) {
        const daysApart =
          Math.abs(new Date(a.date).getTime() - new Date(b.date).getTime()) /
          (1000 * 60 * 60 * 24);
        if (daysApart <= 5) {
          flags.push({
            ...related(b),
            id: `pos-dup-${b.id}-${a.id}`,
            type: 'possible_duplicate_amount',
            classification: 'Possible Duplicate',
            severity: 'warning',
            title: `Repeated ${b.category.toLowerCase()} amount`,
            explanation: `${b.reference} and ${a.reference} have the same amount, recipient and similar descriptions within ${Math.round(
              daysApart
            )} day(s). Confirm these were separate purchases.`,
            relatedExpenseIds: [a.id],
          });
        }
      }
    }
  }

  // 3. Category averages
  const categoryStats = new Map<string, { sum: number; count: number }>();
  for (const exp of active) {
    const cur = categoryStats.get(exp.category) ?? { sum: 0, count: 0 };
    cur.sum += exp.amount;
    cur.count += 1;
    categoryStats.set(exp.category, cur);
  }

  for (const exp of active) {
    // High fuel check
    if (
      (exp.category === 'Fuel and transport' ||
        exp.category === 'Electricity and generator costs') &&
      exp.amount >= highFuelThreshold
    ) {
      flags.push({
        ...related(exp),
        id: `fuel-${exp.id}`,
        type: 'high_fuel_spend',
        classification: 'Review Recommendation',
        severity: 'warning',
        title: `Elevated diesel / fuel claim`,
        explanation: `Exceeds configured fuel review threshold. Cross-check generator run-hours or truck mileage log.`,
      });
    }

    // Missing receipt above ₦15,000
    if (!exp.hasReceipt && exp.amount >= 15000) {
      flags.push({
        ...related(exp),
        id: `norcp-${exp.id}`,
        type: 'missing_receipt',
        classification: 'Review Recommendation',
        severity: 'warning',
        title: `Expense submitted without receipt`,
        explanation: `No supporting receipt reference attached for a claim above ₦15,000.`,
      });
    }

    // Significantly above category average (> 1.75x when at least 3 items exist)
    const stat = categoryStats.get(exp.category);
    if (stat && stat.count >= 3) {
      const avg = stat.sum / stat.count;
      if (exp.amount > avg * 1.75) {
        flags.push({
          ...related(exp),
          id: `avg-${exp.id}`,
          type: 'above_category_average',
          classification: 'Review Recommendation',
          severity: 'warning',
          title: `75%+ above ${exp.category.toLowerCase()} average`,
          explanation: `Amount is ${((exp.amount / avg) * 100 - 100).toFixed(
            0
          )}% higher than the period category average.`,
          relatedExpenseIds: active.filter((item) => item.id !== exp.id && item.category === exp.category).map((item) => item.id),
        });
      }
    }
  }

  return flags;
}
