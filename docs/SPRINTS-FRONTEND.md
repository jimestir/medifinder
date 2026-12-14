# Plan de sprints — Frontend (Stock for PYMEs)

Continuación del plan backend. El frontend se construye **después** de que existan
los endpoints que consume. Stack: **React + Vite + TypeScript + React Router**.

## Estado actual

- **Sprint 9 — Fundaciones y autenticación** ✅ (registro/login con sesión
  persistente vía `GET /api/auth/me`, `ProtectedRoute` por rol y `Layout` con
  navegación según rol. El tema/diseño base ya es el definitivo: topbar sticky,
  cards, botones, tablas y badges en `apps/web/src/index.css`. El registro
  público solo crea cuentas de cliente; las de farmacia las crea el administrador).
- **Sprint 10 — Home, buscador y comparador** ✅ (buscador y tabla comparativa en
  `HomePage` pública, filtros por producto/categoría/CP y orden por precio,
  carrito multi-farmacia con persistencia y `CartPage` mínima; el mapa y la
  confirmación de reservas quedan para los sprints 11 y 12).
- **Sprint 11 — Farmacias y mapa** ✅ (página pública `/pharmacies` con filtro
  por CP, listado y mapa sincronizados, ficha de detalle con Leaflet/OpenStreetMap
  y enlace al comparador filtrado; el comparador incorpora el toggle Tabla/Mapa).
- **Sprint 12 — Carrito y reservas** ✅ (checkout por farmacia, página
  `/reservations` con cuenta atrás de 30 min, cancelación total/parcial y
  recogida total/parcial para farmacia y admin).
- **Sprint 13 — Panel de farmacia** ✅ (inventario propio con resaltado de stock
  bajo y panel de actividad en vivo por SSE, ambos protegidos por rol `PHARMACY`).
- **Sprint 14 — Admin, QA y despliegue** 🟡 en curso (moderación de farmacias,
  alta de cuentas `PHARMACY`, guía de QA manual, configuración de Amplify y build
  de producción listos; falta la validación del despliegue efectivo).

## Requisitos previos

- Backend con auth, catálogo, inventario, búsqueda, reservas y eventos (Sprints 2–6).
- Contrato API en `docs/openapi.yaml`.
- Variables: `VITE_API_URL` (p. ej. `http://localhost:3000`).

## Estructura objetivo

```
apps/web/
├── src/
│   ├── main.tsx
│   ├── App.tsx                 # rutas
│   ├── lib/
│   │   ├── api.ts              # cliente fetch + token
│   │   └── auth-storage.ts     # persistencia del JWT
│   ├── context/
│   │   ├── AuthContext.tsx
│   │   └── CartContext.tsx
│   ├── components/
│   │   ├── Layout.tsx
│   │   ├── ProtectedRoute.tsx
│   │   ├── PharmacyMap.tsx
│   │   └── PharmacyDetailModal.tsx
│   └── pages/
│       ├── HomePage.tsx
│       ├── PharmaciesPage.tsx
│       ├── CartPage.tsx
│       ├── ReservationsPage.tsx
│       ├── LoginPage.tsx
│       ├── RegisterPage.tsx
│       ├── InventoryPage.tsx
│       ├── LivePage.tsx
│       └── AdminPharmaciesPage.tsx

```

---

## Sprint 9 — Fundaciones y autenticación ✅

**Objetivo:** app navegable con login/registro y sesión persistente.

**Tareas:**
- Crear `apps/web` con Vite + React + TypeScript (workspace `@stock-pymes/web`).
- Instalar `react-router-dom`.
- `lib/api.ts`: wrapper de `fetch` que añade `Authorization: Bearer <token>` y normaliza errores.
- `lib/auth-storage.ts`: guardar/leer/borrar el JWT (localStorage).
- `AuthContext`: estado `user`, `login`, `logout`, `loading`.
- Páginas `LoginPage` y `RegisterPage` conectadas a `POST /api/auth/login` y `/register`.
  `RegisterPage` solo crea cuentas `CLIENT`: se retiró el selector «Tipo de cuenta» y el
  campo del UUID de la farmacia, porque permitía vincularse a una farmacia ajena
  (incidencia de seguridad detectada en las pruebas). Muestra un aviso indicando que las
  cuentas de farmacia las crea el administrador.
- `Layout` con navegación según rol; `ProtectedRoute` por rol.
- Configurar CORS en backend para el origen del frontend.
- Tema/diseño base definitivo en `apps/web/src/index.css` (variables CSS, topbar
  sticky, cards, botones, tablas, badges, alertas y responsive), con `Layout`,
  `HomePage`, `LoginPage` y `RegisterPage` ya maquetados con esas clases.

**API usada:** `POST /api/auth/register`, `POST /api/auth/login`.

**Criterio de hecho:** ✅ verificado — registro (de clientes) y login funcionan; al
recargar se mantiene la sesión; las rutas protegidas redirigen a login; `npm run build`
y `npm run lint` en `apps/web` sin errores (quedan avisos de oxlint sobre `setState`
en efectos).

---

## Sprint 10 — Home, buscador y comparador ✅

**Objetivo:** buscar productos y comparar precios entre farmacias.

**Tareas:** ✅ implementado
- `HomePage` (`/`, pública): hero, formulario `filters filters-extended`
  (producto, categoría, CP y orden por precio) y tabla comparativa
  **Producto | Farmacia | CP | Stock | Precio | Acción**.
- El filtro de categoría usa los nombres que ahora devuelve `GET /api/products`
  en `category { id, name }`; no hizo falta un endpoint nuevo.
- Orden `price_asc` / `price_desc` contra `GET /api/search`.
- Estados de carga, vacío y error con avisos `alert`.
- `CartContext` multi-farmacia (`byPharmacy`) con persistencia en `localStorage`
  (`stockpymes.cart.v1`); el botón "Al carrito" añade 1 unidad.
- Solo `CLIENT` puede añadir; los productos con receta o sin stock muestran su
  badge y el botón queda deshabilitado (también se avisa al cerrar sesión).
- `CartPage` mínima (`/cart`, solo `CLIENT`): líneas agrupadas por farmacia,
  cantidades acotadas al stock, subtotal y total. La confirmación de la reserva
  llega en el Sprint 12.

**API usada:** `GET /api/search`, `GET /api/products`.

**Criterio de hecho:** ✅ verificado (2026-12-10) — la búsqueda con filtros
devuelve filas comparativas ordenadas por precio; el carrito agrupa por farmacia,
persiste al recargar y solo lo usa `CLIENT`; `npm run build:web` y
`npm run lint:web` terminan sin errores (quedan avisos de Oxlint).

---

## Sprint 11 — Farmacias y mapa ✅

**Objetivo:** localizar farmacias y ver su detalle.

**Tareas:**
- `PharmaciesPage`: listado público filtrable por CP, con estados de carga, vacío y error.
- `PharmaciesMap` con **Leaflet + OpenStreetMap**: un marcador por farmacia y
  sincronización de la selección lista ↔ mapa.
- `PharmacyDetailModal`: imagen, descripción, dirección, teléfonos, coordenadas,
  mapa y acción "Ver stock en el comparador".
- `SearchMap` en `HomePage` con toggle Tabla/Mapa.
- `GET /api/pharmacies` admite `cp`; el modelo `Pharmacy` incorpora
  `description` e `imageUrl`.

**API usada:** `GET /api/pharmacies?status=APPROVED&cp=...`, `GET /api/search?pharmacyId=...`.

**Criterio de hecho:** el mapa muestra marcadores; al pulsar una farmacia se ve su
detalle y "Ver stock" abre el comparador con esa farmacia preseleccionada.

---

## Sprint 12 — Carrito y reservas ✅

**Objetivo:** completar el flujo ROPO (reservar y recoger en tienda).

**Tareas:**
- `CartPage`: checkout por farmacia con `POST /api/reservations/groups`, vaciado
  del grupo reservado, redirección a reservas y aviso del TTL de 30 minutos.
- `ReservationsPage`: tarjetas por grupo con estado traducido, cuenta atrás en
  vivo, datos del cliente para farmacia/admin y refresco silencioso cada minuto.
- CLIENT: cancelación total y por líneas seleccionadas.
- PHARMACY/ADMIN: recogida total y parcial; las líneas no recogidas vuelven al stock.
- Errores de negocio (409/404) traducidos a mensajes accionables.

**API usada:** `GET/POST /api/reservations/groups`,
`POST /api/reservations/groups/:id/cancel`, `POST /api/reservations/groups/:id/pickup`.

**Criterio de hecho:** se puede reservar, ver la cuenta atrás, cancelar total o
parcialmente y registrar la recogida desde la farmacia.

---

## Sprint 13 — Panel de farmacia ✅

**Objetivo:** que la farmacia gestione stock y vea actividad en vivo.

**Tareas:**
- `InventoryPage`: tabla producto | EAN | stock | precio | acciones; alta/edición vía `PUT /api/inventory`.
- Resaltado de **stock bajo**.
- `LivePage`: consumo de `GET /api/events/pharmacy` (SSE) y log de eventos.
- `ProtectedRoute` para rol `PHARMACY`.

**API usada:** `GET/PUT /api/inventory`, `GET /api/products`, `GET /api/events/pharmacy`.

**Criterio de hecho:** ✅ verificado (2026-12-10) — el inventario y el panel en vivo
están integrados en `apps/web/src/pages/InventoryPage.tsx` y
`apps/web/src/pages/LivePage.tsx`; las rutas `/inventory` y `/live` solo admiten
rol `PHARMACY` y `npm run build:web` / `npm run lint:web` terminan sin errores
(quedan avisos de Oxlint sobre `setState` en efectos).

---

## Sprint 14 — Admin, QA y despliegue 🟡

**Objetivo:** moderación de farmacias y puesta en producción.

**Tareas:**
- ✅ `AdminPharmaciesPage`: listado con filtro por estado, alta de farmacia y
  cambio de estado (`PENDING`/`APPROVED`/`REJECTED`).
- ✅ Alta de cuentas de farmacia desde `AdminPharmaciesPage`: formulario
  (farmacia, nombre, email, contraseña y teléfono opcional) que llama a
  `POST /api/pharmacies/:id/users`. Es la única vía para crear usuarios
  `PHARMACY`.
- ✅ QA manual documentado en `docs/FRONTEND-QA.md` (5 flujos).
- ⏳ QA manual de los 5 flujos; responsive y accesibilidad básica.
- ⏳ Manejo global de errores y estados de carga (las páginas ya gestionan
  `loading`/`error` localmente; falta un tratamiento común).
- ✅ Build de producción verificado (`npm run build:web`, 2026-12-10) y
  `amplify.yml` configurado para React Router (rewrite SPA a `/index.html`).
- ⏳ Deploy en **AWS Amplify** + **Render** ya realizado; falta validar los flujos
  en producción (con `VITE_API_URL` en Amplify y `CORS_ORIGIN` en Render).

**API usada:** `GET/POST/PATCH /api/pharmacies` y `POST /api/pharmacies/:id/users` (rol ADMIN).

**Criterio de hecho:** build sin errores ✅; app desplegada ⏳; los flujos
principales funcionan en producción ⏳.

---

## Convenciones transversales

- **Cliente API único** (`lib/api.ts`): un solo sitio para token, base URL y errores.
- **Estados explícitos** en cada vista: `loading`, `error`, `empty`, `data`.
- **Rutas protegidas** por rol, no solo por sesión.
- **Tipos compartidos** en `packages/shared` cuando se repitan entre API y web.
- **Componentes pequeños** y reutilizables; lógica de datos en contextos/hooks.
- **Nombres de rama:** `feature/web-auth`, `feature/web-search`, etc.

## Dependencias entre sprints

```
Sprint 9 (auth) ─▶ Sprint 10 (búsqueda) ─▶ Sprint 12 (reservas)
                        └─▶ Sprint 11 (mapa) ─┘
Sprint 13 (panel farmacia) depende de Sprint 3 (inventario) + Sprint 6 (SSE)
Sprint 14 (admin/deploy) al final
```

## Definition of Done (cada sprint)

- Build y lint sin errores.
- Flujo principal probado a mano.
- Manejo de carga, vacío y error.
- Responsive básico.
- Commit en inglés y merge a `develop`.
