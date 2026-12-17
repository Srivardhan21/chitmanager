import { OutboxMessage } from '../../models/index.js';

/**
 * Mock SMS provider implementing the SmsProvider interface:
 * sendSms({ chitId, cycleId, recipientUserId, phone, body }) -> Promise<{ id, provider, status }>
 * Writes messages to the OutboxMessage collection for in-app inspection.
 */
export class MockSmsProvider {
  async sendSms({ chitId, cycleId, recipientUserId, phone, body }) {
    const doc = await OutboxMessage.create({
      chit: chitId,
      cycle: cycleId || null,
      recipientUser: recipientUserId,
      phone,
      body,
      provider: 'mock',
      status: 'sent',
      sentAt: new Date(),
    });

    return {
      id: doc._id.toString(),
      provider: doc.provider,
      status: doc.status,
      sentAt: doc.sentAt,
    };
  }
}

export const smsProvider = new MockSmsProvider();
