import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type Prisma, StockMovementType } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  StockAdjustmentDto,
  StockDispatchDto,
  StockReceiptDto,
} from './dto/inventory.dto.js';

export interface ListInventoryQuery {
  page?: number;
  limit?: number;
  search?: string;
  stockStatus?: 'all' | 'low' | 'negative';
}

export interface ListMovementsQuery {
  page?: number;
  limit?: number;
  productId?: string;
  movementType?: StockMovementType;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async getDefaultWarehouse() {
    const warehouse = await this.prisma.warehouse.findFirst({
      where: { isDefault: true, isActive: true },
    });
    if (!warehouse) {
      throw new NotFoundException('Default warehouse not configured');
    }
    return warehouse;
  }

  /**
   * Core atomic stock movement helper.
   * Every inventory change MUST go through this method inside a DB transaction
   * so InventoryBalance and StockMovement ledger stay 100% consistent.
   */
  async recordMovementInTx(
    tx: Prisma.TransactionClient,
    params: {
      warehouseId: string;
      productId: string;
      movementType: StockMovementType;
      quantityDelta: number;
      referenceType?: string;
      referenceId?: string;
      reason?: string;
      performedById: string;
    },
  ) {
    const product = await tx.product.findUnique({ where: { id: params.productId } });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const existingBalance = await tx.inventoryBalance.findUnique({
      where: {
        warehouseId_productId: {
          warehouseId: params.warehouseId,
          productId: params.productId,
        },
      },
    });

    const previousQty = existingBalance?.availableQty ?? 0;
    const balanceAfter = previousQty + params.quantityDelta;

    const updatedBalance = await tx.inventoryBalance.upsert({
      where: {
        warehouseId_productId: {
          warehouseId: params.warehouseId,
          productId: params.productId,
        },
      },
      update: { availableQty: balanceAfter },
      create: {
        warehouseId: params.warehouseId,
        productId: params.productId,
        availableQty: balanceAfter,
      },
    });

    const movement = await tx.stockMovement.create({
      data: {
        warehouseId: params.warehouseId,
        productId: params.productId,
        movementType: params.movementType,
        quantityDelta: params.quantityDelta,
        balanceAfter,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        reason: params.reason,
        performedById: params.performedById,
      },
    });

    return {
      product,
      previousQty,
      balanceAfter,
      updatedBalance,
      movement,
      negativeStockWarning: balanceAfter < 0,
    };
  }

  async receiveStock(dto: StockReceiptDto, actorUserId: string, ipAddress?: string) {
    const allowedTypes: StockMovementType[] = [
      StockMovementType.PURCHASE_RECEIPT,
      StockMovementType.OPENING_STOCK,
      StockMovementType.RETURN_IN,
    ];
    const movementType = dto.movementType ?? StockMovementType.PURCHASE_RECEIPT;
    if (!allowedTypes.includes(movementType)) {
      throw new BadRequestException('Invalid movement type for stock receipt');
    }

    const warehouse = await this.getDefaultWarehouse();

    const result = await this.prisma.$transaction((tx) =>
      this.recordMovementInTx(tx, {
        warehouseId: warehouse.id,
        productId: dto.productId,
        movementType,
        quantityDelta: dto.quantity,
        referenceType: 'RECEIPT',
        referenceId: dto.referenceId,
        reason: dto.reason,
        performedById: actorUserId,
      }),
    );

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'STOCK_RECEIVED',
      entityType: 'InventoryBalance',
      entityId: result.updatedBalance.id,
      beforeData: { availableQty: result.previousQty, sku: result.product.sku },
      afterData: {
        availableQty: result.balanceAfter,
        delta: dto.quantity,
        movementType,
      },
      ipAddress,
    });

    return result;
  }

  async adjustStock(dto: StockAdjustmentDto, actorUserId: string, ipAddress?: string) {
    const allowedTypes: StockMovementType[] = [
      StockMovementType.ADJUSTMENT_IN,
      StockMovementType.ADJUSTMENT_OUT,
      StockMovementType.DAMAGED,
    ];
    if (!allowedTypes.includes(dto.movementType)) {
      throw new BadRequestException('Invalid movement type for stock adjustment');
    }

    const delta =
      dto.movementType === StockMovementType.ADJUSTMENT_IN
        ? dto.quantity
        : -dto.quantity;

    const warehouse = await this.getDefaultWarehouse();

    const result = await this.prisma.$transaction((tx) =>
      this.recordMovementInTx(tx, {
        warehouseId: warehouse.id,
        productId: dto.productId,
        movementType: dto.movementType,
        quantityDelta: delta,
        referenceType: 'ADJUSTMENT',
        referenceId: dto.referenceId,
        reason: dto.reason,
        performedById: actorUserId,
      }),
    );

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'STOCK_ADJUSTED',
      entityType: 'InventoryBalance',
      entityId: result.updatedBalance.id,
      beforeData: { availableQty: result.previousQty, sku: result.product.sku },
      afterData: {
        availableQty: result.balanceAfter,
        delta,
        movementType: dto.movementType,
        reason: dto.reason,
        negativeStockWarning: result.negativeStockWarning,
      },
      ipAddress,
    });

    return result;
  }

  async dispatchStock(dto: StockDispatchDto, actorUserId: string, ipAddress?: string) {
    const warehouse = await this.getDefaultWarehouse();

    // Negative stock is permitted by confirmed business rule, with clear warnings
    const result = await this.prisma.$transaction((tx) =>
      this.recordMovementInTx(tx, {
        warehouseId: warehouse.id,
        productId: dto.productId,
        movementType: StockMovementType.SALES_DISPATCH,
        quantityDelta: -dto.quantity,
        referenceType: 'DISPATCH',
        referenceId: dto.referenceId,
        reason: dto.reason ?? 'Stock dispatch',
        performedById: actorUserId,
      }),
    );

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'STOCK_DISPATCHED',
      entityType: 'InventoryBalance',
      entityId: result.updatedBalance.id,
      beforeData: { availableQty: result.previousQty, sku: result.product.sku },
      afterData: {
        availableQty: result.balanceAfter,
        delta: -dto.quantity,
        negativeStockWarning: result.negativeStockWarning,
      },
      ipAddress,
    });

    return result;
  }

  async listBalances(query: ListInventoryQuery) {
    const warehouse = await this.getDefaultWarehouse();
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));

    const products = await this.prisma.product.findMany({
      where: {
        isActive: true,
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { sku: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        category: { select: { name: true } },
        unit: { select: { symbol: true } },
        inventoryBalances: {
          where: { warehouseId: warehouse.id },
          take: 1,
        },
      },
    });

    const mapped = products.map((p) => {
      const availableQty = p.inventoryBalances[0]?.availableQty ?? 0;
      const status =
        availableQty < 0
          ? 'NEGATIVE'
          : availableQty <= p.reorderLevel
            ? 'LOW_STOCK'
            : 'NORMAL';

      return {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        categoryName: p.category.name,
        unitSymbol: p.unit.symbol,
        reorderLevel: p.reorderLevel,
        availableQty,
        status,
        warehouseName: warehouse.name,
      };
    });

    const negativeStockCount = mapped.filter((m) => m.status === 'NEGATIVE').length;
    const lowStockCount = mapped.filter((m) => m.status === 'LOW_STOCK').length;

    const filtered =
      query.stockStatus === 'negative'
        ? mapped.filter((m) => m.status === 'NEGATIVE')
        : query.stockStatus === 'low'
          ? mapped.filter((m) => m.status === 'LOW_STOCK' || m.status === 'NEGATIVE')
          : mapped;

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return {
      warehouse: { id: warehouse.id, code: warehouse.code, name: warehouse.name },
      summary: {
        totalProducts: mapped.length,
        lowStockCount,
        negativeStockCount,
      },
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async listMovements(query: ListMovementsQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.StockMovementWhereInput = {
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.movementType ? { movementType: query.movementType } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          product: { select: { sku: true, name: true } },
          warehouse: { select: { code: true, name: true } },
          performedBy: {
            select: { firstName: true, lastName: true, employeeCode: true },
          },
        },
      }),
      this.prisma.stockMovement.count({ where }),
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
}
