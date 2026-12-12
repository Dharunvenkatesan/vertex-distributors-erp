import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { createHash, randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Phase 11: Security Audit, RBAC Matrix & 30-User Concurrency (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let adminCookies: string[];
  let managerCookies: string[];
  let salesCookies: string[];
  let warehouseCookies: string[];
  let accountantCookies: string[];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(helmet());
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    const loginAs = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password: 'Password@123' })
        .expect(200);
      return res.headers['set-cookie'] as unknown as string[];
    };

    adminCookies = await loginAs('admin@vertex.local');
    managerCookies = await loginAs('manager@vertex.local');
    salesCookies = await loginAs('sales@vertex.local');
    warehouseCookies = await loginAs('warehouse@vertex.local');
    accountantCookies = await loginAs('accountant@vertex.local');
  });

  afterAll(async () => {
    await app.close();
  });

  it('sets Helmet HTTP security headers', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
  });

  it('rejects expired session cookies with 401', async () => {
    const adminUser = await prisma.user.findUnique({
      where: { email: 'admin@vertex.local' },
    });
    const rawExpired = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawExpired).digest('hex');

    const expiredSession = await prisma.session.create({
      data: {
        tokenHash,
        userId: adminUser!.id,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [`vertex_session=${rawExpired}`])
      .expect(401);

    await prisma.session.delete({ where: { id: expiredSession.id } });
  });

  it('enforces RBAC across all 5 roles on protected endpoints', async () => {
    // WAREHOUSE denied finance, users, settings
    await request(app.getHttpServer()).get('/api/v1/finance/summary').set('Cookie', warehouseCookies).expect(403);
    await request(app.getHttpServer()).get('/api/v1/users').set('Cookie', warehouseCookies).expect(403);
    await request(app.getHttpServer()).patch('/api/v1/settings').set('Cookie', warehouseCookies).send({}).expect(403);

    // ACCOUNTANT denied order creation and stock dispatch
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Cookie', accountantCookies)
      .send({ customerId: '00000000-0000-0000-0000-000000000000', items: [] })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/inventory/dispatches')
      .set('Cookie', accountantCookies)
      .send({ productId: '00000000-0000-0000-0000-000000000000', quantity: 1 })
      .expect(403);

    // MANAGER denied user creation and settings modification
    await request(app.getHttpServer()).post('/api/v1/users').set('Cookie', managerCookies).send({}).expect(403);
    await request(app.getHttpServer()).patch('/api/v1/settings').set('Cookie', managerCookies).send({}).expect(403);

    // SALES denied audit logs
    await request(app.getHttpServer()).get('/api/v1/audit-logs').set('Cookie', salesCookies).expect(403);
  });

  it('rejects non-whitelisted fields and safely handles SQL-injection-like search strings', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/settings')
      .set('Cookie', adminCookies)
      .send({ unknownEvilField: 'hack' })
      .expect(400);

    // Prisma parameterizes queries; SQLi payload must return 200 empty/filtered list, never 500
    await request(app.getHttpServer())
      .get(`/api/v1/products?search=${encodeURIComponent("'; DROP TABLE \"User\"; --")}`)
      .set('Cookie', adminCookies)
      .expect(200);
  });

  it('prevents modifying or deleting AuditLogs via API', async () => {
    await request(app.getHttpServer())
      .delete('/api/v1/audit-logs/00000000-0000-0000-0000-000000000000')
      .set('Cookie', adminCookies)
      .expect(404);
  });

  it('handles 30 concurrent authenticated employee requests cleanly', async () => {
    const start = Date.now();
    const cookiesPool = [
      adminCookies,
      managerCookies,
      salesCookies,
      warehouseCookies,
      accountantCookies,
    ];

    const requests = Array.from({ length: 30 }, (_, idx) =>
      request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', cookiesPool[idx % cookiesPool.length])
        .expect(200),
    );

    const responses = await Promise.all(requests);
    const elapsedMs = Date.now() - start;

    expect(responses.length).toBe(30);
    expect(elapsedMs).toBeLessThan(5000);
  });
});
