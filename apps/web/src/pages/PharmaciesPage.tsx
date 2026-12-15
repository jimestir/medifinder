import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { PharmaciesMap } from '../components/PharmaciesMap';
import { PharmacyDetailModal } from '../components/PharmacyDetailModal';
import { ApiError, apiFetch } from '../lib/api';
import type { Pharmacy } from '../types';
import { formatDistance, orderPharmacies, type Origin } from '../lib/proximity';

const FALLBACK_IMG =
  'https://images.unsplash.com/photo-1585435557343-3b092031a831?w=400&h=250&fit=crop';

export default function PharmaciesPage() {
  const [cp, setCp] = useState('');
  const [appliedCp, setAppliedCp] = useState('');
  const [items, setItems] = useState<Pharmacy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Pharmacy | null>(null);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const ordered = useMemo(() => orderPharmacies(items, origin), [items, origin]);

  const toggleDistance = () => {
    setLocationError('');
    if (origin) {
      setOrigin(null);
      return;
    }
    if (!navigator.geolocation) {
      setLocationError('La ubicación no está disponible en este navegador. Puedes filtrar por código postal.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setOrigin({ lat: coords.latitude, lng: coords.longitude });
        setLocating(false);
      },
      (cause) => {
        setLocating(false);
        setLocationError(cause.code === 1
          ? 'No se ha permitido el acceso a tu ubicación. Puedes filtrar por código postal.'
          : 'No se pudo obtener tu ubicación. Vuelve a intentarlo o filtra por código postal.');
      },
      { timeout: 10000, maximumAge: 60000 }
    );
  };

  const load = useCallback(async (postalCode: string) => {
    setLoading(true);
    setError(null);
    setSelectedId(null);
    try {
      const params = new URLSearchParams({ status: 'APPROVED' });
      if (postalCode.trim()) {
        params.set('cp', postalCode.trim());
      }
      const data = await apiFetch<Pharmacy[]>(`/api/pharmacies?${params.toString()}`);
      setItems(data);
      setAppliedCp(postalCode.trim());
    } catch (cause) {
      setItems([]);
      setError(
        cause instanceof ApiError ? cause.message : 'No se pudieron cargar las farmacias.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load('');
  }, [load]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void load(cp);
  };

  const onReset = () => {
    setCp('');
    void load('');
  };

  const openDetail = (pharmacy: Pharmacy) => {
    setSelectedId(pharmacy.id);
    setDetail(pharmacy);
  };

  return (
    <section className="stack">
      <div className="hero">
        <div>
          <p className="eyebrow">Red de farmacias</p>
          <h1>Farmacias cerca de ti</h1>
          <p className="muted">
            Consulta las farmacias disponibles, su ubicación y abre su ficha para ver el stock
            en el comparador.
          </p>
        </div>
      </div>

      <form className="card filters pharmacy-filters" onSubmit={onSubmit}>
        <label>
          Filtrar por código postal
          <input
            value={cp}
            onChange={(event) => setCp(event.target.value)}
            placeholder="ej. 28001"
            inputMode="numeric"
          />
        </label>
        <button className="btn" type="submit" disabled={loading}>
          {loading ? 'Filtrando…' : 'Filtrar'}
        </button>
        {appliedCp && (
          <button type="button" className="btn ghost" onClick={onReset} disabled={loading}>
            Ver todas
          </button>
        )}
        <button type="button" className="btn ghost" onClick={toggleDistance} disabled={locating}>
          {locating ? 'Buscando ubicación…' : origin ? 'Volver al orden alfabético' : 'Ordenar por proximidad'}
        </button>
        <span className="pharmacy-location-note muted" role="status">
          {locationError || (origin
            ? 'De más cerca a más lejos. Las distancias son aproximadas y en línea recta.'
            : 'Para ordenar por proximidad, MediFinder usa tu ubicación solo en este navegador.')}
        </span>
      </form>

      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <p className="muted">Cargando farmacias…</p>
      ) : items.length === 0 ? (
        <div className="alert ok" role="status">
          {appliedCp
            ? `No hay farmacias aprobadas con el código postal ${appliedCp}.`
            : 'Todavía no hay farmacias aprobadas.'}
        </div>
      ) : (
        <>
          <p className="muted">
            {items.length} {items.length === 1 ? 'farmacia' : 'farmacias'}
            {appliedCp ? ` con CP ${appliedCp}` : ''}. Pulsa una tarjeta o un marcador para
            sincronizar la selección.
          </p>

          <div className="pharmacies-layout">
            <div className="grid">
              {ordered.map(({ pharmacy, meters }) => (
                <article
                  key={pharmacy.id}
                  className={`card pharmacy-card${
                    selectedId === pharmacy.id ? ' selected' : ''
                  }`}
                  onClick={() => setSelectedId(pharmacy.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') setSelectedId(pharmacy.id);
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <div className="pharmacy-card-img-wrap">
                    <img
                      src={pharmacy.imageUrl || FALLBACK_IMG}
                      alt={`Fachada de ${pharmacy.name}`}
                      className="pharmacy-card-img"
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.src = FALLBACK_IMG;
                      }}
                    />
                  </div>
                  <div className="pharmacy-card-body">
                    <h2>{pharmacy.name}</h2>
                    {origin && <span className="pharmacy-distance">{formatDistance(meters)}</span>}
                    <p>{pharmacy.address}</p>
                    <p className="muted">
                      CP {pharmacy.cp}
                      {pharmacy.phone ? ` · ${pharmacy.phone}` : ''}
                    </p>
                    <button
                      type="button"
                      className="btn small"
                      onClick={(event) => {
                        event.stopPropagation();
                        openDetail(pharmacy);
                      }}
                    >
                      Ver ficha
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div className="pharmacies-map">
              <PharmaciesMap
                pharmacies={items}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onOpen={openDetail}
              />
            </div>
          </div>
        </>
      )}

      <PharmacyDetailModal pharmacy={detail} onClose={() => setDetail(null)} />
    </section>
  );
}
