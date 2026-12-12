import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { SessionAuthGuard } from '../common/guards/session-auth.guard.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto.js';
import { RolesService } from './roles.service.js';

@ApiTags('Roles & Permissions')
@ApiCookieAuth('vertex_session')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions('users:read')
  @ApiOperation({ summary: 'List all roles and their assigned permissions' })
  findAllRoles() {
    return this.rolesService.findAllRoles();
  }

  @Get('permissions')
  @RequirePermissions('users:read')
  @ApiOperation({ summary: 'List all available granular permissions' })
  findAllPermissions() {
    return this.rolesService.findAllPermissions();
  }

  @Post()
  @RequirePermissions('users:manage')
  @ApiOperation({ summary: 'Create a custom role with permissions' })
  createRole(
    @Body() dto: CreateRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.rolesService.createRole(dto, actor.id, req.ip);
  }

  @Patch(':id/permissions')
  @RequirePermissions('users:manage')
  @ApiOperation({ summary: 'Update permissions assigned to a role' })
  updatePermissions(
    @Param('id') id: string,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.rolesService.updateRolePermissions(id, dto.permissionKeys, actor.id, req.ip);
  }
}
