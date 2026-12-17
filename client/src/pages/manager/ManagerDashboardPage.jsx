import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatINR } from '@chitmanager/shared';
import { useState } from 'react';
import { apiFetch } from '../../api/client.js';
import { Layout } from '../../components/Layout.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';

export function ManagerDashboardPage({ chit, membership }) {
  const queryClient = useQueryClient();
  const [openError, setOpenError] = useState('');

  const cyclesQuery = useQuery({
    queryKey: ['chit', chit.id, 'cycles'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/cycles`),
  });

  const summaryQuery = useQuery({
    queryKey: ['chit', chit.id, 'reports', 'monthly-summary'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/reports/monthly-summary`),
  });

  const openCycleMutation = useMutation({
    mutationFn: () => apiFetch(`/api/chits/${chit.id}/cycles/open`, { method: 'POST' }),
    onSuccess: async () => {
      setOpenError('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['chit', chit.id, 'cycles'] }),
        queryClient.invalidateQueries({
          queryKey: ['chit', chit.id, 'reports', 'monthly-summary'],
        }),
      ]);
    },
    onError: (err) => setOpenError(err.message),
  });

  const cycles = cyclesQuery.data?.cycles || [];
  const summary = summaryQuery.data?.summary || [];
  const currentCycle = cycles[0] || null;
  const currentStats = summary.find((s) => s.cycleId === currentCycle?.id) || null;
  const canOpenNext =
    chit.memberCount === chit.totalSeats &&
    (!currentCycle || currentCycle.status === 'closed') &&
    cycles.length < 20;

  return (
    <Layout chitId={chit.id} role={membership.role}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{chit.name}</h1>
            <StatusBadge status={chit.status} />
          </div>
          <p className="mt-0.5 text-sm text-slate-600">
            Manager Dashboard · {chit.memberCount}/{chit.totalSeats} seats filled · Due day{' '}
            {chit.dueDayOfMonth}
          </p>
        </div>

        <button
          type="button"
          disabled={!canOpenNext || openCycleMutation.isPending}
          onClick={() => openCycleMutation.mutate()}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {openCycleMutation.isPending ? 'Opening...' : 'Open Next Month'}
        </button>
      </div>

      {chit.memberCount < chit.totalSeats && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Fill all 20 seats before opening Month 1.{' '}
          <Link to={`/chits/${chit.id}/members`} className="font-semibold underline">
            Manage invites
          </Link>
        </div>
      )}

      {openError && (
        <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {openError}
        </div>
      )}

      {/* KPI Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase text-slate-500">This Month&apos;s Payout</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {currentCycle ? formatINR(currentCycle.payoutAmountPaise) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {currentCycle ? `Month ${currentCycle.monthNumber}` : 'No cycle opened yet'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase text-slate-500">Collected (Confirmed)</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {currentStats ? formatINR(currentStats.collectedPaise) : '₹0'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {currentStats ? `${currentStats.confirmedCount}/20 confirmed` : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase text-slate-500">Pending / Unconfirmed</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">
            {currentStats ? formatINR(currentStats.pendingPaise) : '₹0'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {currentStats && currentStats.coveredPaise > 0
              ? `Covered: ${formatINR(currentStats.coveredPaise)}`
              : 'No covered gaps'}
          </p>
        </div>
      </div>

      {/* Cycles List */}
      <div className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">Monthly Cycles</h2>
        <div className="mt-3">
          {cyclesQuery.isLoading ? (
            <LoadingState message="Loading cycles..." />
          ) : cyclesQuery.isError ? (
            <ErrorState message={cyclesQuery.error.message} />
          ) : cycles.length === 0 ? (
            <EmptyState
              title="No cycles opened yet"
              description="Once all 20 seats are filled, click 'Open Next Month' to start Month 1."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3">Payout Pot</th>
                    <th className="px-4 py-3">Winner</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cycles.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        Month {c.monthNumber}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {new Date(c.dueDate).toISOString().slice(0, 10)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {formatINR(c.payoutAmountPaise)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {c.winnerMembership?.user
                          ? `${c.winnerMembership.user.name} (#${c.winnerMembership.seatNo})`
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/chits/${chit.id}/cycles/${c.id}`}
                          className="font-medium text-indigo-600 hover:underline"
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
