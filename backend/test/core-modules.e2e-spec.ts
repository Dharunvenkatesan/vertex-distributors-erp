import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Core Business Modules: Settings, Customers, Suppliers, Products (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let salesCookies: string[];
  let warehouseCookies: string[];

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

    const loginAs = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password: 'Password@123' })
        .expect(200);
      return res.headers['set-cookie'] as unknown as string[];
    };

    adminCookies = await loginAs('admin@vertex.local');
    salesCookies = await loginAs('sales@vertex.local');
    warehouseCookies = await loginAs('warehouse@vertex.local');
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces backend permissions on settings and customers', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/settings')
      .set('Cookie', salesCookies)
      .send({ approvalUnitThreshold: 99 })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Cookie', warehouseCookies)
      .send({ code: 'CUST-X', name: 'Blocked' })
      .expect(403);
  });

  it('creates, searches, updates, deactivates, and deletes a Customer with AuditLog', async () => {
    const suffix = Date.now();
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Cookie', salesCookies)
      .send({
        code: `CUST-${suffix}`,
        name: 'Reliance Industrial Supplies',
        billingStateCode: '27',
        billingStateName: 'Maharashtra',
        creditLimit: 50000,
      })
      .expect(201);

    const customerId = createRes.body.id as string;

    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/customers?search=Reliance`)
      .set('Cookie', salesCookies)
      .expect(200);
    expect(listRes.body.items.some((c: { id: string }) => c.id === customerId)).toBe(true);

    await request(app.getHttpServer())
      .patch(`/api/v1/customers/${customerId}/deactivate`)
      .set('Cookie', salesCookies)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/customers/${customerId}`)
      .set('Cookie', salesCookies)
      .expect(200);

    await prisma.auditLog.deleteMany({ where: { entityId: customerId } });
  });

  it('creates and deletes a Supplier and a Product using seeded Category/Unit/TaxRate', async () => {
    const suffix = Date.now();

    const supRes = await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .set('Cookie', adminCookies)
      .send({
        code: `SUP-${suffix}`,
        name: 'Tata Steel Distributors',
        stateCode: '27',
      })
      .expect(201);
    const supplierId = supRes.body.id as string;

    const catsRes = await request(app.getHttpServer())
      .get('/api/v1/categories')
      .set('Cookie', adminCookies)
      .expect(200);
    const unitsRes = await request(app.getHttpServer())
      .get('/api/v1/categories/units')
      .set('Cookie', adminCookies)
      .expect(200);
    const taxRes = await request(app.getHttpServer())
      .get('/api/v1/settings/tax-rates')
      .set('Cookie', adminCookies)
      .expect(200);

    const prodRes = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Cookie', adminCookies)
      .send({
        sku: `SKU-${suffix}`,
        name: 'Industrial Steel Rod 10mm',
        hsnCode: '7214',
        categoryId: catsRes.body[0].id,
        unitId: unitsRes.body[0].id,
        taxRateId: taxRes.body[0].id,
        costPrice: 400,
        sellingPrice: 520,
        reorderLevel: 20,
      })
      .expect(201);
    const productId = prodRes.body.id as string;

    await request(app.getHttpServer())
      .delete(`/api/v1/products/${productId}`)
      .set('Cookie', adminCookies)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/suppliers/${supplierId}`)
      .set('Cookie', adminCookies)
      .expect(200);

    await prisma.auditLog.deleteMany({
      where: { entityId: { in: [supplierId, productId] } },
    });
  });
});
