import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Authentication & Mailpit Password Reset (E2E)', () => {
  let app: INestApplication;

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects invalid credentials with 401', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@vertex.local', password: 'WrongPassword!' })
      .expect(401);
  });

  it('rejects unauthenticated /auth/me with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });

  it('logs in with HTTP-only cookie, fetches /auth/me, and logs out', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@vertex.local', password: 'Password@123' })
      .expect(200);

    expect(loginRes.body.user.email).toBe('admin@vertex.local');
    expect(loginRes.body.user.roles).toContain('ADMIN');

    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    expect(cookies).toBeDefined();
    expect(cookies[0]).toContain('vertex_session=');
    expect(cookies[0]).toContain('HttpOnly');

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookies)
      .expect(200);

    expect(meRes.body.user.email).toBe('admin@vertex.local');
    expect(meRes.body.user.permissions).toContain('users:manage');

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', cookies)
      .expect(200);

    // Session should now be revoked
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookies)
      .expect(401);
  });

  it('handles forgot-password without email enumeration and resets via Mailpit', async () => {
    // 1. Unknown email returns generic 200
    const unknownRes = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nonexistent@vertex.local' })
      .expect(200);
    expect(unknownRes.body.message).toContain('If an account with that email exists');

    // 2. Log in as sales@vertex.local first so we can verify session invalidation after reset
    const salesLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sales@vertex.local', password: 'Password@123' })
      .expect(200);
    const oldCookies = salesLogin.headers['set-cookie'] as unknown as string[];

    // 3. Request password reset
    const knownRes = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'sales@vertex.local' })
      .expect(200);
    expect(knownRes.body.message).toBe(unknownRes.body.message);

    // 4. Fetch latest email from Mailpit API
    const mailpitRes = await fetch('http://localhost:8025/api/v1/messages');
    const mailpitData = (await mailpitRes.json()) as {
      messages: Array<{ ID: string; To: Array<{ Address: string }> }>;
    };
    const latestForSales = mailpitData.messages.find((m) =>
      m.To.some((t) => t.Address === 'sales@vertex.local'),
    );
    expect(latestForSales).toBeDefined();

    const msgDetailRes = await fetch(
      `http://localhost:8025/api/v1/message/${latestForSales!.ID}`,
    );
    const msgDetail = (await msgDetailRes.json()) as { Text: string };
    const tokenMatch = msgDetail.Text.match(/token=([a-f0-9]+)/);
    expect(tokenMatch).not.toBeNull();
    const resetToken = tokenMatch![1];

    // 5. Reset password using single-use token
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, newPassword: 'NewPassword@456' })
      .expect(200);

    // 6. Old session must be invalidated
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', oldCookies)
      .expect(401);

    // 7. Reusing the same token must fail
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, newPassword: 'AnotherPassword@789' })
      .expect(400);

    // 8. Log in with new password and restore original dev password
    const newLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sales@vertex.local', password: 'NewPassword@456' })
      .expect(200);
    const newCookies = newLogin.headers['set-cookie'] as unknown as string[];

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', newCookies)
      .send({ currentPassword: 'NewPassword@456', newPassword: 'Password@123' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', newCookies)
      .expect(200);
  });
});
