import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { SessionAuthGuard } from '../common/guards/session-auth.guard.js';
import type { DatePreset } from '../reports/date-range.util.js';
import { DashboardsService } from './dashboards.service.js';

@ApiTags('Role Dashboards')
@ApiCookieAuth('vertex_session')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@Controller('dashboards')
export class DashboardsController {
  constructor(private readonly dashboardsService: DashboardsService) {}

  @Get('admin')
  @RequirePermissions('users:read', 'audit:read')
  @ApiOperation({ summary: 'Admin dashboard KPIs, negative stock alerts, and audit activity' })
  getAdmin(
    @Query('preset') preset: DatePreset = 'all',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.dashboardsService.getAdminDashboard(preset, fromDate, toDate);
  }

  @Get('manager')
  @RequirePermissions('orders:read', 'reports:operational')
  @ApiOperation({ summary: 'Manager dashboard KPIs, pending approvals, and customer activity' })
  getManager(
    @Query('preset') preset: DatePreset = 'all',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.dashboardsService.getManagerDashboard(preset, fromDate, toDate);
  }

  @Get('sales')
  @RequirePermissions('orders:read')
  @ApiOperation({ summary: 'Sales dashboard KPIs and customer-wise sales performance' })
  getSales(
    @Query('preset') preset: DatePreset = 'all',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.dashboardsService.getSalesDashboard(preset, fromDate, toDate);
  }

  @Get('warehouse')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Warehouse dashboard KPIs, negative stock alerts, and movements' })
  getWarehouse(
    @Query('preset') preset: DatePreset = 'all',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.dashboardsService.getWarehouseDashboard(preset, fromDate, toDate);
  }

  @Get('accountant')
  @RequirePermissions('reports:financial')
  @ApiOperation({ summary: 'Accountant dashboard KPIs, receivables, expenses, and GST summary' })
  getAccountant(
    @Query('preset') preset: DatePreset = 'all',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.dashboardsService.getAccountantDashboard(preset, fromDate, toDate);
  }
}
