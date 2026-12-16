import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePharmacyEvents } from '../hooks/usePharmacyEvents';
import { inventoryCsv } from '../lib/panel';
import { listReservationGroups } from '../lib/reservations';
import InventorySummary from '../components/InventorySummary';
import type { ReservationGroup } from '../types';
import { ApiError, apiFetch } from '../lib/api';
import { inventoryDraft, visibleInventory, type StockFilter, type InventoryOrder } from '../lib/inventory';
import { LOW_STOCK_LIMIT, stockBadge } from '../lib/stock';
import type { InventoryItem, Product } from '../types';
import './InventoryPage.css';

const empty = inventoryDraft('', []);
const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

export default function InventoryPage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [groups, setGroups] = useState<ReservationGroup[] | null>(null);
  const [syncError, setSyncError] = useState(false);
  const revision = useRef(0);
  const refresh = useCallback(async () => {
    const ticket = ++revision.current;
    const [items, reservations] = await Promise.allSettled([
      apiFetch<InventoryItem[]>('/api/inventory'), listReservationGroups()
    ]);
    if (ticket !== revision.current) return;
    if (items.status === 'fulfilled') setInventory(items.value);
    setSyncError(items.status === 'rejected' || reservations.status === 'rejected');
    setGroups(reservations.status === 'fulfilled' ? reservations.value : null);
  }, []);
  const { state, reconnect } = usePharmacyEvents(true, refresh, refresh);
  useEffect(() => {
    const timer = setInterval(refresh, state === 'open' ? 60000 : 15000);
    return () => clearInterval(timer);
  }, [state, refresh]);
  const [products, setProducts] = useState<Product[]>([]);
  const [editor, setEditor] = useState(empty);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StockFilter>('all');
  const [order, setOrder] = useState<InventoryOrder>('recent');
  const [descending, setDescending] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [rejected, setConflict] = useState(false);
  const [message, setMessage] = useState('');
  const form = useRef<HTMLFormElement>(null);

  const productsById = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const rows = useMemo(() => visibleInventory(inventory, productsById, query, filter, order, descending),
    [inventory, productsById, query, filter, order, descending]);
  const initial = inventoryDraft(editor.productId, inventory);
  const conflict = rejected || (!!editor.productId && initial.version !== editor.version && !saving);
  const dirty = initial.stock !== editor.stock || initial.price !== editor.price || conflict;
  function exportRows() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([inventoryCsv(rows, productsById)], { type: 'text/csv;charset=utf-8' }));
    link.download = 'inventario.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const editing = editor.version !== undefined;
  const busy = loading || saving;

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    apiFetch<Product[]>('/api/products', options).then(async catalog => {
      if (controller.signal.aborted) return;
      await refresh();
      if (controller.signal.aborted) return;
      setProducts(catalog);
    }).catch(() => {
      if (!controller.signal.aborted) setError('No se pudo cargar el inventario. Recarga la página para volver a intentarlo.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function selectProduct(productId: string) {
    if (busy) return;
    if (productId === editor.productId && productId) {
      form.current?.scrollIntoView({ block: 'center' });
      return;
    }
    if (dirty && !window.confirm('Tienes cambios sin guardar. ¿Quieres descartarlos?')) return;
    setEditor(inventoryDraft(productId, inventory));
    setMessage('');
    setError('');
    setConflict(false);
    if (productId) form.current?.scrollIntoView({ block: 'center' });
  }

  async function reloadProduct() {
    if (dirty && !window.confirm('¿Sustituir tu borrador por las existencias y el precio actuales?')) return;
    setLoading(true);
    try {
      const current = await apiFetch<InventoryItem[]>('/api/inventory');
      revision.current++;
      setInventory(current);
      setEditor(inventoryDraft(editor.productId, current));
      setConflict(false);
      setError('');
      setMessage('Datos recargados. Revisa las existencias y el precio antes de editar.');
    } catch {
      setError('No se pudo actualizar el inventario. El borrador sigue disponible.');
    } finally {
      setLoading(false);
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || conflict || !editor.productId || !dirty) return;
    const stock = Number(editor.stock);
    const price = Number(editor.price);
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const saved = await apiFetch<InventoryItem>('/api/inventory', {
        method: 'PUT',
        body: JSON.stringify({ productId: editor.productId, stock, price, version: editor.version })
      });
      setInventory(previous => [saved, ...previous.filter(item => item.productId !== saved.productId)]);
      void refresh();
      setEditor(empty);
      const name = productsById.get(saved.productId)?.name ?? 'Producto';
      setMessage(editing ? 'Se han guardado los cambios de «' + name + '».'
        : 'Se ha añadido «' + name + '» al inventario.');
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setConflict(true);
        void refresh();
      } else {
        setError('No se pudo guardar el producto. Comprueba los datos y vuelve a intentarlo.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="stack inventory-page">
      <div className="hero">
        <div>
          <p className="eyebrow">Panel de farmacia</p>
          <h1>Inventario</h1>
          <p className="muted">Selecciona un producto del catálogo para añadirlo o modificar su stock y precio.</p>
        </div>
      </div>
      <div className="row-actions">
        <span className="muted" role="status">{syncError ? 'No se pudieron actualizar todos los datos.'
          : state === 'open' ? 'Actualización en directo' : 'Comprobación cada 15 segundos'}</span>
        <button type="button" className="btn small ghost" onClick={() => {
          if (state !== 'open') reconnect();
          void refresh();
        }}>Actualizar</button>
      </div>
      {!loading && <InventorySummary rows={inventory} groups={groups} />}
      <form className="card stack inventory-editor" ref={form} onSubmit={save}>
        <h2>{editing ? 'Editar producto' : 'Añadir producto'}</h2>
        <div className="inventory-fields">
          <label>
            Producto
            <select value={editor.productId} disabled={busy || !products.length}
              onChange={event => selectProduct(event.target.value)} required>
              <option value="">Selecciona un producto</option>
              {products.map(product => (
                <option key={product.id} value={product.id}>
                  {product.name}{product.ean ? ' · ' + product.ean : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            Stock
            <input type="number" min="0" max="2147483647" step="1" required
              disabled={busy || !editor.productId || conflict} value={editor.stock}
              onChange={event => setEditor({ ...editor, stock: event.target.value })} />
          </label>
          <label>
            Precio (€)
            <input type="number" min="0" max="99999999.99" step="0.01" required
              disabled={busy || !editor.productId || conflict} value={editor.price}
              onChange={event => setEditor({ ...editor, price: event.target.value })} />
          </label>
        </div>
        {conflict && <div className="alert error" role="alert">
          El inventario ha cambiado desde que lo abriste. Tu borrador sigue visible y no se ha guardado.
        </div>}
        {error && <div className="alert error" role="alert">{error}</div>}
        {message && <div className="alert ok" role="status">{message}</div>}
        <div className="row-actions">
          {conflict ? (
            <button type="button" className="btn" disabled={busy} onClick={reloadProduct}>
              Recargar datos actuales
            </button>
          ) : (
            <button className="btn" type="submit" disabled={busy || !dirty || !editor.productId}>
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Añadir al inventario'}
            </button>
          )}
          {editor.productId && (
            <button className="btn ghost" type="button" disabled={busy} onClick={() => selectProduct('')}>
              Cancelar
            </button>
          )}
        </div>
      </form>

      <div className="card stack">
        <div className="inventory-fields inventory-controls">
          <label>
            Buscar producto
            <input type="search" placeholder="Nombre o código EAN" value={query}
              onChange={event => setQuery(event.target.value)} />
          </label>
          <label>
            Existencias
            <select value={filter} onChange={event => setFilter(event.target.value as StockFilter)}>
              <option value="all">Todos</option>
              <option value="available">Con stock</option>
              <option value="low">Últimas unidades (1–{LOW_STOCK_LIMIT})</option>
              <option value="empty">Agotados</option>
            </select>
          </label>
          <label>
            Ordenar por
            <select value={order} onChange={event => {
              setOrder(event.target.value as InventoryOrder);
              setDescending(event.target.value === 'recent');
            }}>
              <option value="recent">Actualización</option>
              <option value="name">Nombre</option>
              <option value="price">Precio</option>
              <option value="stock">Cantidad</option>
            </select>
          </label>
          <button type="button" className="btn ghost" onClick={() => setDescending(!descending)}>
            {descending ? '↓ Descendente' : '↑ Ascendente'}
          </button>
        </div>
        <div className="row-actions">
          <span className="muted" role="status">
            {loading ? 'Cargando inventario…' : rows.length + ' de ' + inventory.length + ' productos'}
          </span>
          <button className="btn small ghost" type="button" onClick={() => {
            setFilter('all');
            setQuery('');
            setOrder('recent');
            setDescending(true);
          }}>Limpiar filtros</button>
          <button type="button" className="btn small ghost" disabled={busy || !rows.length}
            onClick={exportRows}>Exportar CSV ({rows.length})</button>
        </div>
        {!loading && !rows.length && !error && (
          <p className="muted center">{inventory.length ? 'No hay coincidencias. Prueba con otros filtros.'
            : 'Todavía no hay productos en el inventario de esta farmacia.'}</p>
        )}
        {rows.length > 0 && (
          <div className="table-wrap">
            <table aria-label="Inventario de la farmacia">
              <thead>
                <tr>
                  <th>Producto</th><th>EAN</th><th>Stock</th><th>Precio</th>
                  <th>Actualizado</th><th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {rows.map(item => {
                  const product = productsById.get(item.productId);
                  const badge = stockBadge(item.stock);
                  return (
                    <tr key={item.id}>
                      <td>{product?.name ?? item.productId}</td>
                      <td className="mono">{product?.ean ?? '—'}</td>
                      <td><span className={'badge ' + badge.tone}>{badge.text}</span></td>
                      <td>{euros.format(item.price)}</td>
                      <td>{new Date(item.updatedAt).toLocaleString('es-ES')}</td>
                      <td>
                        <button className="btn small ghost" type="button" disabled={busy}
                          aria-label={'Editar ' + (product?.name ?? item.productId)}
                          onClick={() => selectProduct(item.productId)}>Editar</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
