export type Origin = { lat: number; lng: number };
type Coordinates = { lat: number | null; lng: number | null };

// Distancia en línea recta sobre la superficie de la Tierra (haversine).
export function distanceMeters(origin: Origin, { lat, lng }: Coordinates): number | null {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) ||
      Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const rad = Math.PI / 180;
  const a = Math.sin((lat - origin.lat) * rad / 2) ** 2 +
    Math.cos(origin.lat * rad) * Math.cos(lat * rad) *
    Math.sin((lng - origin.lng) * rad / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function orderPharmacies<T extends Coordinates>(items: T[], origin: Origin | null) {
  const rows = items.map(pharmacy => ({
    pharmacy,
    meters: origin ? distanceMeters(origin, pharmacy) : null
  }));
  if (origin) {
    rows.sort((a, b) => a.meters === b.meters ? 0 :
      (a.meters ?? Infinity) - (b.meters ?? Infinity));
  }
  return rows;
}

export function formatDistance(meters: number | null) {
  if (meters == null) return 'Distancia no disponible';
  if (meters < 1000) return Math.round(meters) + ' m';
  return (meters / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' km';
}
