import { useQuery } from '@tanstack/react-query';
import { formatINR } from '@chitmanager/shared';
import { apiFetch } from '../../api/client.js';
import { Layout } from '../../components/Layout.jsx';
import { ErrorState, LoadingState } from '../../components/StateViews.jsx';

export function MemberSchedulePage({ chit, membership }) {
  const query = useQuery({
    queryKey: ['chit', chit.id, 'schedule'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/schedule`),
  });

  const schedule = query.data?.schedule || [];

  return (
    <Layout chitId={chit.id} role={membership.role}>
      <h1 className="text-2xl font-bold text-slate-900">20-Month Schedule</h1>
      <p className="mt-1 text-sm text-slate-600">
        Your installment rate increases from ₹2,500 to ₹3,000 in the month after you win.
      </p>

      <div className="mt-6">
        {query.isLoading ? (
          <LoadingState message="Loading schedule..." />
        ) : query.isError ? (
          <ErrorState message={query.error.message} />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Your Installment</th>
                  <th className="px-4 py-3">Rate Tier</th>
                  <th className="px-4 py-3">Monthly Pot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedule.map((row) => (
                  <tr key={row.month} className={row.isWinMonth ? 'bg-amber-50/70' : ''}>
                    <td className="px-4 py-3 font-medium">
                      Month {row.month}
                      {row.isWinMonth && (
                        <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          Win Month
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatINR(row.installmentPaise)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.isLifted ? 'Lifted Rate' : 'Base Rate'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{formatINR(row.payoutPaise)}</td>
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
