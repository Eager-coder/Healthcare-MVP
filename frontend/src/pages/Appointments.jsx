import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../api';

const STATUS_MAP = {
  scheduled:   { label: 'Запланирован', cls: 'badge-blue'  },
  in_progress: { label: 'В процессе',   cls: 'badge-amber' },
  completed:   { label: 'Завершён',     cls: 'badge-green' },
  cancelled:   { label: 'Отменён',      cls: 'badge-gray'  },
};

function NewAppointmentModal({ onClose, onCreated, user, prefillPatientId, prefillPatientName }) {
  const [patients, setPatients] = useState([]);
  const [doctors,  setDoctors]  = useState([]);
  const [form, setForm] = useState({
    patient_id: prefillPatientId || '',
    doctor_id:  user.role === 'doctor' ? user.id : '',
    visit_date: new Date().toISOString().slice(0, 16),
    complaint:  '',
    notes:      '',
  });
  const [patSearch, setPatSearch] = useState(prefillPatientName || '');
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user.role !== 'doctor') {
      api.get('/reports/users').then(r => setDoctors(r.data.users.filter(u => u.role === 'doctor')));
    }
  }, [user]);

  const searchPatients = useCallback(async (q) => {
    if (!q || q.length < 2) return;
    const r = await api.get('/patients', { params: { search: q, limit: 10 } });
    setPatients(r.data.patients);
  }, []);

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/appointments', form);
      onCreated();
    } catch (err) {
      const msgs = err.response?.data?.details || [err.response?.data?.error || 'Ошибка'];
      setError(msgs.join('; '));
    } finally { setLoading(false); }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Новый приём</h3>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            {error && <div className="alert alert-error" style={{ fontSize: '.82rem' }}>{error}</div>}

            {/* Patient search */}
            <div className="form-group">
              <label className="form-label">Пациент *</label>
              <input
                className="form-control"
                placeholder="Начните вводить ФИО..."
                value={patSearch}
                onChange={e => { setPatSearch(e.target.value); searchPatients(e.target.value); set('patient_id', ''); }}
                maxLength={100}
              />
              {patients.length > 0 && !form.patient_id && (
                <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--r)', marginTop: 4, overflow: 'hidden' }}>
                  {patients.map(p => (
                    <button key={p.id} type="button"
                      style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 14px', border: 'none', background: 'none', cursor: 'pointer', fontSize: '.875rem', fontFamily: 'inherit', borderBottom: '1px solid var(--border)' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--surface-2)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'none'}
                      onClick={() => { set('patient_id', p.id); setPatSearch(p.full_name); setPatients([]); }}
                    >
                      {p.full_name}
                    </button>
                  ))}
                </div>
              )}
              {form.patient_id && <div style={{ fontSize: '.78rem', color: 'var(--success)', marginTop: 4 }}>✓ Пациент выбран</div>}
            </div>

            {/* Doctor select (admin only) */}
            {user.role !== 'doctor' && (
              <div className="form-group">
                <label className="form-label">Врач *</label>
                <select className="form-control" value={form.doctor_id} onChange={e => set('doctor_id', e.target.value)} required>
                  <option value="">— Выбрать врача —</option>
                  {doctors.map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                </select>
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Дата и время *</label>
              <input type="datetime-local" className="form-control"
                value={form.visit_date} onChange={e => set('visit_date', e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label">Жалобы пациента *</label>
              <textarea className="form-control" rows={3} maxLength={2000}
                placeholder="Опишите жалобы..."
                value={form.complaint} onChange={e => set('complaint', e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label">Примечания</label>
              <textarea className="form-control" rows={2} maxLength={2000}
                value={form.notes} onChange={e => set('notes', e.target.value)} />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Отмена</button>
            <button type="submit" className="btn btn-primary" disabled={loading || !form.patient_id || !form.doctor_id}>
              {loading ? 'Создание...' : 'Создать приём'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Appointments() {
  const { user }   = useAuth();
  const navigate    = useNavigate();
  const location    = useLocation();
  const [appts,    setAppts]    = useState([]);
  const [total,    setTotal]    = useState(0);
  const [page,     setPage]     = useState(1);
  const [loading,  setLoading]  = useState(true);
  const [showModal,setShowModal]= useState(false);

  const prefillPatientId   = location.state?.prefill_patient;
  const prefillPatientName = location.state?.prefill_name;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get('/appointments', { params: { page, limit: 15 } });
      setAppts(r.data.appointments);
      setTotal(r.data.total);
    } catch {}
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (prefillPatientId) setShowModal(true);
  }, [prefillPatientId]);

  const totalPages = Math.ceil(total / 15);

  return (
    <div>
      <div className="section-header">
        <div>
          <h2>{user?.role === 'doctor' ? 'Мои приёмы' : 'Все приёмы'}</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '.875rem', marginTop: 2 }}>Всего: {total}</p>
        </div>
        {(user?.role === 'doctor' || user?.role === 'admin') && (
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="M12 5v14M5 12h14"/></svg>
            Новый приём
          </button>
        )}
      </div>

      {loading ? (
        <div className="spinner-wrap"><div className="spinner"/></div>
      ) : appts.length === 0 ? (
        <div className="empty-state">
          <svg width="48" height="48" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}>
            <rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>
          </svg>
          <h4>Приёмов нет</h4>
          <p style={{ fontSize: '.85rem' }}>Нажмите «Новый приём» для создания</p>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Пациент</th>
                  <th>Дата приёма</th>
                  <th>Жалоба</th>
                  <th>Статус</th>
                  {user?.role !== 'doctor' && <th>Врач</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {appts.map(a => {
                  const st = STATUS_MAP[a.status] || { label: a.status, cls: 'badge-gray' };
                  return (
                    <tr key={a.id}>
                      <td style={{ fontWeight: 500 }}>{a.patient_name}</td>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                        {new Date(a.visit_date).toLocaleDateString('ru-RU', { day:'numeric', month:'short', year:'numeric' })}
                        <span style={{ display: 'block', fontSize: '.75rem' }}>
                          {new Date(a.visit_date).toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit' })}
                        </span>
                      </td>
                      <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {a.complaint}
                      </td>
                      <td><span className={`badge ${st.cls}`}>{st.label}</span></td>
                      {user?.role !== 'doctor' && <td style={{ color: 'var(--text-muted)', fontSize: '.85rem' }}>{a.doctor_name}</td>}
                      <td>
                        <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/appointments/${a.id}`)}>
                          Открыть →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="pagination">
          <button className="page-btn" disabled={page === 1} onClick={() => setPage(p => p - 1)}>‹</button>
          {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
            const p = i + 1;
            return <button key={p} className={`page-btn ${p === page ? 'active' : ''}`} onClick={() => setPage(p)}>{p}</button>;
          })}
          <button className="page-btn" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>›</button>
        </div>
      )}

      {showModal && (
        <NewAppointmentModal
          user={user}
          prefillPatientId={prefillPatientId}
          prefillPatientName={prefillPatientName}
          onClose={() => setShowModal(false)}
          onCreated={() => { setShowModal(false); load(); }}
        />
      )}
    </div>
  );
}
