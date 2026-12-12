import {
  Body,
  Controller,
  Delete,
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
import { CustomersService } from './customers.service.js';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto.js';

@ApiTags('Customers')
@ApiCookieAuth('vertex_session')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  @RequirePermissions('customers:read')
  @ApiOperation({ summary: 'List customers with pagination, search, filter, and sorting' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('isActive') isActive?: string,
    @Query('sortBy') sortBy?: 'name' | 'code' | 'createdAt',
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.customersService.findAll({
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      search: search || undefined,
      isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined,
      sortBy,
      sortOrder,
    });
  }

  @Get(':id')
  @RequirePermissions('customers:read')
  @ApiOperation({ summary: 'Get customer details' })
  findOne(@Param('id') id: string) {
    return this.customersService.findOne(id);
  }

  @Post()
  @RequirePermissions('customers:manage')
  @ApiOperation({ summary: 'Create a new customer' })
  create(
    @Body() dto: CreateCustomerDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.customersService.create(dto, actor.id, req.ip);
  }

  @Patch(':id')
  @RequirePermissions('customers:manage')
  @ApiOperation({ summary: 'Update customer details' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.customersService.update(id, dto, actor.id, req.ip);
  }

  @Patch(':id/deactivate')
  @RequirePermissions('customers:manage')
  @ApiOperation({ summary: 'Deactivate customer' })
  deactivate(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.customersService.setActive(id, false, actor.id, req.ip);
  }

  @Patch(':id/activate')
  @RequirePermissions('customers:manage')
  @ApiOperation({ summary: 'Activate customer' })
  activate(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.customersService.setActive(id, true, actor.id, req.ip);
  }

  @Delete(':id')
  @RequirePermissions('customers:manage')
  @ApiOperation({ summary: 'Delete customer (only if no linked transactions exist)' })
  remove(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.customersService.remove(id, actor.id, req.ip);
  }
}
