import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './app/Layout.js';
import { AdminPage } from './modules/admin/AdminPage.js';
import { LoginPage } from './modules/auth/LoginPage.js';
import { CashPage } from './modules/cash/CashPage.js';
import { DashboardPage } from './modules/dashboard/DashboardPage.js';
import { InventoryPage } from './modules/inventory/InventoryPage.js';
import { SalesPage } from './modules/sales/SalesPage.js';
import { VeterinaryPage } from './modules/veterinary/VeterinaryPage.js';
import { AuthProvider, useAuth } from './shared/auth-context.js';
import { SalesDraftProvider } from './shared/sales-draft-context.js';

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>Cargando VetGestión...</div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/veterinary" element={<VeterinaryPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/sales" element={<SalesPage />} />
        <Route path="/cash" element={<CashPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SalesDraftProvider>
          <AppRoutes />
        </SalesDraftProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
