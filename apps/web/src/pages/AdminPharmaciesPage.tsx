import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../lib/api';
import type { Pharmacy, PharmacyStatus, User } from '../types';

type FilterStatus = 'ALL' | PharmacyStatus;

type PharmacyForm = {
  name: string;
  address: string;
  cp: string;
  phone: string;
  lat: string;
  lng: string;
};

const EMPTY_FORM: PharmacyForm = {
  name: '',
  address: '',
  cp: '',
  phone: '',
  lat: '',
  lng: '',
};

type PharmacyUserForm = {
  pharmacyId: string;
  name: string;
  email: string;
  password: string;
  phone: string;
};

const EMPTY_USER_FORM: PharmacyUserForm = {
  pharmacyId: '',
  name: '',
  email: '',
  password: '',
  phone: '',
};

const statuses: PharmacyStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];

function statusClass(status: PharmacyStatus) {
  return status === 'APPROVED' ? 'ok' : status === 'PENDING' ? 'warn' : '';
}

export default function AdminPharmaciesPage() {
  const [items, setItems] = useState<Pharmacy[]>([]);
  const [filter, setFilter] = useState<FilterStatus>('ALL');
  const [form, setForm] = useState<PharmacyForm>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [userForm, setUserForm] = useState<PharmacyUserForm>(EMPTY_USER_FORM);
  const [creatingUser, setCreatingUser] = useState(false);

  const load = useCallback(async (status: FilterStatus) => {
    setLoading(true);
    setError(null);
    try {
      const query = status === 'ALL' ? '' : `?status=${status}`;
      setItems(await apiFetch<Pharmacy[]>(`/api/pharmacies${query}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las farmacias.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(filter);
  }, [filter, load]);

  const setField = (field: keyof PharmacyForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const setUserField = (field: keyof PharmacyUserForm, value: string) => {
    setUserForm((current) => ({ ...current, [field]: value }));
  };

  const createPharmacy = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await apiFetch<Pharmacy>('/api/pharmacies', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          address: form.address.trim(),
          cp: form.cp.trim(),
          phone: form.phone.trim() || undefined,
          lat: form.lat.trim() ? Number(form.lat) : undefined,
          lng: form.lng.trim() ? Number(form.lng) : undefined,
          status: 'PENDING',
        }),
      });
      setForm(EMPTY_FORM);
      setMessage('Farmacia creada como pendiente de aprobación.');
      setFilter('ALL');
      await load('ALL');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'No se pudo crear la farmacia.');
    } finally {
      setSaving(false);
    }
  };

  const createPharmacyUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreatingUser(true);
    setError(null);
    setMessage(null);
    try {
      const { user } = await apiFetch<{ user: User }>(
        `/api/pharmacies/${userForm.pharmacyId}/users`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: userForm.name.trim(),
            email: userForm.email.trim(),
            password: userForm.password,
            phone: userForm.phone.trim() || undefined,
          }),
        },
      );
      setUserForm(EMPTY_USER_FORM);
      setMessage(`Cuenta creada para ${user.email}. Ya puede entrar como farmacia.`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'No se pudo crear la cuenta de farmacia.');
    } finally {
      setCreatingUser(false);
    }
  };

  const updateStatus = async (pharmacy: Pharmacy, status: PharmacyStatus) => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await apiFetch<Pharmacy>(`/api/pharmacies/${pharmacy.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setMessage(`${pharmacy.name}: estado actualizado a ${status}.`);
      await load(filter);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'No se pudo actualizar el estado.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="stack">
      <div className="hero">
        <div>
          <p className="eyebrow">Administración</p>
          <h1>Farmacias</h1>
          <p className="muted">Da de alta y modera las farmacias de la plataforma.</p>
        </div>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {message && <div className="alert ok" role="status">{message}</div>}

      <form className="card admin-form" onSubmit={createPharmacy}>
        <h2>Nueva farmacia</h2>
        <div className="admin-grid">
          <label>Nombre<input value={form.name} onChange={(event) => setField('name', event.target.value)} required /></label>
          <label>Dirección<input value={form.address} onChange={(event) => setField('address', event.target.value)} required /></label>
          <label>CP<input value={form.cp} onChange={(event) => setField('cp', event.target.value)} required /></label>
          <label>Teléfono<input value={form.phone} onChange={(event) => setField('phone', event.target.value)} /></label>
          <label>Latitud<input type="number" step="any" value={form.lat} onChange={(event) => setField('lat', event.target.value)} /></label>
          <label>Longitud<input type="number" step="any" value={form.lng} onChange={(event) => setField('lng', event.target.value)} /></label>
        </div>
        <div className="admin-actions"><button className="btn" type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Crear farmacia'}</button></div>
      </form>

      <form className="card admin-form" onSubmit={createPharmacyUser}>
        <h2>Crear cuenta de farmacia</h2>
        <p className="muted">
          La cuenta queda vinculada a la farmacia seleccionada y podrá gestionar su inventario.
        </p>
        <div className="admin-grid">
          <label>
            Farmacia
            <select
              value={userForm.pharmacyId}
              onChange={(event) => setUserField('pharmacyId', event.target.value)}
              required
            >
              <option value="">Selecciona una farmacia</option>
              {items.map((pharmacy) => (
                <option key={pharmacy.id} value={pharmacy.id}>
                  {pharmacy.name} ({pharmacy.cp})
                </option>
              ))}
            </select>
          </label>
          <label>Nombre<input value={userForm.name} onChange={(event) => setUserField('name', event.target.value)} required /></label>
          <label>Email<input type="email" value={userForm.email} onChange={(event) => setUserField('email', event.target.value)} required /></label>
          <label>Contraseña<input type="password" minLength={8} value={userForm.password} onChange={(event) => setUserField('password', event.target.value)} required /></label>
          <label>Teléfono<input value={userForm.phone} onChange={(event) => setUserField('phone', event.target.value)} /></label>
        </div>
        <div className="admin-actions">
          <button className="btn" type="submit" disabled={creatingUser || items.length === 0}>
            {creatingUser ? 'Creando…' : 'Crear cuenta'}
          </button>
        </div>
        {!loading && items.length === 0 && (
          <p className="muted">Crea primero una farmacia para poder asignarle una cuenta.</p>
        )}
      </form>

      <div className="card filters">
        <label>
          Filtrar por estado
          <select value={filter} onChange={(event) => setFilter(event.target.value as FilterStatus)}>
            <option value="ALL">Todas</option>
            {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
      </div>

      {loading ? <p className="loading">Cargando farmacias…</p> : items.length === 0 ? (
        <div className="card muted">No hay farmacias para el filtro seleccionado.</div>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Farmacia</th><th>Dirección</th><th>CP</th><th>Estado</th><th>Moderación</th></tr></thead>
            <tbody>
              {items.map((pharmacy) => (
                <tr key={pharmacy.id}>
                  <td><strong>{pharmacy.name}</strong><br /><span className="muted">{pharmacy.phone ?? 'Sin teléfono'}</span></td>
                  <td>{pharmacy.address}</td><td>{pharmacy.cp}</td>
                  <td><span className={`badge ${statusClass(pharmacy.status)}`}>{pharmacy.status}</span></td>
                  <td className="table-actions">
                    <select aria-label={`Estado de ${pharmacy.name}`} value={pharmacy.status} onChange={(event) => void updateStatus(pharmacy, event.target.value as PharmacyStatus)} disabled={saving}>
                      {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
