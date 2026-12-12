import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateSupplierDto, UpdateSupplierDto } from './dto/supplier.dto.js';

export interface ListSuppliersQuery {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  sortBy?: 'name' | 'code' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findAll(query: ListSuppliersQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const where: Prisma.SupplierWhereInput = {
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
              { contactPerson: { contains: query.search, mode: 'insensitive' } },
              { gstin: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.supplier.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.supplier.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(id: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }
    return supplier;
  }

  async create(dto: CreateSupplierDto, actorUserId: string, ipAddress?: string) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.supplier.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException(`Supplier with code "${code}" already exists`);
    }

    const created = await this.prisma.supplier.create({
      data: { ...dto, code, name: dto.name.trim() },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'SUPPLIER_CREATED',
      entityType: 'Supplier',
      entityId: created.id,
      afterData: { code: created.code, name: created.name, gstin: created.gstin },
      ipAddress,
    });

    return created;
  }

  async update(
    id: string,
    dto: UpdateSupplierDto,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.findOne(id);
    const updated = await this.prisma.supplier.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'SUPPLIER_UPDATED',
      entityType: 'Supplier',
      entityId: id,
      beforeData: { name: existing.name, gstin: existing.gstin },
      afterData: { name: updated.name, gstin: updated.gstin },
      ipAddress,
    });

    return updated;
  }

  async setActive(
    id: string,
    isActive: boolean,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.findOne(id);
    const updated = await this.prisma.supplier.update({
      where: { id },
      data: { isActive },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: isActive ? 'SUPPLIER_ACTIVATED' : 'SUPPLIER_DEACTIVATED',
      entityType: 'Supplier',
      entityId: id,
      beforeData: { isActive: existing.isActive },
      afterData: { isActive },
      ipAddress,
    });

    return updated;
  }

  async remove(id: string, actorUserId: string, ipAddress?: string) {
    const existing = await this.findOne(id);
    await this.prisma.supplier.delete({ where: { id } });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'SUPPLIER_DELETED',
      entityType: 'Supplier',
      entityId: id,
      beforeData: { code: existing.code, name: existing.name },
      ipAddress,
    });

    return { message: 'Supplier deleted' };
  }
}
