import { Route, Routes, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../api/client.js';
import { Layout } from '../components/Layout.jsx';
import { ErrorState, LoadingState } from '../components/StateViews.jsx';
import { ManagerDashboardPage } from './manager/ManagerDashboardPage.jsx';
import { MembersInvitesPage } from './manager/MembersInvitesPage.jsx';
import { ManagerCyclePage } from './manager/ManagerCyclePage.jsx';
import { ReceivablesPage } from './manager/ReceivablesPage.jsx';
import { ReportsPage } from './manager/ReportsPage.jsx';
import { OutboxPage } from './manager/OutboxPage.jsx';
import { MemberDashboardPage } from './member/MemberDashboardPage.jsx';
import { MemberSchedulePage } from './member/MemberSchedulePage.jsx';
import { MemberReceiptsPage } from './member/MemberReceiptsPage.jsx';

export function ChitWorkspace() {
  const { chitId } = useParams();

  const chitQuery = useQuery({
    queryKey: ['chit', chitId],
    queryFn: () => apiFetch(`/api/chits/${chitId}`),
  });

  if (chitQuery.isLoading) {
    return (
      <Layout>
        <LoadingState message="Loading chit..." />
      </Layout>
    );
  }

  if (chitQuery.isError) {
    return (
      <Layout>
        <ErrorState message={chitQuery.error.message} onRetry={() => chitQuery.refetch()} />
      </Layout>
    );
  }

  const { chit, membership } = chitQuery.data;

  if (membership.role === 'manager') {
    return (
      <Routes>
        <Route index element={<ManagerDashboardPage chit={chit} membership={membership} />} />
        <Route
          path="members"
          element={<MembersInvitesPage chit={chit} membership={membership} />}
        />
        <Route
          path="cycles/:cycleId"
          element={<ManagerCyclePage chit={chit} membership={membership} />}
        />
        <Route
          path="receivables"
          element={<ReceivablesPage chit={chit} membership={membership} />}
        />
        <Route path="reports" element={<ReportsPage chit={chit} membership={membership} />} />
        <Route path="outbox" element={<OutboxPage chit={chit} membership={membership} />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route index element={<MemberDashboardPage chit={chit} membership={membership} />} />
      <Route path="schedule" element={<MemberSchedulePage chit={chit} membership={membership} />} />
      <Route path="receipts" element={<MemberReceiptsPage chit={chit} membership={membership} />} />
    </Routes>
  );
}
