import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  PAYMENT_METHODS,
  formatINR,
  submitPaymentSchema,
  submitWinRequestSchema,
} from '@chitmanager/shared';
import { Download } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { Layout } from '../../components/Layout.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';

export function MemberDashboardPage({ chit, membership }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');

  // Submit payment state
  const [submittingPaymentId, setSubmittingPaymentId] = useState('');
  const [method, setMethod] = useState('upi');
  const [referenceNumber, setReferenceNumber] = useState('');

  // Win request state
  const [winReason, setWinReason] = useState('');

  const cyclesQuery = useQuery({
    queryKey: ['chit', chit.id, 'cycles'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/cycles`),
  });

  const paymentsQuery = useQuery({
    queryKey: ['chit', chit.id, 'my-payments'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/my-payments`),
  });

  const currentCycle = cyclesQuery.data?.cycles?.[0] || null;

  const myRequestsQuery = useQuery({
    queryKey: ['chit', chit.id, 'cycles', currentCycle?.id, 'my-requests'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/cycles/${currentCycle.id}/requests`),
    enabled: Boolean(currentCycle?.id),
  });

  const submitPaymentMut = useMutation({
    mutationFn: ({ paymentId, payload }) =>
      apiFetch(`/api/chits/${chit.id}/payments/${paymentId}/submit`, {
        method: 'POST',
        body: payload,
      }),
    onSuccess: async () => {
      setError('');
      setSubmittingPaymentId('');
      setReferenceNumber('');
      await queryClient.invalidateQueries({ queryKey: ['chit', chit.id, 'my-payments'] });
    },
    onError: (err) => setError(err.message),
  });

  const winRequestMut = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/api/chits/${chit.id}/cycles/${currentCycle.id}/requests`, {
        method: 'POST',
        body: payload,
      }),
    onSuccess: async () => {
      setError('');
      setWinReason('');
      await queryClient.invalidateQueries({
        queryKey: ['chit', chit.id, 'cycles', currentCycle.id, 'my-requests'],
      });
    },
    onError: (err) => setError(err.message),
  });

  const handlePaymentSubmit = (e) => {
    e.preventDefault();
    setError('');
    const parsed = submitPaymentSchema.safeParse({ method, referenceNumber });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Invalid payment details');
      return;
    }
    submitPaymentMut.mutate({ paymentId: submittingPaymentId, payload: parsed.data });
  };

  const handleWinRequestSubmit = (e) => {
    e.preventDefault();
    setError('');
    const parsed = submitWinRequestSchema.safeParse({ reason: winReason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Invalid reason');
      return;
    }
    winRequestMut.mutate(parsed.data);
  };

  const payments = paymentsQuery.data?.payments || [];
  const unpaidPayments = payments.filter(
    (p) => p.status === 'pending' || p.status === 'rejected' || p.status === 'covered'
  );
  const myRequest = myRequestsQuery.data?.winRequests?.[0] || null;
  const canSubmitWinRequest =
    currentCycle?.status === 'open' &&
    membership.liftedMonth === null &&
    !myRequest &&
    !myRequestsQuery.isLoading;

  return (
    <Layout chitId={chit.id} role={membership.role}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{chit.name}</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Seat #{membership.seatNo} ·{' '}
            {membership.liftedMonth
              ? `Lifted in Month ${membership.liftedMonth}`
              : 'Not lifted yet'}
          </p>
        </div>
        {currentCycle && (
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm">
            <span className="text-slate-500">Current: </span>
            <span className="font-semibold text-slate-900">
              Month {currentCycle.monthNumber}
            </span>{' '}
            <StatusBadge status={currentCycle.status} />
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </div>
      )}

      {/* My Dues */}
      <section className="mt-6">
        <h2 className="text-lg font-semibold text-slate-900">My Dues</h2>
        {paymentsQuery.isLoading ? (
          <LoadingState message="Loading your dues..." />
        ) : paymentsQuery.isError ? (
          <ErrorState message={paymentsQuery.error.message} />
        ) : unpaidPayments.length === 0 ? (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            You have no pending dues right now.
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {unpaidPayments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      Month {p.cycle?.monthNumber}
                    </span>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    Amount: <span className="font-semibold">{formatINR(p.amountPaise)}</span> · Due{' '}
                    {p.cycle?.dueDate ? new Date(p.cycle.dueDate).toISOString().slice(0, 10) : '—'}
                  </p>
                  {p.status === 'rejected' && p.rejectionReason && (
                    <p className="mt-1 text-xs text-rose-700">Rejected: {p.rejectionReason}</p>
                  )}
                  {p.status === 'covered' && (
                    <p className="mt-1 text-xs text-purple-700">
                      Covered temporarily by manager — please pay and submit your reference.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSubmittingPaymentId(p.id)}
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Submit Payment
                </button>
              </div>
            ))}
          </div>
        )}

        {submittingPaymentId && (
          <form
            onSubmit={handlePaymentSubmit}
            className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4"
          >
            <h3 className="text-sm font-semibold text-slate-900">Submit Payment Reference</h3>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Method</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-medium text-slate-700">
                  Reference Number (UTR / Cash Receipt)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. UPI-412345678901"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitPaymentMut.isPending}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                {submitPaymentMut.isPending ? 'Submitting...' : 'Submit'}
              </button>
              <button
                type="button"
                onClick={() => setSubmittingPaymentId('')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Win Request Form */}
      {currentCycle && (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Month {currentCycle.monthNumber} Win Request
          </h2>
          {membership.liftedMonth !== null ? (
            <p className="mt-1 text-sm text-slate-600">
              You already won in Month {membership.liftedMonth} and cannot request again.
            </p>
          ) : myRequest ? (
            <div className="mt-2 flex items-center justify-between text-sm">
              <p className="text-slate-700">
                Your request: <span className="font-medium">&ldquo;{myRequest.reason}&rdquo;</span>
              </p>
              <StatusBadge status={myRequest.status} />
            </div>
          ) : canSubmitWinRequest ? (
            <form onSubmit={handleWinRequestSubmit} className="mt-3 flex flex-wrap gap-3">
              <input
                type="text"
                required
                placeholder="Why do you need the pot this month?"
                value={winReason}
                onChange={(e) => setWinReason(e.target.value)}
                className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={winRequestMut.isPending}
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
              >
                {winRequestMut.isPending ? 'Submitting...' : 'Submit Win Request'}
              </button>
            </form>
          ) : (
            <p className="mt-1 text-sm text-slate-500">
              Win requests are closed for this cycle (status: {currentCycle.status}).
            </p>
          )}
        </section>
      )}

      {/* Payment History */}
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">Payment History</h2>
        {payments.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="No payment history yet"
              description="Installment records will appear here once Month 1 is opened."
            />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Method / Ref</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium">Month {p.cycle?.monthNumber}</td>
                    <td className="px-4 py-3 font-medium">{formatINR(p.amountPaise)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {p.method ? `${p.method.toUpperCase()} · ${p.referenceNumber}` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {p.status === 'confirmed' && p.receiptNumber ? (
                        <a
                          href={`/api/chits/${chit.id}/receipts/payment/${p.id}/pdf`}
                          className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                        >
                          <Download className="h-3.5 w-3.5" /> CM-
                          {String(p.receiptNumber).padStart(4, '0')}
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Layout>
  );
}
