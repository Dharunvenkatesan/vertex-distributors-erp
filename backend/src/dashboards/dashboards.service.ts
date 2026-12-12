import { Injectable } from '@nestjs/common';
import { InvoiceStatus, OrderStatus, StockMovementType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  type DatePreset,
  resolveDateRange,
  toPrismaDateFilter,
} from '../reports/date-range.util.js';

@Injectable()
export class DashboardsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAdminDashboard(preset: DatePreset, fromDate?: string, toDate?: string) {
    const range = resolveDateRange(preset, fromDate, toDate);
    const dateFilter = toPrismaDateFilter(range);

    const [
      totalEmployees,
      activeEmployees,
      orderAgg,
      pendingApprovals,
      invoiceAgg,
      paymentAgg,
      expenseAgg,
      totalProducts,
      negativeStockCount,
      lowStockItems,
      recentAuditLogs,
    ] = await this.prisma.$transaction([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.salesOrder.aggregate({
        where: dateFilter ? { createdAt: dateFilter } : undefined,
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      this.prisma.salesOrder.count({ where: { status: OrderStatus.PENDING_APPROVAL } }),
      this.prisma.invoice.aggregate({
        where: {
          status: { not: InvoiceStatus.CANCELLED },
          ...(dateFilter ? { issueDate: dateFilter } : {}),
        },
        _sum: { grandTotal: true, balanceDue: true },
        _count: { id: true },
      }),
      this.prisma.payment.aggregate({
        where: dateFilter ? { paymentDate: dateFilter } : undefined,
        _sum: { amount: true },
      }),
      this.prisma.expense.aggregate({
        where: dateFilter ? { expenseDate: dateFilter } : undefined,
        _sum: { amount: true },
      }),
      this.prisma.product.count({ where: { isActive: true } }),
      this.prisma.inventoryBalance.count({ where: { availableQty: { lt: 0 } } }),
      this.prisma.inventoryBalance.findMany({
        where: { availableQty: { lt: 0 } },
        take: 5,
        include: { product: { select: { sku: true, name: true } } },
      }),
      this.prisma.auditLog.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { firstName: true, lastName: true, employeeCode: true } },
        },
      }),
    ]);

    return {
      kpis: {
        totalEmployees,
        activeEmployees,
        totalOrders: orderAgg._count.id,
        totalSalesValue: Number(orderAgg._sum.totalAmount ?? 0),
        pendingApprovals,
        invoicedAmount: Number(invoiceAgg._sum.grandTotal ?? 0),
        paymentsReceived: Number(paymentAgg._sum.amount ?? 0),
        outstandingReceivables: Number(invoiceAgg._sum.balanceDue ?? 0),
        totalExpenses: Number(expenseAgg._sum.amount ?? 0),
        totalProducts,
        negativeStockCount,
      },
      negativeStockAlerts: lowStockItems.map((b) => ({
        productId: b.productId,
        sku: b.product.sku,
        name: b.product.name,
        availableQty: b.availableQty,
      })),
      recentAuditLogs,
    };
  }

  async getManagerDashboard(preset: DatePreset, fromDate?: string, toDate?: string) {
    const range = resolveDateRange(preset, fromDate, toDate);
    const dateFilter = toPrismaDateFilter(range);

    const [
      pendingApprovalOrders,
      totalOrders,
      confirmedOrders,
      dispatchedOrders,
      orderAgg,
      negativeStockCount,
      activeCustomers,
      topCustomersRaw,
    ] = await this.prisma.$transaction([
      this.prisma.salesOrder.findMany({
        where: { status: OrderStatus.PENDING_APPROVAL },
        take: 10,
        orderBy: { createdAt: 'asc' },
        include: {
          customer: { select: { name: true, code: true } },
          createdBy: { select: { firstName: true, lastName: true } },
        },
      }),
      this.prisma.salesOrder.count({
        where: dateFilter ? { createdAt: dateFilter } : undefined,
      }),
      this.prisma.salesOrder.count({
        where: {
          status: OrderStatus.CONFIRMED,
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
      }),
      this.prisma.salesOrder.count({
        where: {
          status: { in: [OrderStatus.PARTIALLY_DISPATCHED, OrderStatus.DISPATCHED] },
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
      }),
      this.prisma.salesOrder.aggregate({
        where: dateFilter ? { createdAt: dateFilter } : undefined,
        _sum: { totalAmount: true },
      }),
      this.prisma.inventoryBalance.count({ where: { availableQty: { lt: 0 } } }),
      this.prisma.customer.count({ where: { isActive: true } }),
      this.prisma.salesOrder.groupBy({
        by: ['customerId'],
        where: dateFilter ? { createdAt: dateFilter } : undefined,
        _sum: { totalAmount: true },
        _count: { id: true },
        orderBy: { _sum: { totalAmount: 'desc' } },
        take: 5,
      }),
    ]);

    const customerIds = topCustomersRaw.map((c) => c.customerId);
    const customers = await this.prisma.customer.findMany({
      where: { id: { in: customerIds } },
      select: { id: true, name: true, code: true },
    });
    const custMap = new Map(customers.map((c) => [c.id, c]));

    return {
      kpis: {
        pendingApprovals: pendingApprovalOrders.length,
        totalOrders,
        confirmedOrders,
        dispatchedOrders,
        salesPerformance: Number(orderAgg._sum.totalAmount ?? 0),
        negativeStockCount,
        activeCustomers,
      },
      pendingApprovalOrders,
      topCustomers: topCustomersRaw.map((row) => ({
        customerId: row.customerId,
        name: custMap.get(row.customerId)?.name ?? 'Unknown',
        orderCount: row._count.id,
        totalValue: Number(row._sum?.totalAmount ?? 0),
      })),
    };
  }

  async getSalesDashboard(preset: DatePreset, fromDate?: string, toDate?: string) {
    const range = resolveDateRange(preset, fromDate, toDate);
    const dateFilter = toPrismaDateFilter(range);

    const [
      totalOrders,
      pendingOrders,
      confirmedOrders,
      awaitingDispatch,
      itemAgg,
      invoicesCount,
      recentOrders,
      customerSalesRaw,
    ] = await this.prisma.$transaction([
      this.prisma.salesOrder.count({
        where: dateFilter ? { createdAt: dateFilter } : undefined,
      }),
      this.prisma.salesOrder.count({
        where: {
          status: { in: [OrderStatus.DRAFT, OrderStatus.PENDING_APPROVAL] },
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
      }),
      this.prisma.salesOrder.count({
        where: {
          status: OrderStatus.CONFIRMED,
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
      }),
      this.prisma.salesOrder.count({
        where: {
          status: { in: [OrderStatus.CONFIRMED, OrderStatus.PARTIALLY_DISPATCHED] },
        },
      }),
      this.prisma.salesOrderItem.aggregate({
        where: dateFilter ? { salesOrder: { createdAt: dateFilter } } : undefined,
        _sum: { dispatchedQty: true, orderedQty: true },
      }),
      this.prisma.invoice.count({
        where: {
          status: { not: InvoiceStatus.CANCELLED },
          ...(dateFilter ? { issueDate: dateFilter } : {}),
        },
      }),
      this.prisma.salesOrder.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: { customer: { select: { name: true } } },
      }),
      this.prisma.salesOrder.groupBy({
        by: ['customerId'],
        where: dateFilter ? { createdAt: dateFilter } : undefined,
        _sum: { totalAmount: true },
        _count: { id: true },
        orderBy: { _sum: { totalAmount: 'desc' } },
        take: 5,
      }),
    ]);

    const customers = await this.prisma.customer.findMany({
      where: { id: { in: customerSalesRaw.map((c) => c.customerId) } },
      select: { id: true, name: true },
    });
    const custMap = new Map(customers.map((c) => [c.id, c.name]));

    return {
      kpis: {
        totalOrders,
        pendingOrders,
        confirmedOrders,
        awaitingDispatch,
        dispatchedUnits: itemAgg._sum.dispatchedQty ?? 0,
        orderedUnits: itemAgg._sum.orderedQty ?? 0,
        invoicesGenerated: invoicesCount,
      },
      recentOrders,
      customerPerformance: customerSalesRaw.map((r) => ({
        customerId: r.customerId,
        customerName: custMap.get(r.customerId) ?? 'Unknown',
        orders: r._count.id,
        totalSales: Number(r._sum?.totalAmount ?? 0),
      })),
    };
  }

  async getWarehouseDashboard(preset: DatePreset, fromDate?: string, toDate?: string) {
    const range = resolveDateRange(preset, fromDate, toDate);
    const dateFilter = toPrismaDateFilter(range);

    const [
      totalProducts,
      stockAgg,
      negativeBalances,
      recentReceipts,
      recentDispatches,
      recentAdjustments,
      recentMovements,
    ] = await this.prisma.$transaction([
      this.prisma.product.count({ where: { isActive: true } }),
      this.prisma.inventoryBalance.aggregate({
        _sum: { availableQty: true },
      }),
      this.prisma.inventoryBalance.findMany({
        where: { availableQty: { lt: 0 } },
        include: { product: { select: { sku: true, name: true } } },
      }),
      this.prisma.stockMovement.count({
        where: {
          movementType: {
            in: [
              StockMovementType.PURCHASE_RECEIPT,
              StockMovementType.OPENING_STOCK,
              StockMovementType.RETURN_IN,
            ],
          },
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
      }),
      this.prisma.stockMovement.count({
        where: {
          movementType: StockMovementType.SALES_DISPATCH,
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
      }),
      this.prisma.stockMovement.count({
        where: {
          movementType: {
            in: [
              StockMovementType.DAMAGED,
              StockMovementType.ADJUSTMENT_IN,
              StockMovementType.ADJUSTMENT_OUT,
            ],
          },
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
      }),
      this.prisma.stockMovement.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          product: { select: { sku: true, name: true } },
          performedBy: { select: { firstName: true, lastName: true } },
        },
      }),
    ]);

    return {
      kpis: {
        totalProducts,
        totalAvailableUnits: stockAgg._sum.availableQty ?? 0,
        negativeStockCount: negativeBalances.length,
        recentReceipts,
        recentDispatches,
        recentAdjustments,
      },
      negativeStockAlerts: negativeBalances.map((b) => ({
        productId: b.productId,
        sku: b.product.sku,
        name: b.product.name,
        availableQty: b.availableQty,
      })),
      recentMovements,
    };
  }

  async getAccountantDashboard(preset: DatePreset, fromDate?: string, toDate?: string) {
    const range = resolveDateRange(preset, fromDate, toDate);
    const dateFilter = toPrismaDateFilter(range);

    const [
      invoiceAgg,
      paymentAgg,
      expenseAgg,
      unpaidCount,
      partiallyPaidCount,
      outstandingInvoices,
    ] = await this.prisma.$transaction([
      this.prisma.invoice.aggregate({
        where: {
          status: { not: InvoiceStatus.CANCELLED },
          ...(dateFilter ? { issueDate: dateFilter } : {}),
        },
        _sum: {
          grandTotal: true,
          balanceDue: true,
          cgstAmount: true,
          sgstAmount: true,
          igstAmount: true,
          totalTaxAmount: true,
        },
      }),
      this.prisma.payment.aggregate({
        where: dateFilter ? { paymentDate: dateFilter } : undefined,
        _sum: { amount: true },
      }),
      this.prisma.expense.aggregate({
        where: dateFilter ? { expenseDate: dateFilter } : undefined,
        _sum: { amount: true },
      }),
      this.prisma.invoice.count({ where: { status: InvoiceStatus.ISSUED } }),
      this.prisma.invoice.count({ where: { status: InvoiceStatus.PARTIALLY_PAID } }),
      this.prisma.invoice.findMany({
        where: { status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] } },
        take: 10,
        orderBy: { dueDate: 'asc' },
        include: { customer: { select: { name: true } } },
      }),
    ]);

    return {
      kpis: {
        totalInvoiced: Number(invoiceAgg._sum.grandTotal ?? 0),
        paymentsReceived: Number(paymentAgg._sum.amount ?? 0),
        outstandingReceivables: Number(invoiceAgg._sum.balanceDue ?? 0),
        unpaidInvoices: unpaidCount,
        partiallyPaidInvoices: partiallyPaidCount,
        totalExpenses: Number(expenseAgg._sum.amount ?? 0),
      },
      gstSummary: {
        cgst: Number(invoiceAgg._sum.cgstAmount ?? 0),
        sgst: Number(invoiceAgg._sum.sgstAmount ?? 0),
        igst: Number(invoiceAgg._sum.igstAmount ?? 0),
        totalTax: Number(invoiceAgg._sum.totalTaxAmount ?? 0),
      },
      outstandingInvoices,
    };
  }
}
