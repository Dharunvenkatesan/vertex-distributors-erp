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
import { CreateTaxRateDto, UpdateTaxRateDto } from './dto/tax-rate.dto.js';
import { UpdateCompanySettingsDto } from './dto/update-settings.dto.js';
import { SettingsService } from './settings.service.js';

@ApiTags('Company Settings & GST Tax Rates')
@ApiCookieAuth('vertex_session')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @RequirePermissions('settings:read')
  @ApiOperation({ summary: 'Get company, GST, and approval threshold settings' })
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Patch()
  @RequirePermissions('settings:manage')
  @ApiOperation({ summary: 'Update company, GST, and approval threshold settings' })
  updateSettings(
    @Body() dto: UpdateCompanySettingsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.settingsService.updateSettings(dto, actor.id, req.ip);
  }

  @Get('tax-rates')
  @RequirePermissions('products:read')
  @ApiOperation({ summary: 'List configured GST tax rates' })
  listTaxRates(@Query('activeOnly') activeOnly?: string) {
    return this.settingsService.listTaxRates(activeOnly === 'true');
  }

  @Post('tax-rates')
  @RequirePermissions('settings:manage')
  @ApiOperation({ summary: 'Create a new GST tax rate' })
  createTaxRate(
    @Body() dto: CreateTaxRateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.settingsService.createTaxRate(dto, actor.id, req.ip);
  }

  @Patch('tax-rates/:id')
  @RequirePermissions('settings:manage')
  @ApiOperation({ summary: 'Update a GST tax rate' })
  updateTaxRate(
    @Param('id') id: string,
    @Body() dto: UpdateTaxRateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.settingsService.updateTaxRate(id, dto, actor.id, req.ip);
  }

  @Delete('tax-rates/:id')
  @RequirePermissions('settings:manage')
  @ApiOperation({ summary: 'Delete an unused GST tax rate' })
  deleteTaxRate(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.settingsService.deleteTaxRate(id, actor.id, req.ip);
  }
}
