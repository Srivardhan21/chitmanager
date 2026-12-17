import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorState, LoadingState } from '../components/StateViews.jsx';

export function InviteAcceptPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [actionError, setActionError] = useState('');

  const previewQuery = useQuery({
    queryKey: ['invite', token],
    queryFn: () => apiFetch(`/api/invites/${token}`),
  });

  const acceptMutation = useMutation({
    mutationFn: () => apiFetch(`/api/invites/${token}/accept`, { method: 'POST' }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['chits'] });
      navigate(`/chits/${data.membership.chit}`);
    },
    onError: (err) => setActionError(err.message),
  });

  if (previewQuery.isLoading) return <LoadingState message="Loading invite..." />;
  if (previewQuery.isError) {
    return (
      <div className="mx-auto mt-12 max-w-md px-4">
        <ErrorState message={previewQuery.error.message} />
      </div>
    );
  }

  const invite = previewQuery.data;
  const unusable = invite.status !== 'pending' || invite.isExpired;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
          ChitManager Invite
        </p>
        <h1 className="mt-1 text-xl font-bold text-slate-900">{invite.chit.name}</h1>
        {invite.chit.description && (
          <p className="mt-1 text-sm text-slate-600">{invite.chit.description}</p>
        )}
        <p className="mt-3 text-xs text-slate-500">
          Due Day: {invite.chit.dueDayOfMonth} of every month · Expires:{' '}
          {new Date(invite.expiresAt).toLocaleDateString()}
        </p>

        {actionError && (
          <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {actionError}
          </div>
        )}

        {unusable ? (
          <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            This invite is {invite.isExpired ? 'expired' : invite.status} and cannot be accepted.
          </div>
        ) : isAuthenticated ? (
          <button
            type="button"
            disabled={acceptMutation.isPending}
            onClick={() => acceptMutation.mutate()}
            className="mt-5 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {acceptMutation.isPending ? 'Joining chit...' : 'Accept Invite & Join Chit'}
          </button>
        ) : (
          <div className="mt-5 space-y-2">
            <Link
              to="/login"
              state={{ from: location }}
              className="block w-full rounded-lg bg-indigo-600 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Sign in to Accept
            </Link>
            <Link
              to="/register"
              state={{ from: location }}
              className="block w-full rounded-lg border border-slate-300 px-4 py-2 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Create Account to Accept
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
