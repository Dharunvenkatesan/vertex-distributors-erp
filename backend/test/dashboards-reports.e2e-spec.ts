import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Role Dashboards & Reports (E2E)', () => {
  let app: INestApplication;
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

  it('enforces role permissions across all 5 dashboard endpoints', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/dashboards/admin')
      .set('Cookie', salesCookies)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/dashboards/accountant')
      .set('Cookie', warehouseCookies)
      .expect(403);

    const adminRes = await request(app.getHttpServer())
      .get('/api/v1/dashboards/admin?preset=fy')
      .set('Cookie', adminCookies)
      .expect(200);
    expect(adminRes.body.kpis.totalEmployees).toBeGreaterThanOrEqual(5);

    const managerRes = await request(app.getHttpServer())
      .get('/api/v1/dashboards/manager?preset=month')
      .set('Cookie', managerCookies)
      .expect(200);
    expect(managerRes.body.kpis).toBeDefined();

    const salesRes = await request(app.getHttpServer())
      .get('/api/v1/dashboards/sales?preset=week')
      .set('Cookie', salesCookies)
      .expect(200);
    expect(salesRes.body.kpis).toBeDefined();

    const whRes = await request(app.getHttpServer())
      .get('/api/v1/dashboards/warehouse?preset=today')
      .set('Cookie', warehouseCookies)
      .expect(200);
    expect(whRes.body.kpis).toBeDefined();

    const accRes = await request(app.getHttpServer())
      .get('/api/v1/dashboards/accountant?preset=fy')
      .set('Cookie', accountantCookies)
      .expect(200);
    expect(accRes.body.gstSummary).toBeDefined();
  });

  it('returns paginated JSON reports and CSV exports with permission checks', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/reports/gst')
      .set('Cookie', salesCookies)
      .expect(403);

    const custReport = await request(app.getHttpServer())
      .get('/api/v1/reports/sales-by-customer?preset=fy')
      .set('Cookie', salesCookies)
      .expect(200);
    expect(custReport.body.meta).toBeDefined();

    const csvRes = await request(app.getHttpServer())
      .get('/api/v1/reports/gst?format=csv')
      .set('Cookie', accountantCookies)
      .expect(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('"Invoice #","Customer","GSTIN"');
  });
});
