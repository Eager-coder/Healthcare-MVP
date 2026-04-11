import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

/* ── SVG Icons ───────────────────────────────────────────────────────────── */
const icons = {
  dashboard: (
    <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
      <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
    </svg>
  ),
  patients: (
    <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/>
      <circle cx="9" cy="7" r="4"/>
      <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>
    </svg>
  ),
  appointments: (
    <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="4" width="18" height="18" rx="2"/>
      <path d="M16 2v4M8 2v4M3 10h18"/>
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>
    </svg>
  ),
  reports: (
    <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M9 17H7A5 5 0 017 7h2M15 7h2a5 5 0 010 10h-2M8 12h8"/>
    </svg>
  ),
  logout: (
    <svg width="17" height="17" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>
    </svg>
  ),
  cross: (
    <svg width="28" height="28" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={2.5}>
      <path d="M12 5v14M5 12h14"/>
    </svg>
  ),
  chevron: (
    <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M9 18l6-6-6-6"/>
    </svg>
  ),
};

const ROLE_COLOR = {
  admin:     '#7C3AED',
  doctor:    '#2563EB',
  registrar: '#059669',
};
const ROLE_LABEL = {
  admin:     'Администратор',
  doctor:    'Врач',
  registrar: 'Регистратор',
};

function initials(name = '') {
  return name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();

  const navItems = [
    { to: '/',             label: 'Главная',     icon: icons.dashboard,    end: true },
    { to: '/patients',     label: 'Пациенты',    icon: icons.patients,     roles: ['admin','registrar','doctor'] },
    { to: '/appointments', label: 'Приёмы',      icon: icons.appointments, roles: ['admin','doctor'] },
    { to: '/reports',      label: 'Отчёты',      icon: icons.reports,      roles: ['admin'] },
  ].filter((item) => !item.roles || item.roles.includes(user?.role));

  const crumb = navItems.find((n) => n.end ? location.pathname === '/' : location.pathname.startsWith(n.to));

  return (
    <div className="app-shell">
      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon">{icons.cross}</div>
          <div className="sidebar-logo-text">
            <strong>МедMVP</strong>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div
              className="sidebar-avatar"
              style={{ background: ROLE_COLOR[user?.role] || '#2563EB' }}
            >
              {initials(user?.full_name)}
            </div>
            <div className="sidebar-user-info">
              <strong>{user?.full_name}</strong>
              <span>{ROLE_LABEL[user?.role] || user?.role}</span>
            </div>
          </div>
          <button
            className="nav-item mt-2"
            onClick={logout}
            style={{ color: '#F87171' }}
          >
            {icons.logout} Выйти
          </button>
        </div>
      </aside>

      {/* ── Main ────────────────────────────────────────────────────────── */}
      <div className="main-content">
        <header className="topbar">
          <div className="topbar-breadcrumb">
            <strong>{crumb?.label || 'Страница'}</strong>
            {location.pathname !== '/' && (
              <>
                <span>›</span>
                <span style={{ color: 'var(--text-light)' }}>{location.pathname.split('/').pop()}</span>
              </>
            )}
          </div>
          <div className="topbar-actions">
            <span
              className={`badge role-${user?.role}`}
              style={{ fontSize: '.72rem' }}
            >
              {ROLE_LABEL[user?.role]}
            </span>
          </div>
        </header>

        <main className="page-body">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
