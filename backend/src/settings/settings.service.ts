import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTaxRateDto, UpdateTaxRateDto } from './dto/tax-rate.dto.js';
import type { UpdateCompanySettingsDto } from './dto/update-settings.dto.js';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async getSettings() {
    const settings = await this.prisma.companySettings.findFirst();
    if (!settings) {
      throw new NotFoundException('Company settings not initialized');
    }
    return settings;
  }

  async updateSettings(
    dto: UpdateCompanySettingsDto,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.getSettings();
    const updated = await this.prisma.companySettings.update({
      where: { id: existing.id },
      data: dto,
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'SETTINGS_UPDATED',
      entityType: 'CompanySettings',
      entityId: existing.id,
      beforeData: {
        approvalUnitThreshold: existing.approvalUnitThreshold,
        gstin: existing.gstin,
        stateCode: existing.stateCode,
        invoicePrefix: existing.invoicePrefix,
        financialYearLabel: existing.financialYearLabel,
      },
      afterData: {
        approvalUnitThreshold: updated.approvalUnitThreshold,
        gstin: updated.gstin,
        stateCode: updated.stateCode,
        invoicePrefix: updated.invoicePrefix,
        financialYearLabel: updated.financialYearLabel,
      },
      ipAddress,
    });

    return updated;
  }

  async listTaxRates(activeOnly = false) {
    return this.prisma.taxRate.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      orderBy: { ratePercent: 'asc' },
    });
  }

  async createTaxRate(dto: CreateTaxRateDto, actorUserId: string, ipAddress?: string) {
    const existing = await this.prisma.taxRate.findUnique({
      where: { name: dto.name.trim() },
    });
    if (existing) {
      throw new ConflictException(`Tax rate "${dto.name}" already exists`);
    }

    const created = await this.prisma.taxRate.create({
      data: {
        name: dto.name.trim(),
        ratePercent: dto.ratePercent,
      },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'TAX_RATE_CREATED',
      entityType: 'TaxRate',
      entityId: created.id,
      afterData: { name: created.name, ratePercent: Number(created.ratePercent) },
      ipAddress,
    });

    return created;
  }

  async updateTaxRate(
    id: string,
    dto: UpdateTaxRateDto,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.taxRate.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Tax rate not found');
    }

    const updated = await this.prisma.taxRate.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.ratePercent !== undefined ? { ratePercent: dto.ratePercent } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'TAX_RATE_UPDATED',
      entityType: 'TaxRate',
      entityId: id,
      beforeData: {
        name: existing.name,
        ratePercent: Number(existing.ratePercent),
        isActive: existing.isActive,
      },
      afterData: {
        name: updated.name,
        ratePercent: Number(updated.ratePercent),
        isActive: updated.isActive,
      },
      ipAddress,
    });

    return updated;
  }

  async deleteTaxRate(id: string, actorUserId: string, ipAddress?: string) {
    const existing = await this.prisma.taxRate.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Tax rate not found');
    }

    if (existing._count.products > 0) {
      throw new BadRequestException(
        'Cannot delete a tax rate assigned to products. Deactivate it instead.',
      );
    }

    await this.prisma.taxRate.delete({ where: { id } });
    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'TAX_RATE_DELETED',
      entityType: 'TaxRate',
      entityId: id,
      beforeData: { name: existing.name, ratePercent: Number(existing.ratePercent) },
      ipAddress,
    });

    return { message: 'Tax rate deleted' };
  }
}
