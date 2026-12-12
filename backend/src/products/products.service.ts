import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateProductDto, UpdateProductDto } from './dto/product.dto.js';

export interface ListProductsQuery {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  isActive?: boolean;
  sortBy?: 'name' | 'sku' | 'sellingPrice' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findAll(query: ListProductsQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const where: Prisma.ProductWhereInput = {
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
              { hsnCode: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          category: { select: { id: true, name: true } },
          unit: { select: { id: true, name: true, symbol: true } },
          taxRate: { select: { id: true, name: true, ratePercent: true } },
        },
      }),
      this.prisma.product.count({ where }),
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
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        unit: true,
        taxRate: true,
      },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return product;
  }

  async create(dto: CreateProductDto, actorUserId: string, ipAddress?: string) {
    const sku = dto.sku.trim().toUpperCase();
    const existing = await this.prisma.product.findUnique({ where: { sku } });
    if (existing) {
      throw new ConflictException(`Product with SKU "${sku}" already exists`);
    }

    const created = await this.prisma.product.create({
      data: {
        ...dto,
        sku,
        name: dto.name.trim(),
      },
      include: { category: true, unit: true, taxRate: true },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'PRODUCT_CREATED',
      entityType: 'Product',
      entityId: created.id,
      afterData: {
        sku: created.sku,
        name: created.name,
        sellingPrice: Number(created.sellingPrice),
      },
      ipAddress,
    });

    return created;
  }

  async update(
    id: string,
    dto: UpdateProductDto,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.findOne(id);
    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      },
      include: { category: true, unit: true, taxRate: true },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'PRODUCT_UPDATED',
      entityType: 'Product',
      entityId: id,
      beforeData: {
        name: existing.name,
        sellingPrice: Number(existing.sellingPrice),
        hsnCode: existing.hsnCode,
      },
      afterData: {
        name: updated.name,
        sellingPrice: Number(updated.sellingPrice),
        hsnCode: updated.hsnCode,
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
    const updated = await this.prisma.product.update({
      where: { id },
      data: { isActive },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: isActive ? 'PRODUCT_ACTIVATED' : 'PRODUCT_DEACTIVATED',
      entityType: 'Product',
      entityId: id,
      beforeData: { isActive: existing.isActive },
      afterData: { isActive },
      ipAddress,
    });

    return updated;
  }

  async remove(id: string, actorUserId: string, ipAddress?: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            salesOrderItems: true,
            invoiceItems: true,
            stockMovements: true,
          },
        },
      },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (
      product._count.salesOrderItems > 0 ||
      product._count.invoiceItems > 0 ||
      product._count.stockMovements > 0
    ) {
      throw new BadRequestException(
        'Cannot delete a product with existing orders, invoices, or stock movements. Deactivate it instead.',
      );
    }

    await this.prisma.product.delete({ where: { id } });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'PRODUCT_DELETED',
      entityType: 'Product',
      entityId: id,
      beforeData: { sku: product.sku, name: product.name },
      ipAddress,
    });

    return { message: 'Product deleted' };
  }
}
