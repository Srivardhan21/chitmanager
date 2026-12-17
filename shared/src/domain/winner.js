/**
 * Pure winner selection and lottery rules.
 * - Manager is a normal non-winner for requests and the lottery.
 * - Lottery runs ONLY when there are zero win requests for the cycle.
 * - Only members with liftedMonth == null are eligible (nobody wins twice).
 */

/**
 * Filter memberships to those who have not won yet.
 * @template {{ id: string, liftedMonth: number | null | undefined }} T
 * @param {T[]} memberships
 * @returns {T[]}
 */
export function getEligibleWinners(memberships) {
  if (!Array.isArray(memberships)) {
    throw new TypeError('memberships must be an array');
  }
  return memberships.filter((m) => m.liftedMonth === null || m.liftedMonth === undefined);
}

/**
 * Check whether the lottery fallback can run (only when zero requests exist).
 * @param {unknown[]} winRequests
 * @returns {boolean}
 */
export function canRunLottery(winRequests) {
  if (!Array.isArray(winRequests)) {
    throw new TypeError('winRequests must be an array');
  }
  return winRequests.length === 0;
}

/**
 * Run a deterministic/injectable lottery among eligible non-winners.
 * Returns both the eligible IDs list and the selected winner for audit/cycle storage.
 * @template {{ id: string, liftedMonth: number | null | undefined }} T
 * @param {T[]} memberships
 * @param {unknown[]} winRequests
 * @param {() => number} [rng=Math.random]
 * @returns {{ eligibleMemberIds: string[], winner: T }}
 */
export function selectLotteryWinner(memberships, winRequests, rng = Math.random) {
  if (!canRunLottery(winRequests)) {
    throw new Error('Lottery can only run when there are zero win requests for this cycle');
  }
  const eligible = getEligibleWinners(memberships);
  if (eligible.length === 0) {
    throw new Error('No eligible non-winning members remain for the lottery');
  }
  const raw = rng();
  if (typeof raw !== 'number' || Number.isNaN(raw) || raw < 0 || raw >= 1) {
    throw new RangeError(`rng() must return a number in [0, 1), got ${raw}`);
  }
  const index = Math.floor(raw * eligible.length);
  return {
    eligibleMemberIds: eligible.map((m) => m.id),
    winner: eligible[index],
  };
}

/**
 * Validate a manager's manual winner pick when win requests exist.
 * @template {{ id: string, liftedMonth: number | null | undefined }} T
 * @param {T[]} memberships
 * @param {unknown[]} winRequests
 * @param {string} selectedMemberId
 * @returns {T}
 */
export function validateManualWinnerSelection(memberships, winRequests, selectedMemberId) {
  if (!Array.isArray(winRequests) || winRequests.length === 0) {
    throw new Error(
      'Manual winner selection requires at least one win request; use lottery otherwise'
    );
  }
  const eligible = getEligibleWinners(memberships);
  const winner = eligible.find((m) => m.id === selectedMemberId);
  if (!winner) {
    throw new Error('Selected member is either not in this chit or has already won');
  }
  return winner;
}
