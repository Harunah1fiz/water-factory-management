
import React from 'react';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/Modal';
import { QuickActionModals } from './components/ui/QuickActionModals';
import { FactoryProvider, useFactory } from './context/FactoryContext';
import { AuthProvider, useAuth } from './context/AuthContext';

import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { FinishedStockPage } from './pages/FinishedStockPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PackingWagesPage } from './pages/PackingWagesPage';
import { PettyCashPage } from './pages/PettyCashPage';
import { ProductionPage } from './pages/ProductionPage';
import { RawMaterialsPage } from './pages/RawMaterialsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SalesCustomersPage } from './pages/SalesCustomersPage';
import { SettingsPage } from './pages/SettingsPage';
import { StaffPage } from './pages/StaffPage';
import { TrucksDispatchPage } from './pages/TrucksDispatchPage';

const ActiveScreenRouter: React.FC = () => {
  const { currentPage, toasts, dismissToast } = useFactory();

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
      {renderPage()}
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
