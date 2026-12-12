import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';

export interface ListUsersQuery {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private sanitizeUser(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    employeeCode: string;
    department: string | null;
    designation: string | null;
    isActive: boolean;
    lastLoginAt: Date | null;
    createdAt: Date;
    userRoles: Array<{ role: { id: string; name: string } }>;
  }) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      employeeCode: user.employeeCode,
      department: user.department,
      designation: user.designation,
      isActive: user.isActive,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      roles: user.userRoles.map((ur) => ur.role.name),
    };
  }

  async findAll(query: ListUsersQuery) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? {
            OR: [
              { email: { contains: query.search, mode: 'insensitive' } },
              { firstName: { contains: query.search, mode: 'insensitive' } },
              { lastName: { contains: query.search, mode: 'insensitive' } },
              { employeeCode: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          userRoles: { include: { role: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map((u) => this.sanitizeUser(u)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async create(dto: CreateUserDto, actorUserId: string, ipAddress?: string) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { employeeCode: dto.employeeCode.trim() }],
      },
    });
    if (existing) {
      throw new ConflictException('Employee with this email or employee code already exists');
    }

    const roles = await this.prisma.role.findMany({
      where: { name: { in: dto.roleNames.map((r) => r.trim().toUpperCase()) } },
    });
    if (roles.length !== dto.roleNames.length) {
      throw new BadRequestException('One or more specified roles do not exist');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const created = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        employeeCode: dto.employeeCode.trim(),
        phone: dto.phone?.trim(),
        department: dto.department?.trim(),
        designation: dto.designation?.trim(),
        isActive: true,
        userRoles: {
          create: roles.map((r) => ({ roleId: r.id })),
        },
      },
      include: {
        userRoles: { include: { role: true } },
      },
    });

    const sanitized = this.sanitizeUser(created);

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: created.id,
      afterData: {
        email: sanitized.email,
        employeeCode: sanitized.employeeCode,
        roles: sanitized.roles,
      },
      ipAddress,
    });

    return sanitized;
  }

  async update(id: string, dto: UpdateUserDto, actorUserId: string, ipAddress?: string) {
    const existing = await this.prisma.user.findUnique({
      where: { id },
      include: { userRoles: { include: { role: true } } },
    });

    if (!existing) {
      throw new NotFoundException('Employee not found');
    }

    const beforeData = {
      firstName: existing.firstName,
      lastName: existing.lastName,
      phone: existing.phone,
      department: existing.department,
      designation: existing.designation,
      roles: existing.userRoles.map((ur) => ur.role.name).sort(),
    };

    let roleIdsToAssign: string[] | undefined;
    if (dto.roleNames) {
      if (dto.roleNames.length === 0) {
        throw new BadRequestException('Employee must have at least one role');
      }
      const roles = await this.prisma.role.findMany({
        where: { name: { in: dto.roleNames.map((r) => r.trim().toUpperCase()) } },
      });
      if (roles.length !== dto.roleNames.length) {
        throw new BadRequestException('One or more specified roles do not exist');
      }
      roleIdsToAssign = roles.map((r) => r.id);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (roleIdsToAssign) {
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.createMany({
          data: roleIdsToAssign.map((roleId) => ({ userId: id, roleId })),
        });
      }

      return tx.user.update({
        where: { id },
        data: {
          ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
          ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
          ...(dto.department !== undefined
            ? { department: dto.department.trim() || null }
            : {}),
          ...(dto.designation !== undefined
            ? { designation: dto.designation.trim() || null }
            : {}),
        },
        include: { userRoles: { include: { role: true } } },
      });
    });

    const afterData = {
      firstName: updated.firstName,
      lastName: updated.lastName,
      phone: updated.phone,
      department: updated.department,
      designation: updated.designation,
      roles: updated.userRoles.map((ur) => ur.role.name).sort(),
    };

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: id,
      beforeData,
      afterData,
      ipAddress,
    });

    return this.sanitizeUser(updated);
  }

  async deactivate(id: string, actorUserId: string, ipAddress?: string) {
    if (id === actorUserId) {
      throw new BadRequestException('You cannot deactivate your own account');
    }

    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Employee not found');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: { isActive: false },
      }),
      // Immediately invalidate all active sessions for the deactivated employee
      this.prisma.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'USER_DEACTIVATED',
      entityType: 'User',
      entityId: id,
      beforeData: { isActive: existing.isActive },
      afterData: { isActive: false },
      ipAddress,
    });

    return { message: 'Employee deactivated and active sessions revoked' };
  }

  async activate(id: string, actorUserId: string, ipAddress?: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Employee not found');
    }

    await this.prisma.user.update({
      where: { id },
      data: { isActive: true },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'USER_ACTIVATED',
      entityType: 'User',
      entityId: id,
      beforeData: { isActive: existing.isActive },
      afterData: { isActive: true },
      ipAddress,
    });

    return { message: 'Employee activated successfully' };
  }
}
