import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InvoiceStatus } from '@prisma/client';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { SessionAuthGuard } from '../common/guards/session-auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';

@ApiTags('Finance Summary')
@ApiCookieAuth('vertex_session')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@Controller('finance')
export class FinanceController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('summary')
  @RequirePermissions('reports:financial')
  @ApiOperation({ summary: 'Get financial KPIs (revenue, payments, receivables, expenses, GST)' })
  async getSummary(
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const dateRange =
      fromDate || toDate
        ? {
            ...(fromDate ? { gte: new Date(fromDate) } : {}),
            ...(toDate ? { lte: new Date(toDate) } : {}),
          }
        : undefined;

    const [invoiceAgg, paymentAgg, expenseAgg] = await this.prisma.$transaction([
      this.prisma.invoice.aggregate({
        where: {
          status: { not: InvoiceStatus.CANCELLED },
          ...(dateRange ? { issueDate: dateRange } : {}),
        },
        _sum: {
          grandTotal: true,
          balanceDue: true,
          cgstAmount: true,
          sgstAmount: true,
          igstAmount: true,
          totalTaxAmount: true,
        },
        _count: { id: true },
      }),
      this.prisma.payment.aggregate({
        where: dateRange ? { paymentDate: dateRange } : undefined,
        _sum: { amount: true },
        _count: { id: true },
      }),
      this.prisma.expense.aggregate({
        where: dateRange ? { expenseDate: dateRange } : undefined,
        _sum: { amount: true },
        _count: { id: true },
      }),
    ]);

    const totalInvoiced = Number(invoiceAgg._sum.grandTotal ?? 0);
    const totalPaymentsReceived = Number(paymentAgg._sum.amount ?? 0);
    const outstandingReceivables = Number(invoiceAgg._sum.balanceDue ?? 0);
    const totalExpenses = Number(expenseAgg._sum.amount ?? 0);

    return {
      totalInvoiced,
      totalPaymentsReceived,
      outstandingReceivables,
      totalExpenses,
      netCashPosition: Math.round((totalPaymentsReceived - totalExpenses) * 100) / 100,
      gstCollected: {
        cgst: Number(invoiceAgg._sum.cgstAmount ?? 0),
        sgst: Number(invoiceAgg._sum.sgstAmount ?? 0),
        igst: Number(invoiceAgg._sum.igstAmount ?? 0),
        total: Number(invoiceAgg._sum.totalTaxAmount ?? 0),
      },
      counts: {
        invoices: invoiceAgg._count.id,
        payments: paymentAgg._count.id,
        expenses: expenseAgg._count.id,
      },
    };
  }
}
