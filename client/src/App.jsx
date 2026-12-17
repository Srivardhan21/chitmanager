import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { InviteAcceptPage } from './pages/InviteAcceptPage.jsx';
import { ChitsListPage } from './pages/ChitsListPage.jsx';
import { CreateChitPage } from './pages/CreateChitPage.jsx';
import { ChitWorkspace } from './pages/ChitWorkspace.jsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/invite/:token" element={<InviteAcceptPage />} />

            <Route
              path="/chits"
              element={
                <ProtectedRoute>
                  <ChitsListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/chits/new"
              element={
                <ProtectedRoute>
                  <CreateChitPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/chits/:chitId/*"
              element={
                <ProtectedRoute>
                  <ChitWorkspace />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/chits" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
