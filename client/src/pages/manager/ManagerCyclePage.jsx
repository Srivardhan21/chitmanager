import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PAYMENT_METHODS, canRecordPayout, formatINR } from '@chitmanager/shared';
import { MessageSquare, Download } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { Layout } from '../../components/Layout.jsx';
import { ErrorState, LoadingState } from '../../components/StateViews.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';

export function ManagerCyclePage({ chit, membership }) {
  const { cycleId } = useParams();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');

  // Inline action states
  const [rejectingId, setRejectingId] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [recordingId, setRecordingId] = useState('');
  const [recordMethod, setRecordMethod] = useState('cash');
  const [recordRef, setRecordRef] = useState('');

  // Payout form state
  const [payoutMethod, setPayoutMethod] = useState('bank');
  const [payoutRef, setPayoutRef] = useState('');

  const cycleQuery = useQuery({
    queryKey: ['chit', chit.id, 'cycles', cycleId],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/cycles/${cycleId}`),
  });

  const paymentsQuery = useQuery({
    queryKey: ['chit', chit.id, 'cycles', cycleId, 'payments'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/cycles/${cycleId}/payments`),
  });

  const payoutQuery = useQuery({
    queryKey: ['chit', chit.id, 'cycles', cycleId, 'payout'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/cycles/${cycleId}/payout`),
    retry: false,
  });

  const refreshCycle = async () => {
    setError('');
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['chit', chit.id, 'cycles'] }),
      queryClient.invalidateQueries({ queryKey: ['chit', chit.id, 'cycles', cycleId] }),
      queryClient.invalidateQueries({ queryKey: ['chit', chit.id, 'cycles', cycleId, 'payments'] }),
      queryClient.invalidateQueries({ queryKey: ['chit', chit.id, 'cycles', cycleId, 'payout'] }),
    ]);
  };

  const selectWinnerMut = useMutation({
    mutationFn: (membershipId) =>
      apiFetch(`/api/chits/${chit.id}/cycles/${cycleId}/select-winner`, {
        method: 'POST',
        body: { membershipId },
      }),
    onSuccess: refreshCycle,
    onError: (e) => setError(e.message),
  });

  const lotteryMut = useMutation({
    mutationFn: () =>
      apiFetch(`/api/chits/${chit.id}/cycles/${cycleId}/lottery`, { method: 'POST' }),
    onSuccess: refreshCycle,
    onError: (e) => setError(e.message),
  });

  const confirmMut = useMutation({
    mutationFn: (paymentId) =>
      apiFetch(`/api/chits/${chit.id}/payments/${paymentId}/confirm`, { method: 'POST' }),
    onSuccess: refreshCycle,
    onError: (e) => setError(e.message),
  });

  const rejectMut = useMutation({
    mutationFn: ({ paymentId, reason }) =>
      apiFetch(`/api/chits/${chit.id}/payments/${paymentId}/reject`, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => {
      setRejectingId('');
      setRejectReason('');
      refreshCycle();
    },
    onError: (e) => setError(e.message),
  });

  const recordOnBehalfMut = useMutation({
    mutationFn: ({ paymentId, method, referenceNumber }) =>
      apiFetch(`/api/chits/${chit.id}/payments/${paymentId}/record`, {
        method: 'POST',
        body: { method, referenceNumber },
      }),
    onSuccess: () => {
      setRecordingId('');
      setRecordRef('');
      refreshCycle();
    },
    onError: (e) => setError(e.message),
  });

  const coverMut = useMutation({
    mutationFn: (paymentId) =>
      apiFetch(`/api/chits/${chit.id}/payments/${paymentId}/cover`, { method: 'POST' }),
    onSuccess: refreshCycle,
    onError: (e) => setError(e.message),
  });

  const remindMut = useMutation({
    mutationFn: (paymentId) =>
      apiFetch(`/api/chits/${chit.id}/payments/${paymentId}/remind`, { method: 'POST' }),
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['chit', chit.id, 'outbox'] });
    },
    onError: (e) => setError(e.message),
  });

  const payoutMut = useMutation({
    mutationFn: (payload) =>
      apiFetch(`/api/chits/${chit.id}/cycles/${cycleId}/payout`, {
        method: 'POST',
        body: payload,
      }),
    onSuccess: refreshCycle,
    onError: (e) => setError(e.message),
  });

  const closeMut = useMutation({
    mutationFn: () => apiFetch(`/api/chits/${chit.id}/cycles/${cycleId}/close`, { method: 'POST' }),
    onSuccess: refreshCycle,
    onError: (e) => setError(e.message),
  });

  if (cycleQuery.isLoading || paymentsQuery.isLoading) {
    return (
      <Layout chitId={chit.id} role={membership.role}>
        <LoadingState message="Loading cycle details..." />
      </Layout>
    );
  }
  if (cycleQuery.isError) {
    return (
      <Layout chitId={chit.id} role={membership.role}>
        <ErrorState message={cycleQuery.error.message} />
      </Layout>
    );
  }
  if (paymentsQuery.isError) {
    return (
      <Layout chitId={chit.id} role={membership.role}>
        <ErrorState message={paymentsQuery.error.message} />
      </Layout>
    );
  }

  const { cycle, winRequests } = cycleQuery.data;
  const payments = paymentsQuery.data?.payments || [];
  const payout = payoutQuery.data?.payout || null;
  const readyForPayout = canRecordPayout(
    cycle.status,
    payments.map((p) => p.status)
  );
  const canPickWinner = cycle.status === 'open' || cycle.status === 'winner_selected';

  const buildSmsHref = (p) => {
    const phone = p.membership?.user?.phone || '';
    const due = new Date(cycle.dueDate).toISOString().slice(0, 10);
    const body = `Hi ${p.membership?.user?.name || ''}, reminder for ${chit.name} Month ${cycle.monthNumber} installment of ${formatINR(p.amountPaise)} due on ${due}.`;
    return `sms:${phone}?body=${encodeURIComponent(body)}`;
  };

  return (
    <Layout chitId={chit.id} role={membership.role}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Month {cycle.monthNumber} Cycle</h1>
            <StatusBadge status={cycle.status} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Due {new Date(cycle.dueDate).toISOString().slice(0, 10)} · Payout Pot:{' '}
            <span className="font-semibold text-slate-900">
              {formatINR(cycle.payoutAmountPaise)}
            </span>
          </p>
        </div>

        {cycle.status === 'paid_out' && (
          <button
            type="button"
            disabled={closeMut.isPending}
            onClick={() => closeMut.mutate()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {closeMut.isPending ? 'Closing...' : 'Close & Lock Cycle'}
          </button>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </div>
      )}

      {/* Winner & Win Requests */}
      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Winner Selection</h2>
            <p className="text-sm text-slate-600">
              {cycle.winnerMembership?.user
                ? `Selected: ${cycle.winnerMembership.user.name} (Seat #${cycle.winnerMembership.seatNo}) via ${cycle.selectionMethod}`
                : 'No winner selected yet'}
            </p>
          </div>
          {canPickWinner && winRequests.length === 0 && (
            <button
              type="button"
              disabled={lotteryMut.isPending || selectWinnerMut.isPending}
              onClick={() => lotteryMut.mutate()}
              className="rounded-lg bg-amber-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {lotteryMut.isPending ? 'Running Lottery...' : 'Run Lottery Fallback'}
            </button>
          )}
        </div>

        {winRequests.length > 0 ? (
          <div className="mt-4 space-y-2">
            {winRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {req.membership?.user?.name} (Seat #{req.membership?.seatNo})
                  </p>
                  <p className="text-xs text-slate-600">{req.reason}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={req.status} />
                  {canPickWinner && (
                    <button
                      type="button"
                      disabled={selectWinnerMut.isPending}
                      onClick={() => selectWinnerMut.mutate(req.membership.id)}
                      className="rounded bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {selectWinnerMut.isPending && selectWinnerMut.variables === req.membership.id
                        ? 'Selecting...'
                        : 'Select Winner'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">
            Zero win requests submitted. Use the Lottery button when ready.
          </p>
        )}
      </section>

      {/* Payout Section */}
      {!payoutQuery.isLoading && (readyForPayout || payout) && (
        <section className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50/50 p-5">
          <h2 className="text-lg font-semibold text-slate-900">Payout</h2>
          {payout ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <p className="font-medium text-slate-900">
                  Paid {formatINR(payout.amountPaise)} via {payout.method.toUpperCase()} (Ref:{' '}
                  {payout.referenceNumber}){payout.isSelfSettlement && ' · Self-Settlement'}
                </p>
                <p className="text-xs text-slate-600">
                  Receipt CM-{String(payout.receiptNumber).padStart(4, '0')}
                </p>
              </div>
              <a
                href={`/api/chits/${chit.id}/receipts/payout/${payout.id}/pdf`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Download className="h-3.5 w-3.5" />
                Download Payout PDF
              </a>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                payoutMut.mutate({ method: payoutMethod, referenceNumber: payoutRef });
              }}
              className="mt-3 flex flex-wrap items-end gap-3"
            >
              <div>
                <label htmlFor="payout-method" className="block text-xs font-medium text-slate-700">
                  Method
                </label>
                <select
                  id="payout-method"
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value)}
                  disabled={payoutMut.isPending}
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-[200px]">
                <label
                  htmlFor="payout-reference"
                  className="block text-xs font-medium text-slate-700"
                >
                  Reference Number
                </label>
                <input
                  id="payout-reference"
                  type="text"
                  required
                  minLength={2}
                  placeholder={
                    cycle.winnerMembership?.isManager ? 'SELF-SETTLE-M1' : 'NEFT / UPI Reference'
                  }
                  value={payoutRef}
                  onChange={(e) => setPayoutRef(e.target.value)}
                  disabled={payoutMut.isPending}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
              <button
                type="submit"
                disabled={payoutMut.isPending}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                {payoutMut.isPending ? 'Recording...' : 'Record Payout'}
              </button>
            </form>
          )}
        </section>
      )}

      {/* Payments Table */}
      <section className="mt-6">
        <h2 id="payments-heading" className="text-lg font-semibold text-slate-900">
          Installment Payments (20 Seats)
        </h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table
            aria-labelledby="payments-heading"
            className="min-w-[900px] divide-y divide-slate-200 text-sm"
          >
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Seat
                </th>
                <th scope="col" className="px-4 py-3">
                  Member
                </th>
                <th scope="col" className="px-4 py-3">
                  Amount
                </th>
                <th scope="col" className="px-4 py-3">
                  Method / Ref
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-medium">#{p.membership?.seatNo}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{p.membership?.user?.name}</div>
                    <div className="text-xs text-slate-500">{p.membership?.user?.phone}</div>
                  </td>
                  <td className="px-4 py-3 font-medium">{formatINR(p.amountPaise)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {p.method ? `${p.method.toUpperCase()} · ${p.referenceNumber}` : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                    {(p.status === 'submitted' || p.status === 'covered') && (
                      <button
                        type="button"
                        disabled={confirmMut.isPending}
                        onClick={() => confirmMut.mutate(p.id)}
                        className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {confirmMut.isPending && confirmMut.variables === p.id
                          ? 'Confirming...'
                          : 'Confirm'}
                      </button>
                    )}
                    {p.status === 'submitted' && (
                      <button
                        type="button"
                        disabled={rejectMut.isPending}
                        onClick={() => setRejectingId(p.id)}
                        className="rounded border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Reject
                      </button>
                    )}
                    {(p.status === 'pending' || p.status === 'rejected') && (
                      <>
                        <button
                          type="button"
                          disabled={recordOnBehalfMut.isPending}
                          onClick={() => setRecordingId(p.id)}
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Record
                        </button>
                        <button
                          type="button"
                          disabled={coverMut.isPending}
                          onClick={() => coverMut.mutate(p.id)}
                          className="rounded border border-purple-200 px-2.5 py-1 text-xs font-medium text-purple-700 hover:bg-purple-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Cover Gap
                        </button>
                        <button
                          type="button"
                          disabled={remindMut.isPending}
                          onClick={() => remindMut.mutate(p.id)}
                          className="rounded border border-amber-200 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Remind
                        </button>
                        <a
                          href={buildSmsHref(p)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                          title="Open device SMS app"
                        >
                          <MessageSquare className="h-3 w-3" /> SMS
                        </a>
                      </>
                    )}
                    {p.status === 'confirmed' && p.receiptNumber && (
                      <a
                        href={`/api/chits/${chit.id}/receipts/payment/${p.id}/pdf`}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                      >
                        <Download className="h-3 w-3" /> CM-
                        {String(p.receiptNumber).padStart(4, '0')}
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Inline Reject Modal/Box */}
        {rejectingId && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-4">
            <p className="text-sm font-semibold text-rose-900">Reject Payment</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                rejectMut.mutate({ paymentId: rejectingId, reason: rejectReason });
              }}
              className="mt-2 flex flex-wrap gap-2"
            >
              <label htmlFor="reject-reason" className="sr-only">
                Reason for rejection
              </label>
              <input
                id="reject-reason"
                type="text"
                required
                minLength={3}
                placeholder="Reason for rejection"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                disabled={rejectMut.isPending}
                className="min-w-[180px] flex-1 rounded border border-rose-300 bg-white px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                disabled={rejectMut.isPending}
                className="rounded bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {rejectMut.isPending ? 'Rejecting...' : 'Confirm Reject'}
              </button>
              <button
                type="button"
                disabled={rejectMut.isPending}
                onClick={() => setRejectingId('')}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
            </form>
          </div>
        )}

        {/* Inline Record On Behalf Box */}
        {recordingId && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-100 p-4">
            <p className="text-sm font-semibold text-slate-900">
              Record Payment on Member&apos;s Behalf
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                recordOnBehalfMut.mutate({
                  paymentId: recordingId,
                  method: recordMethod,
                  referenceNumber: recordRef,
                });
              }}
              className="mt-2 flex flex-wrap gap-2"
            >
              <label htmlFor="record-method" className="sr-only">
                Payment method
              </label>
              <select
                id="record-method"
                value={recordMethod}
                onChange={(e) => setRecordMethod(e.target.value)}
                disabled={recordOnBehalfMut.isPending}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m.toUpperCase()}
                  </option>
                ))}
              </select>
              <label htmlFor="record-reference" className="sr-only">
                Reference or cash note
              </label>
              <input
                id="record-reference"
                type="text"
                required
                minLength={2}
                placeholder="Reference / Cash note"
                value={recordRef}
                onChange={(e) => setRecordRef(e.target.value)}
                disabled={recordOnBehalfMut.isPending}
                className="flex-1 min-w-[180px] rounded border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                disabled={recordOnBehalfMut.isPending}
                className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {recordOnBehalfMut.isPending ? 'Saving...' : 'Save & Confirm'}
              </button>
              <button
                type="button"
                disabled={recordOnBehalfMut.isPending}
                onClick={() => setRecordingId('')}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
            </form>
          </div>
        )}
      </section>
    </Layout>
  );
}
