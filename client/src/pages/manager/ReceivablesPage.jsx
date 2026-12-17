import { useQuery } from '@tanstack/react-query';
import { formatINR } from '@chitmanager/shared';
import { apiFetch } from '../../api/client.js';
import { Layout } from '../../components/Layout.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';

export function ReceivablesPage({ chit, membership }) {
  const query = useQuery({
    queryKey: ['chit', chit.id, 'receivables'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/receivables`),
  });

  const receivables = query.data?.receivables || [];

  return (
    <Layout chitId={chit.id} role={membership.role}>
      <h1 className="text-2xl font-bold text-slate-900">Manager Receivables</h1>
      <p className="mt-1 text-sm text-slate-600">
        Installments covered by the manager at payout time. Cleared once the member pays and is
        confirmed.
      </p>

      <div className="mt-6">
        {query.isLoading ? (
          <LoadingState message="Loading receivables..." />
        ) : query.isError ? (
          <ErrorState message={query.error.message} />
        ) : receivables.length === 0 ? (
          <EmptyState
            title="No receivables"
            description="No manager-covered payment gaps have been recorded."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {receivables.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium">Month {r.cycle?.monthNumber}</td>
                    <td className="px-4 py-3">
                      {r.membership?.user?.name} (#{r.membership?.seatNo})
                    </td>
                    <td className="px-4 py-3 font-medium">{formatINR(r.amountPaise)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {r.receiptNumber
                        ? `CM-${String(r.receiptNumber).padStart(4, '0')}`
                        : 'Pending'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  );
}
