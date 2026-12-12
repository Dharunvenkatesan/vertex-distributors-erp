import { Injectable } from '@nestjs/common';
import { InvoiceStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  type DatePreset,
  resolveDateRange,
  toPrismaDateFilter,
} from './date-range.util.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  toCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
    const escape = (val: string | number | null | undefined) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
      '\n',
    );
  }

  async salesByCustomer(
    preset: DatePreset,
    fromDate?: string,
    toDate?: string,
    page = 1,
    limit = 20,
  ) {
    const dateFilter = toPrismaDateFilter(resolveDateRange(preset, fromDate, toDate));
    const grouped = await this.prisma.salesOrder.groupBy({
      by: ['customerId'],
      where: dateFilter ? { createdAt: dateFilter } : undefined,
      _sum: { totalAmount: true, totalUnits: true },
      _count: { id: true },
      orderBy: { _sum: { totalAmount: 'desc' } },
    });

    const customers = await this.prisma.customer.findMany({
      where: { id: { in: grouped.map((g) => g.customerId) } },
      select: { id: true, code: true, name: true, billingStateName: true },
    });
    const map = new Map(customers.map((c) => [c.id, c]));

    const allRows = grouped.map((g) => ({
      customerId: g.customerId,
      customerCode: map.get(g.customerId)?.code ?? '',
      customerName: map.get(g.customerId)?.name ?? 'Unknown',
      state: map.get(g.customerId)?.billingStateName ?? '',
      orderCount: g._count.id,
      totalUnits: g._sum.totalUnits ?? 0,
      totalSales: Number(g._sum.totalAmount ?? 0),
    }));

    const start = (page - 1) * limit;
    return {
      items: allRows.slice(start, start + limit),
      allItems: allRows,
      meta: {
        page,
        limit,
        total: allRows.length,
        totalPages: Math.ceil(allRows.length / limit) || 1,
      },
    };
  }

  async salesByProduct(
    preset: DatePreset,
    fromDate?: string,
    toDate?: string,
    page = 1,
    limit = 20,
  ) {
    const dateFilter = toPrismaDateFilter(resolveDateRange(preset, fromDate, toDate));
    const grouped = await this.prisma.salesOrderItem.groupBy({
      by: ['productId'],
      where: dateFilter ? { salesOrder: { createdAt: dateFilter } } : undefined,
      _sum: { orderedQty: true, dispatchedQty: true, lineTotal: true },
      orderBy: { _sum: { lineTotal: 'desc' } },
    });

    const products = await this.prisma.product.findMany({
      where: { id: { in: grouped.map((g) => g.productId) } },
      select: { id: true, sku: true, name: true },
    });
    const map = new Map(products.map((p) => [p.id, p]));

    const allRows = grouped.map((g) => ({
      productId: g.productId,
      sku: map.get(g.productId)?.sku ?? '',
      productName: map.get(g.productId)?.name ?? 'Unknown',
      orderedQty: g._sum.orderedQty ?? 0,
      dispatchedQty: g._sum.dispatchedQty ?? 0,
      totalRevenue: Number(g._sum.lineTotal ?? 0),
    }));

    const start = (page - 1) * limit;
    return {
      items: allRows.slice(start, start + limit),
      allItems: allRows,
      meta: {
        page,
        limit,
        total: allRows.length,
        totalPages: Math.ceil(allRows.length / limit) || 1,
      },
    };
  }

  async outstandingInvoices(page = 1, limit = 20) {
    const where = { status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] } };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.invoice.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { dueDate: 'asc' },
        include: {
          customer: { select: { code: true, name: true } },
          salesOrder: { select: { orderNumber: true } },
        },
      }),
      this.prisma.invoice.count({ where }),
    ]);

    return {
      items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async gstReport(preset: DatePreset, fromDate?: string, toDate?: string) {
    const dateFilter = toPrismaDateFilter(resolveDateRange(preset, fromDate, toDate));
    const where = {
      status: { not: InvoiceStatus.CANCELLED },
      ...(dateFilter ? { issueDate: dateFilter } : {}),
    };

    const [agg, invoices] = await this.prisma.$transaction([
      this.prisma.invoice.aggregate({
        where,
        _sum: {
          taxableAmount: true,
          cgstAmount: true,
          sgstAmount: true,
          igstAmount: true,
          totalTaxAmount: true,
          grandTotal: true,
        },
        _count: { id: true },
      }),
      this.prisma.invoice.findMany({
        where,
        take: 100,
        orderBy: { issueDate: 'desc' },
        include: { customer: { select: { name: true, gstin: true } } },
      }),
    ]);

    return {
      totals: {
        invoiceCount: agg._count.id,
        taxableAmount: Number(agg._sum.taxableAmount ?? 0),
        cgstAmount: Number(agg._sum.cgstAmount ?? 0),
        sgstAmount: Number(agg._sum.sgstAmount ?? 0),
        igstAmount: Number(agg._sum.igstAmount ?? 0),
        totalTaxAmount: Number(agg._sum.totalTaxAmount ?? 0),
        grandTotal: Number(agg._sum.grandTotal ?? 0),
      },
      invoices,
    };
  }
}
