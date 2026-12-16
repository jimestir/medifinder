# Guía de despliegue — Stock for PYMEs

## Arquitectura actual

```text
Cliente web (AWS Amplify) -> API en Render -> PostgreSQL en Render
```

El repositorio contiene el backend (`apps/api`) y el frontend (`apps/web`). Este
documento cubre el despliegue de la API en Render y la conexión con el frontend
ya desplegado en Amplify (`amplify.yml`).

## 1. Preparar el repositorio

El Blueprint de Render está en `render.yaml`. Antes de desplegar, el código debe
estar en la rama remota conectada (por ejemplo, `develop`).

No se deben subir archivos `.env`: Render genera `JWT_SECRET` y enlaza
`DATABASE_URL` automáticamente con la base de datos declarada en el Blueprint.

## 2. Crear API y PostgreSQL en Render

1. Entrar en [Render](https://render.com) e iniciar sesión con GitHub.
2. Seleccionar **New > Blueprint** y elegir el repositorio.
3. Elegir la rama que contiene `render.yaml` (por ejemplo, `develop`).
4. Render creará `stock-for-pymes-db` y `stock-for-pymes-api`.
5. En el servicio web, establecer `CORS_ORIGIN` con la URL final del frontend en
   Amplify (por ejemplo, `https://develop.<app-id>.amplifyapp.com`), sin barra
   final.
6. Ejecutar **Manual Deploy > Deploy latest commit** y esperar a que el
   healthcheck `/api/health` pase a verde.

En el arranque del contenedor se ejecuta `prisma migrate deploy`; si una
migración falla, la API no se inicia y el error aparece en los logs de Render.
La primera migración crea la extensión `pg_trgm`, soportada por PostgreSQL en
Render.

## 3. Variables de entorno de producción

| Variable | Origen o valor | Nota |
| --- | --- | --- |
| `DATABASE_URL` | Base de datos de Render | Configurada por el Blueprint |
| `JWT_SECRET` | Generada por Render | No sustituir por una clave de desarrollo |
| `JWT_EXPIRES_IN` | `8h` | Duración del token |
| `API_PORT` | `3000` | Puerto expuesto por el contenedor |
| `API_HOST` | `0.0.0.0` | Requerido para aceptar tráfico externo |
| `NODE_ENV` | `production` | Evita cargar el archivo `.env` local |
| `CORS_ORIGIN` | URL de Amplify | Se configura manualmente |
| `ADMIN_EMAIL` | Opcional | Email del administrador para `db:admin` |
| `ADMIN_PASSWORD` | Opcional | Contraseña del administrador para `db:admin` |

## 4. Comprobaciones tras desplegar

Sustituir `<api-url>` por la URL asignada por Render:

```bash
curl https://<api-url>/api/health
```

La respuesta esperada es:

```json
{ "status": "ok", "service": "api" }
```

Después, desde la consola de Render, crear el administrador una sola vez:

```bash
npm run db:admin -w @stock-pymes/api
```

Y, si se necesitan datos de demostración:

```bash
npm run db:seed -w @stock-pymes/api
```

Si no se definen `ADMIN_EMAIL` / `ADMIN_PASSWORD` en el entorno, se usan los
valores por defecto de `seed-admin.ts` (cambiarlos en producción).

## 5. Conectar el frontend de Amplify

En la consola de Amplify, añadir la variable de entorno del build:

```text
VITE_API_URL=https://<api-url>
```

Amplify compila esa variable dentro del bundle, así que hay que lanzar un
**Redeploy** después de guardarla. Comprobar que `CORS_ORIGIN` en Render coincide
exactamente con el dominio de Amplify (esquema y host, sin barra final).
Para probar una vista previa de confianza, se pueden indicar varios orígenes
separados por comas, por ejemplo `https://web.example,https://preview.example`.
Conservar el dominio principal y retirar el temporal al cerrar la revisión.
Comprobar que tanto la petición OPTIONS como GET de `/api/search` devuelven
`Access-Control-Allow-Origin` con el origen exacto de la página que se prueba.

## 6. Validación local de la imagen

Construir la imagen desde la raíz del repositorio:

```bash
docker build -f apps/api/Dockerfile -t stock-for-pymes-api .
```

Con PostgreSQL local levantado, en Docker Desktop se puede iniciar la imagen
usando `host.docker.internal` en lugar de `localhost` dentro de `DATABASE_URL`:

```bash
docker run --rm -p 3000:3000 \
  -e DATABASE_URL="postgresql://stock:stock_dev_password@host.docker.internal:5432/stock_for_pymes?schema=public" \
  -e JWT_SECRET="local-test-secret-at-least-16-chars" \
  -e JWT_EXPIRES_IN="8h" \
  -e API_HOST="0.0.0.0" \
  -e API_PORT="3000" \
  -e NODE_ENV="production" \
  -e CORS_ORIGIN="http://localhost:5173" \
  stock-for-pymes-api
```

En otra terminal:

```bash
curl http://localhost:3000/api/health
```

## 7. Comprobaciones finales

- Probar el endpoint SSE (`GET /api/events/pharmacy`) a través de Render.
- Confirmar que la conexión SSE no queda bloqueada por el proxy.
- Abrir el frontend de Amplify y probar registro, login, búsqueda, carrito y
  reservas con la API real.
