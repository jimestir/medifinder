import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../lib/api';
import type { Pharmacy, PharmacyStatus } from '../types';

type FilterStatus = 'ALL' | PharmacyStatus;

const statuses: PharmacyStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];

function statusClass(status: PharmacyStatus) {
  return status === 'APPROVED' ? 'ok' : status === 'PENDING' ? 'warn' : '';
}

export default function AdminPharmaciesPage() {
  const [items, setItems] = useState<Pharmacy[]>([]);
  // Lo habitual es revisar las solicitudes nuevas, por eso se abre en PENDING.
  const [filter, setFilter] = useState<FilterStatus>('PENDING');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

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
          <p className="muted">
            Las farmacias se registran por su cuenta y quedan pendientes. Aquí
            puedes aprobarlas o rechazarlas: solo las aprobadas pueden entrar.
          </p>
        </div>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {message && <div className="alert ok" role="status">{message}</div>}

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
