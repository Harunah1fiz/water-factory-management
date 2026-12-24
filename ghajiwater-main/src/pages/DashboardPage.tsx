import { DistributionSummary } from "./Distribution";
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Calculator,
  Coins,
  Factory,
  HelpCircle,
  Layers,
  PackageCheck,
  PlusCircle,
  Receipt,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFactory } from '../context/FactoryContext';
import {
  analyzeExpenseAnomalies,
  computeFinancialSummary,
} from '../utils/accounting';
import {
  formatKg,
  formatLagosDate,
  formatCompactNaira,
  formatNaira,
  formatNumber,
  formatTonnes,
  isWithinDateFilter,
} from '../utils/formatters';

const DONUT_COLORS = [
  '#0284c7',
  '#0d9488',
  '#0ea5e9',
  '#f59e0b',
  '#6366f1',
  '#64748b',
];

export const DashboardPage: React.FC = () => {
  const {
    state,
    activeUser, canAccessPage,
    dateFilter,
    setDatePreset,
    setCustomDateRange,
    setQuickModal,
    navigateTo,
    currentFinishedStock,
    totalRawLeatherKg,
  } = useFactory();

  const [openTooltipId, setOpenTooltipId] = useState<string | null>(null);

  const financials = useMemo(
    () => computeFinancialSummary(state, dateFilter),
    [state, dateFilter]
  );

  // Period production metrics
  const periodBatches = useMemo(
    () => state.batches.filter((b) => isWithinDateFilter(b.date, dateFilter)),
    [state.batches, dateFilter]
  );

  const prodStats = useMemo(() => {
    const leatherIssued = periodBatches.reduce((s, b) => s + b.issuedKg, 0);
    const netConsumed = periodBatches.reduce((s, b) => s + b.netConsumedKg, 0);
    const expectedBags = periodBatches.reduce((s, b) => s + b.expectedBags, 0);
    const acceptedBags = periodBatches.reduce((s, b) => s + b.acceptedBags, 0);
    const rejectedBags = periodBatches.reduce((s, b) => s + b.rejectedBags, 0);
    const yieldPerKg = netConsumed > 0 ? acceptedBags / netConsumed : 0;
    const variancePct =
      expectedBags > 0 ? ((acceptedBags - expectedBags) / expectedBags) * 100 : 0;

    const periodPacking = state.packingSessions.filter((p) =>
      isWithinDateFilter(p.date, dateFilter)
    );
    const bagsPacked = periodPacking.reduce((s, p) => s + p.acceptedBagsPacked, 0);
    const packingWageCost = periodPacking.reduce((s, p) => s + p.totalWage, 0);

    return {
      leatherIssued,
      expectedBags,
      acceptedBags,
      bagsPacked,
      yieldPerKg,
      variancePct,
      rejectedBags,
      packingWageCost,
    };
  }, [periodBatches, state.packingSessions, dateFilter]);

  const revenueTrendData = useMemo(() => {
    const dates = new Set<string>();
    state.expenses.forEach(e=>dates.add(e.date));
    state.directSales.forEach((s) => dates.add(s.date));
    state.dispatches.forEach((d) => dates.add(d.date));
    state.daily?.forEach(d=>dates.add(d.date));

    const sortedDates = Array.from(dates)
      .filter((d) =>
        isWithinDateFilter(d, dateFilter)
      )
      .sort();

    return sortedDates.map((d) => {
      const daySummary = computeFinancialSummary(state, {
        preset: 'custom',
        startDate: d,
        endDate: d,
      });
      return {
        date: d.slice(5), // MM-DD
        fullDate: formatLagosDate(d),
        revenue: daySummary.netSales,
        netProfit: daySummary.estimatedNetProfit,
      };
    });
  }, [state, dateFilter]);

  // Expense Donut Data
  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of state.expenses) {
      if (exp.status === 'rejected') continue;
      if (!isWithinDateFilter(exp.date, dateFilter)) continue;
      map.set(exp.category, (map.get(exp.category) ?? 0) + exp.amount);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [state.expenses, dateFilter]);

  const totalPeriodExpenses = expenseByCategory.reduce((s, c) => s + c.value, 0);

  // Operational Alerts
  const operationalAlerts = useMemo(() => {
    const list: {
      id: string;
      severity: 'critical' | 'warning';
      title: string;
      detail: string;
      actionLabel: string;
      onClick: () => void;
    }[] = [];

    const shortfallBatches = state.batches.filter(
      (b) => b.status === 'review_required'
    );
    if (shortfallBatches.length > 0) {
      const b = shortfallBatches[0];
      list.push({
        id: 'al-prod',
        severity: 'warning',
        title: `Yield shortfall on ${b.batchCode}`,
        detail: `${formatNumber(
          b.expectedBags - b.acceptedBags
        )} bags below expected yield (${b.issuedKg} kg issued). Requires operational review.`,
        actionLabel: 'Inspect Batch',
        onClick: () => navigateTo('production', b.id),
      });
    }

    if (totalRawLeatherKg < state.settings.lowStockLeatherKg) {
      list.push({
        id: 'al-raw',
        severity: 'warning',
        title: 'Raw sachet leather below reorder threshold',
        detail: `${formatKg(totalRawLeatherKg)} remaining across active rolls (threshold: ${formatKg(
          state.settings.lowStockLeatherKg
        )}).`,
        actionLabel: 'View Raw Stock',
        onClick: () => navigateTo('raw-materials'),
      });
    }

    const anomalies = analyzeExpenseAnomalies(
      state.expenses,
      state.settings.highFuelAlertThreshold
    );
    if (anomalies.length > 0) {
      list.push({
        id: 'al-fraud',
        severity: 'warning',
        title: `${anomalies.length} expense item(s) worth reviewing`,
        detail: `A rule based check found a possible duplicate or unusual spending pattern.`,
        actionLabel: 'Review Expenses',
        onClick: () => navigateTo('expenses'),
      });
    }

    const discrepancyTrips = state.dispatches.filter(
      (d) => d.trip_number ? !state.settlements?.some(s=>s.id===d.settlement && s.status==='finalized') : d.status !== 'reconciled'
    );
    const outstanding = new Set(discrepancyTrips.map(t=>t.date+"/"+t.truckId));
    for (const day of state.daily||[]) {
      if (!state.settlements?.some(s=>s.distribution===day.id&&s.status==="finalized"))
        outstanding.add(day.date+"/"+day.truck);
    }
    if (outstanding.size > 0) {
      list.push({
        id: 'al-trk',
        severity: 'critical',
        title: `${outstanding.size} truck day(s) open or with variance`,
        detail: `Review trip outcomes and outstanding daily statements.`,
        actionLabel: 'Reconcile Trips',
        onClick: () => navigateTo('trucks-dispatch'),
      });
    }

    const openPetty = state.pettyCash.filter((p) => p.status === 'open');
    if (openPetty.length > 0) {
      list.push({
        id: 'al-petty',
        severity: 'warning',
        title: `${openPetty.length} unreconciled petty cash advance`,
        detail: `${openPetty[0].reference} (${openPetty[0].recipient}) has unreturned cash balance.`,
        actionLabel: 'Open Petty Cash',
        onClick: () => navigateTo('petty-cash'),
      });
    }

    return list;
  }, [state, totalRawLeatherKg, navigateTo]);

  const availableRollsCount = state.rolls.filter(
    (r) => r.remainingWeightKg > 0
  ).length;

  const finance = canAccessPage("reports");
  const kpiCards = [
    {
      id: 'rev',
      label: 'Total Net Sales Revenue',
      value: formatCompactNaira(financials.netSales),
      sub: `${formatNumber(financials.totalBagsSold)} bags sold (${formatNumber(
        financials.directBagsSold
      )} gate · ${formatNumber(financials.truckBagsSold)} fleet)`,
      delta: 'Selected period',
      positive: true,
      icon: Wallet,
      tooltip:
        'Net Sales = Gross Direct & Reconciled Truck Sales minus volume discounts and customer returns.',
    },
    {
      id: 'cogs',
      label: 'Cost of Goods Sold (COGS)',
      value: formatCompactNaira(financials.cogs),
      sub: `Est. ${formatNaira(financials.unitProductionCostEstimate, true)} production cost / bag`,
      delta: 'Estimated',
      positive: true,
      icon: Calculator,
      tooltip:
        'COGS reflects production cost (consumed film + piece-rate packing wages + filtration/outer bag) of bags actually sold — raw material purchases stay in inventory until sold.',
    },
    {
      id: 'gp',
      label: 'Gross Profit',
      value: formatCompactNaira(financials.grossProfit),
      sub: `${financials.grossMarginPct.toFixed(1)}% gross margin on net sales`,
      delta: 'Selected period',
      positive: financials.grossProfit >= 0,
      icon: TrendingUp,
      tooltip: 'Gross Profit = Net Sales Revenue minus Cost of Goods Sold (COGS).',
    },
    {
      id: 'np',
      label: 'Estimated Net Profit',
      value: formatCompactNaira(financials.estimatedNetProfit),
      sub: `${financials.netMarginPct.toFixed(1)}% net margin · Cash flow: ${formatNaira(
        financials.netCashFlow
      )}`,
      delta: financials.estimatedNetProfit >= 0 ? 'Estimated' : 'Period deficit',
      positive: financials.estimatedNetProfit >= 0,
      icon: Coins,
      tooltip:
        'Estimated Net Profit = Gross Profit minus approved/paid operating expenses and distribution deductions.',
    },
  ];

  return (
    <div className="space-y-6">
      <DistributionSummary filter={dateFilter} />
      {/* Welcome & Date Filter Strip */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-sky-700">
            {new Date().toLocaleDateString('en-GB',{dateStyle:'full', timeZone:'Africa/Lagos'})} · {state.settings.location}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
            Good morning, {activeUser.name}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            {periodBatches.length} production batch(es) logged in selected period ·{' '}
            <span className="font-mono font-semibold text-slate-800">
              {formatNumber(currentFinishedStock)}
            </span>{' '}
            finished bags in Store ·{' '}
            <span className="font-mono font-semibold text-slate-800">
              {operationalAlerts.length}
            </span>{' '}
            items flagged for attention.
          </p>
        </div>

        {/* Inline Period Segmented Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-white/80 border border-sky-900/10">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDatePreset(p.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  dateFilter.preset === p.id
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {dateFilter.preset === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs font-mono bg-white/85 px-2.5 py-1.5 rounded-xl border border-sky-900/10">
              <input
                type="date"
                value={dateFilter.startDate}
                onChange={(e) => setCustomDateRange(e.target.value, dateFilter.endDate)}
                className="bg-transparent focus:outline-none"
              />
              <span>to</span>
              <input
                type="date"
                value={dateFilter.endDate}
                onChange={(e) => setCustomDateRange(dateFilter.startDate, e.target.value)}
                className="bg-transparent focus:outline-none"
              />
            </div>
          )}
        </div>
      </section>

      {finance && <>
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isTooltipOpen = openTooltipId === card.id;
          return (
            <div
              key={card.id}
              className="glass-panel rounded-2xl p-5 relative flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="p-2.5 rounded-xl bg-sky-500/12 text-sky-700">
                  <Icon className="w-5 h-5" />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setOpenTooltipId(isTooltipOpen ? null : card.id)
                  }
                  onMouseEnter={() => setOpenTooltipId(card.id)}
                  onMouseLeave={() => setOpenTooltipId(null)}
                  aria-label={`Explain ${card.label}`}
                  className="p-1 text-slate-400 hover:text-sky-700 rounded-lg cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
              </div>

              {isTooltipOpen && (
                <div className="absolute top-12 right-4 left-4 z-20 p-3 rounded-xl bg-slate-900 text-white text-xs leading-relaxed shadow-lg">
                  {card.tooltip}
                </div>
              )}

              <div className="mt-4">
                <div className="text-xs font-medium text-slate-500">
                  {card.label}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {card.value}
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-sky-900/8 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  {card.positive ? (
                    <TrendingUp className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  )}
                  <span
                    className={
                      card.positive ? 'text-teal-700' : 'text-red-700'
                    }
                  >
                    {card.delta}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {card.sub}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      </>}
      {/* Quick Actions Bar */}
      <section className="data-surface rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold text-slate-700">
            Quick Factory Workflows
          </h3>
          <span className="text-[11px] text-slate-500">
            Updates stock ledgers & dashboard KPIs immediately
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            {
              id: 'purchase' as const,
              label: 'Record Purchase',
              icon: Layers,
            },
            {
              id: 'production' as const,
              label: 'Start Batch',
              icon: Factory,
            },
            {
              id: 'packing' as const,
              label: 'Record Packing',
              icon: PackageCheck,
            },
            {
              id: 'expense' as const,
              label: 'Add Expense',
              icon: Receipt,
            },
            {
              id: 'dispatch' as const,
              label: 'Dispatch Truck',
              icon: Truck,
            },
            {
              id: 'sale' as const,
              label: 'Direct Sale',
              icon: ShoppingBag,
            },
          ].filter(btn => !(btn.id==='dispatch' && activeUser.role==='accountant') && canAccessPage(
            ({purchase:'raw-materials',production:'production',packing:'packing-wages',expense:'expenses',dispatch:'trucks-dispatch',sale:'sales-customers'} as const)[btn.id]
          )).map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setQuickModal(btn.id)}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-sky-50/80 hover:bg-sky-600 hover:text-white text-slate-800 border border-sky-900/10 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Chart + Operational Alerts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {finance && <>
        <div className="lg:col-span-2 data-surface rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Revenue & Net Profit Performance
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Daily net sales vs estimated operating net profit in Naira (₦)
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('reports')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
            >
              Full P&amp;L Report <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={revenueTrendData}
                margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="aquaRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="aquaProfGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  tickFormatter={(v) => `₦${(v / 1000).toFixed(0)}k`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  width={62}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatNaira(Number(value ?? 0)),
                    name === 'revenue' ? 'Net Sales Revenue' : 'Est. Net Profit',
                  ]}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullDate || ''
                  }
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: 'rgba(255,255,255,0.97)',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  formatter={(value) =>
                    value === 'revenue' ? 'Net Sales Revenue' : 'Est. Net Profit'
                  }
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#0284c7"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#aquaRevGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="netProfit"
                  stroke="#0d9488"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#aquaProfGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        </>}
        {/* Operational Alerts Panel */}
        <div className="data-surface rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Attention & Discrepancies
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Items requiring owner or manager review
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-amber-700">
              {operationalAlerts.length} active
            </span>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto max-h-72 pr-1">
            {operationalAlerts.map((alert) => (
              <div
                key={alert.id}
                className={`p-3 rounded-xl border transition-colors ${
                  alert.severity === 'critical'
                    ? 'bg-red-50/60 border-red-200/80'
                    : 'bg-amber-50/60 border-amber-200/80'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      alert.severity === 'critical'
                        ? 'text-red-600'
                        : 'text-amber-600'
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-slate-900">
                      {alert.title}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      {alert.detail}
                    </p>
                    <button
                      type="button"
                      onClick={alert.onClick}
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                    >
                      {alert.actionLabel} <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Production, Stock & Expense Overview Trio */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Production Overview */}
        <div className="data-surface rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Production Yield Overview
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Film issued vs accepted sachet bag output
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('production')}
                className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
              >
                Batches
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Leather Issued</div>
                <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
                  {formatKg(prodStats.leatherIssued)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Expected Output</div>
                <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
                  {formatNumber(prodStats.expectedBags)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Accepted Bags</div>
                <div className="text-base font-bold font-mono text-teal-700 mt-0.5">
                  {formatNumber(prodStats.acceptedBags)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Bags Packed</div>
                <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
                  {formatNumber(prodStats.bagsPacked)}
                </div>
              </div>
            </div>

            {/* Yield Progress Bar */}
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">
                  Avg Yield:{' '}
                  <strong className="font-mono text-slate-900">
                    {formatNumber(Math.round(prodStats.yieldPerKg))} bags/kg
                  </strong>
                </span>
                <span
                  className={`font-mono font-semibold ${
                    prodStats.variancePct < -3
                      ? 'text-amber-700'
                      : 'text-teal-700'
                  }`}
                >
                  {prodStats.variancePct >= 0 ? '+' : ''}
                  {prodStats.variancePct.toFixed(1)}% variance
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    prodStats.variancePct < -3 ? 'bg-amber-500' : 'bg-teal-600'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(
                        10,
                        prodStats.expectedBags > 0
                          ? (prodStats.acceptedBags / prodStats.expectedBags) * 100
                          : 0
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Rejected:{' '}
              <strong className="font-mono text-red-700">
                {formatNumber(prodStats.rejectedBags)} bags
              </strong>
            </span>
            <span>
              Packing Wages:{' '}
              <strong className="font-mono text-slate-900">
                {formatNaira(prodStats.packingWageCost)}
              </strong>
            </span>
          </div>
        </div>

        {/* Stock Overview */}
        <div className="data-surface rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Inventory & Stock Balances
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Live store quantities across raw & finished bays
                </p>
              </div>
              <Boxes className="w-4 h-4 text-sky-600" />
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              <div className="py-3 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-800">
                    Raw Sachet Leather
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {availableRollsCount} usable rolls ·{' '}
                    {formatTonnes(totalRawLeatherKg)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold font-mono text-slate-900">
                    {formatKg(totalRawLeatherKg)}
                  </div>
                  {totalRawLeatherKg < state.settings.lowStockLeatherKg ? (
                    <span className="text-[11px] font-medium text-amber-700">
                      Low stock warning
                    </span>
                  ) : (
                    <span className="text-[11px] text-teal-700">Healthy</span>
                  )}
                </div>
              </div>

              <div className="py-3 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-800">
                    Finished Water Bags
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    Ready in Store for dispatch/sale
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold font-mono text-slate-900">
                    {formatNumber(currentFinishedStock)} bags
                  </div>
                  <span
                    className={`text-[11px] ${
                      currentFinishedStock < state.settings.lowStockFinishedBags
                        ? 'text-amber-700 font-medium'
                        : 'text-teal-700'
                    }`}
                  >
                    {currentFinishedStock < state.settings.lowStockFinishedBags
                      ? 'Below buffer'
                      : 'Ready to load'}
                  </span>
                </div>
              </div>

              <div className="py-3 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-800">
                    Outer Bundle Bags
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    LDPE outer packing sleeves
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold font-mono text-slate-900">
                    {formatNumber(state.settings.outerPackingBagsStock)} pcs
                  </div>
                  <span className="text-[11px] text-teal-700">Sufficient</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setQuickModal('purchase')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" /> Restock Film
            </button>
            <button
              type="button"
              onClick={() => navigateTo('finished-stock')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Stock Ledger →
            </button>
          </div>
        </div>

        {/* Expense Donut Breakdown */}
        <div className="data-surface rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Expenses by Category
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Period total:{' '}
                  <strong className="font-mono text-slate-800">
                    {formatNaira(totalPeriodExpenses)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('expenses')}
                className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
              >
                Register
              </button>
            </div>

            {expenseByCategory.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                No expenses recorded in this date range.
              </div>
            ) : (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseByCategory}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={68}
                      paddingAngle={2}
                    >
                      {expenseByCategory.map((_, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={DONUT_COLORS[index % DONUT_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatNaira(Number(val ?? 0))}
                      contentStyle={{
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="space-y-1.5 mt-2">
              {expenseByCategory.slice(0, 4).map((cat, idx) => (
                <div
                  key={cat.name}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="flex items-center gap-2 text-slate-600 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{
                        backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length],
                      }}
                    />
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900 shrink-0 ml-2">
                    {formatNaira(cat.value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Recent Factory Activity Timeline */}
      <section className="data-surface rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Recent Factory Activity
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Chronological audit trail across production, store, fleet, and accounts
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('notifications')}
            className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
          >
            Full Activity Log →
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {state.activities.slice(0, 7).map((act) => (
            <div
              key={act.id}
              onClick={() => navigateTo(act.targetPage)}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-sky-50/40 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    {act.title}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-500">{act.actor}</span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 truncate">
                  {act.description}
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0 text-xs">
                {act.amountOrQty && (
                  <span className="font-mono font-semibold text-slate-900">
                    {act.amountOrQty}
                  </span>
                )}
                <span className="font-mono text-[11px] text-slate-400">
                  {act.timestamp}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
