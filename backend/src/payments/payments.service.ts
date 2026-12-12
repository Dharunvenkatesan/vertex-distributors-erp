import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InvoiceStatus, type Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RecordPaymentDto } from './dto/payment.dto.js';

export interface ListPaymentsQuery {
  page?: number;
  limit?: number;
  invoiceId?: string;
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findAll(query: ListPaymentsQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.PaymentWhereInput = {
      ...(query.invoiceId ? { invoiceId: query.invoiceId } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { paymentDate: 'desc' },
        include: {
          invoice: { select: { id: true, invoiceNumber: true, grandTotal: true } },
          customer: { select: { id: true, code: true, name: true } },
          recordedBy: { select: { firstName: true, lastName: true } },
        },
      }),
      this.prisma.payment.count({ where }),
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

  async recordPayment(dto: RecordPaymentDto, actorUserId: string, ipAddress?: string) {
    const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

    const result = await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({ where: { id: dto.invoiceId } });
      if (!invoice) {
        throw new NotFoundException('Invoice not found');
      }
      if (invoice.status === InvoiceStatus.CANCELLED) {
        throw new BadRequestException('Cannot record payment for a cancelled invoice');
      }
      if (invoice.status === InvoiceStatus.PAID || Number(invoice.balanceDue) <= 0) {
        throw new BadRequestException('Invoice is already fully paid');
      }

      const balanceDue = Number(invoice.balanceDue);
      const amount = round2(dto.amount);
      if (amount > balanceDue) {
        throw new BadRequestException(
          `Payment amount (₹${amount}) exceeds outstanding balance (₹${balanceDue})`,
        );
      }

      const newPaidAmount = round2(Number(invoice.paidAmount) + amount);
      const newBalanceDue = round2(balanceDue - amount);
      const nextStatus =
        newBalanceDue <= 0 ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;

      const paymentNumber = `PAY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

      const payment = await tx.payment.create({
        data: {
          paymentNumber,
          invoiceId: invoice.id,
          customerId: invoice.customerId,
          recordedById: actorUserId,
          amount,
          paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
          method: dto.method,
          referenceNumber: dto.referenceNumber,
          notes: dto.notes,
        },
      });

      const updatedInvoice = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: newPaidAmount,
          balanceDue: newBalanceDue,
          status: nextStatus,
        },
      });

      return { payment, invoice: updatedInvoice, previousBalance: balanceDue };
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'PAYMENT_RECORDED',
      entityType: 'Payment',
      entityId: result.payment.id,
      beforeData: { balanceDue: result.previousBalance },
      afterData: {
        paymentNumber: result.payment.paymentNumber,
        amount: Number(result.payment.amount),
        invoiceStatus: result.invoice.status,
        balanceDue: Number(result.invoice.balanceDue),
      },
      ipAddress,
    });

    return result;
  }
}
