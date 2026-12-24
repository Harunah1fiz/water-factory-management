import { Download, Printer } from "lucide-react";
import { DistributionSummary } from "./Distribution";
import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFactory } from "../context/FactoryContext";
import { computeFinancialSummary } from "../utils/accounting";
import {
  exportRowsToCsv,
  formatKg,
  formatNaira,
  formatNumber,
  formatLagosDate,
  getPresetDateRange,
} from "../utils/formatters";

type ReportKey =
  | "pnl"
  | "cashflow"
  | "unit_cost"
  | "trends"
  | "drivers"
  | "stock_debts";

export const ReportsPage: React.FC = () => {
  const { state, currentFinishedStock, totalRawLeatherKg } = useFactory();

  const [selectedReport, setSelectedReport] = useState<ReportKey>("pnl");
  const [pnlHorizon, setPnlHorizon] = useState<"today" | "week" | "month">(
    "month",
  );
  const [driverFilter, setDriverFilter] = useState("all");

  const activeFilter = useMemo(() => {
    const r = getPresetDateRange(pnlHorizon);
    return { preset: pnlHorizon, ...r };
  }, [pnlHorizon]);
  const reportPeriod =
    pnlHorizon === "today"
      ? `Daily - ${formatLagosDate(activeFilter.startDate)}`
      : pnlHorizon === "week"
        ? `Weekly - ${formatLagosDate(activeFilter.startDate)} to ${formatLagosDate(activeFilter.endDate)}`
        : `Monthly - ${formatLagosDate(activeFilter.startDate)} to ${formatLagosDate(activeFilter.endDate)}`;

  const summary = useMemo(
    () => computeFinancialSummary(state, activeFilter),
    [state, activeFilter],
  );

  // Driver profitability rows
  const driverReportRows = useMemo(() => {
    return state.drivers
      .filter((d) => driverFilter === "all" || d.id === driverFilter)
      .map((drv) => {
        const finalized = (state.settlements||[]).filter(r=>r.status==='finalized');
        const trips = state.dispatches.filter(t=>t.driverId===drv.id &&
          t.date>=activeFilter.startDate && t.date<=activeFilter.endDate &&
          (!t.trip_number || finalized.some(r=>r.id===t.settlement)));
        const sold = (t:typeof trips[number])=>t.outcome?.sold??t.reconciliation?.bagsSold??0;
        const days=(state.daily||[]).filter(d=>d.driver===drv.id&&d.date>=activeFilter.startDate&&d.date<=activeFilter.endDate&&finalized.some(r=>r.distribution===d.id));
        const recorded=(d:typeof days[number])=>state.dispatches.filter(t=>t.truckId===d.truck&&t.date===d.date&&t.trip_number);
        const more=days.flatMap(d=>d.lines);
        const count=days.some(d=>d.trip_count===null || recorded(d).some(t=>t.driverId!==drv.id))?"—":
          trips.length+days.reduce((n,d)=>n+(d.trip_count??0)-recorded(d).length,0);
        const bagsLoaded = days.reduce((n,d)=>n+d.loaded-recorded(d).reduce((s,t)=>s+t.bagsLoaded,0),0)+trips.reduce((n,t)=>n+t.bagsLoaded,0);
        const bagsSold = more.reduce((n,l)=>n+l.sold-l.recorded,0)+trips.reduce((n,t)=>n+sold(t),0);
        const grossRev = more.reduce((n,l)=>n+(l.sold-l.recorded)*Number(l.price),0)+trips.reduce((n,t)=>n+sold(t)*t.sellingPricePerBag,0);
        // Shared truck-day costs cannot be attributed to one driver.
        const sole = finalized.filter(r=>(!r.distribution||days.some(d=>d.id===r.distribution))&&r.trips.every(id=>trips.some(t=>Number(t.id)===id)));
        const fuelCost = trips.reduce((n,t)=>n+(t.reconciliation?.actualTripExpenses||0),0)
          +sole.reduce((n,r)=>n+Number(r.deductions),0);
        const cashShort = trips.reduce((n,t)=>n-(t.reconciliation?.cashDifference||0),0)
          +sole.reduce((n,r)=>n+Number(r.variance),0);
        return {
          driver: drv.name,
          trips: count,
          bagsLoaded,
          bagsSold,
          grossRev,
          fuelCost,
          netRouteContribution: grossRev - fuelCost,
          cashShort,
        };
      });
  }, [state.drivers, state.dispatches, state.settlements, state.daily, driverFilter, activeFilter]);

  // Customer debt rows
  const debtRows = useMemo(() => {
    return state.customers.map((c) => {
      const sales = state.directSales.filter((s) => s.customerId === c.id);
      const routeCredits = state.dispatches.filter(
        (d) => d.reconciliation?.creditCustomerId === c.id,
      );
      const payments = state.customerPayments.filter(
        (p) => p.customerId === c.id,
      );

      let purchases = 0;
      let paidAtSale = 0;
      let returns = 0;
      for (const s of sales) {
        if (s.isReturnOrRefund) returns += s.totalValue - s.amountPaid;
        else {
          purchases += s.totalValue;
          paidAtSale += s.amountPaid;
        }
      }
      const routeCred = routeCredits.reduce(
        (sum, d) => sum + (d.reconciliation?.creditSalesAmount ?? 0),
        (state.settlements||[]).filter(r=>r.customer===c.id && r.status==='finalized').reduce((n,r)=>n+Number(r.credit),0),
      );
      const debtPaid = payments.reduce((sum, p) => sum + p.amount, 0);
      const balance = Math.max(
        0,
        c.openingBalance +
          purchases +
          routeCred -
          paidAtSale -
          debtPaid -
          returns,
      );
      return {
        name: c.name,
        category: c.category,
        phone: c.phone,
        totalBilled: c.openingBalance + purchases + routeCred,
        totalPaid: paidAtSale + debtPaid,
        balance,
      };
    });
  }, [
    state.customers,
    state.directSales,
    state.dispatches,
    state.customerPayments,
    state.settlements,
  ]);

  // Expense category chart
  const categorySpendData = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of state.expenses) {
      if (e.status === "rejected") continue;
      map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    }
    return Array.from(map.entries()).map(([category, amount]) => ({
      category: category.split(" ")[0],
      fullCategory: category,
      amount,
    }));
  }, [state.expenses]);

  const handleExportCurrentCsv = () => {
    if (selectedReport === "pnl") {
      exportRowsToCsv(
        `Anasam_pnl_${pnlHorizon}.csv`,
        ["Line Item", "Amount (NGN)"],
        [
          ["Gross Direct Factory Sales", summary.grossDirectSales],
          ["Gross Reconciled Truck Sales", summary.grossTruckSales],
          ["Less Volume Discounts", -summary.discounts],
          ["Less Sales Returns", -summary.salesReturns],
          ["Net Sales Revenue", summary.netSales],
          ["Cost of Goods Sold (COGS)", -summary.cogs],
          ["Gross Profit", summary.grossProfit],
          ["Operating Expenses (Approved/Paid)", -summary.operatingExpenses],
          ["Distribution deductions", -summary.tripFuelExpenses],
          ["Estimated Net Profit", summary.estimatedNetProfit],
        ],
      );
    } else if (selectedReport === "cashflow") {
      exportRowsToCsv(
        `Anasam_cashflow_${pnlHorizon}.csv`,
        ["Cash Flow Line", "Amount (NGN)"],
        [
          ["Direct Gate Cash & Transfers Received", summary.cashInDirect],
          ["Truck Route Cash & Transfers Collected", summary.cashInTrucks],
          ["Customer Debt Settlements", summary.cashInCustomerPayments],
          ["Total Cash Inflows", summary.totalCashIn],
          ["Raw Material Purchases Paid", -summary.cashOutRawPurchases],
          ["Packing Piece-Rate Wages Paid", -summary.cashOutPackingWagesPaid],
          [
            "Operating Expense Vouchers Disbursed",
            -summary.cashOutOperatingPaid,
          ],
          ["Legacy trip expenses paid", -summary.legacyCashExpenses],
          ["Net Petty Cash Disbursed", -summary.cashOutPettyNet],
          ["Net Cash Flow", summary.netCashFlow],
        ],
      );
    } else if (selectedReport === "drivers") {
      exportRowsToCsv(
        "Anasam_driver_performance.csv",
        [
          "Driver",
          "Trips",
          "Bags Loaded",
          "Bags Sold",
          "Gross Revenue",
          "Deductions",
          "Net Contribution",
          "Cash Variance",
        ],
        driverReportRows.map((r) => [
          r.driver,
          r.trips,
          r.bagsLoaded,
          r.bagsSold,
          r.grossRev,
          r.fuelCost,
          r.netRouteContribution,
          r.cashShort,
        ]),
      );
    } else {
      exportRowsToCsv(
        "Anasam_customer_debts.csv",
        [
          "Customer",
          "Category",
          "Phone",
          "Total Billed",
          "Total Paid",
          "Balance",
        ],
        debtRows.map((d) => [
          d.name,
          d.category,
          d.phone,
          d.totalBilled,
          d.totalPaid,
          d.balance,
        ]),
      );
    }
  };

  return (
    <div className="space-y-6">
      <DistributionSummary filter={activeFilter} />
      {/* Report Navigation Selector */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "pnl", label: "Profit & Loss (Daily/Wk/Mo)" },
              { id: "cashflow", label: "Cash-Flow Statement" },
              { id: "unit_cost", label: "Unit Cost & Production" },
              { id: "trends", label: "Revenue & Expense Trends" },
              { id: "drivers", label: "Driver Performance" },
              { id: "stock_debts", label: "Stock & Customer Debts" },
            ] as const
          ).map((rep) => (
            <button
              key={rep.id}
              type="button"
              onClick={() => setSelectedReport(rep.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                selectedReport === rep.id
                  ? "bg-sky-600 text-white shadow-xs"
                  : "bg-white/80 text-slate-700 hover:bg-white"
              }`}
            >
              {rep.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCurrentCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" /> Print Report
          </button>
        </div>
      </div>

      {/* Report Body */}
      <div className="data-surface rounded-2xl p-6 sm:p-8 space-y-6">
        {/* Header inside printable sheet */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <div className="text-xs font-semibold text-sky-700">
              {state.settings.factoryName} · Financial Statement
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">
              {selectedReport === "pnl" &&
                `Statement of Profit & Loss (${reportPeriod})`}
              {selectedReport === "cashflow" &&
                "Cash-Flow Statement (Separated from Accrual Profit)"}
              {selectedReport === "unit_cost" &&
                "Production Cost per Bag, Film Consumption & Packing Wages"}
              {selectedReport === "trends" &&
                "Revenue, Gross Margin & Operating Expense Trends"}
              {selectedReport === "drivers" &&
                "Fleet & Driver Route Profitability Report"}
              {selectedReport === "stock_debts" &&
                "Stock Reconciliation & Customer Receivables Ageing"}
            </h2>
          </div>

          {(selectedReport === "pnl" || selectedReport === "cashflow") && (
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 no-print self-start">
              {(
                [
                  { id: "today", label: "Daily" },
                  { id: "week", label: "Weekly" },
                  { id: "month", label: "Monthly" },
                ] as const
              ).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setPnlHorizon(h.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                    pnlHorizon === h.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 1. P&L REPORT */}
        {selectedReport === "pnl" && (
          <div className="space-y-5">
            <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200/80 text-xs text-slate-700">
              <strong>Accounting Basis ( Estimate):</strong> Raw material
              purchases remain in inventory until consumed and sold. Cost of
              Goods Sold (COGS) is computed for the{" "}
              <strong>{formatNumber(summary.totalBagsSold)} bags</strong>{" "}
              actually sold in this period at an estimated unit production cost
              of{" "}
              <strong>
                {formatNaira(summary.unitProductionCostEstimate, true)}/bag
              </strong>
              .
            </div>

            <div className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">
                  Gross Direct Factory Sales (
                  {formatNumber(summary.directBagsSold)} bags)
                </span>
                <span className="font-mono">
                  {formatNaira(summary.grossDirectSales)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">
                  Gross Reconciled Truck Route Sales (
                  {formatNumber(summary.truckBagsSold)} bags)
                </span>
                <span className="font-mono">
                  {formatNaira(summary.grossTruckSales)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between text-slate-500">
                <span>Less: Volume Discounts</span>
                <span className="font-mono">
                  -{formatNaira(summary.discounts)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between text-slate-500">
                <span>Less: Customer Sales Returns &amp; Credit Notes</span>
                <span className="font-mono">
                  -{formatNaira(summary.salesReturns)}
                </span>
              </div>
              <div className="py-3 flex justify-between font-bold text-slate-900 bg-slate-50 px-3 rounded-lg">
                <span>Net Sales Revenue</span>
                <span className="font-mono">
                  {formatNaira(summary.netSales)}
                </span>
              </div>

              <div className="py-3 flex justify-between text-slate-700">
                <span>
                  Less: Cost of Goods Sold (
                  {formatNumber(summary.totalBagsSold)} bags sold ×{" "}
                  {formatNaira(summary.unitProductionCostEstimate, true)})
                </span>
                <span className="font-mono">-{formatNaira(summary.cogs)}</span>
              </div>

              <div className="py-3 flex justify-between font-bold text-teal-800 bg-teal-50/60 px-3 rounded-lg">
                <span>
                  Gross Profit ({summary.grossMarginPct.toFixed(1)}% Gross
                  Margin)
                </span>
                <span className="font-mono">
                  {formatNaira(summary.grossProfit)}
                </span>
              </div>

              <div className="py-2.5 flex justify-between text-slate-600">
                <span>Less: Approved &amp; Paid Plant Operating Expenses</span>
                <span className="font-mono">
                  -{formatNaira(summary.operatingExpenses)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between text-slate-600">
                <span>Less: Distribution deductions</span>
                <span className="font-mono">
                  -{formatNaira(summary.tripFuelExpenses)}
                </span>
              </div>

              <div className="py-4 flex justify-between text-base font-bold text-slate-900 bg-sky-50/90 px-4 rounded-xl border border-sky-200">
                <span>
                  Estimated Net Profit ({summary.netMarginPct.toFixed(1)}% Net
                  Margin)
                </span>
                <span className="font-mono">
                  {formatNaira(summary.estimatedNetProfit)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 2. CASH FLOW STATEMENT */}
        {selectedReport === "cashflow" && (
          <div className="space-y-5">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
              <strong>Why Cash Flow Differs from Net Profit:</strong> Credit
              sales increase profit immediately but only enter cash flow when
              collected; bulk raw film purchases reduce cash immediately when
              paid, even before rolls are consumed in production.
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="p-4 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="text-sm font-bold text-teal-800 pb-2 border-b border-slate-100">
                  Cash &amp; Bank Inflows
                </div>
                <div className="flex justify-between">
                  <span>Direct Factory Sales Paid</span>
                  <span className="font-mono font-semibold">
                    {formatNaira(summary.cashInDirect)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Truck Route Cash &amp; Transfers</span>
                  <span className="font-mono font-semibold">
                    {formatNaira(summary.cashInTrucks)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Customer Debt Collections</span>
                  <span className="font-mono font-semibold">
                    {formatNaira(summary.cashInCustomerPayments)}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-sm text-teal-700">
                  <span>Total Cash Inflows</span>
                  <span className="font-mono">
                    {formatNaira(summary.totalCashIn)}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
                  Cash &amp; Bank Outflows
                </div>
                <div className="flex justify-between">
                  <span>Raw Sachet Leather Purchases Paid</span>
                  <span className="font-mono font-semibold">
                    {formatNaira(summary.cashOutRawPurchases)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Packing Piece-Rate Wages Paid</span>
                  <span className="font-mono font-semibold">
                    {formatNaira(summary.cashOutPackingWagesPaid)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Paid Operating Expense Vouchers</span>
                  <span className="font-mono font-semibold">
                    {formatNaira(summary.cashOutOperatingPaid)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Legacy trip expenses paid</span>
                  <span className="font-mono font-semibold">
                    {formatNaira(summary.legacyCashExpenses)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Net Petty Cash Disbursed (Issued − Returned)</span>
                  <span className="font-mono font-semibold">
                    {formatNaira(summary.cashOutPettyNet)}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-sm text-slate-900">
                  <span>Total Cash Outflows</span>
                  <span className="font-mono">
                    {formatNaira(summary.totalCashOut)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between text-base font-bold">
              <span>Net Period Cash Position Change</span>
              <span
                className={`font-mono ${
                  summary.netCashFlow >= 0 ? "text-teal-700" : "text-red-700"
                }`}
              >
                {formatNaira(summary.netCashFlow)}
              </span>
            </div>
          </div>
        )}

        {/* 3. UNIT PRODUCTION COST & PACKING WAGES */}
        {selectedReport === "unit_cost" && (
          <div className="space-y-6 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Sachet Film Cost / Bag</div>
                <div className="text-lg font-bold font-mono text-slate-900 mt-1">
                  {formatNaira(summary.rawCostPerBag, true)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Piece-Rate Packing / Bag</div>
                <div className="text-lg font-bold font-mono text-slate-900 mt-1">
                  {formatNaira(summary.packingCostPerBag, true)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">
                  Treatment &amp; Outer Sleeve (Est.)
                </div>
                <div className="text-lg font-bold font-mono text-slate-900 mt-1">
                  ₦18.00
                </div>
              </div>
              <div className="p-4 rounded-xl bg-sky-600 text-white">
                <div className="text-sky-100">Est. Unit Cost / Bag</div>
                <div className="text-lg font-bold font-mono mt-1">
                  {formatNaira(summary.unitProductionCostEstimate, true)}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 pr-4">Batch</th>
                    <th className="py-2.5 px-3">Specification</th>
                    <th className="py-2.5 px-3 text-right">
                      Net Film Consumed
                    </th>
                    <th className="py-2.5 px-3 text-right">Accepted Bags</th>
                    <th className="py-2.5 px-3 text-right">Realised Yield</th>
                    <th className="py-2.5 pl-3 text-right">Film Cost / Bag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.batches.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-4 font-mono font-semibold">
                        {b.batchCode}
                      </td>
                      <td className="py-2.5 px-3">{b.specification}</td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {formatKg(b.netConsumedKg)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold">
                        {formatNumber(b.acceptedBags)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {Math.round(b.acceptedBags / b.netConsumedKg)} bags/kg
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-semibold">
                        {formatNaira(
                          (b.netConsumedKg * b.rawMaterialCostPerKg) /
                            b.acceptedBags,
                          true,
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. REVENUE & EXPENSE TRENDS */}
        {selectedReport === "trends" && (
          <div className="space-y-5">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categorySpendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                  <YAxis
                    tickFormatter={(v) => `₦${(v / 1000).toFixed(0)}k`}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(v) => formatNaira(Number(v ?? 0))}
                    labelFormatter={(_, p) =>
                      p?.[0]?.payload?.fullCategory || ""
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="amount"
                    name="Cumulative Spend by Category (NGN)"
                    fill="#0284c7"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* 5. DRIVER PERFORMANCE REPORT */}
        {selectedReport === "drivers" && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-3 no-print">
              <span className="font-medium text-slate-600">Shared truck-day deductions and variances are shown only in daily distribution. Filter driver:</span>
              <select
                value={driverFilter}
                onChange={(e) => setDriverFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
              >
                <option value="all">All Fleet Drivers</option>
                {state.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 pr-4">Driver</th>
                    <th className="py-2.5 px-3 text-right">Trips</th>
                    <th className="py-2.5 px-3 text-right">Loaded</th>
                    <th className="py-2.5 px-3 text-right">Sold</th>
                    <th className="py-2.5 px-3 text-right">Route Revenue</th>
                    <th className="py-2.5 px-3 text-right">Deductions</th>
                    <th className="py-2.5 px-3 text-right">Net Route Margin</th>
                    <th className="py-2.5 pl-3 text-right">Cash Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {driverReportRows.map((r) => (
                    <tr key={r.driver}>
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {r.driver}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        {r.trips}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        {formatNumber(r.bagsLoaded)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold">
                        {formatNumber(r.bagsSold)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        {formatNaira(r.grossRev)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600">
                        {formatNaira(r.fuelCost)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-teal-700">
                        {formatNaira(r.netRouteContribution)}
                      </td>
                      <td
                        className={`py-3 pl-3 text-right font-mono font-bold ${
                          r.cashShort < 0 ? "text-red-700" : "text-teal-700"
                        }`}
                      >
                        {formatNaira(r.cashShort)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 6. STOCK RECONCILIATION & CUSTOMER DEBTS */}
        {selectedReport === "stock_debts" && (
          <div className="space-y-6 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Closing Raw Film Balance</div>
                <div className="text-lg font-bold font-mono text-slate-900 mt-1">
                  {formatKg(totalRawLeatherKg)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">
                  Closing Finished Water Bags
                </div>
                <div className="text-lg font-bold font-mono text-slate-900 mt-1">
                  {formatNumber(currentFinishedStock)} bags
                </div>
              </div>
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-amber-800">Total Customer Debt</div>
                <div className="text-lg font-bold font-mono text-amber-900 mt-1">
                  {formatNaira(debtRows.reduce((s, d) => s + d.balance, 0))}
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-slate-900 mb-2">
                Customer Receivables Schedule
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 pr-4">Customer</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3">Phone</th>
                      <th className="py-2.5 px-3 text-right">Total Billed</th>
                      <th className="py-2.5 px-3 text-right">Payments</th>
                      <th className="py-2.5 pl-3 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {debtRows.map((d) => (
                      <tr key={d.name}>
                        <td className="py-2.5 pr-4 font-semibold text-slate-900">
                          {d.name}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {d.category}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">
                          {d.phone}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatNaira(d.totalBilled)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-teal-700">
                          {formatNaira(d.totalPaid)}
                        </td>
                        <td
                          className={`py-2.5 pl-3 text-right font-mono font-bold ${
                            d.balance > 0 ? "text-amber-700" : "text-teal-700"
                          }`}
                        >
                          {formatNaira(d.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
