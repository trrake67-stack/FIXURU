import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, Shield, UserCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { api, subscribeEvents, type NotificationItem } from '../../lib/api.ts';
import { formatRelativeDate } from '../../lib/civic.ts';
import { scrollToSection, scrollToTop } from '../../lib/scrollState.ts';

export function Header() {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isLanding = location.pathname === '/';

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    const loadNotifs = () => {
      api
        .getNotifications()
        .then((res) => {
          setNotifications(res.notifications);
          setUnreadCount(res.unreadCount);
        })
        .catch(() => {});
    };
    loadNotifs();
    return subscribeEvents(() => loadNotifs());
  }, [user]);

  const handleMarkAllRead = async () => {
    await api.readAllNotifications();
    setNotifications((prev) => prev.map((n) => ({ ...n, read_at: new Date().toISOString() })));
    setUnreadCount(0);
  };

  const handleNotifClick = async (n: NotificationItem) => {
    if (!n.read_at) {
      await api.readNotification(n.id).catch(() => {});
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setNotifOpen(false);
    if (n.complaint_id) {
      navigate(`/reports/${n.complaint_id}`);
    }
  };

  const headerTheme = isLanding
    ? 'bg-ink/25 backdrop-blur-md text-white border-white/15'
    : 'bg-paper/90 backdrop-blur-md text-ink border-ink/10';

  return (
    <header className={`fixed top-0 left-0 right-0 z-40 border-b transition-colors ${headerTheme}`}>
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
        <Link
          to="/"
          onClick={() => isLanding && scrollToTop()}
          className="font-display text-xl sm:text-2xl tracking-tight flex items-center gap-1.5"
        >
          <span>FIXURU</span>
          <span className="text-signal">.</span>
          <span className="hidden sm:inline-block ml-2 font-mono-tech text-[10px] tracking-[0.2em] opacity-65">
            BLR · 369
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-7">
          {isLanding ? (
            <>
              <button type="button" onClick={() => scrollToSection('workflow')} className="nav-link cursor-pointer">
                Workflow
              </button>
              <button type="button" onClick={() => scrollToSection('reports')} className="nav-link cursor-pointer">
                City Feed
              </button>
            </>
          ) : (
            <Link to="/" className="nav-link">
              Overview
            </Link>
          )}
          <Link to="/wards" className="nav-link">
            Wards Map
          </Link>
          <Link to="/reports" className="nav-link">
            Reports
          </Link>
          <Link to="/report" className="nav-link">
            Report Issue
          </Link>
          {user && (user.role === 'worker' || user.role === 'admin') && (
            <Link to="/worker" className="nav-link text-signal-hot font-semibold">
              Worker Desk
            </Link>
          )}
          {user && user.role === 'admin' && (
            <Link to="/admin" className="nav-link text-signal-hot font-semibold">
              Admin Console
            </Link>
          )}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className={`relative p-2 rounded-full border transition cursor-pointer ${
                  isLanding ? 'border-white/20 hover:bg-white/10' : 'border-ink/15 hover:bg-ink/5'
                }`}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-signal text-white text-[10px] font-mono-tech flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-paper text-ink border border-ink/15 shadow-2xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-ink/10 flex items-center justify-between">
                    <span className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-muted">
                      Live Notifications
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="font-mono-tech text-[10px] uppercase tracking-wider text-signal hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-ink/10">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-muted">No updates yet.</div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotifClick(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-ink/5 transition cursor-pointer ${
                            !n.read_at ? 'bg-signal/5' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink">{n.title}</span>
                            <span className="font-mono-tech text-[10px] text-muted">
                              {formatRelativeDate(n.created_at)}
                            </span>
                          </div>
                          <p className="text-[12px] text-muted mt-0.5 line-clamp-2">{n.body}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {!user ? (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/admin/signin"
                className={`px-3 py-2 rounded-full font-mono-tech text-[10px] uppercase tracking-[0.16em] border transition ${
                  isLanding
                    ? 'border-white/25 text-white/85 hover:bg-white/10'
                    : 'border-ink/20 text-ink/80 hover:bg-ink/5'
                }`}
              >
                Admin
              </Link>
              <Link to="/signin" className="btn-primary !py-2 !px-4">
                Sign In
              </Link>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <div
                className={`px-3 py-1.5 rounded-full flex items-center gap-2 text-xs font-mono-tech border ${
                  isLanding ? 'border-white/20 bg-white/10 text-white' : 'border-ink/15 bg-ink/5 text-ink'
                }`}
              >
                {user.role === 'admin' ? (
                  <Shield className="w-3.5 h-3.5 text-signal" />
                ) : (
                  <UserCheck className="w-3.5 h-3.5 text-civic-green" />
                )}
                <span className="max-w-[120px] truncate">{user.full_name}</span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  navigate('/');
                }}
                title="Sign out"
                className={`p-2 rounded-full border transition cursor-pointer ${
                  isLanding ? 'border-white/20 hover:bg-white/10' : 'border-ink/15 hover:bg-ink/5'
                }`}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 rounded-full border border-current/20 cursor-pointer"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-paper text-ink border-t border-ink/10 px-5 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <Link to="/wards" className="px-3 py-2.5 rounded-xl bg-ink/5 font-mono-tech text-xs uppercase">
              Wards Map
            </Link>
            <Link to="/reports" className="px-3 py-2.5 rounded-xl bg-ink/5 font-mono-tech text-xs uppercase">
              Reports
            </Link>
            <Link to="/report" className="px-3 py-2.5 rounded-xl bg-signal text-white font-mono-tech text-xs uppercase">
              Report Issue
            </Link>
            {!user ? (
              <Link to="/signin" className="px-3 py-2.5 rounded-xl bg-ink text-white font-mono-tech text-xs uppercase">
                Gmail Sign In
              </Link>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  navigate('/');
                }}
                className="px-3 py-2.5 rounded-xl bg-ink text-white font-mono-tech text-xs uppercase text-left"
              >
                Sign Out
              </button>
            )}
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-ink/10 text-xs">
            <Link to="/admin/signin" className="font-mono-tech uppercase text-muted">
              Admin Access
            </Link>
            {user && (user.role === 'worker' || user.role === 'admin') && (
              <Link to="/worker" className="font-mono-tech uppercase text-signal font-semibold">
                Field Worker Desk →
              </Link>
            )}
            {user && user.role === 'admin' && (
              <Link to="/admin" className="font-mono-tech uppercase text-signal font-semibold">
                Admin Console →
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
