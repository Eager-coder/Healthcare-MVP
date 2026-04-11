import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../api';

const BLOOD_COLORS = { 'A+':'#EF4444','A-':'#F97316','B+':'#3B82F6','B-':'#6366F1','AB+':'#8B5CF6','AB-':'#EC4899','O+':'#10B981','O-':'#059669' };

function NewPatientModal({ onClose, onCreated, doctorOptions }) {
  const [form, setForm] = useState({ full_name:'', birth_date:'', iin:'', phone:'', address:'', blood_type:'' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/patients', form);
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
          <h3>Регистрация нового пациента</h3>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            {error && <div className="alert alert-error" style={{ fontSize: '.82rem' }}>{error}</div>}
            <div className="form-group">
              <label className="form-label">ФИО *</label>
              <input className="form-control" placeholder="Иванов Иван Иванович" maxLength={200}
                value={form.full_name} onChange={e => set('full_name', e.target.value)} required />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Дата рождения *</label>
                <input type="date" className="form-control"
                  value={form.birth_date} onChange={e => set('birth_date', e.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label">ИИН * (12 цифр)</label>
                <input className="form-control" placeholder="850101300123" maxLength={12} pattern="\d{12}"
                  value={form.iin} onChange={e => set('iin', e.target.value)} required />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Телефон</label>
                <input className="form-control" placeholder="+7 701 234 5678"
                  value={form.phone} onChange={e => set('phone', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Группа крови</label>
                <select className="form-control" value={form.blood_type} onChange={e => set('blood_type', e.target.value)}>
                  <option value="">— Выбрать —</option>
                  {['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(bt => <option key={bt}>{bt}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Адрес</label>
              <textarea className="form-control" rows={2} maxLength={500} placeholder="г. Алматы, ул. Абая, 1"
                value={form.address} onChange={e => set('address', e.target.value)} />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Отмена</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Сохранение...' : 'Зарегистрировать'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Patients() {
  const { user }  = useAuth();
  const navigate   = useNavigate();
  const [patients, setPatients] = useState([]);
  const [total,    setTotal]    = useState(0);
  const [page,     setPage]     = useState(1);
  const [search,   setSearch]   = useState('');
  const [loading,  setLoading]  = useState(true);
  const [showModal,setShowModal]= useState(false);

  const canCreate = user?.role === 'admin' || user?.role === 'registrar';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get('/patients', { params: { page, limit: 12, search } });
      setPatients(r.data.patients);
      setTotal(r.data.total);
    } catch {}
    finally { setLoading(false); }
  }, [page, search]);

  useEffect(() => { load(); }, [load]);

  function handleSearch(v) { setSearch(v); setPage(1); }

  const totalPages = Math.ceil(total / 12);

  return (
    <div>
      <div className="section-header">
        <div>
          <h2>Пациенты</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '.875rem', marginTop: 2 }}>
            Всего: {total}
          </p>
        </div>
        {canCreate && (
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="M12 5v14M5 12h14"/></svg>
            Новый пациент
          </button>
        )}
      </div>

      {/* Search */}
      <div className="toolbar">
        <div className="search-bar" style={{ flex: 1, maxWidth: 400 }}>
          <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input
            id="patient-search"
            type="text"
            className="form-control"
            placeholder="Поиск по ФИО..."
            value={search}
            onChange={e => handleSearch(e.target.value)}
            maxLength={100}
          />
        </div>
      </div>

      {loading ? (
        <div className="spinner-wrap"><div className="spinner"/></div>
      ) : patients.length === 0 ? (
        <div className="empty-state">
          <svg width="48" height="48" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}>
            <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/>
          </svg>
          <h4>Пациенты не найдены</h4>
          <p style={{ fontSize: '.85rem' }}>{search ? 'Попробуйте другой поисковый запрос' : 'Добавьте первого пациента'}</p>
        </div>
      ) : (
        <div className="patient-grid">
          {patients.map(p => {
            const age = p.birth_date ? Math.floor((Date.now() - new Date(p.birth_date)) / 31557600000) : '—';
            return (
              <div
                key={p.id}
                id={`patient-${p.id}`}
                className="patient-card"
                onClick={() => navigate(`/patients/${p.id}`)}
                role="button"
                tabIndex={0}
                onKeyDown={e => e.key === 'Enter' && navigate(`/patients/${p.id}`)}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <div className="patient-card-name">{p.full_name}</div>
                  {p.blood_type && (
                    <span style={{
                      padding: '2px 8px', borderRadius: '999px', fontSize: '.7rem', fontWeight: 700,
                      background: (BLOOD_COLORS[p.blood_type] || '#64748B') + '1A',
                      color: BLOOD_COLORS[p.blood_type] || '#64748B',
                      flexShrink: 0,
                    }}>
                      {p.blood_type}
                    </span>
                  )}
                </div>
                <div className="patient-card-meta">
                  <span>🎂 {age} лет</span>
                  <span>📅 {new Date(p.created_at).toLocaleDateString('ru-RU')}</span>
                </div>
                <div style={{ marginTop: 12 }}>
                  <span className="btn btn-secondary btn-sm" style={{ fontSize: '.75rem' }}>
                    Открыть карту →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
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

      {showModal && <NewPatientModal onClose={() => setShowModal(false)} onCreated={() => { setShowModal(false); load(); }} />}
    </div>
  );
}
