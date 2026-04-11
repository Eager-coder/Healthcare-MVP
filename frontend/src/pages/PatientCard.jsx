import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../api';

const BLOOD_COLORS = { 'A+':'#EF4444','A-':'#F97316','B+':'#3B82F6','B-':'#6366F1','AB+':'#8B5CF6','AB-':'#EC4899','O+':'#10B981','O-':'#059669' };
const STATUS_MAP = {
  scheduled:   { label: 'Запланирован', cls: 'badge-blue'  },
  in_progress: { label: 'В процессе',   cls: 'badge-amber' },
  completed:   { label: 'Завершён',     cls: 'badge-green' },
  cancelled:   { label: 'Отменён',      cls: 'badge-gray'  },
};

export default function PatientCard() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [patient,  setPatient]  = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');

  useEffect(() => {
    api.get(`/patients/${id}`)
      .then(r => setPatient(r.data))
      .catch(err => {
        if (err.response?.status === 404)   setError('Пациент не найден');
        else if (err.response?.status === 403) setError('Нет доступа');
        else setError('Ошибка загрузки данных');
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="spinner-wrap"><div className="spinner"/></div>;
  if (error)   return (
    <div>
      <button className="btn btn-ghost btn-sm mb-4" onClick={() => navigate(-1)}>← Назад</button>
      <div className="alert alert-error">{error}</div>
    </div>
  );

  const age = patient.birth_date
    ? Math.floor((Date.now() - new Date(patient.birth_date)) / 31557600000)
    : '—';

  return (
    <div>
      {/* Back */}
      <button className="btn btn-ghost btn-sm mb-4" onClick={() => navigate('/patients')}>
        ← Все пациенты
      </button>

      {/* Patient header */}
      <div className="card mb-6">
        <div className="card-body">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 20, flexWrap: 'wrap' }}>
            <div style={{
              width: 64, height: 64, borderRadius: '16px', flexShrink: 0,
              background: 'linear-gradient(135deg, #2563EB, #0891B2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.5rem', color: '#fff', fontWeight: 700,
            }}>
              {patient.full_name.split(' ').slice(0, 2).map(n => n[0]).join('')}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8, flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.2rem' }}>{patient.full_name}</h2>
                {patient.blood_type && (
                  <span style={{
                    padding: '3px 10px', borderRadius: '999px', fontSize: '.75rem', fontWeight: 700,
                    background: (BLOOD_COLORS[patient.blood_type] || '#64748B') + '20',
                    color: BLOOD_COLORS[patient.blood_type] || '#64748B',
                  }}>
                    {patient.blood_type}
                  </span>
                )}
              </div>
              <div className="detail-grid">
                <div className="detail-item">
                  <div className="label">Возраст</div>
                  <div className="value">{age} лет</div>
                </div>
                <div className="detail-item">
                  <div className="label">Дата рождения</div>
                  <div className="value">{patient.birth_date ? new Date(patient.birth_date).toLocaleDateString('ru-RU') : '—'}</div>
                </div>
                {patient.phone && (
                  <div className="detail-item">
                    <div className="label">Телефон</div>
                    <div className="value">{patient.phone}</div>
                  </div>
                )}
                {patient.address && (
                  <div className="detail-item">
                    <div className="label">Адрес</div>
                    <div className="value" style={{ fontSize: '.85rem' }}>{patient.address}</div>
                  </div>
                )}
                <div className="detail-item">
                  <div className="label">Зарегистрирован</div>
                  <div className="value" style={{ fontSize: '.85rem' }}>
                    {new Date(patient.created_at).toLocaleDateString('ru-RU')} · {patient.created_by_name}
                  </div>
                </div>
              </div>
            </div>

            {(user?.role === 'doctor' || user?.role === 'admin') && (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => navigate('/appointments', { state: { prefill_patient: id, prefill_name: patient.full_name } })}
              >
                + Записать на приём
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Appointments timeline */}
      <div className="card">
        <div className="card-header">
          <h3>История приёмов ({patient.appointments?.length || 0})</h3>
        </div>
        <div className="card-body">
          {!patient.appointments?.length ? (
            <div className="empty-state" style={{ padding: '24px' }}>
              <svg width="36" height="36" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
              <h4>Приёмов нет</h4>
              <p style={{ fontSize: '.83rem' }}>Первый приём будет отображён здесь</p>
            </div>
          ) : (
            <div className="timeline">
              {patient.appointments.map((a, i) => {
                const st = STATUS_MAP[a.status] || { label: a.status, cls: 'badge-gray' };
                return (
                  <div key={a.id} className="timeline-item">
                    <div className={`timeline-dot ${a.status}`} />
                    <div
                      className="appt-card"
                      style={{ cursor: 'pointer', marginBottom: 0 }}
                      onClick={() => navigate(`/appointments/${a.id}`)}
                    >
                      <div className="appt-card-header">
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '.9rem' }}>
                            {new Date(a.visit_date).toLocaleDateString('ru-RU', {
                              day: 'numeric', month: 'long', year: 'numeric',
                            })}
                          </div>
                          {a.doctor_name && (
                            <div style={{ fontSize: '.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                              {a.doctor_name}
                            </div>
                          )}
                        </div>
                        <span className={`badge ${st.cls}`}>{st.label}</span>
                      </div>
                      {a.diagnosis && (
                        <div style={{ fontSize: '.85rem', color: 'var(--text-muted)', marginTop: 6 }}>
                          Диагноз: <span style={{ color: 'var(--text)', fontWeight: 500 }}>{a.diagnosis}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
