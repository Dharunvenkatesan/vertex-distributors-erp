import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Sales & Orders, Approval Threshold & Dispatch (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let managerCookies: string[];
  let salesCookies: string[];
  let warehouseCookies: string[];

  let customerId: string;
  let productId: string;
  const createdOrderIds: string[] = [];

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
    managerCookies = await loginAs('manager@vertex.local');
    salesCookies = await loginAs('sales@vertex.local');
    warehouseCookies = await loginAs('warehouse@vertex.local');

    const suffix = Date.now();
    const custRes = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Cookie', salesCookies)
      .send({
        code: `ORD-CUST-${suffix}`,
        name: 'Order Test Customer',
        billingStateCode: '27',
        billingStateName: 'Maharashtra',
      })
      .expect(201);
    customerId = custRes.body.id as string;

    const catsRes = await request(app.getHttpServer())
      .get('/api/v1/categories')
      .set('Cookie', adminCookies);
    const unitsRes = await request(app.getHttpServer())
      .get('/api/v1/categories/units')
      .set('Cookie', adminCookies);
    const taxRes = await request(app.getHttpServer())
      .get('/api/v1/settings/tax-rates')
      .set('Cookie', adminCookies);

    const prodRes = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Cookie', adminCookies)
      .send({
        sku: `ORD-SKU-${suffix}`,
        name: 'Order Test Cable',
        categoryId: catsRes.body[0].id,
        unitId: unitsRes.body[0].id,
        taxRateId: taxRes.body[0].id,
        costPrice: 50,
        sellingPrice: 100,
      })
      .expect(201);
    productId = prodRes.body.id as string;
  });

  afterAll(async () => {
    for (const orderId of createdOrderIds) {
      await prisma.salesOrder.delete({ where: { id: orderId } }).catch(() => {});
    }
    if (productId) {
      await prisma.stockMovement.deleteMany({ where: { productId } });
      await prisma.inventoryBalance.deleteMany({ where: { productId } });
      await prisma.product.delete({ where: { id: productId } }).catch(() => {});
    }
    if (customerId) {
      await prisma.customer.delete({ where: { id: customerId } }).catch(() => {});
    }
    await app.close();
  });

  it('auto-confirms an order with 50 units (<= threshold)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Cookie', salesCookies)
      .send({
        customerId,
        items: [{ productId, quantity: 50 }],
        submitImmediately: true,
      })
      .expect(201);

    createdOrderIds.push(res.body.id as string);
    expect(res.body.totalUnits).toBe(50);
    expect(res.body.requiresApproval).toBe(false);
    expect(res.body.status).toBe('CONFIRMED');
  });

  it('requires manager approval for 51 units, blocks unauthorized approval, and supports rejection', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Cookie', salesCookies)
      .send({
        customerId,
        items: [{ productId, quantity: 51 }],
        submitImmediately: true,
      })
      .expect(201);

    const orderId = res.body.id as string;
    const itemId = res.body.items[0].id as string;
    createdOrderIds.push(orderId);

    expect(res.body.totalUnits).toBe(51);
    expect(res.body.requiresApproval).toBe(true);
    expect(res.body.status).toBe('PENDING_APPROVAL');

    // Unauthorized approval by SALES
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/approve`)
      .set('Cookie', salesCookies)
      .expect(403);

    // Warehouse cannot dispatch PENDING_APPROVAL order
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/dispatch`)
      .set('Cookie', warehouseCookies)
      .send({ items: [{ salesOrderItemId: itemId, quantity: 10 }] })
      .expect(400);

    // Manager rejects with reason
    const rejRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/reject`)
      .set('Cookie', managerCookies)
      .send({ reason: 'Insufficient credit limit' })
      .expect(201);
    expect(rejRes.body.status).toBe('REJECTED');
    expect(rejRes.body.rejectionReason).toBe('Insufficient credit limit');
  });

  it('approves 51-unit order, dispatches via inventory ledger with negative-stock warning, and prevents over-dispatch', async () => {
    // Create draft & submit
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Cookie', salesCookies)
      .send({
        customerId,
        items: [{ productId, quantity: 51 }],
      })
      .expect(201);
    const orderId = createRes.body.id as string;
    const itemId = createRes.body.items[0].id as string;
    createdOrderIds.push(orderId);

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/submit`)
      .set('Cookie', salesCookies)
      .expect(201);

    // Manager approves
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/approve`)
      .set('Cookie', managerCookies)
      .expect(201);
    expect(approveRes.body.status).toBe('CONFIRMED');
    expect(approveRes.body.approvalStatus).toBe('APPROVED');

    // Partial dispatch 30 units (product has 0 stock -> goes to -30 with warning)
    const d1 = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/dispatch`)
      .set('Cookie', warehouseCookies)
      .send({ items: [{ salesOrderItemId: itemId, quantity: 30 }] })
      .expect(201);
    expect(d1.body.order.status).toBe('PARTIALLY_DISPATCHED');
    expect(d1.body.negativeStockWarning).toBe(true);

    // Attempt to over-dispatch (22 remaining > 21)
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/dispatch`)
      .set('Cookie', warehouseCookies)
      .send({ items: [{ salesOrderItemId: itemId, quantity: 22 }] })
      .expect(400);

    // Dispatch remaining 21 units
    const d2 = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/dispatch`)
      .set('Cookie', warehouseCookies)
      .send({ items: [{ salesOrderItemId: itemId, quantity: 21 }] })
      .expect(201);
    expect(d2.body.order.status).toBe('DISPATCHED');

    // Verify ledger balance is -51
    const movRes = await request(app.getHttpServer())
      .get(`/api/v1/inventory/movements?productId=${productId}`)
      .set('Cookie', warehouseCookies)
      .expect(200);
    expect(movRes.body.items[0].balanceAfter).toBe(-51);
  });
});
