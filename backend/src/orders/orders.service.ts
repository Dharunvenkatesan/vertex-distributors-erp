import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalStatus,
  OrderStatus,
  type Prisma,
  StockMovementType,
} from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { InvoicesService } from '../invoices/invoices.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateOrderDto,
  DispatchOrderDto,
  OrderItemInputDto,
  UpdateDraftOrderDto,
} from './dto/order.dto.js';
import { computeOrderLineTotals, requiresManagerApproval } from './order-rules.util.js';

export interface ListOrdersQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: OrderStatus;
  approvalStatus?: ApprovalStatus;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly invoicesService: InvoicesService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private async buildOrderCalculation(
    customerId: string,
    itemInputs: OrderItemInputDto[],
  ) {
    const [customer, settings] = await Promise.all([
      this.prisma.customer.findUnique({ where: { id: customerId } }),
      this.prisma.companySettings.findFirst(),
    ]);

    if (!customer || !customer.isActive) {
      throw new BadRequestException('Customer not found or inactive');
    }
    if (!settings) {
      throw new BadRequestException('Company settings not configured');
    }

    const productIds = itemInputs.map((i) => i.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, isActive: true },
      include: { taxRate: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    let totalUnits = 0;
    let subtotalAmount = 0;
    let discountAmount = 0;
    let taxAmount = 0;
    let totalAmount = 0;

    const preparedItems = itemInputs.map((input) => {
      const product = productMap.get(input.productId);
      if (!product) {
        throw new BadRequestException(`Product ${input.productId} not found or inactive`);
      }

      const unitPrice = Number(product.sellingPrice);
      const itemDiscount = input.discountAmount ?? 0;
      const gstRatePercent = Number(product.taxRate.ratePercent);

      const calc = computeOrderLineTotals({
        quantity: input.quantity,
        unitPrice,
        discountAmount: itemDiscount,
        gstRatePercent,
        companyStateCode: settings.stateCode,
        customerStateCode: customer.billingStateCode,
      });

      totalUnits += input.quantity;
      subtotalAmount += calc.gross;
      discountAmount += itemDiscount;
      taxAmount += calc.taxAmount;
      totalAmount += calc.lineTotal;

      return {
        productId: product.id,
        orderedQty: input.quantity,
        unitPrice,
        discountAmount: itemDiscount,
        taxRatePercent: gstRatePercent,
        lineTotal: calc.lineTotal,
      };
    });

    return {
      customer,
      settings,
      totalUnits,
      subtotalAmount: Math.round(subtotalAmount * 100) / 100,
      discountAmount: Math.round(discountAmount * 100) / 100,
      taxAmount: Math.round(taxAmount * 100) / 100,
      totalAmount: Math.round(totalAmount * 100) / 100,
      preparedItems,
    };
  }

  async findAll(query: ListOrdersQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.SalesOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.approvalStatus ? { approvalStatus: query.approvalStatus } : {}),
      ...(query.search
        ? {
            OR: [
              { orderNumber: { contains: query.search, mode: 'insensitive' } },
              { customer: { name: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.salesOrder.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          customer: { select: { id: true, code: true, name: true } },
          createdBy: { select: { id: true, firstName: true, lastName: true } },
          approvedBy: { select: { id: true, firstName: true, lastName: true } },
          _count: { select: { items: true, invoices: true } },
        },
      }),
      this.prisma.salesOrder.count({ where }),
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
    const order = await this.prisma.salesOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        createdBy: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        approvedBy: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        items: {
          include: {
            product: {
              select: { id: true, sku: true, name: true, unit: { select: { symbol: true } } },
            },
          },
        },
        statusHistory: {
          orderBy: { createdAt: 'asc' },
          include: {
            changedBy: { select: { firstName: true, lastName: true, employeeCode: true } },
          },
        },
        invoices: {
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            grandTotal: true,
            balanceDue: true,
            createdAt: true,
          },
        },
      },
    });
    if (!order) {
      throw new NotFoundException('Sales order not found');
    }
    return order;
  }

  async create(dto: CreateOrderDto, actorUserId: string, ipAddress?: string) {
    const calc = await this.buildOrderCalculation(dto.customerId, dto.items);
    const orderNumber = `SO-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    const needsApproval = requiresManagerApproval(
      calc.totalUnits,
      calc.settings.approvalUnitThreshold,
    );

    const initialStatus = dto.submitImmediately
      ? needsApproval
        ? OrderStatus.PENDING_APPROVAL
        : OrderStatus.CONFIRMED
      : OrderStatus.DRAFT;

    const approvalStatus = dto.submitImmediately
      ? needsApproval
        ? ApprovalStatus.PENDING
        : ApprovalStatus.NOT_REQUIRED
      : ApprovalStatus.NOT_REQUIRED;

    const created = await this.prisma.salesOrder.create({
      data: {
        orderNumber,
        customerId: dto.customerId,
        createdById: actorUserId,
        status: initialStatus,
        totalUnits: calc.totalUnits,
        requiresApproval: needsApproval,
        approvalStatus,
        subtotalAmount: calc.subtotalAmount,
        discountAmount: calc.discountAmount,
        taxAmount: calc.taxAmount,
        totalAmount: calc.totalAmount,
        deliveryAddress: dto.deliveryAddress ?? calc.customer.shippingAddress,
        notes: dto.notes,
        confirmedAt: initialStatus === OrderStatus.CONFIRMED ? new Date() : null,
        items: {
          create: calc.preparedItems,
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: initialStatus,
            changedById: actorUserId,
            notes: dto.submitImmediately
              ? needsApproval
                ? `Submitted for approval (>${calc.settings.approvalUnitThreshold} units)`
                : 'Created and auto-confirmed'
              : 'Draft order created',
          },
        },
      },
      include: { items: true, statusHistory: true },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'ORDER_CREATED',
      entityType: 'SalesOrder',
      entityId: created.id,
      afterData: {
        orderNumber: created.orderNumber,
        status: created.status,
        totalUnits: created.totalUnits,
        totalAmount: Number(created.totalAmount),
      },
      ipAddress,
    });

    return created;
  }

  async updateDraft(
    id: string,
    dto: UpdateDraftOrderDto,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.findOne(id);
    if (existing.status !== OrderStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT orders can be edited');
    }

    let updateData: Prisma.SalesOrderUpdateInput = {
      ...(dto.deliveryAddress !== undefined ? { deliveryAddress: dto.deliveryAddress } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
    };

    if (dto.items) {
      const calc = await this.buildOrderCalculation(existing.customerId, dto.items);
      const needsApproval = requiresManagerApproval(
        calc.totalUnits,
        calc.settings.approvalUnitThreshold,
      );

      updateData = {
        ...updateData,
        totalUnits: calc.totalUnits,
        requiresApproval: needsApproval,
        subtotalAmount: calc.subtotalAmount,
        discountAmount: calc.discountAmount,
        taxAmount: calc.taxAmount,
        totalAmount: calc.totalAmount,
      };

      await this.prisma.$transaction(async (tx) => {
        await tx.salesOrderItem.deleteMany({ where: { salesOrderId: id } });
        await tx.salesOrder.update({
          where: { id },
          data: {
            ...updateData,
            items: { create: calc.preparedItems },
          },
        });
      });
    } else {
      await this.prisma.salesOrder.update({ where: { id }, data: updateData });
    }

    const updated = await this.findOne(id);
    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'ORDER_UPDATED',
      entityType: 'SalesOrder',
      entityId: id,
      afterData: {
        totalUnits: updated.totalUnits,
        totalAmount: Number(updated.totalAmount),
      },
      ipAddress,
    });

    return updated;
  }

  async submitOrder(id: string, actorUserId: string, ipAddress?: string) {
    const existing = await this.findOne(id);
    if (existing.status !== OrderStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT orders can be submitted');
    }

    const settings = await this.prisma.companySettings.findFirst();
    const threshold = settings?.approvalUnitThreshold ?? 50;
    const needsApproval = requiresManagerApproval(existing.totalUnits, threshold);

    const nextStatus = needsApproval ? OrderStatus.PENDING_APPROVAL : OrderStatus.CONFIRMED;
    const nextApprovalStatus = needsApproval
      ? ApprovalStatus.PENDING
      : ApprovalStatus.NOT_REQUIRED;

    const updated = await this.prisma.salesOrder.update({
      where: { id },
      data: {
        status: nextStatus,
        requiresApproval: needsApproval,
        approvalStatus: nextApprovalStatus,
        confirmedAt: nextStatus === OrderStatus.CONFIRMED ? new Date() : null,
        statusHistory: {
          create: {
            fromStatus: OrderStatus.DRAFT,
            toStatus: nextStatus,
            changedById: actorUserId,
            notes: needsApproval
              ? `Requires manager approval (${existing.totalUnits} > ${threshold} units)`
              : `Auto-confirmed (${existing.totalUnits} <= ${threshold} units)`,
          },
        },
      },
      include: { statusHistory: true },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'ORDER_SUBMITTED',
      entityType: 'SalesOrder',
      entityId: id,
      beforeData: { status: OrderStatus.DRAFT },
      afterData: {
        status: updated.status,
        approvalStatus: updated.approvalStatus,
        totalUnits: updated.totalUnits,
        threshold,
      },
      ipAddress,
    });

    return updated;
  }

  async approveOrder(id: string, actorUserId: string, ipAddress?: string) {
    const existing = await this.findOne(id);
    if (existing.status !== OrderStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Only PENDING_APPROVAL orders can be approved');
    }

    const now = new Date();
    const updated = await this.prisma.salesOrder.update({
      where: { id },
      data: {
        status: OrderStatus.CONFIRMED,
        approvalStatus: ApprovalStatus.APPROVED,
        approvedById: actorUserId,
        approvedAt: now,
        confirmedAt: now,
        statusHistory: {
          create: {
            fromStatus: OrderStatus.PENDING_APPROVAL,
            toStatus: OrderStatus.CONFIRMED,
            changedById: actorUserId,
            notes: 'Approved by manager',
          },
        },
      },
      include: { statusHistory: true },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'ORDER_APPROVED',
      entityType: 'SalesOrder',
      entityId: id,
      beforeData: { status: OrderStatus.PENDING_APPROVAL, approvalStatus: ApprovalStatus.PENDING },
      afterData: { status: OrderStatus.CONFIRMED, approvalStatus: ApprovalStatus.APPROVED },
      ipAddress,
    });

    return updated;
  }

  async rejectOrder(
    id: string,
    reason: string,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.findOne(id);
    if (existing.status !== OrderStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Only PENDING_APPROVAL orders can be rejected');
    }

    const now = new Date();
    const updated = await this.prisma.salesOrder.update({
      where: { id },
      data: {
        status: OrderStatus.REJECTED,
        approvalStatus: ApprovalStatus.REJECTED,
        approvedById: actorUserId,
        approvedAt: now,
        rejectionReason: reason.trim(),
        statusHistory: {
          create: {
            fromStatus: OrderStatus.PENDING_APPROVAL,
            toStatus: OrderStatus.REJECTED,
            changedById: actorUserId,
            notes: `Rejected: ${reason.trim()}`,
          },
        },
      },
      include: { statusHistory: true },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'ORDER_REJECTED',
      entityType: 'SalesOrder',
      entityId: id,
      beforeData: { status: OrderStatus.PENDING_APPROVAL },
      afterData: { status: OrderStatus.REJECTED, rejectionReason: reason.trim() },
      ipAddress,
    });

    return updated;
  }

  async dispatchOrder(
    id: string,
    dto: DispatchOrderDto,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const order = await this.findOne(id);

    const dispatchableStatuses: OrderStatus[] = [
      OrderStatus.CONFIRMED,
      OrderStatus.PROCESSING,
      OrderStatus.PARTIALLY_DISPATCHED,
    ];
    if (!dispatchableStatuses.includes(order.status)) {
      throw new BadRequestException(
        `Order in status ${order.status} cannot be dispatched. It must be confirmed/approved first.`,
      );
    }

    if (order.requiresApproval && order.approvalStatus !== ApprovalStatus.APPROVED) {
      throw new BadRequestException('Order requires manager approval before dispatch');
    }

    const warehouse = await this.inventoryService.getDefaultWarehouse();
    const itemMap = new Map(order.items.map((item) => [item.id, item]));

    let anyNegativeStockWarning = false;

    const txResult = await this.prisma.$transaction(async (tx) => {
      for (const reqItem of dto.items) {
        const orderItem = itemMap.get(reqItem.salesOrderItemId);
        if (!orderItem) {
          throw new BadRequestException(
            `Order item ${reqItem.salesOrderItemId} does not belong to this order`,
          );
        }

        const remainingToDispatch = orderItem.orderedQty - orderItem.dispatchedQty;
        if (reqItem.quantity > remainingToDispatch) {
          throw new BadRequestException(
            `Cannot dispatch ${reqItem.quantity} units of ${orderItem.product.sku}; only ${remainingToDispatch} remaining`,
          );
        }

        // Reuse existing atomic InventoryService movement ledger helper
        const movementResult = await this.inventoryService.recordMovementInTx(tx, {
          warehouseId: warehouse.id,
          productId: orderItem.productId,
          movementType: StockMovementType.SALES_DISPATCH,
          quantityDelta: -reqItem.quantity,
          referenceType: 'SALES_ORDER',
          referenceId: order.orderNumber,
          reason: dto.notes ?? `Dispatched for order ${order.orderNumber}`,
          performedById: actorUserId,
        });

        if (movementResult.negativeStockWarning) {
          anyNegativeStockWarning = true;
        }

        await tx.salesOrderItem.update({
          where: { id: orderItem.id },
          data: { dispatchedQty: orderItem.dispatchedQty + reqItem.quantity },
        });
      }

      const refreshedItems = await tx.salesOrderItem.findMany({
        where: { salesOrderId: id },
      });
      const allDispatched = refreshedItems.every((i) => i.dispatchedQty >= i.orderedQty);
      const nextStatus = allDispatched
        ? OrderStatus.DISPATCHED
        : OrderStatus.PARTIALLY_DISPATCHED;

      const updatedOrder = await tx.salesOrder.update({
        where: { id },
        data: {
          status: nextStatus,
          statusHistory: {
            create: {
              fromStatus: order.status,
              toStatus: nextStatus,
              changedById: actorUserId,
              notes: dto.notes ?? `Dispatched (${nextStatus})`,
            },
          },
        },
        include: { items: true, statusHistory: true },
      });

      // Option B: Automatically generate GST invoice for this dispatch inside the SAME transaction
      const invoice = await this.invoicesService.createInvoiceForDispatchInTx(tx, {
        salesOrderId: id,
        dispatchedItems: dto.items,
        actorUserId,
        notes: dto.notes,
      });

      return { updatedOrder, invoice };
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'ORDER_DISPATCHED',
      entityType: 'SalesOrder',
      entityId: id,
      beforeData: { status: order.status },
      afterData: {
        status: txResult.updatedOrder.status,
        invoiceNumber: txResult.invoice.invoiceNumber,
        negativeStockWarning: anyNegativeStockWarning,
      },
      ipAddress,
    });

    return {
      order: txResult.updatedOrder,
      invoice: txResult.invoice,
      negativeStockWarning: anyNegativeStockWarning,
    };
  }

  async cancelOrder(id: string, actorUserId: string, ipAddress?: string) {
    const existing = await this.findOne(id);
    const cancellable: OrderStatus[] = [
      OrderStatus.DRAFT,
      OrderStatus.PENDING_APPROVAL,
      OrderStatus.CONFIRMED,
    ];
    if (!cancellable.includes(existing.status)) {
      throw new BadRequestException(
        `Cannot cancel order in status ${existing.status}`,
      );
    }

    const updated = await this.prisma.salesOrder.update({
      where: { id },
      data: {
        status: OrderStatus.CANCELLED,
        statusHistory: {
          create: {
            fromStatus: existing.status,
            toStatus: OrderStatus.CANCELLED,
            changedById: actorUserId,
            notes: 'Order cancelled',
          },
        },
      },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'ORDER_CANCELLED',
      entityType: 'SalesOrder',
      entityId: id,
      beforeData: { status: existing.status },
      afterData: { status: OrderStatus.CANCELLED },
      ipAddress,
    });

    return updated;
  }
}
