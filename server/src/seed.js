import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import {
  TOTAL_SEATS,
  calculateInstallmentPaise,
  calculateMonthlyPayoutPaise,
  computeCycleDueDate,
} from '@chitmanager/shared';
import { env } from './config/env.js';
import {
  AuditLog,
  Chit,
  Cycle,
  Membership,
  OutboxMessage,
  Payment,
  Payout,
  User,
  WinRequest,
} from './models/index.js';

const DEMO_PASSWORD = 'Password123!';

async function seed() {
  if (!env.mongodbUri) {
    console.error('MONGODB_URI is required in .env to run the seed script.');
    process.exit(1);
  }

  await mongoose.connect(env.mongodbUri);
  console.info('Connected to MongoDB for seeding...');

  const existingManager = await User.findOne({ phone: '9876543210' }).lean();
  if (existingManager) {
    console.info('Demo manager (9876543210) already exists. Skipping seed to avoid duplicates.');
    await mongoose.disconnect();
    return;
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // 1. Create 1 manager + 19 outsider members
  const users = [];
  const managerUser = await User.create({
    name: 'Rajesh Verma (Manager)',
    phone: '9876543210',
    passwordHash,
  });
  users.push(managerUser);

  const memberNames = [
    'Ananya Iyer',
    'Vikram Patel',
    'Priya Nair',
    'Karthik Reddy',
    'Sneha Kulkarni',
    'Arjun Mehta',
    'Divya Krishnan',
    'Rohan Deshmukh',
    'Meera Joshi',
    'Siddharth Rao',
    'Kavita Menon',
    'Nikhil Gupta',
    'Pooja Bansal',
    'Aditya Singh',
    'Neha Kapoor',
    'Suresh Babu',
    'Lakshmi Narayanan',
    'Varun Malhotra',
    'Deepika Choudhary',
  ];

  for (let i = 0; i < TOTAL_SEATS - 1; i += 1) {
    const phone = `98765432${String(11 + i).padStart(2, '0')}`;
    const u = await User.create({
      name: memberNames[i],
      phone,
      passwordHash,
    });
    users.push(u);
  }

  // 2. Create Chit (started 3 months ago so Month 1-3 are closed and Month 4 is open)
  const now = new Date();
  const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1));

  const chit = await Chit.create({
    name: 'Neighborhood Prosperity Chit 2026',
    description: 'Demo 20-member, 20-month chit seeded with 3 completed cycles and Month 4 active.',
    startDate,
    dueDayOfMonth: 10,
    createdBy: managerUser._id,
    receiptCounter: 0,
    status: 'active',
  });

  // 3. Create 20 Memberships
  const memberships = [];
  for (let seatNo = 1; seatNo <= TOTAL_SEATS; seatNo += 1) {
    const isManager = seatNo === 1;
    const m = await Membership.create({
      chit: chit._id,
      user: users[seatNo - 1]._id,
      role: isManager ? 'manager' : 'member',
      isManager,
      seatNo,
      liftedMonth: null,
    });
    memberships.push(m);
  }

  let receiptCounter = 0;

  // 4. Seed Months 1..3 (closed)
  // Winners: Month 1 -> Seat 2, Month 2 -> Seat 5, Month 3 -> Seat 1 (manager self-settlement)
  const closedWinners = [memberships[1], memberships[4], memberships[0]];

  for (let month = 1; month <= 3; month += 1) {
    const dueDate = computeCycleDueDate(startDate, month, chit.dueDayOfMonth);
    const payoutAmountPaise = calculateMonthlyPayoutPaise(month);
    const winner = closedWinners[month - 1];

    const cycle = await Cycle.create({
      chit: chit._id,
      monthNumber: month,
      dueDate,
      status: 'closed',
      payoutAmountPaise,
      winnerMembership: winner._id,
      selectionMethod: month === 2 ? 'lottery' : 'manual',
      lotteryEligibleMembers:
        month === 2 ? memberships.filter((m) => m.liftedMonth === null).map((m) => m._id) : [],
      lotteryWinner: month === 2 ? winner._id : null,
      openedAt: dueDate,
      closedAt: new Date(dueDate.getTime() + 5 * 86400000),
    });

    if (month !== 2) {
      await WinRequest.create({
        chit: chit._id,
        cycle: cycle._id,
        membership: winner._id,
        reason:
          month === 1
            ? 'Home renovation milestone payment'
            : 'Manager seat scheduled liquidity settlement',
        status: 'selected',
      });
    }

    for (const m of memberships) {
      const amountPaise = calculateInstallmentPaise({
        isManager: m.isManager,
        liftedMonth: m.liftedMonth,
        month,
      });
      receiptCounter += 1;
      await Payment.create({
        chit: chit._id,
        cycle: cycle._id,
        membership: m._id,
        amountPaise,
        status: 'confirmed',
        method: m.seatNo % 2 === 0 ? 'upi' : 'bank',
        referenceNumber: `SEED-M${month}-S${m.seatNo}`,
        submittedAt: dueDate,
        confirmedAt: dueDate,
        confirmedBy: managerUser._id,
        receiptNumber: receiptCounter,
      });
    }

    receiptCounter += 1;
    await Payout.create({
      chit: chit._id,
      cycle: cycle._id,
      winnerMembership: winner._id,
      amountPaise: payoutAmountPaise,
      method: winner.isManager ? 'other' : 'bank',
      referenceNumber: winner.isManager ? `SELF-SETTLE-M${month}` : `PAYOUT-NEFT-M${month}`,
      paidAt: new Date(dueDate.getTime() + 2 * 86400000),
      isSelfSettlement: winner.isManager,
      recordedBy: managerUser._id,
      receiptNumber: receiptCounter,
    });

    winner.liftedMonth = month;
    await winner.save();

    await AuditLog.create({
      chit: chit._id,
      cycle: cycle._id,
      actor: managerUser._id,
      type: 'cycle_closed',
      entityType: 'Cycle',
      entityId: cycle._id,
      fromState: 'paid_out',
      toState: 'closed',
      amountPaise: payoutAmountPaise,
      metadata: { monthNumber: month, seeded: true },
    });
  }

  // 5. Seed Month 4 (currently open, mixed payment statuses + win requests + outbox)
  const month4Due = computeCycleDueDate(startDate, 4, chit.dueDayOfMonth);
  const cycle4 = await Cycle.create({
    chit: chit._id,
    monthNumber: 4,
    dueDate: month4Due,
    status: 'open',
    payoutAmountPaise: calculateMonthlyPayoutPaise(4),
  });

  await WinRequest.create([
    {
      chit: chit._id,
      cycle: cycle4._id,
      membership: memberships[2]._id,
      reason: 'Daughter university semester fees',
      status: 'pending',
    },
    {
      chit: chit._id,
      cycle: cycle4._id,
      membership: memberships[6]._id,
      reason: 'Small business inventory restock',
      status: 'pending',
    },
  ]);

  for (const m of memberships) {
    const amountPaise = calculateInstallmentPaise({
      isManager: m.isManager,
      liftedMonth: m.liftedMonth,
      month: 4,
    });

    let status = 'pending';
    let method = null;
    let referenceNumber = null;
    let rejectionReason = null;
    let coveredByManager = false;
    let receiptNumber = null;
    let confirmedAt = null;
    let confirmedBy = null;

    if (m.seatNo <= 10) {
      status = 'confirmed';
      method = 'upi';
      referenceNumber = `UPI-M4-S${m.seatNo}`;
      receiptCounter += 1;
      receiptNumber = receiptCounter;
      confirmedAt = new Date();
      confirmedBy = managerUser._id;
    } else if (m.seatNo <= 14) {
      status = 'submitted';
      method = 'bank';
      referenceNumber = `NEFT-M4-S${m.seatNo}`;
    } else if (m.seatNo === 15) {
      status = 'rejected';
      method = 'upi';
      referenceNumber = 'BAD-UTR-999';
      rejectionReason = 'UTR did not match bank statement';
    } else if (m.seatNo === 16) {
      status = 'covered';
      coveredByManager = true;
    }

    const payment = await Payment.create({
      chit: chit._id,
      cycle: cycle4._id,
      membership: m._id,
      amountPaise,
      status,
      method,
      referenceNumber,
      rejectionReason,
      coveredByManager,
      receiptNumber,
      submittedAt: method ? new Date() : null,
      confirmedAt,
      confirmedBy,
    });

    if (status === 'pending' || status === 'rejected') {
      await OutboxMessage.create({
        chit: chit._id,
        cycle: cycle4._id,
        recipientUser: users[m.seatNo - 1]._id,
        phone: users[m.seatNo - 1].phone,
        body: `ChitManager Reminder: Your ${chit.name} Month 4 installment is due.`,
        provider: 'mock',
        status: 'sent',
      });

      await AuditLog.create({
        chit: chit._id,
        cycle: cycle4._id,
        actor: null,
        type: 'reminder_sent',
        entityType: 'Payment',
        entityId: payment._id,
        metadata: { phone: users[m.seatNo - 1].phone, reason: 'seeded' },
      });
    }
  }

  chit.receiptCounter = receiptCounter;
  await chit.save();

  console.info('Seed complete!');
  console.info('Manager login -> Phone: 9876543210 | Password: Password123!');
  console.info('Member login  -> Phone: 9876543211..9876543229 | Password: Password123!');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
