import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import type { PharmacyRegisterPayload } from '../types';

type Form = {
  pharmacyName: string;
  address: string;
  cp: string;
  pharmacyPhone: string;
  lat: string;
  lng: string;
  name: string;
  email: string;
  phone: string;
  password: string;
};

const EMPTY_FORM: Form = {
  pharmacyName: '',
  address: '',
  cp: '',
  pharmacyPhone: '',
  lat: '',
  lng: '',
  name: '',
  email: '',
  phone: '',
  password: '',
};

/**
 * Registro de farmacias. La propia farmacia elige su contraseña, así nadie
 * más la conoce. La farmacia queda pendiente y no puede entrar hasta que el
 * administrador la apruebe.
 */
export default function RegisterPharmacyPage() {
  const { user, loading } = useAuth();
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  if (loading) {
    return <p className="loading">Cargando…</p>;
  }
  if (user) {
    return <Navigate to="/" replace />;
  }

  const setField = (field: keyof Form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const optional = (value: string) => (value.trim() ? value.trim() : undefined);
  const optionalNumber = (value: string) => (value.trim() ? Number(value) : undefined);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload: PharmacyRegisterPayload = {
        user: {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: optional(form.phone),
        },
        pharmacy: {
          name: form.pharmacyName.trim(),
          address: form.address.trim(),
          cp: form.cp.trim(),
          phone: optional(form.pharmacyPhone),
          lat: optionalNumber(form.lat),
          lng: optionalNumber(form.lng),
        },
      };
      await apiFetch('/api/auth/register-pharmacy', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setForm(EMPTY_FORM);
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError('Ya existe una cuenta con ese email.');
      } else {
        setError(err instanceof Error ? err.message : 'Error inesperado');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="auth-page">
        <div className="card auth-card">
          <h1>Solicitud enviada</h1>
          <div className="alert ok" role="status">
            Tu farmacia está pendiente de aprobación. Podrás iniciar sesión cuando
            el administrador la apruebe.
          </div>
          <Link to="/login" className="btn">Ir a iniciar sesión</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <form className="card auth-card auth-card-wide" onSubmit={handleSubmit}>
        <h1>Registrar farmacia</h1>
        <p className="muted">
          La farmacia quedará pendiente hasta que el administrador la revise. Tu
          contraseña solo la conoces tú.
        </p>
        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}

        <h2>Datos de la farmacia</h2>
        <div className="admin-grid">
          <label>Nombre<input value={form.pharmacyName} onChange={(e) => setField('pharmacyName', e.target.value)} required maxLength={120} /></label>
          <label>Dirección<input value={form.address} onChange={(e) => setField('address', e.target.value)} required maxLength={200} autoComplete="street-address" /></label>
          <label>CP<input value={form.cp} onChange={(e) => setField('cp', e.target.value)} required maxLength={10} autoComplete="postal-code" /></label>
          <label>Teléfono (opcional)<input type="tel" value={form.pharmacyPhone} onChange={(e) => setField('pharmacyPhone', e.target.value)} /></label>
          <label>Latitud (opcional)<input type="number" step="any" min={-90} max={90} value={form.lat} onChange={(e) => setField('lat', e.target.value)} /></label>
          <label>Longitud (opcional)<input type="number" step="any" min={-180} max={180} value={form.lng} onChange={(e) => setField('lng', e.target.value)} /></label>
        </div>

        <h2>Responsable de la cuenta</h2>
        <div className="admin-grid">
          <label>Nombre<input value={form.name} onChange={(e) => setField('name', e.target.value)} required maxLength={120} autoComplete="name" /></label>
          <label>Email<input type="email" value={form.email} onChange={(e) => setField('email', e.target.value)} required autoComplete="email" /></label>
          <label>Teléfono (opcional)<input type="tel" value={form.phone} onChange={(e) => setField('phone', e.target.value)} autoComplete="tel" /></label>
          <label>Contraseña (mín. 8 caracteres)<input type="password" value={form.password} onChange={(e) => setField('password', e.target.value)} required minLength={8} autoComplete="new-password" /></label>
        </div>

        <button type="submit" className="btn" disabled={submitting}>
          {submitting ? 'Enviando…' : 'Enviar solicitud'}
        </button>
        <p className="muted">
          ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
        </p>
      </form>
    </div>
  );
}
