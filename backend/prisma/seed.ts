import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PERMISSIONS = [
  // Administration & Settings
  { key: 'users:read', resource: 'users', action: 'read', description: 'View employee accounts' },
  { key: 'users:manage', resource: 'users', action: 'manage', description: 'Create, edit, and deactivate employees' },
  { key: 'settings:read', resource: 'settings', action: 'read', description: 'View company and GST settings' },
  { key: 'settings:manage', resource: 'settings', action: 'manage', description: 'Update company, GST, and approval settings' },
  { key: 'audit:read', resource: 'audit', action: 'read', description: 'View system audit logs' },

  // Business Partners & Catalog
  { key: 'customers:read', resource: 'customers', action: 'read', description: 'View customers' },
  { key: 'customers:manage', resource: 'customers', action: 'manage', description: 'Create and edit customers' },
  { key: 'suppliers:read', resource: 'suppliers', action: 'read', description: 'View suppliers' },
  { key: 'suppliers:manage', resource: 'suppliers', action: 'manage', description: 'Create and edit suppliers' },
  { key: 'products:read', resource: 'products', action: 'read', description: 'View products and categories' },
  { key: 'products:manage', resource: 'products', action: 'manage', description: 'Create and edit products and categories' },

  // Inventory & Warehouse
  { key: 'inventory:read', resource: 'inventory', action: 'read', description: 'View stock balances and movements' },
  { key: 'inventory:receive', resource: 'inventory', action: 'receive', description: 'Record incoming stock receipts' },
  { key: 'inventory:adjust', resource: 'inventory', action: 'adjust', description: 'Record stock adjustments and damaged goods' },
  { key: 'inventory:dispatch', resource: 'inventory', action: 'dispatch', description: 'Dispatch confirmed sales orders' },

  // Sales & Orders
  { key: 'orders:read', resource: 'orders', action: 'read', description: 'View sales orders' },
  { key: 'orders:create', resource: 'orders', action: 'create', description: 'Create and edit draft sales orders' },
  { key: 'orders:approve', resource: 'orders', action: 'approve', description: 'Approve or reject sales orders above threshold' },

  // Finance
  { key: 'invoices:read', resource: 'invoices', action: 'read', description: 'View GST invoices' },
  { key: 'invoices:create', resource: 'invoices', action: 'create', description: 'Generate invoices from confirmed orders' },
  { key: 'payments:read', resource: 'payments', action: 'read', description: 'View customer payments' },
  { key: 'payments:record', resource: 'payments', action: 'record', description: 'Record full or partial customer payments' },
  { key: 'expenses:read', resource: 'expenses', action: 'read', description: 'View business expenses' },
  { key: 'expenses:manage', resource: 'expenses', action: 'manage', description: 'Record and edit business expenses' },

  // Reports
  { key: 'reports:operational', resource: 'reports', action: 'operational', description: 'View operational and inventory reports' },
  { key: 'reports:financial', resource: 'reports', action: 'financial', description: 'View financial and GST reports' },
] as const;

const ROLE_PERMISSION_MAP: Record<string, string[]> = {
  ADMIN: PERMISSIONS.map((p) => p.key),
  MANAGER: [
    'users:read',
    'settings:read',
    'customers:read',
    'customers:manage',
    'suppliers:read',
    'suppliers:manage',
    'products:read',
    'products:manage',
    'inventory:read',
    'orders:read',
    'orders:approve',
    'invoices:read',
    'payments:read',
    'expenses:read',
    'reports:operational',
  ],
  SALES: [
    'customers:read',
    'customers:manage',
    'products:read',
    'inventory:read',
    'orders:read',
    'orders:create',
    'invoices:read',
    'invoices:create',
    'payments:read',
  ],
  WAREHOUSE: [
    'products:read',
    'inventory:read',
    'inventory:receive',
    'inventory:adjust',
    'inventory:dispatch',
    'orders:read',
  ],
  ACCOUNTANT: [
    'customers:read',
    'suppliers:read',
    'orders:read',
    'invoices:read',
    'invoices:create',
    'payments:read',
    'payments:record',
    'expenses:read',
    'expenses:manage',
    'reports:financial',
  ],
};

async function main() {
  console.log('Seeding Vertex Distributors ERP database...');

  // 1. Upsert Permissions
  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      update: {
        resource: perm.resource,
        action: perm.action,
        description: perm.description,
      },
      create: perm,
    });
  }

  const allPermissions = await prisma.permission.findMany();
  const permByKey = new Map(allPermissions.map((p) => [p.key, p.id]));

  // 2. Upsert Roles & RolePermissions
  for (const [roleName, permKeys] of Object.entries(ROLE_PERMISSION_MAP)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: { isSystem: true },
      create: {
        name: roleName,
        description: `${roleName} role`,
        isSystem: true,
      },
    });

    await prisma.rolePermission.createMany({
      data: permKeys
        .map((key) => permByKey.get(key))
        .filter((id): id is string => Boolean(id))
        .map((permissionId) => ({
          roleId: role.id,
          permissionId,
        })),
      skipDuplicates: true,
    });
  }

  // 3. Seed CompanySettings (only if none exists)
  const existingSettings = await prisma.companySettings.findFirst();
  if (!existingSettings) {
    await prisma.companySettings.create({
      data: {
        companyName: 'Vertex Distributors',
        legalName: 'Vertex Distributors Pvt. Ltd.',
        gstin: '27AABCV1234F1Z5',
        stateCode: '27',
        stateName: 'Maharashtra',
        address: 'Plot 42, MIDC Industrial Area, Andheri East',
        city: 'Mumbai',
        pincode: '400093',
        phone: '+91 22 4000 1234',
        email: 'info@vertexdistributors.in',
        currencyCode: 'INR',
        currencySymbol: '₹',
        approvalUnitThreshold: 50,
        invoicePrefix: 'INV',
        financialYearLabel: '2026-27',
        nextInvoiceSeq: 1,
        resetTokenExpiryMinutes: 15,
      },
    });
  }

  // 4. Seed Default Warehouse (Single warehouse for v1)
  await prisma.warehouse.upsert({
    where: { code: 'WH-MAIN' },
    update: {},
    create: {
      code: 'WH-MAIN',
      name: 'Main Warehouse (Mumbai)',
      address: 'Plot 42, MIDC Industrial Area, Andheri East',
      city: 'Mumbai',
      stateCode: '27',
      isDefault: true,
      isActive: true,
    },
  });

  // 5. Seed Indian GST Tax Rates
  const taxRates = [
    { name: 'GST 0%', ratePercent: 0 },
    { name: 'GST 5%', ratePercent: 5 },
    { name: 'GST 12%', ratePercent: 12 },
    { name: 'GST 18%', ratePercent: 18 },
    { name: 'GST 28%', ratePercent: 28 },
  ];
  for (const rate of taxRates) {
    await prisma.taxRate.upsert({
      where: { name: rate.name },
      update: {},
      create: rate,
    });
  }

  // 6. Seed Units of Measurement & Categories
  const units = [
    { name: 'Piece', symbol: 'pcs' },
    { name: 'Kilogram', symbol: 'kg' },
    { name: 'Box', symbol: 'box' },
    { name: 'Litre', symbol: 'ltr' },
  ];
  for (const unit of units) {
    await prisma.unitOfMeasurement.upsert({
      where: { symbol: unit.symbol },
      update: {},
      create: unit,
    });
  }

  const categories = [
    { name: 'Industrial Hardware', description: 'Fasteners, bearings, and tools' },
    { name: 'Electrical Supplies', description: 'Cables, switches, and panels' },
    { name: 'Packaging Materials', description: 'Cartons, tapes, and wraps' },
  ];
  for (const cat of categories) {
    await prisma.category.upsert({
      where: { name: cat.name },
      update: {},
      create: cat,
    });
  }

  // 7. Seed Development Employee Accounts (Safe upsert, never overwrites existing passwords)
  if (process.env.NODE_ENV !== 'production') {
    const devPasswordHash = await bcrypt.hash('Password@123', 10);
    const devUsers = [
      {
        email: 'admin@vertex.local',
        firstName: 'Aarav',
        lastName: 'Mehta',
        employeeCode: 'EMP-001',
        department: 'Executive',
        designation: 'Managing Director',
        roleName: 'ADMIN',
      },
      {
        email: 'manager@vertex.local',
        firstName: 'Priya',
        lastName: 'Sharma',
        employeeCode: 'EMP-002',
        department: 'Operations',
        designation: 'Operations Manager',
        roleName: 'MANAGER',
      },
      {
        email: 'sales@vertex.local',
        firstName: 'Rohan',
        lastName: 'Kapoor',
        employeeCode: 'EMP-003',
        department: 'Sales',
        designation: 'Senior Sales Executive',
        roleName: 'SALES',
      },
      {
        email: 'warehouse@vertex.local',
        firstName: 'Vikram',
        lastName: 'Nair',
        employeeCode: 'EMP-004',
        department: 'Warehouse',
        designation: 'Warehouse Supervisor',
        roleName: 'WAREHOUSE',
      },
      {
        email: 'dharunvenkatesan6@gmail.com',
        firstName: 'Neha',
        lastName: 'Joshi',
        employeeCode: 'EMP-005',
        department: 'Finance',
        designation: 'Senior Accountant',
        roleName: 'ACCOUNTANT',
      },
    ];

    for (const u of devUsers) {
      const user = await prisma.user.upsert({
        where: { email: u.email },
        update: {},
        create: {
          email: u.email,
          passwordHash: devPasswordHash,
          firstName: u.firstName,
          lastName: u.lastName,
          employeeCode: u.employeeCode,
          department: u.department,
          designation: u.designation,
          isActive: true,
        },
      });

      const role = await prisma.role.findUnique({ where: { name: u.roleName } });
      if (role) {
        await prisma.userRole.upsert({
          where: { userId_roleId: { userId: user.id, roleId: role.id } },
          update: {},
          create: { userId: user.id, roleId: role.id },
        });
      }
    }
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
