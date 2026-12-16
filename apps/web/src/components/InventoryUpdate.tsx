import { useEffect, useState } from 'react';

const day = 24 * 60 * 60 * 1000;
const dateFormat = new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'short',
  timeStyle: 'short'
});

export function InventoryUpdate({ updatedAt }: { updatedAt: string }) {
  const timestamp = Date.parse(updatedAt);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const remaining = timestamp + day - Date.now();
    if (!Number.isFinite(remaining)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, remaining + 1));
    return () => window.clearTimeout(timer);
  }, [timestamp]);

  if (!Number.isFinite(timestamp)) {
    return <span className="stock-note">Fecha de actualización no disponible</span>;
  }

  return (
    <span className="stock-note">
      Actualizado el <time dateTime={updatedAt}>{dateFormat.format(timestamp)}</time>
      {now - timestamp > day && (
        <strong className="stock-note">Hace más de 24 h. Confirma la disponibilidad.</strong>
      )}
    </span>
  );
}
