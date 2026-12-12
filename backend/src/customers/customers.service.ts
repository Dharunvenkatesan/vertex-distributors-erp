import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto.js';

export interface ListCustomersQuery {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  sortBy?: 'name' | 'code' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findAll(query: ListCustomersQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const where: Prisma.CustomerWhereInput = {
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { gstin: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.customer.count({ where }),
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
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  async create(dto: CreateCustomerDto, actorUserId: string, ipAddress?: string) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.customer.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException(`Customer with code "${code}" already exists`);
    }

    const created = await this.prisma.customer.create({
      data: {
        ...dto,
        code,
        name: dto.name.trim(),
      },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'CUSTOMER_CREATED',
      entityType: 'Customer',
      entityId: created.id,
      afterData: { code: created.code, name: created.name, gstin: created.gstin },
      ipAddress,
    });

    return created;
  }

  async update(
    id: string,
    dto: UpdateCustomerDto,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.findOne(id);
    const updated = await this.prisma.customer.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'CUSTOMER_UPDATED',
      entityType: 'Customer',
      entityId: id,
      beforeData: {
        name: existing.name,
        gstin: existing.gstin,
        billingStateCode: existing.billingStateCode,
      },
      afterData: {
        name: updated.name,
        gstin: updated.gstin,
        billingStateCode: updated.billingStateCode,
      },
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
    const updated = await this.prisma.customer.update({
      where: { id },
      data: { isActive },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: isActive ? 'CUSTOMER_ACTIVATED' : 'CUSTOMER_DEACTIVATED',
      entityType: 'Customer',
      entityId: id,
      beforeData: { isActive: existing.isActive },
      afterData: { isActive },
      ipAddress,
    });

    return updated;
  }

  async remove(id: string, actorUserId: string, ipAddress?: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        _count: {
          select: { salesOrders: true, invoices: true, payments: true },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    if (
      customer._count.salesOrders > 0 ||
      customer._count.invoices > 0 ||
      customer._count.payments > 0
    ) {
      throw new BadRequestException(
        'Cannot delete a customer with existing orders, invoices, or payments. Deactivate them instead.',
      );
    }

    await this.prisma.customer.delete({ where: { id } });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'CUSTOMER_DELETED',
      entityType: 'Customer',
      entityId: id,
      beforeData: { code: customer.code, name: customer.name },
      ipAddress,
    });

    return { message: 'Customer deleted' };
  }
}
