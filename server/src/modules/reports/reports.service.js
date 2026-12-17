import { Cycle, Payment } from '../../models/index.js';

export async function getMonthlySummaryReport(chitId) {
  const [cycles, payments] = await Promise.all([
    Cycle.find({ chit: chitId })
      .populate({
        path: 'winnerMembership',
        populate: { path: 'user', select: 'name' },
      })
      .sort({ monthNumber: 1 })
      .lean(),
    Payment.find({ chit: chitId }).select('cycle amountPaise status').lean(),
  ]);

  const byCycle = new Map();
  for (const p of payments) {
    const cId = p.cycle.toString();
    if (!byCycle.has(cId)) {
      byCycle.set(cId, {
        collectedPaise: 0,
        coveredPaise: 0,
        pendingPaise: 0,
        confirmedCount: 0,
      });
    }
    const bucket = byCycle.get(cId);
    if (p.status === 'confirmed') {
      bucket.collectedPaise += p.amountPaise;
      bucket.confirmedCount += 1;
    } else if (p.status === 'covered') {
      bucket.coveredPaise += p.amountPaise;
    } else {
      bucket.pendingPaise += p.amountPaise;
    }
  }

  return cycles.map((c) => {
    const stats = byCycle.get(c._id.toString()) || {
      collectedPaise: 0,
      coveredPaise: 0,
      pendingPaise: 0,
      confirmedCount: 0,
    };
    return {
      cycleId: c._id.toString(),
      monthNumber: c.monthNumber,
      status: c.status,
      dueDate: c.dueDate,
      payoutAmountPaise: c.payoutAmountPaise,
      collectedPaise: stats.collectedPaise,
      coveredPaise: stats.coveredPaise,
      pendingPaise: stats.pendingPaise,
      confirmedCount: stats.confirmedCount,
      winnerName: c.winnerMembership?.user?.name || null,
      winnerSeatNo: c.winnerMembership?.seatNo ?? null,
    };
  });
}

export async function getDefaultersReport(chitId) {
  const payments = await Payment.find({
    chit: chitId,
    status: { $in: ['pending', 'rejected', 'covered'] },
  })
    .populate('cycle', 'monthNumber dueDate status')
    .populate({
      path: 'membership',
      populate: { path: 'user', select: 'name phone' },
    })
    .lean();

  const now = Date.now();
  return payments
    .filter(
      (p) => p.cycle && (new Date(p.cycle.dueDate).getTime() <= now || p.status === 'covered')
    )
    .sort((a, b) => (a.cycle?.monthNumber || 0) - (b.cycle?.monthNumber || 0))
    .map((p) => ({
      paymentId: p._id.toString(),
      monthNumber: p.cycle.monthNumber,
      dueDate: p.cycle.dueDate,
      amountPaise: p.amountPaise,
      status: p.status,
      coveredByManager: p.coveredByManager,
      seatNo: p.membership?.seatNo ?? null,
      memberName: p.membership?.user?.name || 'Member',
      phone: p.membership?.user?.phone || '',
    }));
}
