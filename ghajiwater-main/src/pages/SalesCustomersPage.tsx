import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  HandCoins,
  Plus,
  Search,
  UserPlus,
} from 'lucide-react';
import { useFactory } from '../context/FactoryContext';
import { Customer } from '../types';
import { computeFinancialSummary } from '../utils/accounting';
import {
  CURRENT_LAGOS_DATE,
  exportRowsToCsv,
  formatLagosDate,
  formatNaira,
  formatNumber,
} from '../utils/formatters';
import { Modal } from '../components/ui/Modal';

export const SalesCustomersPage: React.FC = () => {
  const {
    state,
    dateFilter,
    focusedRecordId,
    clearFocusedRecord,
    setQuickModal,
    recordCustomerPayment,
    saveCustomer,
  } = useFactory();

  const [tab, setTab] = useState<'sales' | 'customers'>('sales');
  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null
  );

  // Record Customer Payment modal
  const [payModalCustomer, setPayModalCustomer] = useState<Customer | null>(
    null
  );
  const [payDate, setPayDate] = useState(CURRENT_LAGOS_DATE);
  const [payAmount, setPayAmount] = useState('50000');
  const [payMethod, setPayMethod] = useState<'Cash' | 'Bank Transfer' | 'POS'>(
    'Bank Transfer'
  );
  const [payNotes, setPayNotes] = useState('');

  // Add Customer modal
  const [newCustOpen, setNewCustOpen] = useState(false);
  const [custName, setCustName] = useState('');
  const [custCat, setCustCat] = useState<
    'Wholesale Depot' | 'Retail Cooler' | 'Event & Catering' | 'Walk-in Buyer'
  >('Wholesale Depot');
  const [custPhone, setCustPhone] = useState('+234 80');
  const [custLoc, setCustLoc] = useState('');
  const [custOpenBal, setCustOpenBal] = useState('0');

  useEffect(() => {
    if (focusedRecordId) {
      const cust = state.customers.find((c) => c.id === focusedRecordId);
      if (cust) {
        setTab('customers');
        setSelectedCustomer(cust);
      }
      clearFocusedRecord();
    }
  }, [focusedRecordId, state.customers, clearFocusedRecord]);

  const financials = useMemo(
    () => computeFinancialSummary(state, dateFilter),
    [state, dateFilter]
  );

  // Compute live customer accounts (Direct sales + Truck route credits - Payments - Returns)
  const customerAccounts = useMemo(() => {
    return state.customers.map((c) => {
      const sales = state.directSales.filter((s) => s.customerId === c.id);
      const routeCredits = state.dispatches.filter(
        (d) => d.reconciliation?.creditCustomerId === c.id
      );
      const payments = state.customerPayments.filter(
        (p) => p.customerId === c.id
      );

      let totalPurchases = 0;
      let paidAtSale = 0;
      let creditNotes = 0;

      for (const s of sales) {
        if (s.isReturnOrRefund) {
          creditNotes += s.totalValue - s.amountPaid;
        } else {
          totalPurchases += s.totalValue;
          paidAtSale += s.amountPaid;
        }
      }

      const routeCreditSum = routeCredits.reduce(
        (sum, d) => sum + (d.reconciliation?.creditSalesAmount ?? 0),
        (state.settlements||[]).filter(r=>r.customer===c.id && r.status==='finalized').reduce((n,r)=>n+Number(r.credit),0)
      );
      totalPurchases += routeCreditSum;

      const standalonePayments = payments.reduce((sum, p) => sum + p.amount, 0);
      const totalPaymentsReceived = paidAtSale + standalonePayments;

      const outstandingBalance = Math.max(
        0,
        c.openingBalance + totalPurchases - totalPaymentsReceived - creditNotes
      );

      return {
        ...c,
        totalPurchases,
        totalPaymentsReceived,
        outstandingBalance,
        sales,
        routeCredits,
        payments,
      };
    });
  }, [
    state.customers,
    state.directSales,
    state.dispatches,
    state.customerPayments,
    state.settlements,
  ]);

  const totalReceivables = customerAccounts.reduce(
    (s, c) => s + c.outstandingBalance,
    0
  );

  const avgSellingPrice =
    financials.totalBagsSold > 0
      ? financials.netSales / financials.totalBagsSold
      : state.settings.standardBagSellingPrice;

  const liveSelectedAccount = useMemo(() => {
    if (!selectedCustomer) return null;
    return (
      customerAccounts.find((c) => c.id === selectedCustomer.id) ?? null
    );
  }, [selectedCustomer, customerAccounts]);

  return (
    <div className="space-y-6">
      {/* Sales & Receivables KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Combined Net Sales (Period)
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNaira(financials.netSales)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Gate: {formatNaira(financials.grossDirectSales - financials.discounts - financials.salesReturns)} · Fleet:{' '}
            {formatNaira(financials.grossTruckSales)}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Total Bags Sold &amp; Avg Price
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNumber(financials.totalBagsSold)}{' '}
            <span className="text-xs font-normal text-slate-500">
              (@ {formatNaira(Math.round(avgSellingPrice))}/bag)
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Truck sales never double-counted as gate sales
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Cash &amp; Transfers Collected
          </div>
          <div className="text-2xl font-bold font-mono text-teal-700 mt-1">
            {formatNaira(financials.totalCashIn)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Includes {formatNaira(financials.cashInCustomerPayments)} debt
            recovery
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Outstanding Customer Balances
          </div>
          <div className="text-2xl font-bold font-mono text-amber-700 mt-1">
            {formatNaira(totalReceivables)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Across {customerAccounts.filter((c) => c.outstandingBalance > 0).length}{' '}
            credit customer accounts
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 self-start">
            <button
              type="button"
              onClick={() => setTab('sales')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                tab === 'sales'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Direct Factory Sales ({state.directSales.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('customers')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                tab === 'customers'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Customers &amp; Receivables ({state.customers.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNewCustOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add Customer
            </button>
            <button
              type="button"
              onClick={() => setQuickModal('sale')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> Record Direct Sale / Return
            </button>
          </div>
        </div>

        {/* TAB 1: DIRECT FACTORY SALES */}
        {tab === 'sales' && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search sale ref or customer..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    'Anasam_direct_sales.csv',
                    [
                      'Reference',
                      'Date',
                      'Customer',
                      'Type',
                      'Bags',
                      'Price/Bag',
                      'Discount',
                      'Total Value',
                      'Paid',
                      'Balance',
                    ],
                    state.directSales.map((s) => [
                      s.reference,
                      s.date,
                      s.customerName,
                      s.isReturnOrRefund ? 'Return' : 'Sale',
                      s.quantityBags,
                      s.pricePerBag,
                      s.discount,
                      s.totalValue,
                      s.amountPaid,
                      s.outstandingBalance,
                    ])
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export Sales CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 pr-4">Reference</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3 text-right">Quantity</th>
                    <th className="py-3 px-3 text-right">Net Value</th>
                    <th className="py-3 px-3 text-right">Amount Paid</th>
                    <th className="py-3 px-3 text-right">Balance</th>
                    <th className="py-3 pl-3">Method &amp; Staff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {state.directSales
                    .filter(
                      (s) =>
                        !search.trim() ||
                        s.reference.toLowerCase().includes(search.toLowerCase()) ||
                        s.customerName
                          .toLowerCase()
                          .includes(search.toLowerCase())
                    )
                    .map((s) => (
                      <tr key={s.id} className="hover:bg-sky-50/40">
                        <td className="py-3 pr-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {s.reference}
                          {s.isReturnOrRefund && (
                            <span className="ml-1.5 text-[11px] font-sans font-semibold text-amber-700">
                              (Return)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                          {formatLagosDate(s.date)}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-900">
                          {s.customerName}
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          {formatNumber(s.quantityBags)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                          {formatNaira(s.totalValue)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-teal-700">
                          {formatNaira(s.amountPaid)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono font-semibold ${
                            s.outstandingBalance > 0
                              ? 'text-amber-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {formatNaira(s.outstandingBalance)}
                        </td>
                        <td className="py-3 pl-3 text-slate-600">
                          {s.paymentMethod} · {s.responsibleStaff}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* TAB 2: CUSTOMERS & RECEIVABLES */}
        {tab === 'customers' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 pr-4">Customer Name</th>
                  <th className="py-3 px-3">Category &amp; Location</th>
                  <th className="py-3 px-3">Contact (Demo)</th>
                  <th className="py-3 px-3 text-right">Total Purchases</th>
                  <th className="py-3 px-3 text-right">Payments Received</th>
                  <th className="py-3 px-3 text-right">Outstanding Debt</th>
                  <th className="py-3 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {customerAccounts.map((c) => (
                  <tr key={c.id} className="hover:bg-sky-50/40">
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {c.name}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      <div>{c.category}</div>
                      <div className="text-[11px] text-slate-400">
                        {c.location}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600">
                      {c.phone}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      {formatNaira(c.totalPurchases)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-teal-700">
                      {formatNaira(c.totalPaymentsReceived)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono font-bold ${
                        c.outstandingBalance > 0
                          ? 'text-amber-700'
                          : 'text-teal-700'
                      }`}
                    >
                      {formatNaira(c.outstandingBalance)}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap space-x-3">
                      {c.outstandingBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayModalCustomer(c);
                            setPayAmount(String(c.outstandingBalance));
                            setPayNotes('');
                          }}
                          className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 font-semibold cursor-pointer"
                        >
                          <HandCoins className="w-3.5 h-3.5" /> Receive Pay
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedCustomer(c)}
                        className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-900 font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Ledger
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer Statement / Detail Modal */}
      <Modal
        open={Boolean(liveSelectedAccount)}
        onClose={() => setSelectedCustomer(null)}
        title={liveSelectedAccount?.name || 'Customer Statement'}
        subtitle={`${liveSelectedAccount?.category || ''} · ${
          liveSelectedAccount?.location || ''
        } · ${liveSelectedAccount?.phone || ''}`}
        maxWidthClass="max-w-2xl"
      >
        {liveSelectedAccount && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-100">
              <div>
                <div className="text-slate-500">Opening + Purchases</div>
                <div className="font-mono font-bold text-sm text-slate-900 mt-0.5">
                  {formatNaira(
                    liveSelectedAccount.openingBalance +
                      liveSelectedAccount.totalPurchases
                  )}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Payments Received</div>
                <div className="font-mono font-bold text-sm text-teal-700 mt-0.5">
                  {formatNaira(liveSelectedAccount.totalPaymentsReceived)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Net Balance Due</div>
                <div className="font-mono font-bold text-sm text-amber-700 mt-0.5">
                  {formatNaira(liveSelectedAccount.outstandingBalance)}
                </div>
              </div>
            </div>

            <div>
              <div className="font-bold text-slate-800 mb-2">
                Account Transaction History
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {liveSelectedAccount.openingBalance > 0 && (
                  <div className="px-3.5 py-2.5 flex justify-between bg-slate-50/50">
                    <span>Brought-Forward Opening Balance</span>
                    <span className="font-mono font-semibold">
                      {formatNaira(liveSelectedAccount.openingBalance)}
                    </span>
                  </div>
                )}
                {liveSelectedAccount.sales.map((s) => (
                  <div
                    key={s.id}
                    className="px-3.5 py-2.5 flex justify-between bg-white"
                  >
                    <div>
                      <span className="font-mono font-semibold">
                        {s.reference}
                      </span>{' '}
                      · {formatLagosDate(s.date)} ·{' '}
                      {s.isReturnOrRefund ? 'Credit Return' : 'Gate Sale'} (
                      {formatNumber(s.quantityBags)} bags)
                    </div>
                    <div className="font-mono font-semibold">
                      {s.isReturnOrRefund ? '-' : ''}
                      {formatNaira(s.totalValue)} (Paid:{' '}
                      {formatNaira(s.amountPaid)})
                    </div>
                  </div>
                ))}
                {liveSelectedAccount.routeCredits.map((d) => (
                  <div
                    key={d.id}
                    className="px-3.5 py-2.5 flex justify-between bg-white"
                  >
                    <div>
                      <span className="font-mono font-semibold">
                        {d.dispatchNumber}
                      </span>{' '}
                      · {formatLagosDate(d.date)} · Route Credit Delivery
                    </div>
                    <div className="font-mono font-semibold text-amber-700">
                      +{formatNaira(d.reconciliation?.creditSalesAmount ?? 0)}
                    </div>
                  </div>
                ))}
                {liveSelectedAccount.payments.map((p) => (
                  <div
                    key={p.id}
                    className="px-3.5 py-2.5 flex justify-between bg-teal-50/30"
                  >
                    <div>
                      <span className="font-mono font-semibold">
                        {p.reference}
                      </span>{' '}
                      · {formatLagosDate(p.date)} · Debt Payment ({p.paymentMethod}
                      )
                    </div>
                    <div className="font-mono font-semibold text-teal-700">
                      -{formatNaira(p.amount)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              {liveSelectedAccount.outstandingBalance > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCustomer(null);
                    setPayModalCustomer(liveSelectedAccount);
                    setPayAmount(String(liveSelectedAccount.outstandingBalance));
                  }}
                  className="px-4 py-2 font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl cursor-pointer"
                >
                  Record Debt Payment
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Record Debt Payment Modal */}
      <Modal
        open={Boolean(payModalCustomer)}
        onClose={() => setPayModalCustomer(null)}
        title={`Receive Debt Settlement · ${payModalCustomer?.name || ''}`}
        maxWidthClass="max-w-md"
      >
        {payModalCustomer && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if ((Number(payAmount) || 0) <= 0) return;
              await recordCustomerPayment(
                payModalCustomer.id,
                payDate,
                Number(payAmount),
                payMethod,
                payNotes.trim()
              );
              setPayModalCustomer(null);
            }}
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  required
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(
                      e.target.value as 'Cash' | 'Bank Transfer' | 'POS'
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="POS">POS</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Amount Received (₦)
              </label>
              <input
                type="number"
                min="100"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Reference / Bank Narration
              </label>
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="e.g. GTBank NIP transfer verified"
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPayModalCustomer(null)}
                className="px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl cursor-pointer"
              >
                Save Payment
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add Customer Modal */}
      <Modal
        open={newCustOpen}
        onClose={() => setNewCustOpen(false)}
        title="Add Customer Account"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!custName.trim()) return;
            const savedId = await saveCustomer(
              custName.trim(),
              custCat,
              custPhone.trim(),
              custLoc.trim(),
              Number(custOpenBal) || 0
            );
            if (!savedId) return;
            setCustName('');
            setCustLoc('');
            setNewCustOpen(false);
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Business or Customer Name
            </label>
            <input
              type="text"
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder="e.g. Opebi Beverage Distributors"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Account Category
              </label>
              <select
                value={custCat}
                onChange={(e) =>
                  setCustCat(
                    e.target.value as
                      | 'Wholesale Depot'
                      | 'Retail Cooler'
                      | 'Event & Catering'
                      | 'Walk-in Buyer'
                  )
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              >
                <option value="Wholesale Depot">Wholesale Depot</option>
                <option value="Retail Cooler">Retail Cooler</option>
                <option value="Event & Catering">Event &amp; Catering</option>
                <option value="Walk-in Buyer">Walk-in Buyer</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Phone Number (Demo)
              </label>
              <input
                type="text"
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Location / Market
              </label>
              <input
                type="text"
                value={custLoc}
                onChange={(e) => setCustLoc(e.target.value)}
                placeholder="Ikeja, Lagos"
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Opening Balance (₦)
              </label>
              <input
                type="number"
                min="0"
                value={custOpenBal}
                onChange={(e) => setCustOpenBal(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setNewCustOpen(false)}
              className="px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              Save Customer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
