import { useEffect, useState } from 'react';
import api from '../api';

const ACTION_CLASS = {
  LOGIN_SUCCESS:       'action-login',
  LOGIN_FAILED:        'action-failed',
  LOGOUT:              'action-logout',
  VIEW_PATIENT_CARD:   'action-view',
  VIEW_APPOINTMENT:    'action-view',
  VIEW_REPORT_SUMMARY: 'action-view',
  CREATE_PATIENT:      'action-create',
  CREATE_APPOINTMENT:  'action-create',
  CREATE_PRESCRIPTION: 'action-create',
  UPDATE_APPOINTMENT:  'action-update',
};

function StatBadge({ value, label, color }) {
  return (
    <div style={{
      background: '#fff', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)',
      padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14,
      boxShadow: 'var(--shadow-sm)',
    }}>
      <div style={{ fontSize: '1.8rem', fontWeight: 700, color }}>{value}</div>
      <div style={{ fontSize: '.8rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>{label}</div>
    </div>
  );
}

export default function Reports() {
  const [summary, setSummary] = useState(null);
  const [audit,   setAudit]   = useState([]);
  const [users,   setUsers]   = useState([]);
  const [tab,     setTab]     = useState('summary');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState('');
  const [exportError, setExportError] = useState('');

  const exportItems = [
    { filename: 'patients.csv', label: 'Пациенты (CSV)' },
    { filename: 'appointments.csv', label: 'Приёмы (CSV)' },
    { filename: 'summary.json', label: 'Сводка (JSON)' },
  ];

  async function downloadExport(filename) {
    setExportError('');
    setExporting(filename);
    try {
      const res = await api.get(`/exports/${filename}`, { responseType: 'blob' });
      const objectUrl = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setExportError(err.response?.data?.error || 'Не удалось скачать файл');
    } finally {
      setExporting('');
    }
  }

  useEffect(() => {
    async function load() {
      try {
        const [s, a, u] = await Promise.all([
          api.get('/reports/summary'),
          api.get('/reports/audit?limit=50'),
          api.get('/reports/users'),
        ]);
        setSummary(s.data);
        setAudit(a.data.logs);
        setUsers(u.data.users);
      } catch {}
      finally { setLoading(false); }
    }
    load();
  }, []);

  if (loading) return <div className="spinner-wrap"><div className="spinner"/></div>;

  const ROLE_LABEL = { admin:'Администратор', doctor:'Врач', registrar:'Регистратор' };
  const ROLE_CLS   = { admin:'badge-purple', doctor:'badge-blue', registrar:'badge-green' };

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h2>Отчёты и аналитика</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '.875rem', marginTop: 2 }}>
          Административная панель — данные обновляются в реальном времени
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: '2px solid var(--border)', paddingBottom: 0 }}>
        {[
          { key: 'summary', label: '📊 Сводка' },
          { key: 'audit',   label: '📋 Журнал аудита' },
          { key: 'users',   label: '👥 Пользователи' },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              padding: '9px 18px', border: 'none', background: 'none',
              fontFamily: 'inherit', fontSize: '.875rem', fontWeight: 500,
              cursor: 'pointer', color: tab === t.key ? 'var(--primary)' : 'var(--text-muted)',
              borderBottom: tab === t.key ? '2px solid var(--primary)' : '2px solid transparent',
              marginBottom: -2, transition: 'var(--t)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Summary tab */}
      {tab === 'summary' && summary && (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="card-header"><h3>Экспорт данных</h3></div>
            <div className="card-body" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              {exportItems.map((item) => (
                <button
                  key={item.filename}
                  className="btn btn-secondary"
                  onClick={() => downloadExport(item.filename)}
                  disabled={Boolean(exporting)}
                >
                  {exporting === item.filename ? 'Скачивание...' : `Скачать ${item.label}`}
                </button>
              ))}
            </div>
            {exportError && (
              <div style={{ color: '#b91c1c', fontSize: '.85rem', padding: '0 20px 16px' }}>
                {exportError}
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px,1fr))', gap: 12, marginBottom: 20 }}>
            <StatBadge value={summary.total_patients}      label="Всего пациентов"    color="#2563EB" />
            <StatBadge value={summary.total_appointments}  label="Всего приёмов"      color="#059669" />
            <StatBadge value={summary.total_prescriptions} label="Всего назначений"   color="#7C3AED" />
            <StatBadge
              value={summary.appointments_by_status?.find(s => s.status === 'completed')?.count || 0}
              label="Завершённых приёмов" color="#059669"
            />
            <StatBadge
              value={summary.appointments_by_status?.find(s => s.status === 'scheduled')?.count || 0}
              label="Запланировано" color="#D97706"
            />
          </div>

          {/* Appointment status breakdown */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
            <div className="card">
              <div className="card-header"><h3>Статусы приёмов</h3></div>
              <div className="card-body" style={{ padding: '12px 0' }}>
                {summary.appointments_by_status?.map(s => {
                  const pct = summary.total_appointments > 0
                    ? Math.round((s.count / summary.total_appointments) * 100)
                    : 0;
                  const colors = { scheduled:'#2563EB', in_progress:'#D97706', completed:'#059669', cancelled:'#94A3B8' };
                  const labels = { scheduled:'Запланирован', in_progress:'В процессе', completed:'Завершён', cancelled:'Отменён' };
                  return (
                    <div key={s.status} style={{ padding: '10px 20px', borderBottom: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ fontSize: '.875rem', fontWeight: 500 }}>{labels[s.status] || s.status}</span>
                        <span style={{ fontSize: '.875rem', fontWeight: 600, color: colors[s.status] }}>{s.count} ({pct}%)</span>
                      </div>
                      <div style={{ background: 'var(--border)', borderRadius: 999, height: 6, overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, background: colors[s.status], height: '100%', borderRadius: 999, transition: 'width .8s ease' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card">
              <div className="card-header"><h3>Рейтинг врачей</h3></div>
              <div className="card-body" style={{ padding: '12px 0' }}>
                {summary.top_doctors?.map((d, i) => (
                  <div key={d.full_name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 20px', borderBottom: i < summary.top_doctors.length - 1 ? '1px solid var(--border)' : 'none' }}>
                    <span style={{
                      width: 26, height: 26, borderRadius: '50%', background: i === 0 ? '#FEF3C7' : 'var(--surface-2)',
                      color: i === 0 ? '#D97706' : 'var(--text-muted)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, fontSize: '.78rem', flexShrink: 0,
                    }}>{i + 1}</span>
                    <span style={{ flex: 1, fontSize: '.875rem', fontWeight: 500 }}>{d.full_name}</span>
                    <span className="badge badge-blue">{d.appointment_count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent registrations */}
          <div className="card">
            <div className="card-header"><h3>Последние регистрации пациентов</h3></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>ФИО</th><th>Дата рождения</th><th>Группа крови</th><th>Зарегистрирован</th></tr></thead>
                <tbody>
                  {summary.recent_registrations?.map(p => (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 500 }}>{p.full_name}</td>
                      <td>{p.birth_date ? new Date(p.birth_date).toLocaleDateString('ru-RU') : '—'}</td>
                      <td>{p.blood_type || '—'}</td>
                      <td style={{ color: 'var(--text-muted)', fontSize: '.82rem' }}>{new Date(p.created_at).toLocaleDateString('ru-RU')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Audit log tab */}
      {tab === 'audit' && (
        <div className="card">
          <div className="card-header">
            <h3>Журнал аудита</h3>
            <span className="badge badge-gray">{audit.length} записей</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Время</th>
                  <th>Пользователь</th>
                  <th>Действие</th>
                  <th>Объект</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {audit.map(log => (
                  <tr key={log.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '.78rem', color: 'var(--text-muted)' }}>
                      {new Date(log.created_at).toLocaleString('ru-RU')}
                    </td>
                    <td style={{ fontWeight: 500, fontSize: '.85rem' }}>{log.actor_email || '—'}</td>
                    <td>
                      <code className={ACTION_CLASS[log.action] || ''} style={{ fontSize: '.78rem', background: 'var(--surface-2)', padding: '2px 6px', borderRadius: 4 }}>
                        {log.action}
                      </code>
                    </td>
                    <td style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>
                      {log.entity ? `${log.entity} / ${log.entity_id?.slice(0, 8)}...` : '—'}
                    </td>
                    <td style={{ fontSize: '.78rem', color: 'var(--text-light)', fontFamily: 'monospace' }}>{log.ip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Users tab */}
      {tab === 'users' && (
        <div className="card">
          <div className="card-header">
            <h3>Пользователи системы</h3>
            <span className="badge badge-gray">{users.length} пользователей</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>ФИО</th><th>Email</th><th>Роль</th><th>Статус</th><th>Создан</th></tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 500 }}>{u.full_name}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '.85rem', color: 'var(--text-muted)' }}>{u.email}</td>
                    <td><span className={`badge ${ROLE_CLS[u.role]}`}>{ROLE_LABEL[u.role]}</span></td>
                    <td>
                      <span className={`badge ${u.is_active ? 'badge-green' : 'badge-red'}`}>
                        {u.is_active ? 'Активен' : 'Заблокирован'}
                      </span>
                    </td>
                    <td style={{ fontSize: '.82rem', color: 'var(--text-muted)' }}>
                      {new Date(u.created_at).toLocaleDateString('ru-RU')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
