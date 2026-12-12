import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { StockMovementType } from '@prisma/client';
import type { Request } from 'express';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { SessionAuthGuard } from '../common/guards/session-auth.guard.js';
import {
  StockAdjustmentDto,
  StockDispatchDto,
  StockReceiptDto,
} from './dto/inventory.dto.js';
import { InventoryService } from './inventory.service.js';

@ApiTags('Inventory & Stock Movements')
@ApiCookieAuth('vertex_session')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'List stock balances with low-stock and negative-stock alerts' })
  listBalances(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('stockStatus') stockStatus?: 'all' | 'low' | 'negative',
  ) {
    return this.inventoryService.listBalances({
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      search: search || undefined,
      stockStatus: stockStatus || 'all',
    });
  }

  @Get('movements')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'List immutable stock movement ledger' })
  listMovements(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('productId') productId?: string,
    @Query('movementType') movementType?: StockMovementType,
  ) {
    return this.inventoryService.listMovements({
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      productId: productId || undefined,
      movementType: movementType || undefined,
    });
  }

  @Post('receipts')
  @RequirePermissions('inventory:receive')
  @ApiOperation({ summary: 'Record incoming stock receipt' })
  receive(
    @Body() dto: StockReceiptDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.inventoryService.receiveStock(dto, actor.id, req.ip);
  }

  @Post('adjustments')
  @RequirePermissions('inventory:adjust')
  @ApiOperation({ summary: 'Record stock adjustment or damaged goods' })
  adjust(
    @Body() dto: StockAdjustmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.inventoryService.adjustStock(dto, actor.id, req.ip);
  }

  @Post('dispatches')
  @RequirePermissions('inventory:dispatch')
  @ApiOperation({ summary: 'Dispatch stock (allows negative stock with warning)' })
  dispatch(
    @Body() dto: StockDispatchDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.inventoryService.dispatchStock(dto, actor.id, req.ip);
  }
}
