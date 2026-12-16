# Inventario, carrito y reservas

## Probar la aplicación

Con las dependencias instaladas, el cliente Prisma generado y PostgreSQL local con las migraciones de MediFinder aplicadas, ejecuta desde la raíz del proyecto los siguientes comandos en PowerShell.

```powershell
npm.cmd test
npm.cmd run test:web
npm.cmd run build:web
npm.cmd run test:e2e
```

La última orden usa Chrome en Windows. En otros sistemas, instala Chromium con `npx playwright install chromium`. Para ver el navegador durante la prueba añade `-- --headed` a la última orden.

El lanzador requiere el archivo .env, la extensión pg_trgm en public y permiso para crear un esquema en PostgreSQL local. Arranca la API en 3284 y la web en 5284. Usa una copia del modelo Prisma en un esquema nuevo, carga los datos de ejemplo allí y elimina ese esquema al terminar. No requiere cuentas de farmacia en la base habitual. No prueba la instalación de las migraciones ni el proceso periódico de caducidad.

El informe queda en `playwright-report/index.html`. Para ver las capturas con sus pruebas, ejecuta `npx playwright show-report playwright-report`. Cada ejecución sustituye el informe anterior.

## Criterios de aceptación

| Caso | Entrada o acción | Resultado esperado |
|---|---|---|
| CP-01 | Comparar protector solar | Tres ofertas. Chamberí muestra 2,30 € de ahorro frente al máximo disponible. |
| CP-02 | Buscar inexistenteXYZ | Aparece un mensaje sin resultados. |
| CP-03 | Buscar paracetamol | Aparecen tres ofertas disponibles. Retiro queda excluida automáticamente. |
| CP-04 | Añadir dos unidades de paracetamol en Central | El subtotal de la línea es 9,90 €. |
| CP-05 | Reservar protector solar y buscar solar en activas | Se ve el producto y la cuenta atrás. |
| CP-06 | Reservar y cancelar paracetamol con el panel abierto | Las existencias pasan de 40 a 39 y vuelven a 40. Se refleja la cancelación en el resumen. |
| CP-07 | Editar amoxicilina a 4 unidades | Se indica que quedan pocas unidades. |
| CP-08 | Modificar existencias con un precio pendiente en otra pestaña | Se protege el borrador y, al descartarlo, se recuperan 38 unidades a 4,75 €. |
| CP-09 | Introducir −1 en existencias | El formulario bloquea el envío y la tabla conserva 25 unidades. |
| CP-10 | Cambiar el precio del ibuprofeno de 6,50 € a 7,20 € | El primer intento no descuenta stock. El segundo confirma el importe actualizado. |
| CP-11 | Exportar después de buscar omeprazol | El CSV lleva la cabecera y una sola fila. |
| CP-12 | Agotar omeprazol después de añadirlo | La reserva se bloquea y se indica que quedan cero unidades. |

## Interpretar los resultados

El resumen de farmacia muestra el inventario completo. El CSV respeta el orden y los filtros de la tabla. El valor disponible se calcula a precio de venta. Los gráficos cuentan solicitudes, incluidas las canceladas. La vista de próximas caducidades usa los cinco últimos minutos.

El comparador calcula el ahorro por unidad para el precio mínimo frente al máximo con existencias del mismo producto y filtros, incluyendo las páginas aún sin cargar. Los empates sin diferencia de precio no muestran ahorro.

En POST /api/reservations/groups la web envía expectedPrice para cada línea. Si el precio cambia o faltan unidades, la API revierte la operación completa y devuelve HTTP 409 con la primera oferta afectada. El cliente puede revisar la nueva cifra y volver a intentarlo. Los clientes anteriores que omitan expectedPrice conservan la validación de stock pero no la comparación de precio.
