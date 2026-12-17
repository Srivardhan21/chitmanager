import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { clearTestDb, connectTestDb, disconnectTestDb } from './setup.js';

describe('M10: Reports API (Monthly Summary & Defaulters)', () => {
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

  it('returns monthly summary and defaulters for manager and blocks members with 403', async () => {
    const managerAgent = request.agent(app);
    await managerAgent.post('/api/auth/register').send({
      name: 'Manager',
      phone: '9400000001',
      password: 'Password123!',
    });

    const chitRes = await managerAgent.post('/api/chits').send({
      name: 'Reports Chit',
      startDate: '2025-01-01',
      dueDayOfMonth: 5,
    });
    const chitId = chitRes.body.chit.id;

    let memberAgent;
    for (let seat = 2; seat <= 20; seat += 1) {
      const agent = request.agent(app);
      await agent.post('/api/auth/register').send({
        name: `Member ${seat}`,
        phone: `94000000${String(seat).padStart(2, '0')}`,
        password: 'Password123!',
      });
      const inv = await managerAgent.post(`/api/chits/${chitId}/invites`).expect(201);
      await agent.post(`/api/invites/${inv.body.invite.token}/accept`).expect(201);
      if (seat === 2) memberAgent = agent;
    }

    const cycleRes = await managerAgent.post(`/api/chits/${chitId}/cycles/open`).expect(201);
    const cycleId = cycleRes.body.cycle.id;

    const paymentsRes = await managerAgent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/payments`)
      .expect(200);

    // Record first 2 payments (Seat 1 = Rs 0, Seat 2 = Rs 2,500) and cover Seat 3
    await managerAgent
      .post(`/api/chits/${chitId}/payments/${paymentsRes.body.payments[0].id}/record`)
      .send({ method: 'other', referenceNumber: 'MGR-0' })
      .expect(200);
    await managerAgent
      .post(`/api/chits/${chitId}/payments/${paymentsRes.body.payments[1].id}/record`)
      .send({ method: 'upi', referenceNumber: 'UPI-2' })
      .expect(200);
    await managerAgent
      .post(`/api/chits/${chitId}/payments/${paymentsRes.body.payments[2].id}/cover`)
      .expect(200);

    // Member cannot access manager reports
    await memberAgent.get(`/api/chits/${chitId}/reports/monthly-summary`).expect(403);
    await memberAgent.get(`/api/chits/${chitId}/reports/defaulters`).expect(403);

    const summaryRes = await managerAgent
      .get(`/api/chits/${chitId}/reports/monthly-summary`)
      .expect(200);
    expect(summaryRes.body.summary).toHaveLength(1);
    expect(summaryRes.body.summary[0].collectedPaise).toBe(250_000);
    expect(summaryRes.body.summary[0].coveredPaise).toBe(250_000);
    expect(summaryRes.body.summary[0].confirmedCount).toBe(2);

    const defaultersRes = await managerAgent
      .get(`/api/chits/${chitId}/reports/defaulters`)
      .expect(200);
    // 17 pending + 1 covered = 18 unpaid/receivable rows
    expect(defaultersRes.body.defaulters).toHaveLength(18);
  });
});
