import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Link2, Check } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { Layout } from '../../components/Layout.jsx';
import { ErrorState, LoadingState } from '../../components/StateViews.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';

export function MembersInvitesPage({ chit, membership }) {
  const queryClient = useQueryClient();
  const [copiedId, setCopiedId] = useState('');
  const [actionError, setActionError] = useState('');

  const membersQuery = useQuery({
    queryKey: ['chit', chit.id, 'members'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/members`),
  });

  const invitesQuery = useQuery({
    queryKey: ['chit', chit.id, 'invites'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/invites`),
  });

  const createInviteMutation = useMutation({
    mutationFn: () => apiFetch(`/api/chits/${chit.id}/invites`, { method: 'POST' }),
    onSuccess: () => {
      setActionError('');
      queryClient.invalidateQueries({ queryKey: ['chit', chit.id, 'invites'] });
    },
    onError: (err) => setActionError(err.message),
  });

  const revokeMutation = useMutation({
    mutationFn: (inviteId) =>
      apiFetch(`/api/chits/${chit.id}/invites/${inviteId}/revoke`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['chit', chit.id, 'invites'] }),
    onError: (err) => setActionError(err.message),
  });

  const copyLink = async (invite) => {
    const url = `${window.location.origin}/invite/${invite.token}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(invite.id);
    setTimeout(() => setCopiedId(''), 2000);
  };

  const members = membersQuery.data?.members || [];
  const invites = invitesQuery.data?.invites || [];

  return (
    <Layout chitId={chit.id} role={membership.role}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Members & Invites</h1>
          <p className="text-sm text-slate-600">
            {members.length}/{chit.totalSeats} seats filled
          </p>
        </div>

        <button
          type="button"
          disabled={members.length >= chit.totalSeats || createInviteMutation.isPending}
          onClick={() => createInviteMutation.mutate()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Link2 className="h-4 w-4" />
          {createInviteMutation.isPending ? 'Generating...' : 'Generate Invite Link'}
        </button>
      </div>

      {actionError && (
        <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {actionError}
        </div>
      )}

      {/* Invites Section */}
      <section className="mt-6">
        <h2 className="text-lg font-semibold text-slate-900">Invite Links (Single-Use, 7-Day)</h2>
        {invitesQuery.isLoading ? (
          <LoadingState message="Loading invites..." />
        ) : invitesQuery.isError ? (
          <ErrorState message={invitesQuery.error.message} />
        ) : invites.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No invite links generated yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3">Accepted By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invites.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {new Date(inv.expiresAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {inv.acceptedBy ? `${inv.acceptedBy.name} (${inv.acceptedBy.phone})` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {inv.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => copyLink(inv)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            {copiedId === inv.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" /> Copy Link
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => revokeMutation.mutate(inv.id)}
                            className="rounded border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            Revoke
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Members Roster */}
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">Seat Roster</h2>
        {membersQuery.isLoading ? (
          <LoadingState message="Loading members..." />
        ) : membersQuery.isError ? (
          <ErrorState message={membersQuery.error.message} />
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Seat #</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Lifted Month</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">#{m.seatNo}</td>
                    <td className="px-4 py-3 text-slate-800">{m.user?.name}</td>
                    <td className="px-4 py-3 text-slate-600">{m.user?.phone}</td>
                    <td className="px-4 py-3 capitalize text-slate-700">{m.role}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {m.liftedMonth ? `Month ${m.liftedMonth}` : 'Not lifted'}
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
