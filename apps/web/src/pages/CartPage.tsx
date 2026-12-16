import { useState } from 'react';
import { ApiError } from '../lib/api';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { createReservationGroup, reservationErrorMessage } from '../lib/reservations';
import { parseQuantity } from '../lib/quantity';
import type { CartItem } from '../types';

function QuantityField({ item, busy }: { item: CartItem; busy: boolean }) {
  const { setQuantity } = useCart();
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  function commit() {
    if (draft === null) return;
    const quantity = parseQuantity(draft, item.stock);
    setInvalid(quantity === null);
    setDraft(null);
    if (quantity !== null) setQuantity(item.pharmacyId, item.productId, quantity);
  }

  return (
    <>
      <input
        className="qty-input"
        aria-label={`Cantidad de ${item.productName} en ${item.pharmacyName}`}
        type="number" min={1} max={item.stock} step={1}
        value={draft ?? item.quantity}
        disabled={busy || item.stock === 0}
        onChange={event => {
          setInvalid(false);
          setDraft(event.target.value);
        }}
        onBlur={commit}
        onKeyDown={event => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') {
            setDraft(null);
            setInvalid(false);
          }
        }}
      />
      <span className="muted qty-stock">/ {item.stock}</span>
      {item.stock < item.quantity && <small className="quantity-error">
        {item.stock ? 'Reduce la cantidad antes de reservar.' : 'Producto agotado. Retíralo del carrito.'}
      </small>}
      {invalid && (
        <small role="alert" className="quantity-error">
          Introduce un número entero entre 1 y {item.stock}. Se mantiene la cantidad anterior.
        </small>
      )}
    </>
  );
}

export default function CartPage() {
  const { user } = useAuth();
  const { byPharmacy, removeItem, clearPharmacy, clearAll, count, refreshOffer } = useCart();
  const [error, setError] = useState<string | null>(null);
  const [busyPharmacy, setBusyPharmacy] = useState<string | null>(null);
  const navigate = useNavigate();

  if (user?.role !== 'CLIENT') {
    return (
      <section className="stack">
        <h1>Carrito</h1>
        <p className="muted">Debes iniciar sesión como cliente para usar el carrito.</p>
        <Link className="btn" to="/login">
          Entrar
        </Link>
      </section>
    );
  }

  const checkout = async (pharmacyId: string) => {
    const list = byPharmacy.get(pharmacyId) ?? [];
    if (list.length === 0) {
      return;
    }

    setError(null);
    setBusyPharmacy(pharmacyId);
    try {
      const group = await createReservationGroup({
        pharmacyId,
        items: list.map((item) => ({
          productId: item.productId,
          quantity: item.quantity, expectedPrice: item.price
        }))
      });
      const name = group.pharmacyName ?? list[0]?.pharmacyName ?? 'la farmacia';
      clearPharmacy(pharmacyId);
      navigate('/reservations', {
        state: {
          message: `Reserva creada en ${name} (${group.itemCount} artículo${
            group.itemCount === 1 ? '' : 's'
          }). Tienes 30 minutos para recogerla.`
        }
      });
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409 && cause.offer) {
        const offer = cause.offer;
        const item = list.find(i => i.productId === offer.productId);
        if (item) {
          const money = (n: number) => n.toFixed(2).replace('.', ',') + ' €';
          const price = item.price !== offer.price ? 'El precio ha cambiado de ' + money(item.price) + ' a ' + money(offer.price) + '. ' : '';
          refreshOffer(pharmacyId, offer);
          setError(item.productName + ' · ' + price + 'Unidades disponibles: ' + offer.stock +
            '. No se ha reservado nada. Revisa el carrito antes de volver a reservar.');
          return;
        }
      }
      setError(reservationErrorMessage(cause, 'No se pudo crear la reserva.'));
    } finally {
      setBusyPharmacy(null);
    }
  };

  return (
    <section className="stack">
      <div className="hero">
        <div>
          <p className="eyebrow">Carrito</p>
          <h1>Tu carrito</h1>
          <p className="muted">
            Ajusta las cantidades y reserva por farmacia. Cada farmacia genera un conjunto de
            recogida independiente que caduca a los 30 minutos.
          </p>
        </div>
        {count > 0 && (
          <button type="button" className="btn ghost" onClick={clearAll}>
            Vaciar todo
          </button>
        )}
      </div>

      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}

      {count === 0 ? (
        <div className="card">
          <p className="muted center">El carrito está vacío.</p>
          <p className="center">
            <Link to="/">Ir al comparador</Link>
          </p>
        </div>
      ) : (
        [...byPharmacy.entries()].map(([pharmacyId, list]) => {
          const name = list[0]?.pharmacyName ?? pharmacyId.slice(0, 8);
          const total = list.reduce((sum, item) => sum + item.price * item.quantity, 0);
          const busy = busyPharmacy === pharmacyId;
          return (
            <div key={pharmacyId} className="card stack">
              <div className="cart-group-head">
                <div>
                  <h2>{name}</h2>
                  <p className="muted">
                    {list.length} producto{list.length === 1 ? '' : 's'} · CP {list[0]?.cp ?? '—'}
                  </p>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => clearPharmacy(pharmacyId)}
                    disabled={busy}
                  >
                    Vaciar
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={!!busyPharmacy || list.some(i => i.quantity > i.stock)}
                    onClick={() => void checkout(pharmacyId)}
                  >
                    {busy ? 'Reservando…' : 'Reservar conjunto'}
                  </button>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th>Precio</th>
                      <th>Cant.</th>
                      <th>Subtotal</th>
                      <th aria-label="Acciones" />
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((item) => (
                      <tr key={`${item.pharmacyId}-${item.productId}`}>
                        <td>{item.productName}</td>
                        <td>{item.price.toFixed(2)} €</td>
                        <td>
                          <QuantityField item={item} busy={busy} />
                        </td>
                        <td>{(item.price * item.quantity).toFixed(2)} €</td>
                        <td>
                          <button
                            type="button"
                            className="btn small ghost danger-text"
                            onClick={() => removeItem(item.pharmacyId, item.productId)}
                            disabled={busy}
                          >
                            Quitar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="cart-total">
                Total estimado: <strong>{total.toFixed(2)} €</strong>
              </p>
              <p className="muted cart-note">
                La reserva caduca a los 30 minutos. Podrás recogerla en la farmacia o cancelarla
                desde “Mis reservas”.
              </p>
            </div>
          );
        })
      )}
    </section>
  );
}
