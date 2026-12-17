import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Membership, Payment } from '../src/models/index.js';
import { clearTestDb, connectTestDb, disconnectTestDb } from './setup.js';

describe('M6: Payouts (Transaction), Sequential Receipt Numbering & PDF Receipts', () => {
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

  async function setupChitAndOpenMonth1() {
    const managerAgent = request.agent(app);
    await managerAgent.post('/api/auth/register').send({
      name: 'Manager',
      phone: '9600000001',
      password: 'Password123!',
    });

    const chitRes = await managerAgent.post('/api/chits').send({
      name: 'Payout Test Chit',
      startDate: '2026-01-01',
      dueDayOfMonth: 5,
    });
    const chitId = chitRes.body.chit.id;
    const managerMembershipId = chitRes.body.membership.id;

    const memberAgents = [];
    for (let seat = 2; seat <= 20; seat += 1) {
      const agent = request.agent(app);
      await agent.post('/api/auth/register').send({
        name: `Member ${seat}`,
        phone: `96000000${String(seat).padStart(2, '0')}`,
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

    return { managerAgent, managerMembershipId, chitId, cycleId, memberAgents };
  }

  it('records payout atomically, increments sequential receipts, updates liftedMonth, and generates PDFs', async () => {
    const { managerAgent, chitId, cycleId, memberAgents } = await setupChitAndOpenMonth1();
    const winner = memberAgents[0]; // Seat 2
    const otherMember = memberAgents[1]; // Seat 3

    // Winner submits request and manager picks them
    await winner.agent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/requests`)
      .send({ reason: 'Home renovation' })
      .expect(201);
    await managerAgent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/select-winner`)
      .send({ membershipId: winner.membershipId })
      .expect(200);

    // Payout blocked while payments are pending
    const notReady = await managerAgent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/payout`)
      .send({ method: 'bank', referenceNumber: 'NEFT-WIN-1' });
    expect(notReady.status).toBe(409);

    // Record all 20 payments via manager (receipts 1..20)
    const paymentsRes = await managerAgent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/payments`)
      .expect(200);
    for (const [idx, p] of paymentsRes.body.payments.entries()) {
      const rec = await managerAgent
        .post(`/api/chits/${chitId}/payments/${p.id}/record`)
        .send({ method: 'upi', referenceNumber: `REF-${idx + 1}` })
        .expect(200);
      expect(rec.body.payment.receiptNumber).toBe(idx + 1);
    }

    // Record payout -> receipt #21, cycle -> paid_out, winner liftedMonth -> 1
    const payoutRes = await managerAgent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/payout`)
      .send({ method: 'bank', referenceNumber: 'NEFT-PAYOUT-M1' })
      .expect(201);
    expect(payoutRes.body.payout.amountPaise).toBe(4_750_000);
    expect(payoutRes.body.payout.isSelfSettlement).toBe(false);
    expect(payoutRes.body.payout.receiptNumber).toBe(21);

    const updatedWinner = await Membership.findById(winner.membershipId).lean();
    expect(updatedWinner.liftedMonth).toBe(1);

    // Close cycle 1 and open cycle 2 -> verify winner now pays Rs 3,000 (300,000 paise)
    await managerAgent.post(`/api/chits/${chitId}/cycles/${cycleId}/close`).expect(200);
    const cycle2Res = await managerAgent.post(`/api/chits/${chitId}/cycles/open`).expect(201);
    expect(cycle2Res.body.cycle.monthNumber).toBe(2);
    expect(cycle2Res.body.cycle.payoutAmountPaise).toBe(4_800_000);

    const winnerM2Payment = await Payment.findOne({
      cycle: cycle2Res.body.cycle.id,
      membership: winner.membershipId,
    }).lean();
    expect(winnerM2Payment.amountPaise).toBe(300_000);

    // Download payment PDF receipt as winner
    const winnerPaymentId = paymentsRes.body.payments.find(
      (p) => p.membership.id === winner.membershipId
    ).id;
    const pdfRes = await winner.agent
      .get(`/api/chits/${chitId}/receipts/payment/${winnerPaymentId}/pdf`)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Download payout PDF receipt as winner
    const payoutPdf = await winner.agent
      .get(`/api/chits/${chitId}/receipts/payout/${payoutRes.body.payout.id}/pdf`)
      .expect(200);
    expect(payoutPdf.headers['content-type']).toContain('application/pdf');
    expect(payoutPdf.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Another member cannot download winner's payment or payout receipt
    await otherMember.agent
      .get(`/api/chits/${chitId}/receipts/payment/${winnerPaymentId}/pdf`)
      .expect(403);
    await otherMember.agent
      .get(`/api/chits/${chitId}/receipts/payout/${payoutRes.body.payout.id}/pdf`)
      .expect(403);
  });

  it('records manager self-settlement with sequential receipt and PDF', async () => {
    const { managerAgent, managerMembershipId, chitId, cycleId } = await setupChitAndOpenMonth1();

    // Manager submits win request and picks self
    await managerAgent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/requests`)
      .send({ reason: 'Manager seat lift in Month 1' })
      .expect(201);
    await managerAgent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/select-winner`)
      .send({ membershipId: managerMembershipId })
      .expect(200);

    // Cover all 20 payments (no receipts issued for covered)
    const paymentsRes = await managerAgent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/payments`)
      .expect(200);
    for (const p of paymentsRes.body.payments) {
      await managerAgent.post(`/api/chits/${chitId}/payments/${p.id}/cover`).expect(200);
    }

    const payoutRes = await managerAgent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/payout`)
      .send({ method: 'other', referenceNumber: 'SELF-SETTLE-M1' })
      .expect(201);
    expect(payoutRes.body.payout.isSelfSettlement).toBe(true);
    expect(payoutRes.body.payout.receiptNumber).toBe(1);

    const pdfRes = await managerAgent
      .get(`/api/chits/${chitId}/receipts/payout/${payoutRes.body.payout.id}/pdf`)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});
