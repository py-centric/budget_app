import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { applyThemeToDocument, useBudgetStore } from './store/useBudgetStore';
import { AppShell } from './components/AppShell';
import { AppLockGate } from './components/AppLockGate';
import { DashboardPage } from './pages/DashboardPage';
import { LedgerPage } from './pages/LedgerPage';
import { ReportsPage } from './pages/ReportsPage';
import { DebtPayoffPage } from './pages/DebtPayoffPage';
import { BankReconciliationPage } from './pages/BankReconciliationPage';
import { BusinessPage } from './pages/BusinessPage';
import { ClientPortalPage } from './pages/ClientPortalPage';
import { AccountantPortalPage } from './pages/AccountantPortalPage';
import { SettingsPage } from './pages/SettingsPage';
import { SharedWorkspacePage } from './pages/SharedWorkspacePage';
import { useI18n } from './hooks/useI18n';

function RoutedWorkspace() {
  const {
    settings,
    isLocked,
    processDueRecurringInvoices,
    processDueRecurringBills,
    refreshExchangeRates,
  } = useBudgetStore();
  const { t } = useI18n();
  const [openNewTxModal, setOpenNewTxModal] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    applyThemeToDocument(settings);
  }, [settings]);

  useEffect(() => {
    processDueRecurringInvoices();
    processDueRecurringBills();
    void refreshExchangeRates();
  }, [processDueRecurringInvoices, processDueRecurringBills, refreshExchangeRates]);

  if (isLocked && settings.appLock.enabled && settings.appLock.pinHash) {
    return <AppLockGate />;
  }

  const handlePrimaryNewEntry = () => {
    navigate('/ledger');
    setOpenNewTxModal(true);
  };

  return (
    <AppShell
      primaryAction={{
        label: t('nav.newEntry'),
        onClick: handlePrimaryNewEntry,
      }}
    >
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/ledger" element={<LedgerPage externalOpenNewModal={openNewTxModal} onCloseExternalNewModal={() => setOpenNewTxModal(false)} />} />
        <Route path="/workspace" element={<SharedWorkspacePage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/debt" element={<DebtPayoffPage />} />
        <Route path="/reconciliation" element={<BankReconciliationPage />} />
        <Route path="/business" element={<BusinessPage />} />
        <Route path="/portal" element={<ClientPortalPage />} />
        <Route path="/accountant" element={<AccountantPortalPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <RoutedWorkspace />
    </BrowserRouter>
  );
}
