import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const { requestCode, loginWithCode, finishSignup } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (cooldownSec <= 0) return undefined;

    const timer = window.setInterval(() => {
      setCooldownSec((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  async function sendCodeRequest() {
    setError('');
    setInfo('');
    setLoading(true);

    try {
      const payload = await requestCode(email.trim().toLowerCase());
      setInfo(payload.message || 'Код отправлен на почту.');
      setCooldownSec(payload.resendInSec || 60);
      setStep('code');
    } catch (err) {
      setError(err.response?.data?.error || 'Не удалось отправить код.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendCode(e) {
    e.preventDefault();
    await sendCodeRequest();
  }

  async function handleVerifyCode(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    try {
      const result = await loginWithCode(email.trim().toLowerCase(), code.trim());

      if (result?.requires_profile) {
        setRegistrationToken(result.registration_token || '');
        setStep('profile');
        setInfo('Подтвердите профиль для завершения регистрации.');
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Неверный или просроченный код.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCompleteSignup(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    try {
      await finishSignup(registrationToken, fullName.trim());
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Не удалось завершить регистрацию.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-left">
        <div className="login-brand">
          <div className="login-brand-icon">
            <svg width="40" height="40" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={2.5}>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </div>
          <h1>МедИС</h1>
          <p>Вход по email и коду подтверждения</p>
        </div>
      </div>

      <div className="login-right">
        <div className="login-form-wrap">
          <h2>Вход в систему</h2>
          <p className="subtitle">Код действует 10 минут, токен доступа 1 час</p>

          {error && (
            <div className="alert alert-error">
              {error}
            </div>
          )}

          {info && (
            <div className="alert alert-info">
              {info}
            </div>
          )}

          {step === 'email' && (
            <form onSubmit={handleSendCode} autoComplete="off">
              <div className="form-group">
                <label className="form-label" htmlFor="email">Email</label>
                <input
                  id="email"
                  type="email"
                  className="form-control"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                  maxLength={254}
                  autoComplete="email"
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary w-full"
                style={{ marginTop: 8, padding: '12px', fontSize: '.95rem', justifyContent: 'center' }}
                disabled={loading || cooldownSec > 0}
              >
                {loading ? 'Отправка...' : cooldownSec > 0 ? `Повтор через ${cooldownSec} сек` : 'Отправить код'}
              </button>
            </form>
          )}

          {step === 'code' && (
            <form onSubmit={handleVerifyCode} autoComplete="off">
              <div className="form-group">
                <label className="form-label" htmlFor="code">Код подтверждения</label>
                <input
                  id="code"
                  type="text"
                  className="form-control"
                  placeholder="6 цифр"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  autoFocus
                  inputMode="numeric"
                  maxLength={6}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary w-full"
                style={{ marginTop: 8, padding: '12px', fontSize: '.95rem', justifyContent: 'center' }}
                disabled={loading || code.length !== 6}
              >
                {loading ? 'Проверка...' : 'Подтвердить код'}
              </button>

              <button
                type="button"
                className="btn btn-secondary w-full"
                style={{ marginTop: 10, justifyContent: 'center' }}
                onClick={sendCodeRequest}
                disabled={loading || cooldownSec > 0}
              >
                {cooldownSec > 0 ? `Отправить снова через ${cooldownSec} сек` : 'Отправить код повторно'}
              </button>
            </form>
          )}

          {step === 'profile' && (
            <form onSubmit={handleCompleteSignup} autoComplete="off">
              <div className="form-group">
                <label className="form-label" htmlFor="full_name">ФИО</label>
                <input
                  id="full_name"
                  type="text"
                  className="form-control"
                  placeholder="Введите полное имя"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  autoFocus
                  minLength={2}
                  maxLength={200}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary w-full"
                style={{ marginTop: 8, padding: '12px', fontSize: '.95rem', justifyContent: 'center' }}
                disabled={loading || fullName.trim().length < 2}
              >
                {loading ? 'Сохранение...' : 'Завершить регистрацию'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
