import PDFDocument from 'pdfkit';
import { paiseToRupees } from '@chitmanager/shared';
import { Chit, Payment, Payout } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';

function formatPdfAmount(amountPaise) {
  const rupees = paiseToRupees(amountPaise);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: amountPaise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: amountPaise % 100 === 0 ? 0 : 2,
  }).format(rupees);
  return `Rs. ${formatted}`;
}

function buildReceiptPdfBuffer(data) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', margin: 40 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).font('Helvetica-Bold').text('ChitManager', { align: 'left' });
    doc.fontSize(11).font('Helvetica').fillColor('#555555').text(data.title);
    doc.moveDown(0.5);

    doc.moveTo(40, doc.y).lineTo(380, doc.y).stroke('#cccccc');
    doc.moveDown(0.8);

    const rows = [
      ['Receipt No', `CM-${String(data.receiptNumber).padStart(4, '0')}`],
      ['Chit', data.chitName],
      ['Month', `Month ${data.monthNumber}`],
      ['Member', `${data.memberName} (Seat #${data.seatNo})`],
      ['Amount', formatPdfAmount(data.amountPaise)],
      ['Method', String(data.method || '-').toUpperCase()],
      ['Reference', data.referenceNumber || '-'],
      ['Date', new Date(data.date).toISOString().slice(0, 10)],
    ];

    if (data.isSelfSettlement) {
      rows.push(['Note', 'Self-Settlement (Manager Seat)']);
    }

    doc.fillColor('#111111');
    for (const [label, value] of rows) {
      const y = doc.y;
      doc.fontSize(10).font('Helvetica-Bold').text(`${label}:`, 40, y, { width: 110 });
      doc.fontSize(10).font('Helvetica').text(String(value), 155, y, { width: 225 });
      doc.moveDown(0.6);
    }

    doc.moveDown(1);
    doc.moveTo(40, doc.y).lineTo(380, doc.y).stroke('#cccccc');
    doc.moveDown(0.5);
    doc
      .fontSize(8)
      .fillColor('#777777')
      .text('Generated on demand by ChitManager. Sequential receipt per chit.', {
        align: 'center',
      });

    doc.end();
  });
}

export async function listReceipts({ chitId, membership }) {
  const isManager = membership.role === 'manager';

  const paymentFilter = isManager
    ? { chit: chitId, status: 'confirmed', receiptNumber: { $ne: null } }
    : {
        chit: chitId,
        membership: membership.id,
        status: 'confirmed',
        receiptNumber: { $ne: null },
      };

  const payoutFilter = isManager
    ? { chit: chitId }
    : { chit: chitId, winnerMembership: membership.id };

  const [payments, payouts] = await Promise.all([
    Payment.find(paymentFilter)
      .populate('cycle', 'monthNumber')
      .populate({ path: 'membership', populate: { path: 'user', select: 'name phone' } })
      .lean(),
    Payout.find(payoutFilter)
      .populate('cycle', 'monthNumber')
      .populate({ path: 'winnerMembership', populate: { path: 'user', select: 'name phone' } })
      .lean(),
  ]);

  const items = [
    ...payments.map((p) => ({
      id: p._id.toString(),
      kind: 'payment',
      receiptNumber: p.receiptNumber,
      monthNumber: p.cycle?.monthNumber ?? null,
      memberName: p.membership?.user?.name || 'Member',
      seatNo: p.membership?.seatNo ?? null,
      amountPaise: p.amountPaise,
      method: p.method,
      referenceNumber: p.referenceNumber,
      date: p.confirmedAt,
      isSelfSettlement: false,
    })),
    ...payouts.map((po) => ({
      id: po._id.toString(),
      kind: 'payout',
      receiptNumber: po.receiptNumber,
      monthNumber: po.cycle?.monthNumber ?? null,
      memberName: po.winnerMembership?.user?.name || 'Winner',
      seatNo: po.winnerMembership?.seatNo ?? null,
      amountPaise: po.amountPaise,
      method: po.method,
      referenceNumber: po.referenceNumber,
      date: po.paidAt,
      isSelfSettlement: po.isSelfSettlement,
    })),
  ];

  items.sort((a, b) => b.receiptNumber - a.receiptNumber);
  return items;
}

export async function generatePaymentReceiptPdf({ chitId, paymentId, membership }) {
  const [chit, payment] = await Promise.all([
    Chit.findById(chitId).lean(),
    Payment.findOne({ _id: paymentId, chit: chitId })
      .populate('cycle', 'monthNumber')
      .populate({ path: 'membership', populate: { path: 'user', select: 'name' } })
      .lean(),
  ]);

  if (!chit || !payment) {
    throw new AppError(404, 'RECEIPT_NOT_FOUND', 'Payment receipt not found');
  }

  if (membership.role !== 'manager' && payment.membership?._id?.toString() !== membership.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only download your own receipts');
  }

  if (payment.status !== 'confirmed' || !payment.receiptNumber) {
    throw new AppError(
      409,
      'RECEIPT_UNAVAILABLE',
      'Receipt is only available for confirmed payments'
    );
  }

  const buffer = await buildReceiptPdfBuffer({
    title: 'Installment Payment Receipt',
    receiptNumber: payment.receiptNumber,
    chitName: chit.name,
    monthNumber: payment.cycle?.monthNumber,
    memberName: payment.membership?.user?.name || 'Member',
    seatNo: payment.membership?.seatNo,
    amountPaise: payment.amountPaise,
    method: payment.method,
    referenceNumber: payment.referenceNumber,
    date: payment.confirmedAt,
    isSelfSettlement: false,
  });

  return {
    receiptNumber: payment.receiptNumber,
    buffer,
  };
}

export async function generatePayoutReceiptPdf({ chitId, payoutId, membership }) {
  const [chit, payout] = await Promise.all([
    Chit.findById(chitId).lean(),
    Payout.findOne({ _id: payoutId, chit: chitId })
      .populate('cycle', 'monthNumber')
      .populate({ path: 'winnerMembership', populate: { path: 'user', select: 'name' } })
      .lean(),
  ]);

  if (!chit || !payout) {
    throw new AppError(404, 'RECEIPT_NOT_FOUND', 'Payout receipt not found');
  }

  if (membership.role !== 'manager' && payout.winnerMembership?._id?.toString() !== membership.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only download your own receipts');
  }

  const buffer = await buildReceiptPdfBuffer({
    title: payout.isSelfSettlement ? 'Payout Receipt (Self-Settlement)' : 'Payout Receipt',
    receiptNumber: payout.receiptNumber,
    chitName: chit.name,
    monthNumber: payout.cycle?.monthNumber,
    memberName: payout.winnerMembership?.user?.name || 'Winner',
    seatNo: payout.winnerMembership?.seatNo,
    amountPaise: payout.amountPaise,
    method: payout.method,
    referenceNumber: payout.referenceNumber,
    date: payout.paidAt,
    isSelfSettlement: payout.isSelfSettlement,
  });

  return {
    receiptNumber: payout.receiptNumber,
    buffer,
  };
}
