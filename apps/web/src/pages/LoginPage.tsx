import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';

// Mensajes de la API que se traducen para el usuario.
const LOGIN_ERRORS: Record<string, string> = {
  'Invalid credentials': 'Email o contraseña incorrectos.',
  'Pharmacy pending approval':
    'Tu farmacia está pendiente de aprobación. Podrás entrar cuando el administrador la apruebe.',
  'Pharmacy registration was rejected':
    'La solicitud de tu farmacia fue rechazada. Contacta con el administrador de la plataforma.',
};

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return <p className="loading">Cargando…</p>;
  }
  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError && LOGIN_ERRORS[err.message]) {
        setError(LOGIN_ERRORS[err.message]);
      } else {
        setError(err instanceof Error ? err.message : 'Error inesperado');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={handleSubmit}>
        <h1>Iniciar sesión</h1>
        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </label>
        <button type="submit" className="btn" disabled={submitting}>
          {submitting ? 'Entrando…' : 'Entrar'}
        </button>
        <p className="muted">
          ¿No tienes cuenta? <Link to="/register">Regístrate</Link>
        </p>
      </form>
    </div>
  );
}
