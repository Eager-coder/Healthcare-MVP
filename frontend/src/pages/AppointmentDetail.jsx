import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../api';

const STATUS_MAP = {
  scheduled:   { label: 'Запланирован', cls: 'badge-blue',  next: ['in_progress','cancelled'] },
  in_progress: { label: 'В процессе',   cls: 'badge-amber', next: ['completed','cancelled'] },
  completed:   { label: 'Завершён',     cls: 'badge-green', next: [] },
  cancelled:   { label: 'Отменён',      cls: 'badge-gray',  next: [] },
};
const STATUS_LABELS = { scheduled:'Запланировать', in_progress:'В процессе', completed:'Завершить', cancelled:'Отменить' };

function AddPrescriptionModal({ appointmentId, onClose, onAdded }) {
  const [form, setForm] = useState({ medication:'', dosage:'', duration_days:7, instructions:'' });
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post(`/appointments/${appointmentId}/prescriptions`, { ...form, duration_days: Number(form.duration_days) });
      onAdded();
    } catch (err) {
      const msgs = err.response?.data?.details || [err.response?.data?.error || 'Ошибка'];
      setError(msgs.join('; '));
    } finally { setLoading(false); }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Добавить назначение</h3>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            {error && <div className="alert alert-error" style={{ fontSize: '.82rem' }}>{error}</div>}
            <div className="form-row">
              <div className="form-group" style={{ gridColumn: '1/-1' }}>
                <label className="form-label">Препарат *</label>
                <input className="form-control" placeholder="Парацетамол" maxLength={200}
                  value={form.medication} onChange={e => set('medication', e.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label">Дозировка *</label>
                <input className="form-control" placeholder="500 мг" maxLength={200}
                  value={form.dosage} onChange={e => set('dosage', e.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label">Кол-во дней *</label>
                <input type="number" className="form-control" min={1} max={365}
                  value={form.duration_days} onChange={e => set('duration_days', e.target.value)} required />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Инструкции</label>
              <textarea className="form-control" rows={3} maxLength={1000}
                placeholder="Принимать после еды, 3 раза в день..."
                value={form.instructions} onChange={e => set('instructions', e.target.value)} />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Отмена</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Добавление...' : 'Добавить назначение'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AppointmentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [appt,     setAppt]     = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [showPresc,setShowPresc]= useState(false);
  const [diagEdit, setDiagEdit] = useState(false);
  const [diagnosis,setDiagnosis]= useState('');
  const [saving,   setSaving]   = useState(false);

  async function load() {
    try {
      const r = await api.get(`/appointments/${id}`);
      setAppt(r.data);
      setDiagnosis(r.data.diagnosis || '');
    } catch (err) {
      if (err.response?.status === 404)    setError('Приём не найден');
      else if (err.response?.status === 403) setError('Нет доступа к этому приёму');
      else setError('Ошибка загрузки');
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [id]);

  async function changeStatus(status) {
    setSaving(true);
    try {
      await api.patch(`/appointments/${id}`, { status });
      setAppt(a => ({ ...a, status }));
    } catch {}
    finally { setSaving(false); }
  }

  async function saveDiagnosis() {
    if (!diagnosis.trim()) return;
    setSaving(true);
    try {
      await api.patch(`/appointments/${id}`, { diagnosis: diagnosis.trim() });
      setAppt(a => ({ ...a, diagnosis: diagnosis.trim() }));
      setDiagEdit(false);
    } catch {}
    finally { setSaving(false); }
  }

  if (loading) return <div className="spinner-wrap"><div className="spinner"/></div>;
  if (error)   return (
    <div>
      <button className="btn btn-ghost btn-sm mb-4" onClick={() => navigate(-1)}>← Назад</button>
      <div className="alert alert-error">{error}</div>
    </div>
  );

  const canEdit = user?.role === 'admin' || appt.doctor_id === user?.id;
  const st = STATUS_MAP[appt.status] || { label: appt.status, cls: 'badge-gray', next: [] };

  return (
    <div>
      <button className="btn btn-ghost btn-sm mb-4" onClick={() => navigate(-1)}>← Назад</button>

      {/* Appointment header */}
      <div className="card mb-4">
        <div className="card-body">
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                <h2 style={{ fontSize: '1.15rem' }}>{appt.patient_name}</h2>
                <span className={`badge ${st.cls}`} style={{ fontSize: '.75rem' }}>{st.label}</span>
              </div>
              <div className="detail-grid">
                <div className="detail-item">
                  <div className="label">Дата приёма</div>
                  <div className="value">
                    {new Date(appt.visit_date).toLocaleDateString('ru-RU', { day:'numeric', month:'long', year:'numeric' })}
                    {' '}{new Date(appt.visit_date).toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit' })}
                  </div>
                </div>
                {appt.patient_birth_date && (
                  <div className="detail-item">
                    <div className="label">Возраст</div>
                    <div className="value">
                      {Math.floor((Date.now() - new Date(appt.patient_birth_date)) / 31557600000)} лет
                      {appt.blood_type && <span style={{ marginLeft: 8, fontWeight: 700, color: '#EF4444' }}>{appt.blood_type}</span>}
                    </div>
                  </div>
                )}
                <div className="detail-item">
                  <div className="label">Врач</div>
                  <div className="value">{appt.doctor_name}</div>
                </div>
              </div>
            </div>

            {/* Status change buttons */}
            {canEdit && st.next.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {st.next.map(ns => (
                  <button
                    key={ns}
                    className={`btn btn-sm ${ns === 'cancelled' ? 'btn-danger' : ns === 'completed' ? 'btn-success' : 'btn-secondary'}`}
                    onClick={() => changeStatus(ns)}
                    disabled={saving}
                  >
                    {STATUS_LABELS[ns]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Complaint */}
        <div className="card">
          <div className="card-header"><h3>Жалобы</h3></div>
          <div className="card-body">
            <p style={{ fontSize: '.9rem', lineHeight: 1.7, color: 'var(--text)' }}>{appt.complaint}</p>
            {appt.notes && (
              <>
                <div className="divider"/>
                <div style={{ fontSize: '.8rem', color: 'var(--text-muted)', marginBottom: 4 }}>Примечания</div>
                <p style={{ fontSize: '.875rem' }}>{appt.notes}</p>
              </>
            )}
          </div>
        </div>

        {/* Diagnosis */}
        <div className="card">
          <div className="card-header">
            <h3>Диагноз</h3>
            {canEdit && !diagEdit && <button className="btn btn-ghost btn-sm" onClick={() => setDiagEdit(true)}>✏️ Изменить</button>}
          </div>
          <div className="card-body">
            {diagEdit ? (
              <>
                <textarea
                  className="form-control"
                  rows={4}
                  maxLength={2000}
                  placeholder="Введите диагноз по МКБ-10..."
                  value={diagnosis}
                  onChange={e => setDiagnosis(e.target.value)}
                  autoFocus
                />
                <div style={{ display: 'flex', gap: 8, marginTop: 10, justifyContent: 'flex-end' }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => { setDiagEdit(false); setDiagnosis(appt.diagnosis || ''); }}>Отмена</button>
                  <button className="btn btn-primary btn-sm" onClick={saveDiagnosis} disabled={saving || !diagnosis.trim()}>
                    {saving ? '...' : 'Сохранить'}
                  </button>
                </div>
              </>
            ) : appt.diagnosis ? (
              <p style={{ fontSize: '.9rem', lineHeight: 1.7 }}>{appt.diagnosis}</p>
            ) : (
              <div style={{ color: 'var(--text-light)', fontSize: '.875rem', fontStyle: 'italic' }}>
                Диагноз не установлен
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Prescriptions */}
      <div className="card mt-4">
        <div className="card-header">
          <h3>Назначения ({appt.prescriptions?.length || 0})</h3>
          {canEdit && appt.status !== 'cancelled' && (
            <button className="btn btn-primary btn-sm" onClick={() => setShowPresc(true)}>
              + Добавить назначение
            </button>
          )}
        </div>
        <div className="card-body">
          {!appt.prescriptions?.length ? (
            <div style={{ color: 'var(--text-light)', fontSize: '.875rem', textAlign: 'center', padding: '16px 0', fontStyle: 'italic' }}>
              Назначений нет
            </div>
          ) : (
            appt.prescriptions.map((p, i) => (
              <div key={p.id} className="presc-item">
                <div className="presc-item-header">
                  <div className="presc-name">💊 {p.medication}</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <span className="badge badge-blue">{p.dosage}</span>
                    <span className="badge badge-gray">{p.duration_days} дн.</span>
                  </div>
                </div>
                {p.instructions && (
                  <div className="presc-meta">📋 {p.instructions}</div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {showPresc && (
        <AddPrescriptionModal
          appointmentId={id}
          onClose={() => setShowPresc(false)}
          onAdded={() => { setShowPresc(false); load(); }}
        />
      )}
    </div>
  );
}
