import { asyncHandler } from '../../utils/asyncHandler.js';
import * as receiptsService from './receipts.service.js';

export const list = asyncHandler(async (req, res) => {
  const receipts = await receiptsService.listReceipts({
    chitId: req.params.chitId,
    membership: req.membership,
  });
  res.status(200).json({ receipts });
});

export const downloadPaymentPdf = asyncHandler(async (req, res) => {
  const { receiptNumber, buffer } = await receiptsService.generatePaymentReceiptPdf({
    chitId: req.params.chitId,
    paymentId: req.params.paymentId,
    membership: req.membership,
  });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="receipt-CM-${String(receiptNumber).padStart(4, '0')}.pdf"`
  );
  res.status(200).send(buffer);
});

export const downloadPayoutPdf = asyncHandler(async (req, res) => {
  const { receiptNumber, buffer } = await receiptsService.generatePayoutReceiptPdf({
    chitId: req.params.chitId,
    payoutId: req.params.payoutId,
    membership: req.membership,
  });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="payout-CM-${String(receiptNumber).padStart(4, '0')}.pdf"`
  );
  res.status(200).send(buffer);
});
