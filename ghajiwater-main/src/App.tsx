
import React, { Suspense, lazy } from 'react';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/Modal';
import { QuickActionModals } from './components/ui/QuickActionModals';
import { FactoryProvider, useFactory } from './context/FactoryContext';
import { AuthProvider, useAuth } from './context/AuthContext';

import { LoginPage } from './pages/LoginPage';
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage').then((m) => ({ default: m.ExpensesPage })));
const FinishedStockPage = lazy(() => import('./pages/FinishedStockPage').then((m) => ({ default: m.FinishedStockPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const PackingWagesPage = lazy(() => import('./pages/PackingWagesPage').then((m) => ({ default: m.PackingWagesPage })));
const PettyCashPage = lazy(() => import('./pages/PettyCashPage').then((m) => ({ default: m.PettyCashPage })));
const ProductionPage = lazy(() => import('./pages/ProductionPage').then((m) => ({ default: m.ProductionPage })));
const RawMaterialsPage = lazy(() => import('./pages/RawMaterialsPage').then((m) => ({ default: m.RawMaterialsPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SalesCustomersPage = lazy(() => import('./pages/SalesCustomersPage').then((m) => ({ default: m.SalesCustomersPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const StaffPage = lazy(() => import('./pages/StaffPage').then((m) => ({ default: m.StaffPage })));
const TrucksDispatchPage = lazy(() => import('./pages/TrucksDispatchPage').then((m) => ({ default: m.TrucksDispatchPage })));

const ActiveScreenRouter: React.FC = () => {
  const { currentPage, toasts, dismissToast, canAccessPage } = useFactory();

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'raw-materials':
        return <RawMaterialsPage />;
      case 'production':
        return <ProductionPage />;
      case 'packing-wages':
        return <PackingWagesPage />;
      case 'finished-stock':
        return <FinishedStockPage />;
      case 'expenses':
        return <ExpensesPage />;
      case 'petty-cash':
        return <PettyCashPage />;
      case 'trucks-dispatch':
        return <TrucksDispatchPage />;
      case 'sales-customers':
        return <SalesCustomersPage />;
      case 'reports':
        return <ReportsPage />;
      case 'users-staff':
        return <StaffPage />;
      case 'notifications':
        return <NotificationsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <AppShell>
      <Suspense fallback={<div className="glass-panel rounded-2xl p-8 text-sm text-slate-500">Loading module…</div>}>
        {canAccessPage(currentPage) ? renderPage() : <DashboardPage />}
      </Suspense>
      <QuickActionModals />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </AppShell>
  );
};

// This component decides whether to show the login page or the factory app.
const AppContent: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>
      Checking login...
    </div>;
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <FactoryProvider authenticatedUser={user}>
      <ActiveScreenRouter />
    </FactoryProvider>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
