import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './modules/auth/auth.routes.js';
import chitsRoutes from './modules/chits/chits.routes.js';
import cyclesRoutes from './modules/cycles/cycles.routes.js';
import { chitInvitesRouter, publicInvitesRouter } from './modules/invites/invites.routes.js';
import notificationsRoutes from './modules/notifications/notifications.routes.js';
import paymentsRoutes from './modules/payments/payments.routes.js';
import payoutsRoutes from './modules/payouts/payouts.routes.js';
import receiptsRoutes from './modules/receipts/receipts.routes.js';
import reportsRoutes from './modules/reports/reports.routes.js';
import requestsRoutes from './modules/requests/requests.routes.js';
import { AppError } from './utils/AppError.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/chits', chitsRoutes);
  app.use('/api/chits/:chitId/invites', chitInvitesRouter);
  app.use('/api/chits/:chitId/cycles', cyclesRoutes);
  app.use('/api/chits/:chitId/cycles/:cycleId/requests', requestsRoutes);
  app.use('/api/chits/:chitId', paymentsRoutes);
  app.use('/api/chits/:chitId', payoutsRoutes);
  app.use('/api/chits/:chitId', notificationsRoutes);
  app.use('/api/chits/:chitId/receipts', receiptsRoutes);
  app.use('/api/chits/:chitId/reports', reportsRoutes);
  app.use('/api/invites', publicInvitesRouter);

  app.use((_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'Route not found'));
  });

  app.use(errorHandler);

  return app;
}
