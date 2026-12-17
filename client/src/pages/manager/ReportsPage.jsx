import { useQuery } from '@tanstack/react-query';
import { formatINR } from '@chitmanager/shared';
import { apiFetch } from '../../api/client.js';
import { Layout } from '../../components/Layout.jsx';
import { ErrorState, LoadingState } from '../../components/StateViews.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';

export function ReportsPage({ chit, membership }) {
  const summaryQuery = useQuery({
    queryKey: ['chit', chit.id, 'reports', 'monthly-summary'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/reports/monthly-summary`),
  });

  const defaultersQuery = useQuery({
    queryKey: ['chit', chit.id, 'reports', 'defaulters'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/reports/defaulters`),
  });

  const summary = summaryQuery.data?.summary || [];
  const defaulters = defaultersQuery.data?.defaulters || [];

  return (
    <Layout chitId={chit.id} role={membership.role}>
      <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
      <p className="mt-1 text-sm text-slate-600">Monthly collection summary and defaulters list</p>

      {/* Monthly Summary */}
      <section className="mt-6">
        <h2 className="text-lg font-semibold text-slate-900">Monthly Summary</h2>
        {summaryQuery.isLoading ? (
          <LoadingState message="Loading monthly summary..." />
        ) : summaryQuery.isError ? (
          <ErrorState message={summaryQuery.error.message} />
        ) : summary.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No cycles opened yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payout Pot</th>
                  <th className="px-4 py-3">Collected</th>
                  <th className="px-4 py-3">Covered</th>
                  <th className="px-4 py-3">Pending</th>
                  <th className="px-4 py-3">Winner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.map((row) => (
                  <tr key={row.cycleId}>
                    <td className="px-4 py-3 font-medium">Month {row.monthNumber}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="px-4 py-3 font-medium">{formatINR(row.payoutAmountPaise)}</td>
                    <td className="px-4 py-3 text-emerald-700">{formatINR(row.collectedPaise)}</td>
                    <td className="px-4 py-3 text-purple-700">{formatINR(row.coveredPaise)}</td>
                    <td className="px-4 py-3 text-amber-700">{formatINR(row.pendingPaise)}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.winnerName ? `${row.winnerName} (#${row.winnerSeatNo})` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Defaulters */}
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">Defaulters & Unpaid Dues</h2>
        {defaultersQuery.isLoading ? (
          <LoadingState message="Loading defaulters..." />
        ) : defaultersQuery.isError ? (
          <ErrorState message={defaultersQuery.error.message} />
        ) : defaulters.length === 0 ? (
          <p className="mt-2 text-sm text-emerald-700">No overdue or unpaid dues.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {defaulters.map((d) => (
                  <tr key={d.paymentId}>
                    <td className="px-4 py-3 font-medium">Month {d.monthNumber}</td>
                    <td className="px-4 py-3">
                      {d.memberName} (#{d.seatNo})
                    </td>
                    <td className="px-4 py-3 text-slate-600">{d.phone}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {new Date(d.dueDate).toISOString().slice(0, 10)}
                    </td>
                    <td className="px-4 py-3 font-medium">{formatINR(d.amountPaise)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={d.status} />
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
