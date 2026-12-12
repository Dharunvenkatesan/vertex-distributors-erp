import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateExpenseDto, UpdateExpenseDto } from './dto/expense.dto.js';

export interface ListExpensesQuery {
  page?: number;
  limit?: number;
  category?: string;
  fromDate?: string;
  toDate?: string;
}

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findAll(query: ListExpensesQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.ExpenseWhereInput = {
      ...(query.category ? { category: query.category } : {}),
      ...(query.fromDate || query.toDate
        ? {
            expenseDate: {
              ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
              ...(query.toDate ? { lte: new Date(query.toDate) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.expense.findMany({
        where,
        skip,
        take: limit,
        orderBy: { expenseDate: 'desc' },
        include: {
          recordedBy: { select: { firstName: true, lastName: true } },
        },
      }),
      this.prisma.expense.count({ where }),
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

  async create(dto: CreateExpenseDto, actorUserId: string, ipAddress?: string) {
    const expenseNumber = `EXP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    const created = await this.prisma.expense.create({
      data: {
        expenseNumber,
        category: dto.category.trim(),
        description: dto.description.trim(),
        amount: dto.amount,
        expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : new Date(),
        paymentMethod: dto.paymentMethod,
        vendorName: dto.vendorName?.trim(),
        referenceNumber: dto.referenceNumber?.trim(),
        recordedById: actorUserId,
      },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'EXPENSE_CREATED',
      entityType: 'Expense',
      entityId: created.id,
      afterData: {
        expenseNumber: created.expenseNumber,
        category: created.category,
        amount: Number(created.amount),
      },
      ipAddress,
    });

    return created;
  }

  async update(
    id: string,
    dto: UpdateExpenseDto,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.expense.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Expense not found');
    }

    const updated = await this.prisma.expense.update({
      where: { id },
      data: {
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.amount !== undefined ? { amount: dto.amount } : {}),
        ...(dto.expenseDate !== undefined ? { expenseDate: new Date(dto.expenseDate) } : {}),
        ...(dto.paymentMethod !== undefined ? { paymentMethod: dto.paymentMethod } : {}),
        ...(dto.vendorName !== undefined ? { vendorName: dto.vendorName.trim() } : {}),
        ...(dto.referenceNumber !== undefined
          ? { referenceNumber: dto.referenceNumber.trim() }
          : {}),
      },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'EXPENSE_UPDATED',
      entityType: 'Expense',
      entityId: id,
      beforeData: {
        category: existing.category,
        amount: Number(existing.amount),
      },
      afterData: {
        category: updated.category,
        amount: Number(updated.amount),
      },
      ipAddress,
    });

    return updated;
  }
}
