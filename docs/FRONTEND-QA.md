# QA manual del frontend

## Preparación

1. Ejecutar `npm run db:up`, `npm run db:migrate`, `npm run db:seed` y
   `npm run db:demo` (este último crea las cuentas de prueba).
2. Arrancar la API con `npm run dev:api`.
3. En otra terminal, arrancar el frontend con `npm run dev:web`.
4. Abrir `http://localhost:5173`.

## Datos de demo

`npm run db:seed` es idempotente y deja preparados:

- **6 farmacias aprobadas** visibles en el comparador: Central (28001), Barrio
  (28002), La Latina (28005), Salamanca (28006), Chamberí (28010) y Retiro (28028).
- **1 pendiente** (Lavapiés, 28012) y **1 rechazada** (Moncloa, 28008): no salen en
  `/api/search`, pero aparecen en el panel de administración para probar la moderación.
- **10 productos** en 5 categorías, con productos que requieren receta y filas con
  stock 0 (La Latina, Retiro y Salamanca) para comprobar los badges del comparador.
- Volver a ejecutar el seed restablece stock y precios de demo.

## Cuentas de demo

`npm run db:demo` crea o restablece las cuentas de prueba con `upsert` (no
duplica). Es un script **solo para desarrollo**; no debe ejecutarse en producción.

| Rol | Email | Contraseña | Qué probar |
| --- | --- | --- | --- |
| CLIENT | `cliente.demo@example.com` | `secreto123` | Comparador y carrito (misma cuenta que `docs/requests.http`) |
| CLIENT | `maria.garcia@demo.local` | `Demo1234!` | Segunda cuenta, carrito independiente |
| CLIENT | `juan.lopez@demo.local` | `Demo1234!` | Cliente sin teléfono |
| PHARMACY | `farmacia.central@demo.local` | `Demo1234!` | Inventario de Farmacia Central (APPROVED) |
| PHARMACY | `farmacia.latina@demo.local` | `Demo1234!` | Inventario de Farmacia La Latina (APPROVED) |
| PHARMACY | `farmacia.retiro@demo.local` | `Demo1234!` | Inventario de Farmacia Retiro (APPROVED) |
| PHARMACY | `farmacia.lavapies@demo.local` | `Demo1234!` | Farmacia PENDING: entra al panel pero no aparece en el comparador |
| ADMIN | `admin@stockpymes.local` | `Admin1234!` | Moderación de farmacias (se crea con `npm run db:admin`) |

El script asume que `npm run db:seed` ya se ha ejecutado; si falta alguna
farmacia, avisa y omite esa cuenta.

## Flujos a verifica

| Flujo | Resultado esperado |
| --- | --- |
| Público: comparador | En `/` se busca por producto, categoría, farmacia y CP, se ordena por precio y aparecen filas por farmacia con stock y precio. El stock mostrado descuenta las unidades que el cliente ya tiene en su carrito (nota “X en tu carrito”), sin modificar el stock real. El toggle Tabla/Mapa muestra los mismos resultados. En el mapa, el popup del marcador solo indica nombre y CP; al seleccionar un marcador, el panel lateral lista todos los medicamentos de esa farmacia con stock, precio y “Al carrito”. |
| Público: farmacias y mapa | En `/pharmacies` se listan solo farmacias aprobadas; el filtro por CP acota la lista, las tarjetas y los marcadores se sincronizan al seleccionar y la ficha muestra imagen, descripción, contacto, coordenadas y mapa. “Ver stock en el comparador” abre `/` filtrado por esa farmacia. |
| Público: filtro sin resultados | Un CP sin farmacias aprobadas (p. ej. `28008`, Moncloa está rechazada) muestra un aviso de vacío, no un error. |
| Cliente: carrito | Solo `CLIENT` puede pulsar “Al carrito”; los productos sin stock o con receta quedan deshabilitados. El carrito agrupa por farmacia y persiste al recargar; se vacía al cerrar sesión. |
| Cliente: reserva | “Reservar conjunto” crea la reserva de esa farmacia, vacía solo ese grupo del carrito y redirige a `/reservations` con un aviso de 30 minutos. El resto de farmacias permanece en el carrito. |
| Cliente: cuenta atrás | Cada grupo activo muestra “Caduca en mm:ss”. Al ponerse en rojo (<5 min) avisa; al vencer figura como “Expirada” y desaparecen las acciones. |
| Cliente: cancelación parcial | Al seleccionar líneas y pulsar “Cancelar selección”, solo esas pasan a Cancelada y su stock vuelve al comparador; el resto sigue activo. “Cancelar todo” pide confirmación. |
| Farmacia: recogida total y parcial | El usuario PHARMACY ve los datos del cliente y puede “Retirar todo” o seleccionar líneas y “Retirar selección”. Las no seleccionadas quedan como No recogida y devuelven stock. |
| Error de stock (409) | Si otro cliente reserva antes, el segundo recibe un mensaje en español y el carrito no se vacía. |
| Expiración | Tras 30 minutos (o forzando `expires_at` por SQL), el job marca el grupo como Expirada y la vista se actualiza sin recargar manualmente. |
| Cliente: registro e inicio de sesión | La sesión se conserva al recargar y el menú muestra opciones de CLIENT. |
| Farmacia: inventario | Un usuario PHARMACY consulta y actualiza solo el inventario de su farmacia; el stock bajo se resalta. |
| Farmacia: actividad en vivo | La vista En vivo abre un stream autenticado y muestra reservas o cambios de inventario. |
| Administración: moderación | Un ADMIN crea una farmacia PENDING, filtra por estado y cambia su estado mediante la tabla. |
| Seguridad de rutas | CLIENT y PHARMACY no pueden entrar en `/admin/pharmacies`; CLIENT y ADMIN no pueden entrar en las rutas de farmacia; sin sesión no se puede entrar en `/reservations`. |

## Build de producción

Ejecutar `npm run build:web` y `npm run lint:web`. Los avisos de Oxlint deben revisarse, pero no deben aparecer errores.

## Despliegue Vercel

Configurar el directorio raíz como `apps/web` y definir `VITE_API_URL` con la URL pública de la API Render. El archivo `apps/web/vercel.json` incluye la reescritura necesaria para rutas de React Router.

## Creación de cuentas PHARMACY

Las farmacias se registran por su cuenta en `/register/pharmacy`
(`POST /api/auth/register-pharmacy`) y quedan `PENDING`. El administrador solo
las aprueba o rechaza desde `/admin/pharmacies`; ya no puede crear farmacias ni
cuentas, así que nunca conoce sus contraseñas. Comprobar que el login de una
farmacia pendiente o rechazada muestra el aviso correspondiente.
