import {
  BarChart3,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { getDefaultDashboardPath } from '@/types/auth';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  requiredPermission?: string;
}

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();

  const dashboardPath = user ? getDefaultDashboardPath(user.roles) : '/login';

  const navItems: NavItem[] = [
    { label: 'Dashboard', to: dashboardPath, icon: LayoutDashboard },
    {
      label: 'Customers',
      to: '/customers',
      icon: Building2,
      requiredPermission: 'customers:read',
    },
    {
      label: 'Suppliers',
      to: '/suppliers',
      icon: Truck,
      requiredPermission: 'suppliers:read',
    },
    {
      label: 'Products',
      to: '/products',
      icon: Package,
      requiredPermission: 'products:read',
    },
    {
      label: 'Inventory',
      to: '/inventory',
      icon: Warehouse,
      requiredPermission: 'inventory:read',
    },
    {
      label: 'Sales Orders',
      to: '/orders',
      icon: ShoppingCart,
      requiredPermission: 'orders:read',
    },
    {
      label: 'Invoices',
      to: '/invoices',
      icon: FileText,
      requiredPermission: 'invoices:read',
    },
    {
      label: 'Expenses',
      to: '/expenses',
      icon: Receipt,
      requiredPermission: 'expenses:read',
    },
    {
      label: 'Finance Reports',
      to: '/finance',
      icon: BarChart3,
      requiredPermission: 'reports:financial',
    },
    {
      label: 'Business Reports',
      to: '/reports',
      icon: BarChart3,
      requiredPermission: 'orders:read',
    },
    {
      label: 'Employees',
      to: '/admin/users',
      icon: Users,
      requiredPermission: 'users:read',
    },
    {
      label: 'Roles & Permissions',
      to: '/admin/roles',
      icon: ShieldCheck,
      requiredPermission: 'users:manage',
    },
    {
      label: 'Audit Logs',
      to: '/admin/audit-logs',
      icon: ClipboardList,
      requiredPermission: 'audit:read',
    },
    {
      label: 'Company Settings',
      to: '/admin/settings',
      icon: Settings,
      requiredPermission: 'settings:read',
    },
  ];

  const visibleItems = navItems.filter(
    (item) => !item.requiredPermission || hasPermission(item.requiredPermission),
  );

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-[#101D35] text-white transition-all duration-200 lg:static ${
          collapsed ? 'w-16' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-xs font-bold text-white">
              VD
            </div>
            {!collapsed && (
              <div className="truncate">
                <p className="text-sm font-semibold leading-tight">Vertex ERP</p>
                <p className="text-[11px] text-slate-400">Distributors</p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:block"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
                title={collapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* Logout Footer */}
        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            title={collapsed ? 'Logout' : undefined}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
