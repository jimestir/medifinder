import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePharmacyEvents } from '../hooks/usePharmacyEvents';
import { eventTitle } from '../lib/pharmacyEvents';
import type { PharmacyEvent } from '../types';

const labels = {
  connecting: 'Conectando…',
  open: 'En directo',
  retrying: 'Reconectando…',
  denied: 'Acceso no disponible'
};

export default function LivePage() {
  const [events, setEvents] = useState<PharmacyEvent[]>([]);
  const [interrupted, setInterrupted] = useState(false);
  const started = useRef(false);
  const { state, reconnect } = usePharmacyEvents(true, event => {
    setEvents(previous => [event, ...previous].slice(0, 40));
  }, () => {
    if (started.current) setInterrupted(true);
    started.current = true;
  });

  return (
    <section className="stack">
      <div className="hero">
        <div>
          <p className="eyebrow">Panel de farmacia</p>
          <h1>Actividad en vivo</h1>
          <span role="status" className={state === 'open' ? 'badge ok' : 'badge warn'}>
            {labels[state]}
          </span>
        </div>
        {state === 'retrying' && (
          <button type="button" className="btn ghost" onClick={reconnect}>Reconectar</button>
        )}
      </div>
      {state === 'retrying' && (
        <p role="status">Se perdió la conexión. Intentaremos recuperarla automáticamente.</p>
      )}
      {state === 'denied' && (
        <p className="alert error" role="alert">No se pudo acceder a los avisos. Revisa tu sesión de farmacia.</p>
      )}
      {interrupted && state === 'open' && (
        <p role="status" className="alert ok">
          Conexión recuperada. <Link to="/reservations">Revisa las reservas</Link> por si hubo cambios durante el corte.
        </p>
      )}
      <div className="card">
        <h2>Avisos de esta sesión</h2>
        {events.length === 0 && <p className="muted">Todavía no hay avisos de reservas o inventario.</p>}
        <ul className="event-list" aria-live="polite" aria-relevant="additions">
          {events.map(event => {
            const { groupId, productId, stock, price } = event.data;
            const inventory = event.type === 'inventory.updated';
            const key = [event.type, event.timestamp, groupId ?? productId].join('-');
            return (
              <li key={key}>
                <time dateTime={event.timestamp} className="muted">
                  {new Date(event.timestamp).toLocaleTimeString('es-ES')}
                </time>
                <strong>{eventTitle(event)}</strong>
                {inventory && (
                  <span>
                    {stock != null && (stock === 1 ? '1 unidad' : stock + ' unidades')}
                    {price != null && ' · ' + Number(price).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })}
                  </span>
                )}
                {inventory ? (
                  <Link className="btn small ghost" to="/inventory">Ver inventario</Link>
                ) : (
                  <Link className="btn small ghost" to={groupId ? '/reservations#reserva-' + groupId : '/reservations'}>
                    Ver reserva
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
