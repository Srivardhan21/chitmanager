import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AuditLog, Membership, Payment } from '../src/models/index.js';
import { clearTestDb, connectTestDb, disconnectTestDb } from './setup.js';

describe('M4: Cycles, Win Requests, Manual Winner & Lottery Fallback', () => {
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

  async function setupFullChit() {
    const managerAgent = request.agent(app);
    await managerAgent.post('/api/auth/register').send({
      name: 'Manager',
      phone: '9900000001',
      password: 'Password123!',
    });

    const chitRes = await managerAgent.post('/api/chits').send({
      name: 'Full 20-Seat Chit',
      startDate: '2026-01-01',
      dueDayOfMonth: 5,
    });
    const chitId = chitRes.body.chit.id;
    const managerMembershipId = chitRes.body.membership.id;

    const memberAgents = [];
    for (let seat = 2; seat <= 20; seat += 1) {
      const agent = request.agent(app);
      const reg = await agent.post('/api/auth/register').send({
        name: `Member ${seat}`,
        phone: `99000000${String(seat).padStart(2, '0')}`,
        password: 'Password123!',
      });
      const inv = await managerAgent.post(`/api/chits/${chitId}/invites`).expect(201);
      const acc = await agent.post(`/api/invites/${inv.body.invite.token}/accept`).expect(201);
      memberAgents.push({
        agent,
        userId: reg.body.user.id,
        membershipId: acc.body.membership.id,
        seatNo: seat,
      });
    }

    return { managerAgent, managerMembershipId, chitId, memberAgents };
  }

  it('blocks opening cycle before 20 seats are filled', async () => {
    const managerAgent = request.agent(app);
    await managerAgent.post('/api/auth/register').send({
      name: 'Manager',
      phone: '9911111111',
      password: 'Password123!',
    });
    const chitRes = await managerAgent.post('/api/chits').send({
      name: 'Incomplete Chit',
      startDate: '2026-01-01',
      dueDayOfMonth: 5,
    });

    const openRes = await managerAgent.post(`/api/chits/${chitRes.body.chit.id}/cycles/open`);
    expect(openRes.status).toBe(409);
    expect(openRes.body.error.code).toBe('CHIT_NOT_FULL');
  });

  it('opens month 1, generates 20 payments, handles win requests, manual pick, and winner change', async () => {
    const { managerAgent, chitId, memberAgents } = await setupFullChit();

    // Open Month 1
    const openRes = await managerAgent.post(`/api/chits/${chitId}/cycles/open`).expect(201);
    const cycleId = openRes.body.cycle.id;
    expect(openRes.body.cycle.monthNumber).toBe(1);
    expect(openRes.body.cycle.status).toBe('open');
    expect(openRes.body.cycle.payoutAmountPaise).toBe(4_750_000); // Rs 47,500

    const payments = await Payment.find({ cycle: cycleId }).lean();
    expect(payments).toHaveLength(20);
    const zeroPayments = payments.filter((p) => p.amountPaise === 0);
    const basePayments = payments.filter((p) => p.amountPaise === 250_000);
    expect(zeroPayments).toHaveLength(1);
    expect(basePayments).toHaveLength(19);

    // Members 2 and 3 submit win requests
    await memberAgents[0].agent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/requests`)
      .send({ reason: 'Medical emergency expenses' })
      .expect(201);

    await memberAgents[1].agent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/requests`)
      .send({ reason: 'College tuition fee' })
      .expect(201);

    // Member 2 sees only their own request; Manager sees both
    const m2Reqs = await memberAgents[0].agent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/requests`)
      .expect(200);
    expect(m2Reqs.body.winRequests).toHaveLength(1);

    const mgrReqs = await managerAgent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/requests`)
      .expect(200);
    expect(mgrReqs.body.winRequests).toHaveLength(2);

    // Lottery is blocked because requests exist
    const lotteryBlocked = await managerAgent.post(
      `/api/chits/${chitId}/cycles/${cycleId}/lottery`
    );
    expect(lotteryBlocked.status).toBe(409);

    // Manager selects Member 2
    const pick1 = await managerAgent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/select-winner`)
      .send({ membershipId: memberAgents[0].membershipId })
      .expect(200);
    expect(pick1.body.cycle.status).toBe('winner_selected');
    expect(pick1.body.cycle.selectionMethod).toBe('manual');

    // Manager changes winner to Member 3 before paid_out
    const pick2 = await managerAgent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/select-winner`)
      .send({ membershipId: memberAgents[1].membershipId })
      .expect(200);
    expect(pick2.body.cycle.winnerMembership).toBe(memberAgents[1].membershipId);

    const changeLog = await AuditLog.findOne({
      cycle: cycleId,
      type: 'winner_changed',
    }).lean();
    expect(changeLog).not.toBeNull();
  });

  it('runs lottery among eligible non-winners when zero win requests exist', async () => {
    const { managerAgent, chitId, memberAgents } = await setupFullChit();

    // Mark seat 2 as already won in month 1
    await Membership.updateOne({ _id: memberAgents[0].membershipId }, { $set: { liftedMonth: 1 } });

    const openRes = await managerAgent.post(`/api/chits/${chitId}/cycles/open`).expect(201);
    const cycleId = openRes.body.cycle.id;

    // Already-lifted member cannot submit a win request
    const blockedReq = await memberAgents[0].agent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/requests`)
      .send({ reason: 'Trying to win twice' });
    expect(blockedReq.status).toBe(409);
    expect(blockedReq.body.error.code).toBe('ALREADY_WON');

    // Run lottery (0 requests)
    const lotteryRes = await managerAgent
      .post(`/api/chits/${chitId}/cycles/${cycleId}/lottery`)
      .expect(200);

    expect(lotteryRes.body.cycle.status).toBe('winner_selected');
    expect(lotteryRes.body.cycle.selectionMethod).toBe('lottery');
    expect(lotteryRes.body.cycle.lotteryEligibleMembers).toHaveLength(19);
    expect(lotteryRes.body.cycle.lotteryEligibleMembers).not.toContain(
      memberAgents[0].membershipId
    );
    expect(lotteryRes.body.cycle.lotteryWinner).toBeTruthy();
  });
});
