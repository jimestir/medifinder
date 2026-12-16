import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SearchMap } from '../components/SearchMap';
import { ProductSearch } from '../components/ProductSearch';
import { stockBadge } from '../lib/stock';
import { InventoryUpdate } from '../components/InventoryUpdate';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { ApiError, apiFetch } from '../lib/api';
import type { Category, Pharmacy, Product, SearchResultRow } from '../types';

type Sort = 'price_asc' | 'price_desc';
const PAGE_SIZE = 20;

type SearchFilters = {
  q: string;
  cp: string;
  categoryId: string;
  pharmacyId: string;
  sort: Sort;
};

export default function HomePage() {
  const { user } = useAuth();
  const { addItem, items } = useCart();
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [cp, setCp] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [pharmacyId, setPharmacyId] = useState('');
  const [sort, setSort] = useState<Sort>('price_asc');
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [rows, setRows] = useState<SearchResultRow[]>([]);
  const [nextPage, setNextPage] = useState<{ filters: SearchFilters; offset: number } | null>(null);
  const latestRequest = useRef(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [view, setView] = useState<'table' | 'map'>('table');

  const isClient = user?.role === 'CLIENT';
  const canReserve = useMemo(() => user?.role === 'CLIENT', [user]);

  // Cantidad de cada producto/farmacia que ya está en el carrito. Se usa solo
  // para mostrar el stock disponible de forma visual; el stock real no cambia
  // hasta que se crea la reserva.
  const cartQuantities = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(`${item.pharmacyId}:${item.productId}`, item.quantity);
    }
    return map;
  }, [items]);

  const runSearch = useCallback(async (filters: SearchFilters, offset = 0) => {
    const request = ++latestRequest.current;
    if (offset === 0) setNextPage(null);
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const params = new URLSearchParams();
      if (filters.q.trim()) params.set('q', filters.q.trim());
      if (filters.cp.trim()) params.set('cp', filters.cp.trim());
      if (filters.categoryId) params.set('categoryId', filters.categoryId);
      if (filters.pharmacyId) params.set('pharmacyId', filters.pharmacyId);
      params.set('sort', filters.sort);
      // Una fila adicional permite detectar si queda otra página.
      params.set('limit', String(PAGE_SIZE + 1));
      // Mientras se actualiza la API, una versión anterior puede incluir agotados.
      const page: SearchResultRow[] = [];
      let cursor = offset;
      let more = false;
      while (true) {
        params.set('offset', String(cursor));
        const data = await apiFetch<SearchResultRow[]>('/api/search?' + params.toString());
        if (request !== latestRequest.current) return;
        if (!Array.isArray(data)) throw new Error('Invalid search response');
        for (const row of data) {
          if (row.stock > 0) {
            if (page.length === PAGE_SIZE) {
              more = true;
              break;
            }
            page.push(row);
          }
          cursor++;
        }
        if (more || data.length <= PAGE_SIZE) break;
      }
      setRows(previous => {
        if (offset === 0) return page;
        const offers = new Map<string, SearchResultRow>();
        for (const row of [...previous, ...page]) {
          offers.set(`${row.pharmacyId}:${row.productId}`, row);
        }
        return Array.from(offers.values());
      });
      setNextPage(more ? { filters, offset: cursor } : null);
      if (offset === 0 && page.length === 0) {
        setMessage('No encontramos ofertas. Prueba con otro producto o limpia los filtros.');
      }
    } catch (cause) {
      if (request !== latestRequest.current) return;
      if (offset === 0) setRows([]);
      if (cause instanceof ApiError) setError(cause.message);
      else if (cause instanceof TypeError) {
        setError('No se pudo conectar con el buscador. Comprueba la conexión y vuelve a intentarlo.');
      } else {
        setError('El buscador devolvió una respuesta inesperada. Vuelve a intentarlo en unos instantes.');
      }
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    apiFetch<Product[]>('/api/products')
      .then((products) => {
        setProducts(products);
        const unique = new Map<string, Category>();
        for (const product of products) {
          if (product.category) {
            unique.set(product.category.id, product.category);
          }
        }
        setCategories([...unique.values()].sort((a, b) => a.name.localeCompare(b.name)));
      })
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    apiFetch<Pharmacy[]>('/api/pharmacies?status=APPROVED')
      .then(setPharmacies)
      .catch(() => setPharmacies([]));
  }, []);

  // Permite llegar al comparador con filtros en la URL, por ejemplo desde el
  // botón "Ver stock" de la ficha de una farmacia (/?pharmacyId=...).
  useEffect(() => {
    const initial: SearchFilters = {
      q: searchParams.get('q') ?? '',
      cp: searchParams.get('cp') ?? '',
      categoryId: searchParams.get('categoryId') ?? '',
      pharmacyId: searchParams.get('pharmacyId') ?? '',
      sort: searchParams.get('sort') === 'price_desc' ? 'price_desc' : 'price_asc'
    };

    setQ(initial.q);
    setCp(initial.cp);
    setCategoryId(initial.categoryId);
    setPharmacyId(initial.pharmacyId);
    setSort(initial.sort);

    const hasFilters =
      initial.q || initial.cp || initial.categoryId || initial.pharmacyId;
    if (hasFilters) {
      void runSearch(initial);
    }
    // Se aplica al montar y cuando cambian los parámetros de la URL.
  }, [searchParams, runSearch]);

  const onSearch = (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    void runSearch({ q, cp, categoryId, pharmacyId, sort });
  };

  const clearFilters = () => {
    const defaults: SearchFilters = {
      q: '', cp: '', categoryId: '', pharmacyId: '', sort: 'price_asc'
    };
    setQ(defaults.q);
    setCp(defaults.cp);
    setCategoryId(defaults.categoryId);
    setPharmacyId(defaults.pharmacyId);
    setSort(defaults.sort);
    const params = new URLSearchParams(searchParams);
    for (const key of Object.keys(defaults)) params.delete(key);
    if (params.size !== searchParams.size) setSearchParams(params, { replace: true });
    void runSearch(defaults);
  };

  const addToCart = (row: SearchResultRow) => {
    if (!isClient) {
      setError('Debes iniciar sesión como cliente para añadir al carrito.');
      return;
    }
    if (row.stock < 1) {
      setError('No hay stock disponible en esa farmacia.');
      return;
    }
    if (row.requiresPrescription) {
      setError('Este producto requiere receta y no se puede reservar.');
      return;
    }
    const inCart = cartQuantities.get(`${row.pharmacyId}:${row.productId}`) ?? 0;
    if (row.stock - inCart < 1) {
      setError('Ya tienes en el carrito todo el stock disponible en esa farmacia.');
      return;
    }
    setError(null);
    addItem(row, 1);
    setMessage(`Añadido al carrito: ${row.productName} (${row.pharmacyName}).`);
  };

  return (
    <section className="stack">
      <div className="hero">
        <div>
          <p className="eyebrow">ROPO · Research Online, Purchase Offline</p>
          <h1>Compara stock y precios de farmacias locales</h1>
          <p className="muted">
            Busca por producto o código postal, ordena por precio y añade al carrito lo que
            quieras recoger en la farmacia.
          </p>
        </div>
        {!user && (
          <div className="hero-actions">
            <Link className="btn" to="/login">
              Entrar
            </Link>
            <Link className="btn ghost" to="/register">
              Crear cuenta
            </Link>
          </div>
        )}
      </div>

      <form className="card filters filters-extended" onSubmit={onSearch}>
        <ProductSearch products={products} categoryId={categoryId} value={q} onChange={setQ}
          onSelect={name => {
            setQ(name);
            void runSearch({ q: name, cp, categoryId, pharmacyId, sort });
          }}
        />
        <label>
          Categoría
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">Todas las categorías</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Farmacia
          <select value={pharmacyId} onChange={(event) => setPharmacyId(event.target.value)}>
            <option value="">Todas las farmacias</option>
            {pharmacies.map((pharmacy) => (
              <option key={pharmacy.id} value={pharmacy.id}>
                {pharmacy.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Código postal
          <input value={cp} onChange={(event) => setCp(event.target.value)} placeholder="28013" />
        </label>
        <label>
          Orden precio
          <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
            <option value="price_asc">Menor a mayor</option>
            <option value="price_desc">Mayor a menor</option>
          </select>
        </label>
        <div className="search-actions">
          <button className="btn" type="submit" disabled={loading}>
            {loading ? 'Buscando…' : 'Comparar'}
          </button>
          <button className="btn ghost" type="button" disabled={loading} onClick={clearFilters}>
            Limpiar filtros
          </button>
        </div>
      </form>

      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className={rows.length ? 'alert ok' : 'muted'} role="status">
          {message}
        </div>
      )}

      {!user && (
        <p className="muted">
          Puedes comparar precios sin iniciar sesión. Para añadir productos al carrito necesitas
          una cuenta de cliente.
        </p>
      )}
      {user && !canReserve && (
        <p className="muted">El carrito solo está disponible para cuentas de cliente.</p>
      )}

      {rows.length > 0 && (
        <div className="view-toggle">
          <button
            type="button"
            className={`btn small ${view === 'table' ? '' : 'ghost'}`}
            onClick={() => setView('table')}
          >
            Tabla
          </button>
          <button
            type="button"
            className={`btn small ${view === 'map' ? '' : 'ghost'}`}
            onClick={() => setView('map')}
          >
            Mapa
          </button>
        </div>
      )}

      {view === 'map' && rows.length > 0 ? (
        <SearchMap
          rows={rows}
          canReserve={canReserve}
          onReserve={addToCart}
          cartQuantities={cartQuantities}
        />
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Farmacia</th>
                <th>CP</th>
                <th>Stock</th>
                <th>Precio</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const inCart = cartQuantities.get(`${row.pharmacyId}:${row.productId}`) ?? 0;
                const available = Math.max(0, row.stock - inCart);
                const badge = stockBadge(row.stock);
                const title = row.requiresPrescription
                  ? 'Este producto requiere receta'
                  : !canReserve
                    ? 'Solo los clientes pueden añadir al carrito'
                    : available < 1
                      ? inCart > 0
                        ? 'Ya tienes todo el stock disponible en el carrito'
                        : 'Sin stock en esta farmacia'
                      : undefined;

                return (
                  <tr key={`${row.pharmacyId}-${row.productId}`}>
                    <td>
                      {row.productName}
                      {row.requiresPrescription && (
                        <span className="badge warn badge-inline">Requiere receta</span>
                      )}
                    </td>
                    <td>
                      {row.pharmacyName}
                      <InventoryUpdate updatedAt={row.updatedAt} />
                    </td>
                    <td>{row.cp}</td>
                    <td>
                      <span className={`badge ${badge.tone}`}>{badge.text}</span>
                      {inCart > 0 && (
                        <span className="stock-note">{inCart} en tu carrito · Puedes añadir {available} más</span>
                      )}
                    </td>
                    <td>
                      {row.price.toFixed(2)} €
                      {row.bestPrice && <span className="badge ok badge-inline">Mejor precio</span>}
                      {!!row.savings && <div><small>Ahorras {row.savings.toFixed(2).replace('.', ',')} € frente a la oferta más cara con stock de esta búsqueda.</small></div>}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn small"
                        disabled={available < 1 || row.requiresPrescription || !canReserve}
                        title={title}
                        onClick={() => addToCart(row)}
                      >
                        Al carrito
                      </button>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && !loading && !error && !message && (
                <tr>
                  <td colSpan={6} className="muted center">
                    Ejecuta una búsqueda para comparar stock y precios entre farmacias.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > 0 && (
        <div className="view-toggle">
          <span role="status">{rows.length === 1 ? '1 oferta' : `${rows.length} ofertas`}</span>
          {nextPage && (
            <button
              type="button"
              className="btn small"
              disabled={loading}
              onClick={() => runSearch(nextPage.filters, nextPage.offset)}
            >
              {loading ? 'Cargando…' : 'Ver más'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
