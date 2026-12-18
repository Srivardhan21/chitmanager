# AI Usage Log — Code0 VS Code Extension

**Tool Used:** Code0 VS Code Extension (`frigga.code0` — [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=frigga.code0))

Below are three development activities where Code0 was used on **ChitManager**, including how it helped, what was independently verified, and the final outcome.

---

## Activity 1: Tracing Transactional Payouts & `liftedMonth` Consistency (Application Understanding)
- **Files:** `server/src/modules/payouts/payouts.service.js`, `shared/src/domain/lifecycle.js`, `server/src/modules/cycles/cycles.service.js`
- **How Code0 Helped:** Used Code0 to trace `recordPayout` step-by-step—from loading the cycle and checking `canRecordPayout` (status `winner_selected` and all 20 payments `confirmed` or `covered`), to incrementing `Chit.receiptCounter`, creating the `Payout`, updating `winnerMembership.liftedMonth`, advancing the cycle to `paid_out`, and writing the `AuditLog` inside `session.withTransaction`.
- **What I Independently Verified & Adjusted:**
  - Verified in `payouts.service.js` and `payouts-receipts.test.js` that a failed step aborts the transaction so `receiptCounter` is never consumed without a payout and `liftedMonth` never diverges from the payout record.
  - Confirmed how `cycles.service.js` relies on `liftedMonth` to exclude past winners from future win requests/lottery and to compute the post-lift installment rate (`₹3,000` for outsiders, `₹500` for the manager).
- **Final Outcome:** Confirmed full understanding of the atomic payout transaction and its failure modes for code defense.

---

## Activity 2: Domain Edge-Case Auditing & Unit Tests (Testing)
- **Files:** `shared/src/domain/chitMath.js`, `shared/src/domain/winner.js`, `shared/tests/domain.test.js`
- **How Code0 Helped:** Asked Code0 to inspect the domain math and winner-selection logic for untested edge cases and add focused Vitest cases. Code0 identified and added two tests in `shared/tests/domain.test.js`:
  1. Rejecting `selectLotteryWinner` when every member has already won (`liftedMonth` set), asserting the RNG callback is never invoked.
  2. Rejecting an RNG value of `1` at the exclusive `[0, 1)` upper bound.
- **What I Independently Verified & Adjusted:**
  - Reviewed the initial diff recommendation before applying and verified that `selectLotteryWinner` throws before invoking `rng()` when `eligible.length === 0`.
  - Ran `npm --workspace=shared test` locally to confirm the new assertions pass alongside the existing suite.
- **Final Outcome:** `shared/tests/domain.test.js` expanded from 21 to 23 passing unit tests.

---

## Activity 3: Manager Cycle UI Accessibility & Mutation Guards (Component Development & Refactoring)
- **Files:** `client/src/pages/manager/ManagerCyclePage.jsx`
- **How Code0 Helped:** Used Code0 to review `ManagerCyclePage.jsx` for accessibility and UX edge cases. Code0 updated the component to:
  - Associate every form control with an explicit `<label>` and support native `required`/min-length validation and Enter-to-submit on the reject and record-on-behalf forms.
  - Disable action buttons while mutations are pending with clear progress labels to prevent duplicate submissions.
  - Make the 20-seat payments table explicitly scrollable on narrow mobile viewports with proper table heading associations.
  - Surface payment-loading errors instead of rendering an empty table, and wait for the payout query before rendering the payout form.
- **What I Independently Verified & Adjusted:**
  - Checked `git diff` on `ManagerCyclePage.jsx` and verified client tests, Vite production build, ESLint, and Prettier formatting.
- **Final Outcome:** Improved keyboard accessibility, mobile responsiveness, and duplicate-submit protection with a clean `vite build` and zero lint errors.
