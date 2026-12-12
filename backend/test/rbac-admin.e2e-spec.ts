import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('RBAC, Employees, Roles & Audit Logs (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let salesCookies: string[];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@vertex.local', password: 'Password@123' })
      .expect(200);
    adminCookies = adminLogin.headers['set-cookie'] as unknown as string[];

    const salesLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sales@vertex.local', password: 'Password@123' })
      .expect(200);
    salesCookies = salesLogin.headers['set-cookie'] as unknown as string[];
  });

  afterAll(async () => {
    await app.close();
  });

  it('blocks non-admin (SALES) from /users, /roles, and /audit-logs with 403', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Cookie', salesCookies)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Cookie', salesCookies)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Cookie', salesCookies)
      .expect(403);
  });

  it('prevents removing core permissions from ADMIN role', async () => {
    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/roles')
      .set('Cookie', adminCookies)
      .expect(200);

    const adminRole = (rolesRes.body as Array<{ id: string; name: string }>).find(
      (r) => r.name === 'ADMIN',
    );
    expect(adminRole).toBeDefined();

    await request(app.getHttpServer())
      .patch(`/api/v1/roles/${adminRole!.id}/permissions`)
      .set('Cookie', adminCookies)
      .send({ permissionKeys: ['orders:read'] })
      .expect(400);
  });

  it('creates employee, updates role, deactivates employee (revoking session), and records AuditLogs', async () => {
    const suffix = Date.now();
    const testEmail = `test.emp.${suffix}@vertex.local`;

    // 1. Create employee
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', adminCookies)
      .send({
        email: testEmail,
        password: 'Password@123',
        firstName: 'Test',
        lastName: 'Employee',
        employeeCode: `EMP-${suffix}`,
        department: 'Sales',
        roleNames: ['SALES'],
      })
      .expect(201);

    const createdUserId = createRes.body.id as string;
    expect(createRes.body.passwordHash).toBeUndefined();
    expect(createRes.body.roles).toEqual(['SALES']);

    // 2. Log in as the new employee
    const empLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testEmail, password: 'Password@123' })
      .expect(200);
    const empCookies = empLogin.headers['set-cookie'] as unknown as string[];

    // 3. Update employee role to WAREHOUSE
    const updateRes = await request(app.getHttpServer())
      .patch(`/api/v1/users/${createdUserId}`)
      .set('Cookie', adminCookies)
      .send({ roleNames: ['WAREHOUSE'], department: 'Warehouse' })
      .expect(200);
    expect(updateRes.body.roles).toEqual(['WAREHOUSE']);

    // 4. Deactivate employee and verify their session is immediately invalidated
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${createdUserId}/deactivate`)
      .set('Cookie', adminCookies)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', empCookies)
      .expect(401);

    // 5. Verify AuditLogs recorded USER_CREATED, USER_UPDATED, and USER_DEACTIVATED
    const logsRes = await request(app.getHttpServer())
      .get('/api/v1/audit-logs?entityType=User')
      .set('Cookie', adminCookies)
      .expect(200);

    const actionsForUser = (
      logsRes.body.items as Array<{ action: string; entityId: string }>
    )
      .filter((l) => l.entityId === createdUserId)
      .map((l) => l.action);

    expect(actionsForUser).toContain('USER_CREATED');
    expect(actionsForUser).toContain('USER_UPDATED');
    expect(actionsForUser).toContain('USER_DEACTIVATED');

    // Clean up test user & audit logs
    await prisma.auditLog.deleteMany({ where: { entityId: createdUserId } });
    await prisma.user.delete({ where: { id: createdUserId } });
  });
});
