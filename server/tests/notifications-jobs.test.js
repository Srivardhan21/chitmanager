import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AuditLog, OutboxMessage } from '../src/models/index.js';
import { runDailyReminders } from '../src/modules/jobs/reminder.job.js';
import { clearTestDb, connectTestDb, disconnectTestDb } from './setup.js';

describe('M7: Mock Notifications, Outbox & Daily Reminder Job', () => {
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
      phone: '9500000001',
      password: 'Password123!',
    });

    const chitRes = await managerAgent.post('/api/chits').send({
      name: 'Reminder Test Chit',
      startDate: '2026-03-01',
      dueDayOfMonth: 10,
    });
    const chitId = chitRes.body.chit.id;

    const memberAgents = [];
    for (let seat = 2; seat <= 20; seat += 1) {
      const agent = request.agent(app);
      await agent.post('/api/auth/register').send({
        name: `Member ${seat}`,
        phone: `95000000${String(seat).padStart(2, '0')}`,
        password: 'Password123!',
      });
      const inv = await managerAgent.post(`/api/chits/${chitId}/invites`).expect(201);
      await agent.post(`/api/invites/${inv.body.invite.token}/accept`).expect(201);
      memberAgents.push({ agent, seatNo: seat });
    }

    const cycleRes = await managerAgent.post(`/api/chits/${chitId}/cycles/open`).expect(201);
    const cycleId = cycleRes.body.cycle.id;

    return { managerAgent, chitId, cycleId, memberAgents };
  }

  it('sends manual reminder to outbox and audit log, and blocks non-managers', async () => {
    const { managerAgent, chitId, cycleId, memberAgents } = await setupChitAndOpenMonth1();

    const paymentsRes = await managerAgent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/payments`)
      .expect(200);
    const targetPayment = paymentsRes.body.payments.find((p) => p.membership.seatNo === 2);

    // Non-manager cannot trigger reminders or view outbox
    await memberAgents[0].agent
      .post(`/api/chits/${chitId}/payments/${targetPayment.id}/remind`)
      .expect(403);
    await memberAgents[0].agent.get(`/api/chits/${chitId}/outbox`).expect(403);

    // Manager triggers manual reminder
    const remRes = await managerAgent
      .post(`/api/chits/${chitId}/payments/${targetPayment.id}/remind`)
      .expect(201);
    expect(remRes.body.delivery.provider).toBe('mock');

    const outboxRes = await managerAgent.get(`/api/chits/${chitId}/outbox`).expect(200);
    expect(outboxRes.body.messages).toHaveLength(1);
    expect(outboxRes.body.messages[0].phone).toBe('9500000002');

    const auditEntry = await AuditLog.findOne({
      chit: chitId,
      type: 'reminder_sent',
      entityId: targetPayment.id,
    }).lean();
    expect(auditEntry).not.toBeNull();
  });

  it('runs daily reminder job on schedule, skips submitted/confirmed, and deduplicates same-day runs', async () => {
    const { managerAgent, chitId, cycleId, memberAgents } = await setupChitAndOpenMonth1();

    // Seat 2 submits payment (should NOT be reminded)
    const m2Payments = await memberAgents[0].agent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/payments`)
      .expect(200);
    await memberAgents[0].agent
      .post(`/api/chits/${chitId}/payments/${m2Payments.body.payments[0].id}/submit`)
      .send({ method: 'upi', referenceNumber: 'UPI-PAID-2' })
      .expect(200);

    // Seat 3 has payment confirmed by manager (should NOT be reminded)
    const mgrPayments = await managerAgent
      .get(`/api/chits/${chitId}/cycles/${cycleId}/payments`)
      .expect(200);
    const seat3Payment = mgrPayments.body.payments.find((p) => p.membership.seatNo === 3);
    await managerAgent
      .post(`/api/chits/${chitId}/payments/${seat3Payment.id}/record`)
      .send({ method: 'cash', referenceNumber: 'CASH-3' })
      .expect(200);

    // Due date is 2026-03-10. Run at 9:00 AM IST on 2026-03-08 (2 days before)
    const twoDaysBefore = new Date('2026-03-08T03:30:00.000Z');
    const run1 = await runDailyReminders(twoDaysBefore);
    expect(run1.checked).toBe(18); // 20 - 1 submitted - 1 confirmed
    expect(run1.sent).toBe(18);

    // Running again the same IST day must deduplicate (0 sent)
    const run1Duplicate = await runDailyReminders(new Date('2026-03-08T06:00:00.000Z'));
    expect(run1Duplicate.sent).toBe(0);

    // 1 day before (2026-03-09) -> 0 sent
    const oneDayBefore = await runDailyReminders(new Date('2026-03-09T03:30:00.000Z'));
    expect(oneDayBefore.sent).toBe(0);

    // On due date (2026-03-10) -> 18 sent
    const onDueDate = await runDailyReminders(new Date('2026-03-10T03:30:00.000Z'));
    expect(onDueDate.sent).toBe(18);

    // 3 days overdue (2026-03-13) -> 18 sent
    const threeDaysOverdue = await runDailyReminders(new Date('2026-03-13T03:30:00.000Z'));
    expect(threeDaysOverdue.sent).toBe(18);

    const totalOutbox = await OutboxMessage.countDocuments({ chit: chitId });
    expect(totalOutbox).toBe(54); // 18 * 3 days
  });
});
