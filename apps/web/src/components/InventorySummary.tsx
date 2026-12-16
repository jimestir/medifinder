import { useEffect, useState } from 'react';
import { inventorySummary, reservationState } from '../lib/panel';
import type { InventoryItem, ReservationGroup } from '../types';

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

export default function InventorySummary({ rows, groups }: {
  rows: InventoryItem[];
  groups: ReservationGroup[] | null;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const { low, empty, value } = inventorySummary(rows);
  const statuses = groups?.map(g => reservationState(g, now));
  const count = (...keys: string[]) => statuses?.filter(s => keys.includes(s)).length ?? '—';
  const metrics = [
    ['Productos', rows.length], ['Últimas unidades', low], ['Agotados', empty], ['Valor disponible', euros.format(value)],
    ['Reservas activas', count('CONFIRMED')], ['Recogidas total o parcialmente', count('PICKED_UP','PARTIALLY_PICKED_UP')],
    ['Canceladas', count('CANCELLED')], ['Caducadas', count('EXPIRED')]
  ];
  const top = new Map<string, number>();
  const days = Array.from({length: 7}, (_, i) => {
    const date = new Date(now);
    date.setDate(date.getDate() - 6 + i);
    return { label: date.toLocaleDateString('es-ES'), total: 0 };
  });
  for (const group of groups ?? []) {
    const label = new Date(group.createdAt).toLocaleDateString('es-ES');
    const day = days.find(d => d.label === label);
    if (day) day.total++;
    for (const item of group.items) {
      const name = item.productName ?? item.productId;
      top.set(name, (top.get(name) ?? 0) + item.quantity);
    }
  }
  function chart(title: string, data: [string, number][]) {
    const max = Math.max(1, ...data.map(([, n]) => n));
    return <div><h3>{title}</h3>{data.length === 0 && <p>Sin reservas todavía.</p>}
      {data.map(([label, total]) => <div key={label} className="inv-bar">
        <span>{label}</span><meter aria-label={label} max={max} value={total}/><strong>{total}</strong>
      </div>)}</div>;
  }
  return <details className="card inv-summary">
    <summary>Resumen de la farmacia · {rows.length} productos · {empty} agotados</summary>
    <dl>{metrics.map(([label, n]) => <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
    <p className="muted">Inventario completo a precio de venta. Reservas de todo el historial, contadas por grupo.</p>
    {groups ? <div className="inv-charts">
      {chart('Reservas creadas por día', days.map(d => [d.label, d.total]))}
      {chart('Productos más solicitados (unidades)', [...top].sort((a,b) => b[1]-a[1]).slice(0,5))}
    </div> : <p>Estadísticas de reservas no disponibles.</p>}
    <small>Los gráficos incluyen las solicitudes que después se cancelaron o caducaron.</small>
  </details>;
}
