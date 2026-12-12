import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto.js';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  findAll() {
    return this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: true } } },
    });
  }

  findUnits() {
    return this.prisma.unitOfMeasurement.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async create(dto: CreateCategoryDto, actorUserId: string, ipAddress?: string) {
    const existing = await this.prisma.category.findUnique({
      where: { name: dto.name.trim() },
    });
    if (existing) {
      throw new ConflictException(`Category "${dto.name}" already exists`);
    }

    const created = await this.prisma.category.create({
      data: { name: dto.name.trim(), description: dto.description?.trim() },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'CATEGORY_CREATED',
      entityType: 'Category',
      entityId: created.id,
      afterData: { name: created.name },
      ipAddress,
    });

    return created;
  }

  async update(
    id: string,
    dto: UpdateCategoryDto,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Category not found');
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'CATEGORY_UPDATED',
      entityType: 'Category',
      entityId: id,
      beforeData: { name: existing.name, isActive: existing.isActive },
      afterData: { name: updated.name, isActive: updated.isActive },
      ipAddress,
    });

    return updated;
  }

  async remove(id: string, actorUserId: string, ipAddress?: string) {
    const existing = await this.prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Category not found');
    }

    if (existing._count.products > 0) {
      throw new BadRequestException(
        'Cannot delete a category that has products. Deactivate it instead.',
      );
    }

    await this.prisma.category.delete({ where: { id } });
    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'CATEGORY_DELETED',
      entityType: 'Category',
      entityId: id,
      beforeData: { name: existing.name },
      ipAddress,
    });

    return { message: 'Category deleted' };
  }
}
