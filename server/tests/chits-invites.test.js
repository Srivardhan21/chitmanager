import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Invite } from '../src/models/index.js';
import { clearTestDb, connectTestDb, disconnectTestDb } from './setup.js';

describe('M3: Chits, Invite Links & 20-Seat Limit', () => {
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

  async function registerAndAgent(name, phone) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      name,
      phone,
      password: 'Password123!',
    });
    expect(res.status).toBe(201);
    return { agent, user: res.body.user };
  }

  it('creates a chit assigning creator to seat 1 as manager, and lists chits', async () => {
    const { agent } = await registerAndAgent('Manager One', '9800000001');

    const createRes = await agent.post('/api/chits').send({
      name: 'Diwali Gold Chit',
      description: '20-month family & friends chit',
      startDate: '2026-01-01',
      dueDayOfMonth: 5,
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.chit).toMatchObject({
      name: 'Diwali Gold Chit',
      dueDayOfMonth: 5,
      memberCount: 1,
      totalSeats: 20,
    });
    expect(createRes.body.membership).toMatchObject({
      role: 'manager',
      isManager: true,
      seatNo: 1,
      liftedMonth: null,
    });

    const listRes = await agent.get('/api/chits');
    expect(listRes.status).toBe(200);
    expect(listRes.body.chits).toHaveLength(1);
    expect(listRes.body.chits[0].chit.name).toBe('Diwali Gold Chit');
  });

  it('supports invite preview, acceptance, single-use, revoke, expiry, and max 20 seats', async () => {
    const { agent: managerAgent } = await registerAndAgent('Manager', '9810000000');
    const chitRes = await managerAgent.post('/api/chits').send({
      name: 'Monthly Chit 2026',
      startDate: '2026-01-01',
      dueDayOfMonth: 10,
    });
    const chitId = chitRes.body.chit.id;

    // Generate invite #1 and preview it
    const inv1Res = await managerAgent.post(`/api/chits/${chitId}/invites`).expect(201);
    const token1 = inv1Res.body.invite.token;

    const preview = await request(app).get(`/api/invites/${token1}`).expect(200);
    expect(preview.body.status).toBe('pending');
    expect(preview.body.isExpired).toBe(false);
    expect(preview.body.chit.name).toBe('Monthly Chit 2026');

    // Member 2 accepts invite #1
    const { agent: m2Agent } = await registerAndAgent('Member 2', '9810000002');
    const accept1 = await m2Agent.post(`/api/invites/${token1}/accept`).expect(201);
    expect(accept1.body.membership).toMatchObject({
      role: 'member',
      isManager: false,
      seatNo: 2,
    });

    // Single-use check: another user cannot reuse token1
    const { agent: m3Agent } = await registerAndAgent('Member 3', '9810000003');
    const reuse = await m3Agent.post(`/api/invites/${token1}/accept`);
    expect(reuse.status).toBe(409);

    // Non-manager cannot create invites
    await m2Agent.post(`/api/chits/${chitId}/invites`).expect(403);

    // Revoke check
    const invRevokeRes = await managerAgent.post(`/api/chits/${chitId}/invites`).expect(201);
    await managerAgent
      .post(`/api/chits/${chitId}/invites/${invRevokeRes.body.invite.id}/revoke`)
      .expect(200);
    const acceptRevoked = await m3Agent.post(
      `/api/invites/${invRevokeRes.body.invite.token}/accept`
    );
    expect(acceptRevoked.status).toBe(410);

    // Expired check
    const invExpiredRes = await managerAgent.post(`/api/chits/${chitId}/invites`).expect(201);
    await Invite.updateOne(
      { _id: invExpiredRes.body.invite.id },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );
    const acceptExpired = await m3Agent.post(
      `/api/invites/${invExpiredRes.body.invite.token}/accept`
    );
    expect(acceptExpired.status).toBe(410);

    // Fill remaining seats 3..20
    for (let seat = 3; seat <= 20; seat += 1) {
      const phone = `98200000${String(seat).padStart(2, '0')}`;
      const { agent: memberAgent } =
        seat === 3 ? { agent: m3Agent } : await registerAndAgent(`Member ${seat}`, phone);
      const inv = await managerAgent.post(`/api/chits/${chitId}/invites`).expect(201);
      const acc = await memberAgent
        .post(`/api/invites/${inv.body.invite.token}/accept`)
        .expect(201);
      expect(acc.body.membership.seatNo).toBe(seat);
    }

    // 21st invite creation must be rejected (409 CHIT_FULL)
    const fullInviteRes = await managerAgent.post(`/api/chits/${chitId}/invites`);
    expect(fullInviteRes.status).toBe(409);
    expect(fullInviteRes.body.error.code).toBe('CHIT_FULL');

    // Verify 20 members in manager's member list
    const membersRes = await managerAgent.get(`/api/chits/${chitId}/members`).expect(200);
    expect(membersRes.body.members).toHaveLength(20);
    expect(membersRes.body.members[0].seatNo).toBe(1);
    expect(membersRes.body.members[19].seatNo).toBe(20);
  });
});
