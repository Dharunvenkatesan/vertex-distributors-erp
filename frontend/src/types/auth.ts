export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  roles: string[];
  permissions: string[];
}

export const ROLE_DASHBOARD_MAP: Record<string, string> = {
  ADMIN: '/dashboard/admin',
  MANAGER: '/dashboard/manager',
  SALES: '/dashboard/sales',
  WAREHOUSE: '/dashboard/warehouse',
  ACCOUNTANT: '/dashboard/accountant',
};

export function getDefaultDashboardPath(roles: string[]): string {
  for (const role of ['ADMIN', 'MANAGER', 'SALES', 'WAREHOUSE', 'ACCOUNTANT']) {
    if (roles.includes(role)) {
      return ROLE_DASHBOARD_MAP[role];
    }
  }
  return '/login';
}
