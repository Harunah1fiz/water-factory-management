import {
  BarChart3,
  Bell,
  Boxes,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coins,
  Droplets,
  Factory,
  Layers,
  LayoutDashboard,
  Menu,
  PackageCheck,
  Plus,
  Receipt,
  Search,
  Settings,
  ShoppingBag,
  Truck,
  Users,
  X,
  LogOut,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { QuickModalType, useFactory } from "../../context/FactoryContext";
import { PageId } from "../../types";
import { formatNaira } from "../../utils/formatters";
import { UserAvatar } from "../ui/Modal";
import { useAuth } from "../../context/AuthContext";

interface NavItem {
  id: PageId;
  label: string;
  section: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    section: "Overview",
    icon: LayoutDashboard,
  },
  {
    id: "raw-materials",
    label: "Raw Materials",
    section: "Operations",
    icon: Layers,
  },
  {
    id: "production",
    label: "Production",
    section: "Operations",
    icon: Factory,
  },
  {
    id: "packing-wages",
    label: "Packing & Wages",
    section: "Operations",
    icon: PackageCheck,
  },
  {
    id: "finished-stock",
    label: "Finished Stock",
    section: "Operations",
    icon: Boxes,
  },
  {
    id: "trucks-dispatch",
    label: "Trucks & Dispatch",
    section: "Distribution",
    icon: Truck,
  },
  {
    id: "sales-customers",
    label: "Sales & Customers",
    section: "Distribution",
    icon: ShoppingBag,
  },
  { id: "expenses", label: "Expenses", section: "Finance", icon: Receipt },
  { id: "petty-cash", label: "Petty Cash", section: "Finance", icon: Coins },
  { id: "reports", label: "Reports", section: "Finance", icon: BarChart3 },
  {
    id: "users-staff",
    label: "Users & Staff",
    section: "Administration",
    icon: Users,
  },
  {
    id: "notifications",
    label: "Notifications",
    section: "Administration",
    icon: Bell,
  },
  {
    id: "settings",
    label: "Settings",
    section: "Administration",
    icon: Settings,
  },
];

const QUICK_ACTIONS: {
  id: Exclude<QuickModalType, null>;
  label: string;
  desc: string;
}[] = [
  {
    id: "purchase",
    label: "Record Purchase",
    desc: "Log new sachet film rolls",
  },
  {
    id: "production",
    label: "Start Production Batch",
    desc: "Issue film & log output",
  },
  {
    id: "packing",
    label: "Record Packing",
    desc: "Calculate piece-rate wages",
  },
  { id: "expense", label: "Add Expense", desc: "Record an operating expense" },
  {
    id: "dispatch",
    label: "Dispatch Truck",
    desc: "Load route truck from store",
  },
  {
    id: "sale",
    label: "Record Direct Sale",
    desc: "Factory gate pickup or return",
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const {
    state,
    activeUser,
    currentPage,
    canAccessPage,
    navigateTo,
    dateFilter,
    setDatePreset,
    setCustomDateRange,
    setQuickModal,
    markNotificationRead,
    markAllNotificationsRead,
  } = useFactory();
  const { logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [dateMenuOpen, setDateMenuOpen] = useState(false);

  const headerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
        setQuickOpen(false);
        setProfileOpen(false);
        setDateMenuOpen(false);
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const unreadNotifications = useMemo(
    () => state.notifications.filter((n) => !n.read),
    [state.notifications],
  );

  const activeNav = NAV_ITEMS.find((i) => i.id === currentPage) ?? NAV_ITEMS[0];

  // Global cross-module search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: {
      id: string;
      title: string;
      subtitle: string;
      page: PageId;
      recordId?: string;
    }[] = [];

    for (const b of state.batches) {
      if (
        b.batchCode.toLowerCase().includes(q) ||
        b.operator.toLowerCase().includes(q) ||
        b.specification.toLowerCase().includes(q)
      ) {
        results.push({
          id: `sb-${b.id}`,
          title: `${b.batchCode} · ${b.specification}`,
          subtitle: `Production Batch · ${b.acceptedBags.toLocaleString()} accepted bags`,
          page: "production",
          recordId: b.id,
        });
      }
    }

    for (const r of state.rolls) {
      if (
        r.rollCode.toLowerCase().includes(q) ||
        r.supplier.toLowerCase().includes(q) ||
        r.invoiceNumber.toLowerCase().includes(q)
      ) {
        results.push({
          id: `sr-${r.id}`,
          title: `${r.rollCode} (${r.remainingWeightKg} kg left)`,
          subtitle: `Raw Material Roll · ${r.supplier}`,
          page: "raw-materials",
          recordId: r.id,
        });
      }
    }

    for (const c of state.customers) {
      if (
        c.name.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q)
      ) {
        results.push({
          id: `sc-${c.id}`,
          title: c.name,
          subtitle: `${c.category} · ${c.location}`,
          page: "sales-customers",
          recordId: c.id,
        });
      }
    }

    for (const d of state.dispatches) {
      if (
        d.dispatchNumber.toLowerCase().includes(q) ||
        d.driverName.toLowerCase().includes(q) ||
        d.destination.toLowerCase().includes(q)
      ) {
        results.push({
          id: `sd-${d.id}`,
          title: `${d.dispatchNumber} · ${d.driverName}`,
          subtitle: `Truck ${d.truckCode} -> ${d.destination}`,
          page: "trucks-dispatch",
          recordId: d.id,
        });
      }
    }

    for (const e of state.expenses) {
      if (
        e.reference.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.recipient.toLowerCase().includes(q)
      ) {
        results.push({
          id: `se-${e.id}`,
          title: `${e.reference} · ${formatNaira(e.amount)}`,
          subtitle: `${e.category} · ${e.description}`,
          page: "expenses",
          recordId: e.id,
        });
      }
    }

    return results.slice(0, 8);
  }, [searchQuery, state]);

  const dateLabel =
    dateFilter.preset === "today"
      ? "Today"
      : dateFilter.preset === "week"
        ? "This Week"
        : dateFilter.preset === "month"
          ? "This Month"
          : dateFilter.preset === "all"
            ? "All Dates"
            : `${dateFilter.startDate} – ${dateFilter.endDate}`;

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between gap-2.5 px-4 h-16 border-b border-sky-900/8 shrink-0">
        <button
          type="button"
          onClick={() => {
            navigateTo("dashboard");
            if (isMobile) setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 text-white flex items-center justify-center shadow-sm shrink-0">
            <Droplets className="w-5 h-5" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-slate-900 truncate">
                ANASAM
              </div>
              <div className="text-[11px] text-sky-700 font-medium truncate">
                Table Water
              </div>
            </div>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/70 transition-colors cursor-pointer"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {NAV_ITEMS.filter((item) => canAccessPage(item.id)).map((item) => {
          const Icon = item.icon;
          const active = currentPage === item.id;
          const badgeCount =
            item.id === "notifications"
              ? unreadNotifications.length
              : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                navigateTo(item.id);
                if (isMobile) setMobileOpen(false);
              }}
              title={collapsed && !isMobile ? item.label : undefined}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                active
                  ? "glass-nav-active"
                  : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? "text-white" : "text-sky-700/80"
                  }`}
                />
                {(!collapsed || isMobile) && (
                  <span className="truncate whitespace-nowrap">
                    {item.label}
                  </span>
                )}
              </span>

              {(!collapsed || isMobile) && badgeCount > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums font-semibold ${
                    active ? "text-sky-100" : "text-sky-700"
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Demo Status Footer */}
      <div className="p-3 border-t border-sky-900/8 shrink-0">
        <div className="px-3 py-2.5 rounded-xl bg-white/65 border border-white/80 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0 text-[11px] leading-tight">
            
              <div className="text-slate-500 truncate mt-0.5">
                Africa/Lagos (WAT)
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen Anasam-bg flex text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 glass-panel border-r border-white/80 sticky top-0 h-screen z-30 no-print ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full bg-white/96 backdrop-blur-xl border-r border-sky-100 shadow-2xl z-10">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header
          ref={headerRef}
          className="sticky top-0 z-20 glass-panel border-b border-white/85 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 no-print"
        >
          {/* Left: Mobile toggle + Breadcrumb & Page Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-white/80 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-500">
                <span>Anasam</span>
                <span aria-hidden="true">/</span>
                <span>{activeNav.section}</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          {/* Right Controls: Search, Date Filter, Quick Actions, Notifications, Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Global Search */}
            <div className="relative hidden md:block w-52 xl:w-68">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search batches, rolls, trips..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-white/85 border border-sky-900/12 focus:outline-none focus:border-sky-500 focus:bg-white transition-colors"
              />
              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden z-40">
                  <div className="px-3.5 py-2 border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                    Factory Records ({searchResults.length})
                  </div>
                  {searchResults.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">
                      No matching batches, rolls, customers, or expenses.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                      {searchResults.map((res) => (
                        <button
                          key={res.id}
                          type="button"
                          onClick={() => {
                            navigateTo(res.page, res.recordId || null);
                            setSearchFocused(false);
                            setSearchQuery("");
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-sky-50/70 transition-colors cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {res.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {res.subtitle}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Date-Range Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDateMenuOpen((o) => !o);
                  setNotifOpen(false);
                  setQuickOpen(false);
                  setProfileOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white/85 hover:bg-white border border-sky-900/12 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Calendar className="w-3.5 h-3.5 text-sky-600" />
                <span className="hidden sm:inline">{dateLabel}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {dateMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 p-3 rounded-2xl bg-white border border-slate-200 shadow-xl z-40 space-y-2">
                  <div className="text-xs font-semibold text-slate-700 px-1">
                    Reporting Period
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "today", label: "Today" },
                        { id: "week", label: "This Week" },
                        { id: "month", label: "This Month" },
                        { id: "all", label: "All Dates" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setDatePreset(opt.id);
                          setDateMenuOpen(false);
                        }}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                          dateFilter.preset === opt.id
                            ? "bg-sky-600 text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-medium text-slate-500">
                      Custom Date Range
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={dateFilter.startDate}
                        onChange={(e) =>
                          setCustomDateRange(e.target.value, dateFilter.endDate)
                        }
                        className="px-2 py-1 text-xs rounded-lg border border-slate-200"
                      />
                      <input
                        type="date"
                        value={dateFilter.endDate}
                        onChange={(e) =>
                          setCustomDateRange(
                            dateFilter.startDate,
                            e.target.value,
                          )
                        }
                        className="px-2 py-1 text-xs rounded-lg border border-slate-200"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Action Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setQuickOpen((o) => !o);
                  setNotifOpen(false);
                  setProfileOpen(false);
                  setDateMenuOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Quick Action</span>
              </button>

              {quickOpen && (
                <div className="absolute right-0 mt-2 w-64 py-2 rounded-2xl bg-white border border-slate-200 shadow-xl z-40">
                  <div className="px-3.5 py-1.5 text-[11px] font-semibold text-slate-400">
                    Factory Workflows
                  </div>
                  {QUICK_ACTIONS.filter((qa) => !(qa.id==="dispatch" && activeUser.role==="accountant") && canAccessPage(({ purchase: "raw-materials", production: "production", packing: "packing-wages", expense: "expenses", dispatch: "trucks-dispatch", sale: "sales-customers" } as const)[qa.id])).map((qa) => (
                    <button
                      key={qa.id}
                      type="button"
                      onClick={() => {
                        setQuickModal(qa.id);
                        setQuickOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-sky-50/80 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-slate-900">
                        {qa.label}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {qa.desc}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setQuickOpen(false);
                  setProfileOpen(false);
                  setDateMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative p-2 rounded-xl bg-white/85 hover:bg-white border border-sky-900/12 text-slate-700 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono flex items-center justify-center">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-84 sm:w-96 rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden z-40">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                    <span className="text-xs font-semibold text-slate-900">
                      Alerts & Notifications ({unreadNotifications.length}{" "}
                      unread)
                    </span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-xs font-medium text-sky-600 hover:text-sky-800 cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {state.notifications.slice(0, 6).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          navigateTo(n.targetPage, n.targetRecordId || null);
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-sky-50/60 transition-colors cursor-pointer ${
                          !n.read ? "bg-sky-50/35" : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {n.title}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {n.createdAt.slice(5)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                          {n.message}
                        </p>
                      </button>
                    ))}
                  </div>
                  <div className="p-2.5 bg-slate-50 border-t border-slate-100 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        navigateTo("notifications");
                        setNotifOpen(false);
                      }}
                      className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                    >
                      Open Notification Centre
                    </button>
                  </div>
                </div>
              )}
            </div>

            
{/* Profile & Account Menu */}
<div className="relative">
  <button
    type="button"
    onClick={() => {
      setProfileOpen((o) => !o);
      setNotifOpen(false);
      setQuickOpen(false);
      setDateMenuOpen(false);
    }}
    className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-white/85 hover:bg-white border border-sky-900/12 transition-colors cursor-pointer"
  >
    <UserAvatar
      name={activeUser.name}
      avatarUrl={activeUser.avatarUrl}
      sizeClass="w-7 h-7"
    />
    <span className="hidden xl:block text-left">
      <span className="block text-xs font-semibold text-slate-900 leading-none">
        {activeUser.name}
      </span>
      <span className="block text-[10px] text-slate-500 mt-0.5 leading-none">
        {activeUser.roleLabel}
      </span>
    </span>
    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
  </button>

  {profileOpen && (
    <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden z-40">
      <div className="p-3.5 bg-sky-50/60 border-b border-slate-100">
        <div className="text-xs font-bold text-slate-900">
          {activeUser.name}
        </div>
        <div className="text-[11px] text-slate-600">
          {activeUser.roleLabel}
        </div>
        <div className="text-[10px] text-teal-700 mt-1">
          Signed in
        </div>
      </div>

      <div className="p-2 space-y-0.5">
        <button
          type="button"
          onClick={() => {
            navigateTo("users-staff");
            setProfileOpen(false);
          }}
          className="w-full text-left px-3 py-2 rounded-xl text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Manage Staff
        </button>

        <button
          type="button"
          onClick={() => {
            navigateTo("settings");
            setProfileOpen(false);
          }}
          className="w-full text-left px-3 py-2 rounded-xl text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Factory Settings
        </button>
      </div>

      <div className="p-2 bg-slate-50 border-t border-slate-100">
        <button
          type="button"
          onClick={async () => {
            try {
              await logout();
            } catch (error) {
              console.error("Logout failed:", error);
            }
          }}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Log out
        </button>
      </div>
    </div>
  )}
</div>

          </div>
        </header>

        {/* Subtle Illustrative Demo Notice Bar */}
        

        {/* Page Main Body */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
