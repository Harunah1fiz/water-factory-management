import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  Clock,
  Info,
} from 'lucide-react';
import { useFactory } from '../context/FactoryContext';

export const NotificationsPage: React.FC = () => {
  const {
    state,
    navigateTo,
    markNotificationRead,
    markAllNotificationsRead,
  } = useFactory();

  const [notifCategory, setNotifCategory] = useState<string>('all');
  const [activityCategory, setActivityCategory] = useState<string>('all');

  const filteredNotifications = useMemo(() => {
    return state.notifications.filter((n) =>
      notifCategory === 'all' ? true : n.category === notifCategory
    );
  }, [state.notifications, notifCategory]);

  const filteredActivities = useMemo(() => {
    return state.activities.filter((a) =>
      activityCategory === 'all' ? true : a.category === activityCategory
    );
  }, [state.activities, activityCategory]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left: Notification Centre */}
      <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-sky-600" />
            <h2 className="text-base font-bold text-slate-900">
              Notification Centre
            </h2>
          </div>
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
          </button>
        </div>

        <select
          value={notifCategory}
          onChange={(e) => setNotifCategory(e.target.value)}
          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
        >
          <option value="all">All Alert Categories</option>
          <option value="production_variance">Production Variance Alerts</option>
          <option value="low_stock">Low-Stock Warnings</option>
          <option value="expense_approval">Pending Expense Approvals</option>
          <option value="truck_discrepancy">Unreconciled Truck Dispatches</option>
          <option value="unusual_spending">Unusual Spending Warnings</option>
          <option value="customer_debt">Customer Payment Reminders</option>
        </select>

        <div className="space-y-3">
          {filteredNotifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 rounded-xl border transition-colors ${
                !n.read
                  ? n.severity === 'critical'
                    ? 'bg-red-50/60 border-red-200'
                    : 'bg-sky-50/65 border-sky-200'
                  : 'bg-white border-slate-200/80 opacity-85'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {n.severity === 'info' ? (
                  <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      n.severity === 'critical'
                        ? 'text-red-600'
                        : 'text-amber-600'
                    }`}
                  />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {n.title}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      {n.createdAt}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {n.message}
                  </p>
                  <div className="mt-2.5 flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        markNotificationRead(n.id);
                        navigateTo(n.targetPage, n.targetRecordId || null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                    >
                      Open Linked Record <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(n.id)}
                        className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                      >
                        Dismiss unread
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Complete Factory Activity Timeline */}
      <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-600" />
            <h2 className="text-base font-bold text-slate-900">
              Factory Activity Log
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {filteredActivities.length} events
          </span>
        </div>

        <select
          value={activityCategory}
          onChange={(e) => setActivityCategory(e.target.value)}
          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
        >
          <option value="all">All Operational Events</option>
          <option value="purchase">Raw Material Purchases</option>
          <option value="production">Production Batches</option>
          <option value="packing">Packing &amp; Wages</option>
          <option value="dispatch">Truck Dispatches &amp; Reconciliations</option>
          <option value="sale">Direct Sales &amp; Returns</option>
          <option value="expense">Expense Submissions</option>
          <option value="payment">Customer Debt Payments</option>
          <option value="stock">Stock Adjustments</option>
        </select>

        <div className="divide-y divide-slate-100">
          {filteredActivities.map((act) => (
            <div
              key={act.id}
              onClick={() => navigateTo(act.targetPage)}
              className="py-3.5 hover:bg-sky-50/40 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900">{act.title}</span>
                {act.amountOrQty && (
                  <span className="font-mono font-bold text-sky-800 shrink-0">
                    {act.amountOrQty}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1">{act.description}</p>
              <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                <span>Recorded by {act.actor}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{act.timestamp}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
