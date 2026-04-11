import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const EyeIcon = ({ open }) => (
  <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    {open
      ? <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>
      : <><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></>
    }
  </svg>
);

export default function Login() {
  const { login } = useAuth();
  const navigate   = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd,  setShowPwd]  = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Ошибка входа. Проверьте учётные данные.');
    } finally {
      setLoading(false);
    }
  }

  const demoUsers = [
    { login: 'admin',           pwd: 'Admin@123',     role: 'Администратор', color: '#7C3AED' },
    { login: 'doctor_seitkali', pwd: 'Doctor@123',    role: 'Врач',          color: '#2563EB' },
    { login: 'doctor_bekova',   pwd: 'Doctor@123',    role: 'Врач',          color: '#2563EB' },
    { login: 'registrar',       pwd: 'Registrar@123', role: 'Регистратор',   color: '#059669' },
  ];

  return (
    <div className="login-page">
      {/* Left panel */}
      <div className="login-left">
        <div className="login-brand">
          <div className="login-brand-icon">
            <svg width="40" height="40" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={2.5}>
              <path d="M12 5v14M5 12h14"/>
            </svg>
          </div>
          <h1>МедИС</h1>
          <p>Медицинская Информационная Система</p>
        </div>

        {/* Demo credentials */}
        <div style={{ marginTop: 40, position: 'relative', zIndex: 1 }}>
          <div style={{ color: 'rgba(148,163,184,.6)', fontSize: '.7rem', fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', marginBottom: 12 }}>
            Тестовые пользователи
          </div>
          {demoUsers.map((u) => (
            <button
              key={u.login}
              onClick={() => { setUsername(u.login); setPassword(u.pwd); }}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                background: 'rgba(255,255,255,.05)', border: '1px solid rgba(255,255,255,.08)',
                borderRadius: 8, padding: '8px 12px', cursor: 'pointer',
                color: '#CBD5E1', fontSize: '.8rem', marginBottom: 6, textAlign: 'left',
                fontFamily: 'inherit', transition: 'all .15s',
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,.1)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255,255,255,.05)'}
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: u.color, flexShrink: 0 }} />
              <strong style={{ color: '#fff', minWidth: 120 }}>{u.login}</strong>
              <span style={{ opacity: .6 }}>{u.role}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Right panel */}
      <div className="login-right">
        <div className="login-form-wrap">
          <h2>Добро пожаловать</h2>
          <p className="subtitle">Войдите в систему для продолжения</p>

          {error && (
            <div className="alert alert-error">
              <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ flexShrink: 0 }}>
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} autoComplete="off">
            <div className="form-group">
              <label className="form-label" htmlFor="username">Логин</label>
              <input
                id="username"
                type="text"
                className="form-control"
                placeholder="Введите логин"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
                maxLength={50}
                autoComplete="username"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="password">Пароль</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="password"
                  type={showPwd ? 'text' : 'password'}
                  className="form-control"
                  placeholder="Введите пароль"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  maxLength={100}
                  autoComplete="current-password"
                  style={{ paddingRight: 44 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  style={{
                    position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer',
                  }}
                  aria-label={showPwd ? 'Скрыть пароль' : 'Показать пароль'}
                >
                  <EyeIcon open={showPwd} />
                </button>
              </div>
            </div>

            <button
              id="login-submit"
              type="submit"
              className="btn btn-primary w-full"
              style={{ marginTop: 8, padding: '12px', fontSize: '.95rem', justifyContent: 'center' }}
              disabled={loading}
            >
              {loading ? 'Вход...' : 'Войти в систему'}
            </button>
          </form>

          <p style={{ marginTop: 24, fontSize: '.75rem', color: 'var(--text-light)', textAlign: 'center', lineHeight: 1.6 }}>
            Система защищена шифрованием TLS.<br />
            Все действия записываются в журнал аудита.
          </p>
        </div>
      </div>
    </div>
  );
}
