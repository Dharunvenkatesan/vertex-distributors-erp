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
import type { Request } from 'express';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { SessionAuthGuard } from '../common/guards/session-auth.guard.js';
import { CreateExpenseDto, UpdateExpenseDto } from './dto/expense.dto.js';
import { ExpensesService } from './expenses.service.js';

@ApiTags('Expenses')
@ApiCookieAuth('vertex_session')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get()
  @RequirePermissions('expenses:read')
  @ApiOperation({ summary: 'List business expenses with pagination and date filters' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('category') category?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.expensesService.findAll({
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      category: category || undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
    });
  }

  @Post()
  @RequirePermissions('expenses:manage')
  @ApiOperation({ summary: 'Record a business expense' })
  create(
    @Body() dto: CreateExpenseDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.expensesService.create(dto, actor.id, req.ip);
  }

  @Patch(':id')
  @RequirePermissions('expenses:manage')
  @ApiOperation({ summary: 'Update a business expense' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateExpenseDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.expensesService.update(id, dto, actor.id, req.ip);
  }
}
