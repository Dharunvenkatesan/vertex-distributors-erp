import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InvoiceStatus, type Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { calculateIndianGst } from '../common/utils/gst.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { formatInvoiceNumber, getIndianFinancialYearLabel } from '../finance/finance.util.js';

export interface DispatchInvoiceItemInput {
  salesOrderItemId: string;
  quantity: number;
}

export interface ListInvoicesQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: InvoiceStatus;
  salesOrderId?: string;
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  /**
   * Automatically creates a GST invoice for a warehouse dispatch inside the SAME DB transaction.
   * If any validation fails, the entire dispatch + inventory movement rolls back.
   */
  async createInvoiceForDispatchInTx(
    tx: Prisma.TransactionClient,
    params: {
      salesOrderId: string;
      dispatchedItems: DispatchInvoiceItemInput[];
      actorUserId: string;
      notes?: string;
    },
  ) {
    const order = await tx.salesOrder.findUnique({
      where: { id: params.salesOrderId },
      include: {
        customer: true,
        items: true,
      },
    });
    if (!order) {
      throw new NotFoundException('Sales order not found');
    }

    const settings = await tx.companySettings.findFirst();
    if (!settings) {
      throw new BadRequestException('Company settings not configured');
    }

    // Concurrency-safe sequential invoice numbering via atomic DB increment
    const updatedSettings = await tx.companySettings.update({
      where: { id: settings.id },
      data: { nextInvoiceSeq: { increment: 1 } },
    });
    const seqNumber = updatedSettings.nextInvoiceSeq - 1;
    const fyLabel = getIndianFinancialYearLabel(new Date());
    const invoiceNumber = formatInvoiceNumber(
      updatedSettings.invoicePrefix,
      fyLabel,
      seqNumber,
    );

    const itemMap = new Map(order.items.map((i) => [i.id, i]));

    let taxableAmount = 0;
    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    let totalTaxAmount = 0;
    let grandTotal = 0;
    let isInterState = false;

    const invoiceItemsData: Array<{
      salesOrderItemId: string;
      productId: string;
      quantity: number;
      unitPrice: number;
      taxableValue: number;
      gstRatePercent: number;
      cgstAmount: number;
      sgstAmount: number;
      igstAmount: number;
      lineTotal: number;
    }> = [];

    for (const dispItem of params.dispatchedItems) {
      const orderItem = itemMap.get(dispItem.salesOrderItemId);
      if (!orderItem) {
        throw new BadRequestException(
          `Order item ${dispItem.salesOrderItemId} not found on order`,
        );
      }

      if (orderItem.invoicedQty + dispItem.quantity > orderItem.orderedQty) {
        throw new BadRequestException(
          'Invoiced quantity cannot exceed ordered quantity',
        );
      }

      const unitPrice = Number(orderItem.unitPrice);
      const proportionalDiscount =
        orderItem.orderedQty > 0
          ? (Number(orderItem.discountAmount) / orderItem.orderedQty) * dispItem.quantity
          : 0;
      const lineTaxable =
        Math.round(
          (unitPrice * dispItem.quantity - proportionalDiscount + Number.EPSILON) * 100,
        ) / 100;
      const gstRatePercent = Number(orderItem.taxRatePercent);

      const gst = calculateIndianGst({
        taxableAmount: lineTaxable,
        gstRatePercent,
        companyStateCode: settings.stateCode,
        customerStateCode: order.customer.billingStateCode,
      });

      isInterState = gst.isInterState;
      taxableAmount += lineTaxable;
      cgstAmount += gst.cgstAmount;
      sgstAmount += gst.sgstAmount;
      igstAmount += gst.igstAmount;
      totalTaxAmount += gst.totalTaxAmount;
      grandTotal += gst.grandTotal;

      invoiceItemsData.push({
        salesOrderItemId: orderItem.id,
        productId: orderItem.productId,
        quantity: dispItem.quantity,
        unitPrice,
        taxableValue: lineTaxable,
        gstRatePercent,
        cgstAmount: gst.cgstAmount,
        sgstAmount: gst.sgstAmount,
        igstAmount: gst.igstAmount,
        lineTotal: gst.grandTotal,
      });

      await tx.salesOrderItem.update({
        where: { id: orderItem.id },
        data: { invoicedQty: orderItem.invoicedQty + dispItem.quantity },
      });
    }

    const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
    const finalGrandTotal = round2(grandTotal);
    const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    return tx.invoice.create({
      data: {
        invoiceNumber,
        salesOrderId: order.id,
        customerId: order.customerId,
        createdById: params.actorUserId,
        status: InvoiceStatus.ISSUED,
        dueDate,
        isInterState,
        taxableAmount: round2(taxableAmount),
        cgstAmount: round2(cgstAmount),
        sgstAmount: round2(sgstAmount),
        igstAmount: round2(igstAmount),
        totalTaxAmount: round2(totalTaxAmount),
        grandTotal: finalGrandTotal,
        paidAmount: 0,
        balanceDue: finalGrandTotal,
        notes: params.notes,
        items: {
          create: invoiceItemsData,
        },
      },
      include: { items: true },
    });
  }

  async findAll(query: ListInvoicesQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.InvoiceWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.salesOrderId ? { salesOrderId: query.salesOrderId } : {}),
      ...(query.search
        ? {
            OR: [
              { invoiceNumber: { contains: query.search, mode: 'insensitive' } },
              { customer: { name: { contains: query.search, mode: 'insensitive' } } },
              {
                salesOrder: {
                  orderNumber: { contains: query.search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.invoice.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          customer: { select: { id: true, code: true, name: true, gstin: true } },
          salesOrder: { select: { id: true, orderNumber: true } },
        },
      }),
      this.prisma.invoice.count({ where }),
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
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        customer: true,
        salesOrder: { select: { id: true, orderNumber: true, status: true } },
        items: {
          include: {
            product: { select: { sku: true, name: true, hsnCode: true } },
          },
        },
        payments: {
          orderBy: { paymentDate: 'desc' },
          include: {
            recordedBy: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    return invoice;
  }

  async cancelInvoice(id: string, actorUserId: string, ipAddress?: string) {
    const existing = await this.findOne(id);
    if (Number(existing.paidAmount) > 0) {
      throw new BadRequestException('Cannot cancel an invoice that already has payments');
    }
    if (existing.status === InvoiceStatus.CANCELLED) {
      throw new BadRequestException('Invoice is already cancelled');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const item of existing.items) {
        await tx.salesOrderItem.update({
          where: { id: item.salesOrderItemId },
          data: { invoicedQty: { decrement: item.quantity } },
        });
      }

      return tx.invoice.update({
        where: { id },
        data: { status: InvoiceStatus.CANCELLED, balanceDue: 0 },
      });
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'INVOICE_CANCELLED',
      entityType: 'Invoice',
      entityId: id,
      beforeData: { status: existing.status, invoiceNumber: existing.invoiceNumber },
      afterData: { status: InvoiceStatus.CANCELLED },
      ipAddress,
    });

    return updated;
  }
}
