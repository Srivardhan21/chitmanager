import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Chit } from '../src/models/index.js';
import { clearTestDb, connectTestDb, disconnectTestDb } from './setup.js';

describe('M5: Payments, Approval Flow, Double-Approval Protection & Audit Log', () => {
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

  async function setupChitWithCycle() {
    const managerAgent = request.agent(app);
    await managerAgent.post('/api/auth/register').send({
      name: 'Manager',
      phone: '9700000001',
      password: 'Password123!',
    });

    const chitRes = await managerAgent.post('/api/chits').send({
      name: 'Payment Test Chit',
      startDate: '2026-01-01',
      dueDayOfMonth: 5,
    });
    const chitId = chitRes.body.chit.id;

    const memberAgents = [];
    for (let seat = 2; seat <= 20; seat += 1) {
      const agent = request.agent(app);
      await agent.post('/api/auth/register').send({
        name: `Member ${seat}`,
        phone: `97000000${String(seat).padStart(2, '0')}`,
        password: 'Password123!',
      });
      const inv = await managerAgent.post(`/api/chits/${chitId}/invites`).expect(201);
      const acc = await agent.post(`/api/invites/${inv.body.invite.token}/accept`).expect(201);
      memberAgents.push({
        agent,
        membershipId: acc.body.membership.id,
        seatNo: seat,
      });
    }

    const cycleRes = await managerAgent.post(`/api/chits/${chitId}/cycles/open`).expect(201);
    const cycleId = cycleRes.body.cycle.id;

    return { managerAgent, chitId, cycleId, memberAgents };
  }

  it('handles submit, reject, re-submit, confirm, and prevents double-approval', async () => {
    const { managerAgent, chitId, cycleId, memberAgents } = await setupChitWithCycle();
    const m2 = memberAgents[0];
    const m3 = memberAgents[1];

    // Member 2 sees only their own payment; Manager sees all 20
    const m2List = await m2.agent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/payments`)
      .expect(200);
    expect(m2List.body.payments).toHaveLength(1);
    const m2PaymentId = m2List.body.payments[0].id;

    const mgrList = await managerAgent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/payments`)
      .expect(200);
    expect(mgrList.body.payments).toHaveLength(20);

    // Member 3 cannot submit Member 2's payment
    await m3.agent
      .post(`/api/chits/${chitId}/payments/${m2PaymentId}/submit`)
      .send({ method: 'upi', referenceNumber: 'UPI123' })
      .expect(403);

    // Member 2 submits payment
    const sub1 = await m2.agent
      .post(`/api/chits/${chitId}/payments/${m2PaymentId}/submit`)
      .send({ method: 'upi', referenceNumber: 'UPI-WRONG' })
      .expect(200);
    expect(sub1.body.payment.status).toBe('submitted');

    // Member 2 cannot confirm their own payment
    await m2.agent.post(`/api/chits/${chitId}/payments/${m2PaymentId}/confirm`).expect(403);

    // Manager rejects with reason
    const rej = await managerAgent
      .post(`/api/chits/${chitId}/payments/${m2PaymentId}/reject`)
      .send({ reason: 'Reference number not found in bank statement' })
      .expect(200);
    expect(rej.body.payment.status).toBe('rejected');
    expect(rej.body.payment.rejectionReason).toBe('Reference number not found in bank statement');

    // Member 2 re-submits with valid reference
    await m2.agent
      .post(`/api/chits/${chitId}/payments/${m2PaymentId}/submit`)
      .send({ method: 'upi', referenceNumber: 'UPI-VALID-001' })
      .expect(200);

    // Manager confirms -> receiptNumber = 1
    const conf1 = await managerAgent
      .post(`/api/chits/${chitId}/payments/${m2PaymentId}/confirm`)
      .expect(200);
    expect(conf1.body.payment.status).toBe('confirmed');
    expect(conf1.body.payment.receiptNumber).toBe(1);

    // Double-approval protection: confirming again fails with 409, receiptCounter stays 1
    const doubleConf = await managerAgent.post(
      `/api/chits/${chitId}/payments/${m2PaymentId}/confirm`
    );
    expect(doubleConf.status).toBe(409);
    expect(doubleConf.body.error.code).toBe('ALREADY_CONFIRMED');

    const chit = await Chit.findById(chitId).lean();
    expect(chit.receiptCounter).toBe(1);

    // Confirmed payment is immutable (cannot reject or re-submit)
    await managerAgent
      .post(`/api/chits/${chitId}/payments/${m2PaymentId}/reject`)
      .send({ reason: 'Trying to mutate confirmed' })
      .expect(409);

    // Adjustments create an AuditLog entry without modifying the payment
    const adj = await managerAgent
      .post(`/api/chits/${chitId}/payments/${m2PaymentId}/adjust`)
      .send({ note: 'Verified bank UTR manually' })
      .expect(201);
    expect(adj.body.adjustment.type).toBe('payment_adjustment');
  });

  it('supports manager recording on behalf and covering gaps (receivables)', async () => {
    const { managerAgent, chitId, cycleId, memberAgents } = await setupChitWithCycle();
    const m2 = memberAgents[0];
    const m3 = memberAgents[1];

    const m2List = await m2.agent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/payments`)
      .expect(200);
    const m2PaymentId = m2List.body.payments[0].id;

    const m3List = await m3.agent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/payments`)
      .expect(200);
    const m3PaymentId = m3List.body.payments[0].id;

    // Manager records Member 2's cash payment directly -> confirmed + receipt #1
    const rec = await managerAgent
      .post(`/api/chits/${chitId}/payments/${m2PaymentId}/record`)
      .send({ method: 'cash', referenceNumber: 'CASH-M2-01' })
      .expect(200);
    expect(rec.body.payment.status).toBe('confirmed');
    expect(rec.body.payment.recordedByManager).toBe(true);
    expect(rec.body.payment.receiptNumber).toBe(1);

    // Manager covers Member 3's gap -> status = covered, coveredByManager = true, NO receipt
    const cov = await managerAgent
      .post(`/api/chits/${chitId}/payments/${m3PaymentId}/cover`)
      .expect(200);
    expect(cov.body.payment.status).toBe('covered');
    expect(cov.body.payment.coveredByManager).toBe(true);
    expect(cov.body.payment.receiptNumber).toBeNull();

    const recs = await managerAgent.get(`/api/chits/${chitId}/receivables`).expect(200);
    expect(recs.body.receivables).toHaveLength(1);
    expect(recs.body.receivables[0].status).toBe('covered');

    // Later Member 3 pays and submits reference, Manager confirms -> receipt #2, coveredByManager stays true
    await m3.agent
      .post(`/api/chits/${chitId}/payments/${m3PaymentId}/submit`)
      .send({ method: 'bank', referenceNumber: 'NEFT-REPAY-3' })
      .expect(200);

    const cleared = await managerAgent
      .post(`/api/chits/${chitId}/payments/${m3PaymentId}/confirm`)
      .expect(200);
    expect(cleared.body.payment.status).toBe('confirmed');
    expect(cleared.body.payment.coveredByManager).toBe(true);
    expect(cleared.body.payment.receiptNumber).toBe(2);

    const logs = await managerAgent.get(`/api/chits/${chitId}/audit-logs`).expect(200);
    expect(logs.body.auditLogs.length).toBeGreaterThanOrEqual(4);
  });
});
