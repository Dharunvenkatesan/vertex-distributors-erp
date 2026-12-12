import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateRoleDto } from './dto/create-role.dto.js';

const PROTECTED_ADMIN_PERMISSIONS = ['users:manage', 'settings:manage', 'audit:read'];

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findAllRoles() {
    const roles = await this.prisma.role.findMany({
      orderBy: { name: 'asc' },
      include: {
        rolePermissions: {
          include: { permission: true },
        },
        _count: {
          select: { userRoles: true },
        },
      },
    });

    return roles.map((role) => ({
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      userCount: role._count.userRoles,
      permissions: role.rolePermissions.map((rp) => rp.permission.key).sort(),
    }));
  }

  async findAllPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ resource: 'asc' }, { action: 'asc' }],
    });
  }

  async createRole(dto: CreateRoleDto, actorUserId: string, ipAddress?: string) {
    const normalizedName = dto.name.trim().toUpperCase();
    const existing = await this.prisma.role.findUnique({ where: { name: normalizedName } });
    if (existing) {
      throw new ConflictException(`Role "${normalizedName}" already exists`);
    }

    const permissions = await this.prisma.permission.findMany({
      where: { key: { in: dto.permissionKeys } },
    });

    if (permissions.length !== dto.permissionKeys.length) {
      throw new BadRequestException('One or more permission keys are invalid');
    }

    const role = await this.prisma.role.create({
      data: {
        name: normalizedName,
        description: dto.description,
        isSystem: false,
        rolePermissions: {
          create: permissions.map((p) => ({ permissionId: p.id })),
        },
      },
    });

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'ROLE_CREATED',
      entityType: 'Role',
      entityId: role.id,
      afterData: {
        name: role.name,
        permissions: permissions.map((p) => p.key).sort(),
      },
      ipAddress,
    });

    return {
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      permissions: permissions.map((p) => p.key).sort(),
    };
  }

  async updateRolePermissions(
    roleId: string,
    permissionKeys: string[],
    actorUserId: string,
    ipAddress?: string,
  ) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      include: {
        rolePermissions: {
          include: { permission: true },
        },
      },
    });

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    if (role.name === 'ADMIN') {
      const missingCore = PROTECTED_ADMIN_PERMISSIONS.filter(
        (key) => !permissionKeys.includes(key),
      );
      if (missingCore.length > 0) {
        throw new BadRequestException(
          `Cannot remove core admin permissions: ${missingCore.join(', ')}`,
        );
      }
    }

    const uniqueKeys = Array.from(new Set(permissionKeys));
    const permissions = await this.prisma.permission.findMany({
      where: { key: { in: uniqueKeys } },
    });

    if (permissions.length !== uniqueKeys.length) {
      throw new BadRequestException('One or more permission keys are invalid');
    }

    const beforePermissions = role.rolePermissions.map((rp) => rp.permission.key).sort();
    const afterPermissions = permissions.map((p) => p.key).sort();

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      this.prisma.rolePermission.createMany({
        data: permissions.map((p) => ({
          roleId,
          permissionId: p.id,
        })),
      }),
    ]);

    await this.auditLogsService.log({
      userId: actorUserId,
      action: 'ROLE_PERMISSIONS_UPDATED',
      entityType: 'Role',
      entityId: role.id,
      beforeData: { name: role.name, permissions: beforePermissions },
      afterData: { name: role.name, permissions: afterPermissions },
      ipAddress,
    });

    return {
      id: role.id,
      name: role.name,
      permissions: afterPermissions,
    };
  }
}
