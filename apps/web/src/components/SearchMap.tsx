import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { SearchResultRow } from '../types';
import { InventoryUpdate } from './InventoryUpdate';
import { stockBadge } from '../lib/stock';
import 'leaflet/dist/leaflet.css';

const markerIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

function FitBounds({ points }: { points: { lat: number; lng: number }[] }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 14);
      return;
    }
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [40, 40] });
  }, [map, points]);

  return null;
}

export function SearchMap({
  rows,
  onReserve,
  canReserve,
  cartQuantities
}: {
  rows: SearchResultRow[];
  onReserve?: (row: SearchResultRow) => void;
  canReserve?: boolean;
  cartQuantities?: Map<string, number>;
}) {
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<string | null>(null);

  const points = useMemo(
    () =>
      rows
        .filter((row) => row.lat != null && row.lng != null)
        .map((row) => ({
          ...row,
          lat: row.lat as number,
          lng: row.lng as number
        })),
    [rows]
  );

  // Un marcador por farmacia: agrupamos las filas de producto bajo su farmacia.
  const byPharmacy = useMemo(() => {
    const map = new Map<string, typeof points>();
    for (const row of points) {
      const list = map.get(row.pharmacyId) ?? [];
      list.push(row);
      map.set(row.pharmacyId, list);
    }
    return map;
  }, [points]);

  // Si una búsqueda nueva ya no incluye la farmacia seleccionada, el panel
  // vuelve al estado vacío sin necesidad de efectos adicionales.
  const activePharmacyId =
    selectedPharmacyId && byPharmacy.has(selectedPharmacyId) ? selectedPharmacyId : null;
  const selectedRows = activePharmacyId ? (byPharmacy.get(activePharmacyId) ?? []) : [];
  const selectedPharmacy = selectedRows[0];

  if (points.length === 0) {
    return (
      <div className="card map-empty">
        <p className="muted">No hay coordenadas para mostrar en el mapa.</p>
      </div>
    );
  }

  const center = {
    lat: points.reduce((sum, p) => sum + p.lat, 0) / points.length,
    lng: points.reduce((sum, p) => sum + p.lng, 0) / points.length
  };

  return (
    <div className="search-map-layout">
      <div className="card map-wrap">
        <MapContainer
          center={[center.lat, center.lng]}
          zoom={13}
          scrollWheelZoom={false}
          className="map-canvas"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds points={points} />
          {[...byPharmacy.entries()].map(([pharmacyId, list]) => {
            const first = list[0];
            return (
              <Marker
                key={pharmacyId}
                position={[first.lat, first.lng]}
                icon={markerIcon}
                eventHandlers={{ click: () => setSelectedPharmacyId(pharmacyId) }}
              >
                <Popup>
                  <strong>{first.pharmacyName}</strong>
                  <div className="muted">CP {first.cp}</div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>

      <aside
        className="card map-products-panel"
        aria-live="polite"
        aria-label="Medicamentos de la farmacia seleccionada"
      >
        {selectedPharmacy ? (
          <>
            <div className="map-products-head">
              <h2>{selectedPharmacy.pharmacyName}</h2>
              <p className="muted">
                CP {selectedPharmacy.cp} · {selectedRows.length} medicamento
                {selectedRows.length === 1 ? '' : 's'}
              </p>
            </div>
            <ul className="map-products-list">
              {selectedRows.map((item) => {
                const inCart =
                  cartQuantities?.get(`${item.pharmacyId}:${item.productId}`) ?? 0;
                const available = Math.max(0, item.stock - inCart);
                const badge = stockBadge(item.stock);
                const disabled =
                  !onReserve || !canReserve || available < 1 || item.requiresPrescription;
                const title = item.requiresPrescription
                  ? 'Este producto requiere receta'
                  : !canReserve
                    ? 'Solo los clientes pueden añadir al carrito'
                    : available < 1
                      ? inCart > 0
                        ? 'Ya tienes todo el stock disponible en el carrito'
                        : 'Sin stock en esta farmacia'
                      : undefined;

                return (
                  <li key={`${item.pharmacyId}-${item.productId}`} className="map-product-item">
                    <div className="map-product-main">
                      <span className="map-product-name">{item.productName}</span>
                      <span className="map-product-meta">
                        {item.price.toFixed(2)} €
                        {item.bestPrice && <span className="badge ok">Mejor precio</span>}
                        {!!item.savings && <small>Ahorras {item.savings.toFixed(2).replace('.', ',')} € frente al máximo con stock de esta búsqueda.</small>}
                        <span className={`badge ${badge.tone}`}>{badge.text}</span>
                        {item.requiresPrescription && (
                          <span className="badge warn">Requiere receta</span>
                        )}
                      </span>
                      <InventoryUpdate updatedAt={item.updatedAt} />
                      {inCart > 0 && (
                        <span className="stock-note">{inCart} en tu carrito · Puedes añadir {available} más</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn small"
                      disabled={disabled}
                      title={title}
                      onClick={() => onReserve?.(item)}
                    >
                      Al carrito
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <div className="map-products-empty">
            <p className="muted">
              Selecciona una farmacia en el mapa para ver sus medicamentos.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
