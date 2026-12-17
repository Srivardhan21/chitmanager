import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { Layout } from '../components/Layout.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function ChitsListPage() {
  const chitsQuery = useQuery({
    queryKey: ['chits'],
    queryFn: () => apiFetch('/api/chits'),
  });

  const chits = chitsQuery.data?.chits || [];

  return (
    <Layout>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Chits</h1>
          <p className="text-sm text-slate-600">Chits you manage or participate in</p>
        </div>
        <Link
          to="/chits/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Create Chit
        </Link>
      </div>

      <div className="mt-6">
        {chitsQuery.isLoading ? (
          <LoadingState message="Loading your chits..." />
        ) : chitsQuery.isError ? (
          <ErrorState message={chitsQuery.error.message} onRetry={() => chitsQuery.refetch()} />
        ) : chits.length === 0 ? (
          <EmptyState
            title="No chits yet"
            description="Create a new 20-seat chit as manager or open an invite link from a manager."
            action={
              <Link
                to="/chits/new"
                className="inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Create Your First Chit
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {chits.map(({ chit, membership }) => (
              <Link
                key={chit.id}
                to={`/chits/${chit.id}`}
                className="block rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900">{chit.name}</h2>
                  <StatusBadge status={chit.status} />
                </div>
                {chit.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500">{chit.description}</p>
                )}
                <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
                  <span className="font-medium capitalize text-indigo-700">
                    {membership.role} · Seat #{membership.seatNo}
                  </span>
                  <span>
                    {chit.memberCount}/{chit.totalSeats} seats
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
