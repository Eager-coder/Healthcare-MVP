import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../api';

const STATUS_MAP = {
  scheduled:   { label: 'Запланирован', cls: 'badge-blue'  },
  in_progress: { label: 'В процессе',   cls: 'badge-amber' },
  completed:   { label: 'Завершён',     cls: 'badge-green' },
  cancelled:   { label: 'Отменён',      cls: 'badge-gray'  },
};

function StatCard({ icon, label, value, sub, color }) {
  return (
    <div className="stat-card">
      <div className="stat-icon" style={{ background: color + '20' }}>
        <span style={{ fontSize: 22 }}>{icon}</span>
      </div>
      <div className="stat-info">
        <div className="label">{label}</div>
        <div className="value" style={{ color }}>{value}</div>
        {sub && <div className="sub">{sub}</div>}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const navigate  = useNavigate();
  const [stats,   setStats]   = useState(null);
  const [appts,   setAppts]   = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [apptRes] = await Promise.all([
          api.get('/appointments?limit=5'),
        ]);
        setAppts(apptRes.data.appointments || []);

        if (user?.role === 'admin') {
          const r = await api.get('/reports/summary');
          setStats(r.data);
        }
      } catch {}
      finally { setLoading(false); }
    }
    load();
  }, [user]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Доброе утро' : hour < 17 ? 'Добрый день' : 'Добрый вечер';

  if (loading) return <div className="spinner-wrap"><div className="spinner"/></div>;

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '1.6rem', marginBottom: 4 }}>{greeting}, {user?.full_name?.split(' ')[0]}! 👋</h1>
        <p style={{ color: 'var(--text-muted)' }}>
          {new Date().toLocaleDateString('ru-RU', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {/* Admin stats */}
      {user?.role === 'admin' && stats && (
        <>
          <div className="stats-grid">
            <StatCard icon="👥" label="Всего пациентов"   value={stats.total_patients}      sub="в базе данных"   color="#2563EB" />
            <StatCard icon="📅" label="Всего приёмов"     value={stats.total_appointments}  sub="зарегистрировано" color="#059669" />
            <StatCard icon="💊" label="Всего назначений"  value={stats.total_prescriptions} sub="выписано"        color="#7C3AED" />
            <StatCard icon="✅" label="Завершённых"
              value={stats.appointments_by_status?.find(s => s.status === 'completed')?.count || 0}
              sub="приёмов завершено" color="#059669" />
          </div>

          {/* Top doctors */}
          <div className="card mb-6">
            <div className="card-header"><h3>Рейтинг врачей</h3></div>
            <div className="card-body" style={{ padding: '12px 0' }}>
              {stats.top_doctors?.map((d, i) => (
                <div key={d.full_name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 24px', borderBottom: i < stats.top_doctors.length - 1 ? '1px solid var(--border)' : 'none' }}>
                  <span style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '.8rem', flexShrink: 0 }}>
                    {i + 1}
                  </span>
                  <span style={{ flex: 1, fontWeight: 500 }}>{d.full_name}</span>
                  <span className="badge badge-blue">{d.appointment_count} приёмов</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Recent appointments */}
      <div className="card">
        <div className="card-header">
          <h3>{user?.role === 'doctor' ? 'Мои приёмы' : 'Последние приёмы'}</h3>
          <button className="btn btn-secondary btn-sm" onClick={() => navigate('/appointments')}>
            Все приёмы
          </button>
        </div>
        <div style={{ padding: '0' }}>
          {appts.length === 0 ? (
            <div className="empty-state">
              <svg width="40" height="40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
              <h4>Нет приёмов</h4>
              <p style={{ fontSize: '.85rem' }}>Записи появятся здесь</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Пациент</th>
                    <th>Дата</th>
                    <th>Жалоба</th>
                    <th>Статус</th>
                    {user?.role !== 'doctor' && <th>Врач</th>}
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {appts.map((a) => {
                    const st = STATUS_MAP[a.status] || { label: a.status, cls: 'badge-gray' };
                    return (
                      <tr key={a.id}>
                        <td style={{ fontWeight: 500 }}>{a.patient_name}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {new Date(a.visit_date).toLocaleDateString('ru-RU')}
                        </td>
                        <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {a.complaint}
                        </td>
                        <td><span className={`badge ${st.cls}`}>{st.label}</span></td>
                        {user?.role !== 'doctor' && <td style={{ color: 'var(--text-muted)' }}>{a.doctor_name}</td>}
                        <td>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => navigate(`/appointments/${a.id}`)}
                          >Открыть →</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Quick actions */}
      <div style={{ display: 'flex', gap: 12, marginTop: 20, flexWrap: 'wrap' }}>
        {(user?.role === 'admin' || user?.role === 'registrar') && (
          <button className="btn btn-primary" onClick={() => navigate('/patients')}>
            <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="M12 5v14M5 12h14"/></svg>
            Зарегистрировать пациента
          </button>
        )}
        {(user?.role === 'admin' || user?.role === 'doctor') && (
          <button className="btn btn-secondary" onClick={() => navigate('/appointments')}>
            <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M12 8v4l3 3"/></svg>
            Новый приём
          </button>
        )}
        {user?.role === 'admin' && (
          <button className="btn btn-secondary" onClick={() => navigate('/reports')}>
            📊 Отчёты
          </button>
        )}
      </div>
    </div>
  );
}
