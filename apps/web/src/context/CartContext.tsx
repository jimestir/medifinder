import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { CartItem, SearchResultRow } from '../types';

const STORAGE_KEY = 'stockpymes.cart.v1';

interface CartContextValue {
  items: CartItem[];
  count: number;
  addItem: (row: SearchResultRow, quantity?: number) => void;
  setQuantity: (pharmacyId: string, productId: string, quantity: number) => void;
  removeItem: (pharmacyId: string, productId: string) => void;
  clearPharmacy: (pharmacyId: string) => void;
  clearAll: () => void;
  refreshOffer: (pharmacyId: string, offer: Pick<CartItem,'productId'|'price'|'stock'>) => void;
  byPharmacy: Map<string, CartItem[]>;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

function loadCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as CartItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(loadCart);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const addItem = useCallback((row: SearchResultRow, quantity = 1) => {
    setItems((prev) => {
      const index = prev.findIndex(
        (item) => item.pharmacyId === row.pharmacyId && item.productId === row.productId,
      );
      if (index >= 0) {
        const next = [...prev];
        const current = next[index];
        const qty = Math.min(row.stock, current.quantity + quantity);
        next[index] = { ...current, quantity: qty, stock: row.stock, price: row.price };
        return next;
      }
      return [
        ...prev,
        {
          pharmacyId: row.pharmacyId,
          pharmacyName: row.pharmacyName,
          productId: row.productId,
          productName: row.productName,
          price: row.price,
          stock: row.stock,
          quantity: Math.min(row.stock, Math.max(1, quantity)),
          cp: row.cp,
        },
      ];
    });
  }, []);

  const setQuantity = useCallback((pharmacyId: string, productId: string, quantity: number) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.pharmacyId !== pharmacyId || item.productId !== productId) {
            return item;
          }
          if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > item.stock) return item;
          return { ...item, quantity };
        }),
    );
  }, []);

  const removeItem = useCallback((pharmacyId: string, productId: string) => {
    setItems((prev) =>
      prev.filter((item) => !(item.pharmacyId === pharmacyId && item.productId === productId)),
    );
  }, []);

  const clearPharmacy = useCallback((pharmacyId: string) => {
    setItems((prev) => prev.filter((item) => item.pharmacyId !== pharmacyId));
  }, []);

  const refreshOffer = useCallback((pharmacyId: string, offer: Pick<CartItem,'productId'|'price'|'stock'>) => {
    setItems(prev => prev.map(item => item.pharmacyId === pharmacyId && item.productId === offer.productId
      ? { ...item, price: offer.price, stock: offer.stock } : item));
  }, []);
  const clearAll = useCallback(() => setItems([]), []);

  const byPharmacy = useMemo(() => {
    const map = new Map<string, CartItem[]>();
    for (const item of items) {
      const list = map.get(item.pharmacyId) ?? [];
      list.push(item);
      map.set(item.pharmacyId, list);
    }
    return map;
  }, [items]);

  const value = useMemo(
    () => ({
      items,
      count: items.reduce((sum, item) => sum + item.quantity, 0),
      addItem,
      setQuantity,
      removeItem,
      clearPharmacy,
      clearAll, refreshOffer,
      byPharmacy,
    }),
    [items, addItem, setQuantity, removeItem, clearPharmacy, clearAll, refreshOffer, byPharmacy],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart debe usarse dentro de <CartProvider>');
  }
  return context;
}
