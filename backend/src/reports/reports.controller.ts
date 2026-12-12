import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { SessionAuthGuard } from '../common/guards/session-auth.guard.js';
import type { DatePreset } from './date-range.util.js';
import { ReportsService } from './reports.service.js';

@ApiTags('Operational & Financial Reports')
@ApiCookieAuth('vertex_session')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('sales-by-customer')
  @RequirePermissions('orders:read')
  @ApiOperation({ summary: 'Customer-wise sales report (JSON or CSV)' })
  async salesByCustomer(
    @Query('preset') preset: DatePreset = 'all',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('format') format?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const data = await this.reportsService.salesByCustomer(
      preset,
      fromDate,
      toDate,
      Number(page),
      Number(limit),
    );
    if (format === 'csv' && res) {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="sales-by-customer.csv"',
      );
      return this.reportsService.toCsv(
        ['Customer Code', 'Customer Name', 'State', 'Orders', 'Total Units', 'Total Sales (INR)'],
        data.allItems.map((r) => [
          r.customerCode,
          r.customerName,
          r.state,
          r.orderCount,
          r.totalUnits,
          r.totalSales,
        ]),
      );
    }
    return { items: data.items, meta: data.meta };
  }

  @Get('sales-by-product')
  @RequirePermissions('orders:read')
  @ApiOperation({ summary: 'Product-wise sales report (JSON or CSV)' })
  async salesByProduct(
    @Query('preset') preset: DatePreset = 'all',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('format') format?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const data = await this.reportsService.salesByProduct(
      preset,
      fromDate,
      toDate,
      Number(page),
      Number(limit),
    );
    if (format === 'csv' && res) {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="sales-by-product.csv"',
      );
      return this.reportsService.toCsv(
        ['SKU', 'Product Name', 'Ordered Qty', 'Dispatched Qty', 'Total Revenue (INR)'],
        data.allItems.map((r) => [
          r.sku,
          r.productName,
          r.orderedQty,
          r.dispatchedQty,
          r.totalRevenue,
        ]),
      );
    }
    return { items: data.items, meta: data.meta };
  }

  @Get('outstanding-invoices')
  @RequirePermissions('invoices:read')
  @ApiOperation({ summary: 'Outstanding invoices report' })
  outstandingInvoices(@Query('page') page = '1', @Query('limit') limit = '20') {
    return this.reportsService.outstandingInvoices(Number(page), Number(limit));
  }

  @Get('gst')
  @RequirePermissions('reports:financial')
  @ApiOperation({ summary: 'Indian GST report (CGST, SGST, IGST) in JSON or CSV' })
  async gstReport(
    @Query('preset') preset: DatePreset = 'all',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('format') format?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const data = await this.reportsService.gstReport(preset, fromDate, toDate);
    if (format === 'csv' && res) {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="gst-report.csv"');
      return this.reportsService.toCsv(
        ['Invoice #', 'Customer', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Grand Total'],
        data.invoices.map((i) => [
          i.invoiceNumber,
          i.customer.name,
          i.customer.gstin ?? '',
          Number(i.taxableAmount),
          Number(i.cgstAmount),
          Number(i.sgstAmount),
          Number(i.igstAmount),
          Number(i.grandTotal),
        ]),
      );
    }
    return data;
  }
}
