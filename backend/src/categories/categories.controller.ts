import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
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
import { CategoriesService } from './categories.service.js';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto.js';

@ApiTags('Categories & Units')
@ApiCookieAuth('vertex_session')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @RequirePermissions('products:read')
  @ApiOperation({ summary: 'List all product categories' })
  findAll() {
    return this.categoriesService.findAll();
  }

  @Get('units')
  @RequirePermissions('products:read')
  @ApiOperation({ summary: 'List units of measurement' })
  findUnits() {
    return this.categoriesService.findUnits();
  }

  @Post()
  @RequirePermissions('products:manage')
  create(
    @Body() dto: CreateCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.categoriesService.create(dto, actor.id, req.ip);
  }

  @Patch(':id')
  @RequirePermissions('products:manage')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.categoriesService.update(id, dto, actor.id, req.ip);
  }

  @Delete(':id')
  @RequirePermissions('products:manage')
  remove(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.categoriesService.remove(id, actor.id, req.ip);
  }
}
