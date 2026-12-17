import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export function Layout({ children, chitId, role }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = chitId
    ? role === 'manager'
      ? [
          { to: `/chits/${chitId}`, label: 'Dashboard', end: true },
          { to: `/chits/${chitId}/members`, label: 'Members & Invites' },
          { to: `/chits/${chitId}/receivables`, label: 'Receivables' },
          { to: `/chits/${chitId}/reports`, label: 'Reports' },
          { to: `/chits/${chitId}/outbox`, label: 'Sent Messages' },
        ]
      : [
          { to: `/chits/${chitId}`, label: 'My Dues', end: true },
          { to: `/chits/${chitId}/schedule`, label: 'Schedule' },
          { to: `/chits/${chitId}/receipts`, label: 'Receipts' },
        ]
    : [];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-4">
            <Link to="/chits" className="text-lg font-bold tracking-tight text-indigo-700">
              ChitManager
            </Link>
            {navItems.length > 0 && (
              <nav className="hidden items-center gap-1 md:flex" aria-label="Chit navigation">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `rounded-md px-3 py-1.5 text-sm font-medium transition ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            )}
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <span className="hidden text-sm text-slate-600 sm:inline">
                {user.name} <span className="text-slate-400">({user.phone})</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
            {navItems.length > 0 && (
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 md:hidden"
                aria-label="Toggle navigation"
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            )}
          </div>
        </div>

        {menuOpen && navItems.length > 0 && (
          <nav className="border-t border-slate-200 bg-white px-4 py-2 md:hidden">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `block rounded-md px-3 py-2 text-sm font-medium ${
                    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
