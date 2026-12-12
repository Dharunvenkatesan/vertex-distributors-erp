import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Inventory Management, Ledger & Negative Stock (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminCookies: string[];
  let warehouseCookies: string[];
  let salesCookies: string[];
  let testProductId: string;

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
    warehouseCookies = await loginAs('warehouse@vertex.local');
    salesCookies = await loginAs('sales@vertex.local');

    // Create a temporary product for inventory tests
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
        sku: `INV-SKU-${Date.now()}`,
        name: 'Inventory Test Bearing',
        categoryId: catsRes.body[0].id,
        unitId: unitsRes.body[0].id,
        taxRateId: taxRes.body[0].id,
        costPrice: 100,
        sellingPrice: 150,
        reorderLevel: 15,
      })
      .expect(201);
    testProductId = prodRes.body.id as string;
  });

  afterAll(async () => {
    if (testProductId) {
      await prisma.stockMovement.deleteMany({ where: { productId: testProductId } });
      await prisma.inventoryBalance.deleteMany({ where: { productId: testProductId } });
      await prisma.product.delete({ where: { id: testProductId } });
    }
    await app.close();
  });

  it('blocks SALES from receiving or dispatching stock (403)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/inventory/receipts')
      .set('Cookie', salesCookies)
      .send({ productId: testProductId, quantity: 10 })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/inventory/dispatches')
      .set('Cookie', salesCookies)
      .send({ productId: testProductId, quantity: 5 })
      .expect(403);
  });

  it('tracks receipt, adjustment, and negative-stock dispatch in balance and ledger', async () => {
    // 1. Opening Stock +50
    const r1 = await request(app.getHttpServer())
      .post('/api/v1/inventory/receipts')
      .set('Cookie', warehouseCookies)
      .send({
        productId: testProductId,
        quantity: 50,
        movementType: 'OPENING_STOCK',
        reason: 'Initial count',
      })
      .expect(201);
    expect(r1.body.balanceAfter).toBe(50);

    // 2. Purchase Receipt +30 => 80
    const r2 = await request(app.getHttpServer())
      .post('/api/v1/inventory/receipts')
      .set('Cookie', warehouseCookies)
      .send({
        productId: testProductId,
        quantity: 30,
        referenceId: 'PO-TEST-1',
      })
      .expect(201);
    expect(r2.body.balanceAfter).toBe(80);

    // 3. Damaged Adjustment -10 => 70
    const adj = await request(app.getHttpServer())
      .post('/api/v1/inventory/adjustments')
      .set('Cookie', warehouseCookies)
      .send({
        productId: testProductId,
        quantity: 10,
        movementType: 'DAMAGED',
        reason: 'Water damage',
      })
      .expect(201);
    expect(adj.body.balanceAfter).toBe(70);

    // 4. Dispatch -100 => -30 (Negative stock allowed with warning!)
    const disp = await request(app.getHttpServer())
      .post('/api/v1/inventory/dispatches')
      .set('Cookie', warehouseCookies)
      .send({
        productId: testProductId,
        quantity: 100,
        referenceId: 'SO-TEST-1',
      })
      .expect(201);
    expect(disp.body.balanceAfter).toBe(-30);
    expect(disp.body.negativeStockWarning).toBe(true);

    // 5. Verify negative stock filter surfaces the product
    const negList = await request(app.getHttpServer())
      .get('/api/v1/inventory?stockStatus=negative')
      .set('Cookie', warehouseCookies)
      .expect(200);
    expect(
      negList.body.items.some(
        (i: { productId: string; availableQty: number; status: string }) =>
          i.productId === testProductId && i.availableQty === -30 && i.status === 'NEGATIVE',
      ),
    ).toBe(true);

    // 6. Verify immutable ledger has all 4 movements
    const movRes = await request(app.getHttpServer())
      .get(`/api/v1/inventory/movements?productId=${testProductId}`)
      .set('Cookie', warehouseCookies)
      .expect(200);
    expect(movRes.body.items.length).toBe(4);
  });
});
