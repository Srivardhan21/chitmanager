import { useQuery } from '@tanstack/react-query';
import { formatINR } from '@chitmanager/shared';
import { Download } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { Layout } from '../../components/Layout.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews.jsx';

export function MemberReceiptsPage({ chit, membership }) {
  const query = useQuery({
    queryKey: ['chit', chit.id, 'receipts'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/receipts`),
  });

  const receipts = query.data?.receipts || [];

  return (
    <Layout chitId={chit.id} role={membership.role}>
      <h1 className="text-2xl font-bold text-slate-900">My Receipts</h1>
      <p className="mt-1 text-sm text-slate-600">
        On-demand PDF receipts for your confirmed installment payments and any payout won.
      </p>

      <div className="mt-6">
        {query.isLoading ? (
          <LoadingState message="Loading receipts..." />
        ) : query.isError ? (
          <ErrorState message={query.error.message} />
        ) : receipts.length === 0 ? (
          <EmptyState
            title="No receipts yet"
            description="Receipts are generated once your payments are confirmed by the manager."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Method / Ref</th>
                  <th className="px-4 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {receipts.map((r) => (
                  <tr key={`${r.kind}-${r.id}`}>
                    <td className="px-4 py-3 font-medium">
                      CM-{String(r.receiptNumber).padStart(4, '0')}
                    </td>
                    <td className="px-4 py-3 capitalize">{r.kind}</td>
                    <td className="px-4 py-3">Month {r.monthNumber}</td>
                    <td className="px-4 py-3 font-medium">{formatINR(r.amountPaise)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {String(r.method || '').toUpperCase()} · {r.referenceNumber}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={`/api/chits/${chit.id}/receipts/${r.kind}/${r.id}/pdf`}
                        className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" /> Download PDF
                      </a>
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
