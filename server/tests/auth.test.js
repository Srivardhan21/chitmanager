import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import {
  requireAuth,
  requireChitMembership,
  requireChitRole,
  requireOwnershipOrManager,
} from '../src/middleware/auth.js';
import { Chit, Membership } from '../src/models/index.js';
import { clearTestDb, connectTestDb, disconnectTestDb } from './setup.js';

describe('M2: Auth & Per-Chit Role Isolation', () => {
  const app = createApp();

  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it('registers a user, sets httpOnly cookie, and returns profile on /me', async () => {
    const agent = request.agent(app);

    const res = await agent.post('/api/auth/register').send({
      name: 'Aarav Sharma',
      phone: '9876543210',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      name: 'Aarav Sharma',
      phone: '9876543210',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const setCookie = res.headers['set-cookie']?.[0] || '';
    expect(setCookie).toContain('chitmanager_token=');
    expect(setCookie.toLowerCase()).toContain('httponly');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.phone).toBe('9876543210');
    expect(meRes.body.memberships).toEqual([]);
  });

  it('rejects duplicate phone registration and invalid Indian mobile numbers', async () => {
    const badPhone = await request(app).post('/api/auth/register').send({
      name: 'Bad Phone',
      phone: '1234567890',
      password: 'Password123!',
    });
    expect(badPhone.status).toBe(400);
    expect(badPhone.body.error.code).toBe('VALIDATION_ERROR');

    await request(app).post('/api/auth/register').send({
      name: 'First User',
      phone: '9876543211',
      password: 'Password123!',
    });

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Second User',
      phone: '9876543211',
      password: 'Password123!',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('PHONE_EXISTS');
  });

  it('logs in with valid credentials, rejects wrong password, and clears cookie on logout', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Priya Nair',
      phone: '9123456789',
      password: 'SecretPass99',
    });

    const wrong = await request(app).post('/api/auth/login').send({
      phone: '9123456789',
      password: 'WrongPassword',
    });
    expect(wrong.status).toBe(401);

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      phone: '9123456789',
      password: 'SecretPass99',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.name).toBe('Priya Nair');

    await agent.post('/api/auth/logout').expect(200);
    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  it('enforces per-chit roles and ownership isolation', async () => {
    // Build a small test router using the real auth/role/ownership middleware
    const testApp = express();
    testApp.use(cookieParser());
    testApp.get(
      '/chits/:chitId/manager-only',
      requireAuth,
      requireChitMembership('chitId'),
      requireChitRole('manager'),
      (_req, res) => res.json({ ok: true })
    );
    testApp.get(
      '/chits/:chitId/records/:ownerUserId',
      requireAuth,
      requireChitMembership('chitId'),
      requireOwnershipOrManager((req) => req.params.ownerUserId),
      (_req, res) => res.json({ ok: true })
    );
    testApp.use(errorHandler);

    // Register 3 users
    const agentA = request.agent(app);
    const regA = await agentA.post('/api/auth/register').send({
      name: 'Manager A',
      phone: '9000000001',
      password: 'Password123!',
    });
    const cookieA = regA.headers['set-cookie'];

    const regB = await request(app).post('/api/auth/register').send({
      name: 'Manager B',
      phone: '9000000002',
      password: 'Password123!',
    });
    const cookieB = regB.headers['set-cookie'];

    const regC = await request(app).post('/api/auth/register').send({
      name: 'Outsider C',
      phone: '9000000003',
      password: 'Password123!',
    });
    const cookieC = regC.headers['set-cookie'];

    const userAId = regA.body.user.id;
    const userBId = regB.body.user.id;

    // Create Chit 1 (A is manager, B is member) and Chit 2 (B is manager, A is member)
    const chit1 = await Chit.create({
      name: 'Chit One',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      dueDayOfMonth: 5,
      createdBy: userAId,
    });
    const chit2 = await Chit.create({
      name: 'Chit Two',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      dueDayOfMonth: 10,
      createdBy: userBId,
    });

    await Membership.create([
      { chit: chit1._id, user: userAId, role: 'manager', isManager: true, seatNo: 1 },
      { chit: chit1._id, user: userBId, role: 'member', isManager: false, seatNo: 2 },
      { chit: chit2._id, user: userBId, role: 'manager', isManager: true, seatNo: 1 },
      { chit: chit2._id, user: userAId, role: 'member', isManager: false, seatNo: 2 },
    ]);

    // User A is manager in Chit 1, member in Chit 2
    await request(testApp)
      .get(`/chits/${chit1._id}/manager-only`)
      .set('Cookie', cookieA)
      .expect(200);
    await request(testApp)
      .get(`/chits/${chit2._id}/manager-only`)
      .set('Cookie', cookieA)
      .expect(403);

    // User B is manager in Chit 2, member in Chit 1
    await request(testApp)
      .get(`/chits/${chit2._id}/manager-only`)
      .set('Cookie', cookieB)
      .expect(200);
    await request(testApp)
      .get(`/chits/${chit1._id}/manager-only`)
      .set('Cookie', cookieB)
      .expect(403);

    // User C is not a member of either chit
    await request(testApp)
      .get(`/chits/${chit1._id}/manager-only`)
      .set('Cookie', cookieC)
      .expect(403);

    // Ownership: Member B can view own record in Chit 1, not User A's record
    await request(testApp)
      .get(`/chits/${chit1._id}/records/${userBId}`)
      .set('Cookie', cookieB)
      .expect(200);
    await request(testApp)
      .get(`/chits/${chit1._id}/records/${userAId}`)
      .set('Cookie', cookieB)
      .expect(403);

    // Manager A can view Member B's record in Chit 1
    await request(testApp)
      .get(`/chits/${chit1._id}/records/${userBId}`)
      .set('Cookie', cookieA)
      .expect(200);
  });
});
