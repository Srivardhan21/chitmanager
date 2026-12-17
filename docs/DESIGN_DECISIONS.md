# Design Decisions

## 1. Why Integer Paise for All Money?

JavaScript `Number` uses IEEE-754 double-precision floating point, where decimal fractions like `0.1 + 0.2` produce `0.30000000000000004`. In a financial ledger summing 20 installments × 20 months (₹10,45,000), float drift causes reconciliation mismatches. Storing every amount as a non-negative safe integer in **paise** (`1 INR = 100 paise`) guarantees exact integer arithmetic, enforced by `assertIntegerPaise()` in `@chitmanager/shared`.

## 2. Why Immutable-Once-Confirmed Payments & Append-Only Ledger?

In chit funds, altering a confirmed payment or deleting a payout destroys financial accountability.

- **Payments**: A `Payment` document tracks a single `(cycle, membership)` obligation along a strict state machine (`pending -> submitted -> confirmed | rejected`, plus `covered -> submitted | confirmed`). Every transition writes an `AuditLog` entry (`who, fromState, toState, when`). Once `confirmed`, the `Payment` is strictly immutable; post-confirmation corrections are recorded as `payment_adjustment` entries in `AuditLog`.
- **Payouts & AuditLog**: Strictly append-only—never edited or deleted.

## 3. Why Per-Chit Roles on `Membership`?

A user can manage their own family chit (Chit A) while participating as a regular member in a colleague's chit (Chit B). Storing `role` (`manager | member`), `isManager`, `seatNo`, and `liftedMonth` on the `Membership` join document—rather than a global `user.role`—models this naturally and keeps route authorization simple (`requireChitMembership` + `requireChitRole`).

## 4. Why a Pure Domain Module in `/shared`?

Extracting all installment math, `liftedMonth < month` rules, payout pot formulas, winner/lottery eligibility, lifecycle state transitions, and reminder eligibility into `@chitmanager/shared` with **zero database or framework dependencies**:

1. Guarantees client and server share the exact same validation and calculation rules.
2. Enables sub-second unit testing of all financial invariants without spinning up MongoDB.

## 5. Why MongoDB Transactions for Payouts, Cycle Opening, and Invite Acceptance?

- **Payouts**: Recording a `Payout`, incrementing `Chit.receiptCounter`, setting `Membership.liftedMonth`, advancing `Cycle.status` to `paid_out`, and writing `AuditLog` must succeed or fail together. A partial failure (e.g., payout saved without setting `liftedMonth`) would undercharge the winner in all remaining months.
- **Invite Acceptance**: Checking the 20-seat cap, assigning the next `seatNo`, creating `Membership`, and marking `Invite` as `accepted` inside a transaction prevents race conditions when two invitees accept simultaneously.

## 6. Why MongoDB Despite Relational-Looking Data?

ChitManager has relational entities (`Chit`, `Membership`, `Cycle`, `Payment`, `Payout`), so why choose MongoDB?

- **MERN Stack Alignment & Rapid Schema Evolution**: Mongoose schemas map cleanly to JavaScript domain objects and allow flexible `AuditLog.metadata` payloads across heterogeneous event types (`cycle_opened`, `winner_changed`, `payment_adjustment`, `reminder_sent`) without rigid EAV tables.
- **How Relational Integrity Was Compensated**:
  1. **Normalized References**: Used `ObjectId` references instead of deep embedding (so `Payment`, `Cycle`, and `AuditLog` scale independently and are directly queryable).
  2. **Compound Unique Indexes**: Enforced `(chit, user)`, `(chit, seatNo)`, `(chit, monthNumber)`, `(cycle, membership)` on `Payment` and `WinRequest`, and `cycle` on `Payout` at the database level.
  3. **Multi-Document ACID Transactions**: Used `MongoMemoryReplSet` in tests and MongoDB Atlas replica-set transactions in production for all multi-collection state changes.
  4. **Append-Only Audit Trail**: Compensates for lack of SQL foreign-key triggers by logging all money and state transitions in `AuditLog`.
