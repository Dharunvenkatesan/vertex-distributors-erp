import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AccountantDashboard } from '@/dashboards/accountant/AccountantDashboard';
import { AdminDashboard } from '@/dashboards/admin/AdminDashboard';
import { ManagerDashboard } from '@/dashboards/manager/ManagerDashboard';
import { SalesDashboard } from '@/dashboards/sales/SalesDashboard';
import { WarehouseDashboard } from '@/dashboards/warehouse/WarehouseDashboard';
import { AuditLogsPage } from '@/features/audit-logs/AuditLogsPage';
import { AuthProvider, useAuth } from '@/features/auth/AuthContext';
import { CustomersPage } from '@/features/customers/CustomersPage';
import { ExpensesPage } from '@/features/expenses/ExpensesPage';
import { FinanceSummaryPage } from '@/features/finance/FinanceSummaryPage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { InvoicesPage } from '@/features/invoices/InvoicesPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { InventoryPage } from '@/features/inventory/InventoryPage';
import { OrderDetailPage } from '@/features/orders/OrderDetailPage';
import { OrdersPage } from '@/features/orders/OrdersPage';
import { ProductsPage } from '@/features/products/ProductsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { RolesPermissionsPage } from '@/features/roles/RolesPermissionsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { SuppliersPage } from '@/features/suppliers/SuppliersPage';
import { EmployeesPage } from '@/features/users/EmployeesPage';
import { AppLayout } from '@/layouts/AppLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { getDefaultDashboardPath } from '@/types/auth';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RootRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getDefaultDashboardPath(user.roles)} replace />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Authenticated routes inside shared Enterprise AppLayout */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                  <Route path="/dashboard/admin" element={<AdminDashboard />} />
                  <Route path="/admin/users" element={<EmployeesPage />} />
                  <Route path="/admin/roles" element={<RolesPermissionsPage />} />
                  <Route path="/admin/audit-logs" element={<AuditLogsPage />} />
                  <Route path="/admin/settings" element={<SettingsPage />} />
                </Route>

                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/suppliers" element={<SuppliersPage />} />
                <Route path="/products" element={<ProductsPage />} />
                <Route path="/inventory" element={<InventoryPage />} />
                <Route path="/orders" element={<OrdersPage />} />
                <Route path="/orders/:id" element={<OrderDetailPage />} />
                <Route path="/invoices" element={<InvoicesPage />} />
                <Route path="/expenses" element={<ExpensesPage />} />
                <Route path="/finance" element={<FinanceSummaryPage />} />
                <Route path="/reports" element={<ReportsPage />} />

                <Route element={<ProtectedRoute allowedRoles={['MANAGER']} />}>
                  <Route path="/dashboard/manager" element={<ManagerDashboard />} />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={['SALES']} />}>
                  <Route path="/dashboard/sales" element={<SalesDashboard />} />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={['WAREHOUSE']} />}>
                  <Route path="/dashboard/warehouse" element={<WarehouseDashboard />} />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={['ACCOUNTANT']} />}>
                  <Route path="/dashboard/accountant" element={<AccountantDashboard />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
