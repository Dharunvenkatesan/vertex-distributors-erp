import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ApprovalStatus, OrderStatus } from '@prisma/client';
import type { Request } from 'express';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { SessionAuthGuard } from '../common/guards/session-auth.guard.js';
import {
  CreateOrderDto,
  DispatchOrderDto,
  RejectOrderDto,
  UpdateDraftOrderDto,
} from './dto/order.dto.js';
import { OrdersService } from './orders.service.js';

@ApiTags('Sales & Orders')
@ApiCookieAuth('vertex_session')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @RequirePermissions('orders:read')
  @ApiOperation({ summary: 'List sales orders with pagination and filters' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: OrderStatus,
    @Query('approvalStatus') approvalStatus?: ApprovalStatus,
  ) {
    return this.ordersService.findAll({
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      search: search || undefined,
      status: status || undefined,
      approvalStatus: approvalStatus || undefined,
    });
  }

  @Get(':id')
  @RequirePermissions('orders:read')
  @ApiOperation({ summary: 'Get sales order details and status history' })
  findOne(@Param('id') id: string) {
    return this.ordersService.findOne(id);
  }

  @Post()
  @RequirePermissions('orders:create')
  @ApiOperation({ summary: 'Create a sales order (draft or submitted)' })
  create(
    @Body() dto: CreateOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.ordersService.create(dto, actor.id, req.ip);
  }

  @Patch(':id')
  @RequirePermissions('orders:create')
  @ApiOperation({ summary: 'Edit a DRAFT sales order' })
  updateDraft(
    @Param('id') id: string,
    @Body() dto: UpdateDraftOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.ordersService.updateDraft(id, dto, actor.id, req.ip);
  }

  @Post(':id/submit')
  @RequirePermissions('orders:create')
  @ApiOperation({ summary: 'Submit DRAFT order (evaluates approval threshold)' })
  submit(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.ordersService.submitOrder(id, actor.id, req.ip);
  }

  @Post(':id/approve')
  @RequirePermissions('orders:approve')
  @ApiOperation({ summary: 'Manager approves a PENDING_APPROVAL order' })
  approve(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.ordersService.approveOrder(id, actor.id, req.ip);
  }

  @Post(':id/reject')
  @RequirePermissions('orders:approve')
  @ApiOperation({ summary: 'Manager rejects a PENDING_APPROVAL order with reason' })
  reject(
    @Param('id') id: string,
    @Body() dto: RejectOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.ordersService.rejectOrder(id, dto.reason, actor.id, req.ip);
  }

  @Post(':id/dispatch')
  @RequirePermissions('inventory:dispatch')
  @ApiOperation({ summary: 'Warehouse dispatches confirmed order (updates inventory ledger)' })
  dispatch(
    @Param('id') id: string,
    @Body() dto: DispatchOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.ordersService.dispatchOrder(id, dto, actor.id, req.ip);
  }

  @Post(':id/cancel')
  @RequirePermissions('orders:create')
  @ApiOperation({ summary: 'Cancel an order before dispatch' })
  cancel(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.ordersService.cancelOrder(id, actor.id, req.ip);
  }
}
