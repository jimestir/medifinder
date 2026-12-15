import { useId, useMemo, useState } from 'react';
import type { Product } from '../types';
import { suggestProducts } from '../lib/suggestions';
import './ProductSearch.css';

type Props = {
  products: Product[];
  categoryId: string;
  value: string;
  onChange: (value: string) => void;
  onSelect: (name: string) => void;
};

export function ProductSearch({ products, categoryId, value, onChange, onSelect }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const names = useMemo(() => suggestProducts(products, value, categoryId), [products, value, categoryId]);
  const visible = open && names.length > 0;

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function select(name: string) {
    close();
    onSelect(name);
  }

  return (
    <div className="product-search">
      <label htmlFor={id}>Producto</label>
      <input id={id} role="combobox" autoComplete="off" aria-autocomplete="list"
        aria-expanded={visible} aria-controls={visible ? id + '-list' : undefined}
        aria-activedescendant={visible && names[active] ? id + '-' + active : undefined}
        placeholder="Ej. vitamina, protector solar…" value={value}
        onFocus={() => setOpen(true)} onBlur={close}
        onChange={event => {
          onChange(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') {
            close();
          } else if (event.key === 'Enter') {
            if (visible && names[active]) {
              event.preventDefault();
              select(names[active]);
            } else close();
          } else if (names.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setOpen(true);
            setActive(event.key === 'ArrowDown' ? (active + 1) % names.length :
              active <= 0 ? names.length - 1 : active - 1);
          }
        }}
      />
      {visible && (
        <ul id={id + '-list'} role="listbox" aria-label="Productos sugeridos">
          {names.map((name, index) => (
            <li key={name} id={id + '-' + index} role="option" aria-selected={active === index}
              onMouseDown={event => event.preventDefault()} onClick={() => select(name)}>
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
