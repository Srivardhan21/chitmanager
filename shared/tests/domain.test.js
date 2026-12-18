import { describe, expect, it } from 'vitest';
import {
  MANAGER_BASE_PAISE,
  MANAGER_LIFTED_PAISE,
  OUTSIDER_BASE_PAISE,
  OUTSIDER_LIFTED_PAISE,
  TOTAL_CHIT_VALUE_PAISE,
  TOTAL_MONTHS,
  TOTAL_SEATS,
  assertIntegerPaise,
  assertPaymentTransition,
  calculateInstallmentPaise,
  calculateManagerSummary,
  calculateMonthlyPayoutPaise,
  calculateOutsiderSummary,
  canOpenCycle,
  canProcessPaymentsInCycle,
  canRecordPayout,
  canRunLottery,
  canTransitionCycle,
  canTransitionPayment,
  computeCycleDueDate,
  evaluateReminderEligibility,
  formatINR,
  generateMemberSchedule,
  getEligibleWinners,
  isMemberLifted,
  paiseToRupees,
  rupeesToPaise,
  selectLotteryWinner,
  sumInstallmentsPaise,
  validateManualWinnerSelection,
} from '../src/index.js';

describe('Money helpers (paise integer math)', () => {
  it('validates non-negative safe integers in paise', () => {
    expect(assertIntegerPaise(0)).toBe(0);
    expect(assertIntegerPaise(250_000)).toBe(250_000);
    expect(() => assertIntegerPaise(-1)).toThrow(RangeError);
    expect(() => assertIntegerPaise(12.5)).toThrow(RangeError);
    expect(() => assertIntegerPaise(Number.NaN)).toThrow(RangeError);
  });

  it('converts between rupees and paise without float drift', () => {
    expect(rupeesToPaise(2500)).toBe(250_000);
    expect(rupeesToPaise(47500)).toBe(4_750_000);
    expect(rupeesToPaise(10.5)).toBe(1050);
    expect(paiseToRupees(4_750_000)).toBe(47500);
    expect(() => rupeesToPaise(-5)).toThrow(RangeError);
    expect(() => rupeesToPaise(1.005)).toThrow(RangeError);
  });

  it('formats paise in Indian Rupee notation', () => {
    expect(formatINR(4_750_000)).toBe('₹47,500');
    expect(formatINR(104_500_000)).toBe('₹10,45,000');
    expect(formatINR(250_050)).toBe('₹2,500.50');
  });
});

describe('Chit domain math', () => {
  it('treats winning month as NOT lifted (strictly liftedMonth < month)', () => {
    expect(isMemberLifted(null, 1)).toBe(false);
    expect(isMemberLifted(5, 4)).toBe(false);
    expect(isMemberLifted(5, 5)).toBe(false); // winning month uses old rate
    expect(isMemberLifted(5, 6)).toBe(true); // lifted from the following month
  });

  it('computes outsider installment rates (Rs 2,500 up to win month, Rs 3,000 after)', () => {
    expect(calculateInstallmentPaise({ isManager: false, liftedMonth: null, month: 1 })).toBe(
      OUTSIDER_BASE_PAISE
    );
    expect(calculateInstallmentPaise({ isManager: false, liftedMonth: 7, month: 7 })).toBe(
      OUTSIDER_BASE_PAISE
    );
    expect(calculateInstallmentPaise({ isManager: false, liftedMonth: 7, month: 8 })).toBe(
      OUTSIDER_LIFTED_PAISE
    );
  });

  it('computes manager installment rates (Rs 0 up to win month, Rs 500 after)', () => {
    expect(calculateInstallmentPaise({ isManager: true, liftedMonth: null, month: 1 })).toBe(
      MANAGER_BASE_PAISE
    );
    expect(calculateInstallmentPaise({ isManager: true, liftedMonth: 5, month: 5 })).toBe(
      MANAGER_BASE_PAISE
    );
    expect(calculateInstallmentPaise({ isManager: true, liftedMonth: 5, month: 6 })).toBe(
      MANAGER_LIFTED_PAISE
    );
  });

  it('computes month 1 = Rs 47,500 and month 20 = Rs 57,000', () => {
    expect(calculateMonthlyPayoutPaise(1)).toBe(4_750_000);
    expect(calculateMonthlyPayoutPaise(2)).toBe(4_800_000);
    expect(calculateMonthlyPayoutPaise(20)).toBe(5_700_000);
  });

  it('totals Rs 10,45,000 collected and paid out over 20 months', () => {
    let totalPayoutsPaise = 0;
    for (let m = 1; m <= TOTAL_MONTHS; m += 1) {
      totalPayoutsPaise += calculateMonthlyPayoutPaise(m);
    }
    expect(totalPayoutsPaise).toBe(TOTAL_CHIT_VALUE_PAISE);
  });

  it('keeps monthly payout independent of when the manager lifts', () => {
    // Simulate a full 20-month run with manager winning in month 1 vs month 10 vs month 20
    for (const managerLiftMonth of [1, 10, 20]) {
      // Assign distinct lift months 1..20 across 1 manager + 19 outsiders
      const outsiderLiftMonths = Array.from({ length: TOTAL_MONTHS }, (_, i) => i + 1).filter(
        (m) => m !== managerLiftMonth
      );
      const members = [
        { isManager: true, liftedMonth: managerLiftMonth },
        ...outsiderLiftMonths.map((lm) => ({ isManager: false, liftedMonth: lm })),
      ];

      let totalCollectedPaise = 0;
      for (let month = 1; month <= TOTAL_MONTHS; month += 1) {
        const installments = members.map((member) =>
          calculateInstallmentPaise({
            isManager: member.isManager,
            liftedMonth: member.liftedMonth,
            month,
          })
        );
        const cycleSum = sumInstallmentsPaise(installments);
        expect(cycleSum).toBe(calculateMonthlyPayoutPaise(month));
        totalCollectedPaise += cycleSum;
      }
      expect(totalCollectedPaise).toBe(TOTAL_CHIT_VALUE_PAISE);
    }
  });

  it('shows outsider breakeven at month 13 (paid = received = Rs 53,500)', () => {
    const m1 = calculateOutsiderSummary(1);
    expect(m1.totalPaidPaise).toBe(5_950_000); // 60,000 - 500
    expect(m1.payoutReceivedPaise).toBe(4_750_000); // 47,000 + 500
    expect(m1.netGainPaise).toBe(-1_200_000);

    const m13 = calculateOutsiderSummary(13);
    expect(m13.totalPaidPaise).toBe(5_350_000);
    expect(m13.payoutReceivedPaise).toBe(5_350_000);
    expect(m13.netGainPaise).toBe(0);

    const m20 = calculateOutsiderSummary(20);
    expect(m20.totalPaidPaise).toBe(5_000_000);
    expect(m20.payoutReceivedPaise).toBe(5_700_000);
    expect(m20.netGainPaise).toBe(700_000);
  });

  it('computes manager summary matching 500*(20-k) paid and 47,000+500k received', () => {
    const k1 = calculateManagerSummary(1);
    expect(k1.totalPaidPaise).toBe(950_000); // 500 * 19 = Rs 9,500
    expect(k1.payoutReceivedPaise).toBe(4_750_000);
    expect(k1.netGainPaise).toBe(3_800_000);

    const k20 = calculateManagerSummary(20);
    expect(k20.totalPaidPaise).toBe(0);
    expect(k20.payoutReceivedPaise).toBe(5_700_000);
  });

  it('generates a 20-month member schedule', () => {
    const schedule = generateMemberSchedule({ isManager: false, liftedMonth: 4 });
    expect(schedule).toHaveLength(20);
    expect(schedule[3]).toEqual({
      month: 4,
      installmentPaise: 250_000,
      isLifted: false,
      isWinMonth: true,
      payoutPaise: 4_900_000,
    });
    expect(schedule[4]).toEqual({
      month: 5,
      installmentPaise: 300_000,
      isLifted: true,
      isWinMonth: false,
      payoutPaise: 4_950_000,
    });
  });

  it('rejects out-of-range months', () => {
    expect(() => calculateMonthlyPayoutPaise(0)).toThrow(RangeError);
    expect(() => calculateMonthlyPayoutPaise(21)).toThrow(RangeError);
    expect(() => calculateMonthlyPayoutPaise(1.5)).toThrow(RangeError);
  });
});

describe('Winner selection & lottery rules', () => {
  const buildMembers = (managerLiftedMonth = null) => [
    { id: 'm1', seatNo: 1, isManager: true, liftedMonth: managerLiftedMonth },
    { id: 'm2', seatNo: 2, isManager: false, liftedMonth: 1 },
    { id: 'm3', seatNo: 3, isManager: false, liftedMonth: null },
    { id: 'm4', seatNo: 4, isManager: false, liftedMonth: 2 },
  ];

  it('runs lottery ONLY when there are zero win requests', () => {
    expect(canRunLottery([])).toBe(true);
    expect(canRunLottery([{ id: 'req1' }])).toBe(false);
    expect(() => selectLotteryWinner(buildMembers(), [{ id: 'req1' }])).toThrow(
      /zero win requests/i
    );
  });

  it('includes only non-winners in lottery and stores eligible list', () => {
    const members = buildMembers(null);
    const eligible = getEligibleWinners(members);
    expect(eligible.map((m) => m.id)).toEqual(['m1', 'm3']);

    const result = selectLotteryWinner(members, [], () => 0.99);
    expect(result.eligibleMemberIds).toEqual(['m1', 'm3']);
    expect(result.winner.id).toBe('m3');
  });

  it('ensures the manager seat is eligible once and never wins twice', () => {
    // Manager has not won yet -> eligible
    const beforeWin = buildMembers(null);
    expect(getEligibleWinners(beforeWin).some((m) => m.id === 'm1')).toBe(true);

    // Manager already won in month 3 -> excluded from both lottery and manual pick
    const afterWin = buildMembers(3);
    expect(getEligibleWinners(afterWin).some((m) => m.id === 'm1')).toBe(false);

    const lottery = selectLotteryWinner(afterWin, [], () => 0);
    expect(lottery.eligibleMemberIds).toEqual(['m3']);
    expect(lottery.winner.id).toBe('m3');

    expect(() => validateManualWinnerSelection(afterWin, [{ id: 'req-manager' }], 'm1')).toThrow(
      /already won/i
    );
  });

  it('rejects the lottery when every member has already won', () => {
    const allWon = buildMembers().map((member) => ({ ...member, liftedMonth: 1 }));

    expect(() =>
      selectLotteryWinner(allWon, [], () => {
        throw new Error('rng should not run');
      })
    ).toThrow(/No eligible non-winning members remain/);
  });

  it('rejects an RNG value at the exclusive upper bound', () => {
    expect(() => selectLotteryWinner(buildMembers(), [], () => 1)).toThrow(
      /rng\(\) must return a number in \[0, 1\)/
    );
  });

  it('validates manual winner selection only when requests exist', () => {
    const members = buildMembers(null);
    expect(() => validateManualWinnerSelection(members, [], 'm3')).toThrow(/at least one/i);
    expect(validateManualWinnerSelection(members, [{ id: 'r1' }], 'm3').id).toBe('m3');
  });
});

describe('Lifecycle & payment state transitions', () => {
  it('enforces valid payment status transitions and immutability of confirmed', () => {
    expect(canTransitionPayment('pending', 'submitted')).toBe(true);
    expect(canTransitionPayment('pending', 'confirmed')).toBe(true); // manager on behalf
    expect(canTransitionPayment('pending', 'covered')).toBe(true);
    expect(canTransitionPayment('submitted', 'confirmed')).toBe(true);
    expect(canTransitionPayment('submitted', 'rejected')).toBe(true);
    expect(canTransitionPayment('rejected', 'submitted')).toBe(true);
    expect(canTransitionPayment('covered', 'confirmed')).toBe(true);

    // Confirmed is strictly immutable
    expect(canTransitionPayment('confirmed', 'pending')).toBe(false);
    expect(canTransitionPayment('confirmed', 'rejected')).toBe(false);
    expect(() => assertPaymentTransition('confirmed', 'rejected')).toThrow(/Invalid payment/);
  });

  it('enforces cycle open / payment / payout / close rules', () => {
    expect(canOpenCycle(19)).toBe(false);
    expect(canOpenCycle(TOTAL_SEATS)).toBe(true);

    expect(canProcessPaymentsInCycle('open')).toBe(true);
    expect(canProcessPaymentsInCycle('winner_selected')).toBe(true);
    expect(canProcessPaymentsInCycle('paid_out')).toBe(false);
    expect(canProcessPaymentsInCycle('closed')).toBe(false);

    expect(canTransitionCycle('open', 'winner_selected')).toBe(true);
    expect(canTransitionCycle('winner_selected', 'paid_out')).toBe(true);
    expect(canTransitionCycle('paid_out', 'closed')).toBe(true);
    expect(canTransitionCycle('open', 'closed')).toBe(false);

    const allSettled = Array.from({ length: 19 }, () => 'confirmed').concat(['covered']);
    expect(canRecordPayout('winner_selected', allSettled)).toBe(true);
    expect(canRecordPayout('open', allSettled)).toBe(false);

    const hasPending = Array.from({ length: 19 }, () => 'confirmed').concat(['pending']);
    expect(canRecordPayout('winner_selected', hasPending)).toBe(false);
  });
});

describe('Due date & reminder schedule rules', () => {
  it('computes dueDate from startDate, monthNumber, and dueDayOfMonth', () => {
    const start = new Date('2026-01-01T00:00:00.000Z');
    expect(computeCycleDueDate(start, 1, 10).toISOString()).toBe('2026-01-10T00:00:00.000Z');
    expect(computeCycleDueDate(start, 2, 28).toISOString()).toBe('2026-02-28T00:00:00.000Z');
    expect(computeCycleDueDate(start, 13, 5).toISOString()).toBe('2027-01-05T00:00:00.000Z');
    expect(() => computeCycleDueDate(start, 1, 29)).toThrow(RangeError);
  });

  it('triggers reminders 2 days before, on due date, and every 3 days overdue for pending/rejected only', () => {
    const dueDate = '2026-03-10T00:00:00.000Z';

    // 2 days before -> send
    expect(
      evaluateReminderEligibility({
        paymentStatus: 'pending',
        dueDate,
        currentDate: '2026-03-08T03:30:00.000Z',
        alreadyRemindedToday: false,
      })
    ).toEqual({ shouldSend: true, reason: 'before_due', daysDiff: 2 });

    // 1 day before -> do not send
    expect(
      evaluateReminderEligibility({
        paymentStatus: 'pending',
        dueDate,
        currentDate: '2026-03-09T03:30:00.000Z',
        alreadyRemindedToday: false,
      }).shouldSend
    ).toBe(false);

    // On due date -> send for rejected too
    expect(
      evaluateReminderEligibility({
        paymentStatus: 'rejected',
        dueDate,
        currentDate: '2026-03-10T03:30:00.000Z',
        alreadyRemindedToday: false,
      })
    ).toEqual({ shouldSend: true, reason: 'due_today', daysDiff: 0 });

    // 3 days overdue -> send
    expect(
      evaluateReminderEligibility({
        paymentStatus: 'pending',
        dueDate,
        currentDate: '2026-03-13T03:30:00.000Z',
        alreadyRemindedToday: false,
      })
    ).toEqual({ shouldSend: true, reason: 'overdue', daysDiff: -3 });

    // 4 days overdue -> skip
    expect(
      evaluateReminderEligibility({
        paymentStatus: 'pending',
        dueDate,
        currentDate: '2026-03-14T03:30:00.000Z',
        alreadyRemindedToday: false,
      }).shouldSend
    ).toBe(false);

    // Already reminded today -> skip
    expect(
      evaluateReminderEligibility({
        paymentStatus: 'pending',
        dueDate,
        currentDate: '2026-03-10T03:30:00.000Z',
        alreadyRemindedToday: true,
      }).shouldSend
    ).toBe(false);

    // Submitted / covered / confirmed -> never remind
    for (const status of ['submitted', 'covered', 'confirmed']) {
      expect(
        evaluateReminderEligibility({
          paymentStatus: status,
          dueDate,
          currentDate: '2026-03-10T03:30:00.000Z',
          alreadyRemindedToday: false,
        }).shouldSend
      ).toBe(false);
    }
  });
});
