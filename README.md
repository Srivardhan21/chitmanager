# ChitManager

A production-quality MERN monorepo application for managing 20-member, 20-month rotating chit funds with strict integer-paise domain math, per-chit role isolation, transactional payouts, sequential PDF receipts, and automated payment reminders.

## Features

- **Authentication & Per-Chit Roles**: Phone + password login with `httpOnly` JWT cookies. Roles (`manager` / `member`) are scoped per chit, so one user can manage Chit A and participate in Chit B.
- **Shareable Single-Use Invites**: Token-based 7-day invite links with revocation and strict 20-seat enforcement.
- **Monthly Cycle Lifecycle**: Manager opens cycles (`open -> winner_selected -> paid_out -> closed`), generating 20 installment obligations and computing the monthly payout pot (`₹47,500` → `₹57,000`).
- **Winner Selection & Lottery Fallback**: Members submit win requests with reasons; if none exist, the manager triggers an automated lottery among eligible non-winners.
- **Payment Approvals & Receivables**: Members submit off-app payment references (UPI/bank/cash); managers confirm, reject with reason, record on behalf, or cover gaps (creating trackable receivables). Confirmed payments are immutable with a full `AuditLog`.
- **Transactional Payouts & On-Demand PDF Receipts**: Confirming a payout atomically updates `liftedMonth` inside a MongoDB transaction and issues sequential `CM-XXXX` PDFKit receipts (including manager self-settlements).
- **Automated Reminders & Reports**: Daily 9:00 AM IST `node-cron` reminder job writing to `OutboxMessage` via `MockSmsProvider`, device `sms:` deep-links, plus Monthly Summary and Defaulters reports.

## Technologies Used

- **Frontend**: React 19, Vite, React Router, TanStack Query, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js, Express, Mongoose (MongoDB Atlas), Zod, bcrypt, JWT (`httpOnly` cookies), PDFKit, `node-cron`, Helmet, CORS, `express-rate-limit`
- **Testing & Tooling**: Vitest, Supertest, `mongodb-memory-server` (`MongoMemoryReplSet`), ESLint, Prettier, npm workspaces (`/shared`, `/server`, `/client`)

## Architecture

```mermaid
flowchart LR
  Client["React + Vite + Tailwind\n(TanStack Query, React Router)"] -->|"httpOnly JWT Cookie\n/api/*"| API["Express API\n(Routes -> Controllers -> Services)"]
  Shared["@chitmanager/shared\n(Pure Domain Rules + Zod Schemas)"] --> Client
  Shared --> API
  API --> Models["Mongoose Models\n(MongoDB Atlas + Transactions)"]
  Cron["node-cron (9:00 AM IST)\nDaily Reminder Job"] --> API
  API --> PDF["PDFKit\nOn-Demand Receipts"]
  API --> MockSMS["MockSmsProvider\n(OutboxMessage Collection)"]
```

### Monorepo Layout

- `/shared` (`@chitmanager/shared`): Pure domain rules (no DB access), hardcoded v1 chit constants, and Zod validation schemas shared between client and server.
- `/server` (`@chitmanager/server`): Express 3-tier monolith (`routes -> controllers -> services -> models`), JWT `httpOnly` cookie auth, per-chit role/ownership middleware, PDFKit receipts, `MockSmsProvider`, and `node-cron` daily reminder job.
- `/client` (`@chitmanager/client`): Mobile-first React + Tailwind CSS frontend with dedicated Manager and Member workspaces.
- `/docs`: Architectural design decisions and library trade-offs.

## Domain Rules (v1)

- **20 seats, 20 months**: Seat 1 is the manager; Seats 2–20 are outsiders.
- **Installments** (stored as integer **paise**):
  - Outsider: ₹2,500 (`250,000` paise) up to and including the winning month; ₹3,000 (`300,000` paise) from the following month.
  - Manager: ₹0 up to and including the winning month; ₹500 (`50,000` paise) from the following month.
  - Lift rule: `liftedMonth !== null && liftedMonth < month` (strictly less).
- **Monthly Payout Pot**: Always computed as `47,500 + 500 × (m - 1)` INR (`₹47,500` in Month 1 → `₹57,000` in Month 20), independent of when the manager lifts. Total collected = total paid out = **₹10,45,000**.
- **Winner Selection**: Members submit win requests; the manager picks one. If 0 requests exist, the system runs a lottery among eligible non-winners (`liftedMonth === null`).
- **Payments & Payouts**: Payments are **immutable once confirmed**, with every status transition and post-confirmation adjustment recorded in `AuditLog`. Payouts and `AuditLog` are strictly append-only. Confirming a payout atomically sets `liftedMonth` inside a MongoDB transaction.

## Setup

### Prerequisites

- Node.js `>= 20` and npm `>= 10`
- MongoDB Atlas cluster (or local MongoDB replica set for transactions)

### Environment Variables

Copy `.env.example` to `.env` in the repository root (or `/server/.env`):

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/chitmanager?retryWrites=true&w=majority
JWT_SECRET=replace-with-a-long-random-secret-key-at-least-32-chars
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
REMINDER_CRON=0 9 * * *
REMINDER_TIMEZONE=Asia/Kolkata
```

### Install & Run

```bash
npm install
npm --workspace=server run dev
npm --workspace=client run dev
```

### Seed Demo Data

Seeds 1 demo manager (`9876543210`), 19 members (`9876543211`–`9876543229`, password `Password123!`), 3 closed months, and Month 4 open with mixed payment statuses:

```bash
npm --workspace=server run seed
```

### Run Tests & Lint

Server tests use `mongodb-memory-server` (`MongoMemoryReplSet`) so no external database is required:

```bash
npm test
npm run lint
npm run format:check
```

## API Endpoints

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Chits**: `POST /api/chits`, `GET /api/chits`, `GET /api/chits/:chitId`, `GET /api/chits/:chitId/members`, `GET /api/chits/:chitId/schedule`
- **Invites**: `POST /api/chits/:chitId/invites`, `GET /api/chits/:chitId/invites`, `POST /api/chits/:chitId/invites/:inviteId/revoke`, `GET /api/invites/:token`, `POST /api/invites/:token/accept`
- **Cycles & Requests**: `GET /api/chits/:chitId/cycles`, `POST /api/chits/:chitId/cycles/open`, `GET /api/chits/:chitId/cycles/:cycleId`, `POST /api/chits/:chitId/cycles/:cycleId/select-winner`, `POST /api/chits/:chitId/cycles/:cycleId/lottery`, `POST /api/chits/:chitId/cycles/:cycleId/close`, `POST /api/chits/:chitId/cycles/:cycleId/requests`, `GET /api/chits/:chitId/cycles/:cycleId/requests`
- **Payments & Audit**: `GET /api/chits/:chitId/cycles/:cycleId/payments`, `GET /api/chits/:chitId/my-payments`, `GET /api/chits/:chitId/receivables`, `GET /api/chits/:chitId/audit-logs`, `POST /api/chits/:chitId/payments/:paymentId/submit`, `POST /api/chits/:chitId/payments/:paymentId/confirm`, `POST /api/chits/:chitId/payments/:paymentId/reject`, `POST /api/chits/:chitId/payments/:paymentId/record`, `POST /api/chits/:chitId/payments/:paymentId/cover`, `POST /api/chits/:chitId/payments/:paymentId/adjust`
- **Payouts & Receipts**: `GET /api/chits/:chitId/payouts`, `GET /api/chits/:chitId/cycles/:cycleId/payout`, `POST /api/chits/:chitId/cycles/:cycleId/payout`, `GET /api/chits/:chitId/receipts`, `GET /api/chits/:chitId/receipts/payment/:paymentId/pdf`, `GET /api/chits/:chitId/receipts/payout/:payoutId/pdf`
- **Notifications & Reports**: `GET /api/chits/:chitId/outbox`, `POST /api/chits/:chitId/payments/:paymentId/remind`, `GET /api/chits/:chitId/reports/monthly-summary`, `GET /api/chits/:chitId/reports/defaulters`

## Known Limitations

1. **Unverified phone numbers**: Registration validates 10-digit Indian mobile format (`/^[6-9]\d{9}$/`) without SMS OTP verification.
2. **Mock SMS only**: Reminders are written to `OutboxMessage` via `MockSmsProvider` (plus a `sms:` link on the manager UI to open the device SMS app).
3. **No online payment gateway**: Members pay via UPI/bank/cash outside the app and submit a reference number for manager confirmation.
4. **Single `httpOnly` JWT cookie (7-day expiry)**: No refresh token rotation in v1.
5. **Fixed chit parameters**: 20 seats, 20 months, and ₹2,500/₹3,000/₹0/₹500 rates are hardcoded in `@chitmanager/shared`.

## Screenshots

<!-- Add screenshots of your running app in docs/screenshots/ and link them here -->

- Manager Dashboard & Cycle View
- Member Dues & Schedule View
- Generated PDF Receipt

## AI Development Experience (Code0)

Used the **Code0 VS Code Extension (`frigga.code0`)** during development for:

1. **Application Understanding (`payouts.service.js`)**: Traced the `recordPayout` MongoDB transaction and verified how `liftedMonth`, `receiptCounter`, and `AuditLog` stay atomic.
2. **Domain Unit Testing (`shared/tests/domain.test.js`)**: Audited `selectLotteryWinner` edge cases and added two Vitest tests (all-members-already-won guard and `rng === 1` upper-bound check), bringing the shared suite to 23 passing tests.
3. **Component & Accessibility Review (`ManagerCyclePage.jsx`)**: Added explicit form labels, Enter-to-submit validation, pending-mutation button locks, mobile table overflow handling, and payout/payment loading error guards.

See [AI_USAGE.md](./AI_USAGE.md) for full details on how Code0 helped, what was independently verified, and the outcomes.

## Future Goals

- Payment gateway integration with webhook verification and automated gateway payouts.
- Real SMS provider (Twilio / MSG91) and WhatsApp Business API notifications.
- 2FA / OTP phone verification on registration and sensitive actions.
- Configurable seat counts, duration, and installment tiers per chit.
