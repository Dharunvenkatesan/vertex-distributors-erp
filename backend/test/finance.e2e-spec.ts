import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Finance: Dispatch-Based 1:N Invoicing, GST, Payments & Expenses (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let salesCookies: string[];
  let warehouseCookies: string[];
  let accountantCookies: string[];

  let intraCustomerId: string;
  let interCustomerId: string;
  let productId: string;
  const orderIds: string[] = [];
  const expenseIds: string[] = [];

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
    accountantCookies = await loginAs('accountant@vertex.local');

    const suffix = Date.now();
    const intraRes = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Cookie', salesCookies)
      .send({
        code: `FIN-INTRA-${suffix}`,
        name: 'Maharashtra Buyer',
        billingStateCode: '27',
        billingStateName: 'Maharashtra',
      })
      .expect(201);
    intraCustomerId = intraRes.body.id as string;

    const interRes = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Cookie', salesCookies)
      .send({
        code: `FIN-INTER-${suffix}`,
        name: 'Karnataka Buyer',
        billingStateCode: '29',
        billingStateName: 'Karnataka',
      })
      .expect(201);
    interCustomerId = interRes.body.id as string;

    const catsRes = await request(app.getHttpServer())
      .get('/api/v1/categories')
      .set('Cookie', adminCookies);
    const unitsRes = await request(app.getHttpServer())
      .get('/api/v1/categories/units')
      .set('Cookie', adminCookies);
    const taxRes = await request(app.getHttpServer())
      .get('/api/v1/settings/tax-rates')
      .set('Cookie', adminCookies);
    const gst18 = (taxRes.body as Array<{ id: string; ratePercent: string }>).find(
      (t) => Number(t.ratePercent) === 18,
    );

    const prodRes = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Cookie', adminCookies)
      .send({
        sku: `FIN-SKU-${suffix}`,
        name: 'Finance Test Motor',
        categoryId: catsRes.body[0].id,
        unitId: unitsRes.body[0].id,
        taxRateId: gst18!.id,
        costPrice: 500,
        sellingPrice: 1000,
      })
      .expect(201);
    productId = prodRes.body.id as string;
  });

  afterAll(async () => {
    for (const orderId of orderIds) {
      const invs = await prisma.invoice.findMany({ where: { salesOrderId: orderId } });
      for (const inv of invs) {
        await prisma.payment.deleteMany({ where: { invoiceId: inv.id } });
        await prisma.invoice.delete({ where: { id: inv.id } });
      }
      await prisma.salesOrder.delete({ where: { id: orderId } }).catch(() => {});
    }
    for (const expId of expenseIds) {
      await prisma.expense.delete({ where: { id: expId } }).catch(() => {});
    }
    if (productId) {
      await prisma.stockMovement.deleteMany({ where: { productId } });
      await prisma.inventoryBalance.deleteMany({ where: { productId } });
      await prisma.product.delete({ where: { id: productId } }).catch(() => {});
    }
    if (intraCustomerId) {
      await prisma.customer.delete({ where: { id: intraCustomerId } }).catch(() => {});
    }
    if (interCustomerId) {
      await prisma.customer.delete({ where: { id: interCustomerId } }).catch(() => {});
    }
    await app.close();
  });

  it('creates 1:N invoices on dispatch (Option B), splits CGST/SGST vs IGST, and handles partial/full payments', async () => {
    // 1. Create & confirm intra-state order (50 units) -> NO invoice yet
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Cookie', salesCookies)
      .send({
        customerId: intraCustomerId,
        items: [{ productId, quantity: 50 }],
        submitImmediately: true,
      })
      .expect(201);
    const orderId = orderRes.body.id as string;
    const itemId = orderRes.body.items[0].id as string;
    orderIds.push(orderId);

    const beforeDispatchInv = await request(app.getHttpServer())
      .get(`/api/v1/invoices?salesOrderId=${orderId}`)
      .set('Cookie', accountantCookies)
      .expect(200);
    expect(beforeDispatchInv.body.items.length).toBe(0);

    // 2. Partial dispatch #1 (20 units) -> Auto-generates Invoice #1 (CGST + SGST)
    const d1 = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/dispatch`)
      .set('Cookie', warehouseCookies)
      .send({ items: [{ salesOrderItemId: itemId, quantity: 20 }] })
      .expect(201);
    const inv1 = d1.body.invoice;
    expect(inv1.invoiceNumber).toMatch(/^INV\/\d{4}-\d{2}\/\d{4}$/);
    expect(inv1.isInterState).toBe(false);
    expect(Number(inv1.taxableAmount)).toBe(20000);
    expect(Number(inv1.cgstAmount)).toBe(1800);
    expect(Number(inv1.sgstAmount)).toBe(1800);
    expect(Number(inv1.igstAmount)).toBe(0);
    expect(Number(inv1.grandTotal)).toBe(23600);

    // 3. Partial dispatch #2 (30 units) -> Auto-generates Invoice #2 on same order
    const d2 = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/dispatch`)
      .set('Cookie', warehouseCookies)
      .send({ items: [{ salesOrderItemId: itemId, quantity: 30 }] })
      .expect(201);
    const inv2 = d2.body.invoice;
    expect(inv2.invoiceNumber).not.toBe(inv1.invoiceNumber);

    // 4. Partial payment ₹10,000 on Invoice #1
    const p1 = await request(app.getHttpServer())
      .post('/api/v1/payments')
      .set('Cookie', accountantCookies)
      .send({ invoiceId: inv1.id, amount: 10000, method: 'UPI', referenceNumber: 'UTR-1' })
      .expect(201);
    expect(p1.body.invoice.status).toBe('PARTIALLY_PAID');
    expect(Number(p1.body.invoice.balanceDue)).toBe(13600);

    // 5. Overpayment blocked (₹15,000 > ₹13,600)
    await request(app.getHttpServer())
      .post('/api/v1/payments')
      .set('Cookie', accountantCookies)
      .send({ invoiceId: inv1.id, amount: 15000, method: 'UPI' })
      .expect(400);

    // 6. Full remaining payment ₹13,600 -> PAID
    const p2 = await request(app.getHttpServer())
      .post('/api/v1/payments')
      .set('Cookie', accountantCookies)
      .send({ invoiceId: inv1.id, amount: 13600, method: 'BANK_TRANSFER' })
      .expect(201);
    expect(p2.body.invoice.status).toBe('PAID');
    expect(Number(p2.body.invoice.balanceDue)).toBe(0);
  });

  it('computes IGST for inter-state dispatch and generates unique numbers under concurrent dispatches', async () => {
    const createInterOrder = async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set('Cookie', salesCookies)
        .send({
          customerId: interCustomerId,
          items: [{ productId, quantity: 5 }],
          submitImmediately: true,
        })
        .expect(201);
      orderIds.push(res.body.id as string);
      return res.body;
    };

    const [o1, o2] = await Promise.all([createInterOrder(), createInterOrder()]);

    const [d1, d2] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/orders/${o1.id}/dispatch`)
        .set('Cookie', warehouseCookies)
        .send({ items: [{ salesOrderItemId: o1.items[0].id, quantity: 5 }] })
        .expect(201),
      request(app.getHttpServer())
        .post(`/api/v1/orders/${o2.id}/dispatch`)
        .set('Cookie', warehouseCookies)
        .send({ items: [{ salesOrderItemId: o2.items[0].id, quantity: 5 }] })
        .expect(201),
    ]);

    expect(d1.body.invoice.isInterState).toBe(true);
    expect(Number(d1.body.invoice.igstAmount)).toBe(900);
    expect(Number(d1.body.invoice.cgstAmount)).toBe(0);
    expect(d1.body.invoice.invoiceNumber).not.toBe(d2.body.invoice.invoiceNumber);
  });

  it('manages expenses, enforces permissions, and aggregates finance summary', async () => {
    // SALES blocked from expenses & finance summary
    await request(app.getHttpServer())
      .post('/api/v1/expenses')
      .set('Cookie', salesCookies)
      .send({
        category: 'Fuel',
        description: 'Blocked',
        amount: 500,
        paymentMethod: 'CASH',
      })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/finance/summary')
      .set('Cookie', salesCookies)
      .expect(403);

    const expRes = await request(app.getHttpServer())
      .post('/api/v1/expenses')
      .set('Cookie', accountantCookies)
      .send({
        category: 'Logistics',
        description: 'Freight charges',
        amount: 1500,
        paymentMethod: 'BANK_TRANSFER',
      })
      .expect(201);
    expenseIds.push(expRes.body.id as string);

    const summaryRes = await request(app.getHttpServer())
      .get('/api/v1/finance/summary')
      .set('Cookie', accountantCookies)
      .expect(200);
    expect(summaryRes.body.totalInvoiced).toBeGreaterThan(0);
    expect(summaryRes.body.totalPaymentsReceived).toBeGreaterThanOrEqual(23600);
    expect(summaryRes.body.totalExpenses).toBeGreaterThanOrEqual(1500);
  });
});
