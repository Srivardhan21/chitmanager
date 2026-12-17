import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api/client.js';
import { Layout } from '../../components/Layout.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews.jsx';

export function OutboxPage({ chit, membership }) {
  const query = useQuery({
    queryKey: ['chit', chit.id, 'outbox'],
    queryFn: () => apiFetch(`/api/chits/${chit.id}/outbox`),
  });

  const messages = query.data?.messages || [];

  return (
    <Layout chitId={chit.id} role={membership.role}>
      <h1 className="text-2xl font-bold text-slate-900">Sent Messages (Mock SMS Outbox)</h1>
      <p className="mt-1 text-sm text-slate-600">
        All automated and manual reminders recorded by the Mock SMS provider.
      </p>

      <div className="mt-6">
        {query.isLoading ? (
          <LoadingState message="Loading outbox..." />
        ) : query.isError ? (
          <ErrorState message={query.error.message} />
        ) : messages.length === 0 ? (
          <EmptyState
            title="No messages sent yet"
            description="Reminders triggered manually or by the daily 9:00 AM IST job will appear here."
          />
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-800">
                    To: {msg.recipientUser?.name || 'Member'} ({msg.phone})
                  </span>
                  <span>
                    {msg.provider.toUpperCase()} · {new Date(msg.sentAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-700">{msg.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
