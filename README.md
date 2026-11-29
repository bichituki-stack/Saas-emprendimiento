# Caja · ventas, efectivo y rentabilidad para pequeños negocios

Herramienta de operación interna para puestos de comida y comercio informal (hamburguesas, hot dogs,
snacks, café). **No es un menú digital ni una tienda en línea:** sirve para cobrar, controlar el
efectivo y entender cuánto gana realmente el negocio.

Interfaz completa en español, moneda MXN, pensada para usarse con una mano mientras se atiende a
tres clientes.

---

## 1. Cómo iniciarlo

Requisitos: Node.js 20+ y npm.

```bash
npm install                 # instala dependencias
npm run dev:api             # API en http://localhost:8787 (Worker + Hyperdrive/MySQL)
npm run dev                 # interfaz en http://localhost:3000
```

Abrir <http://localhost:3000>.

Comandos útiles:

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Vite con recarga en caliente (proxy `/api` → 8787). |
| `npm run dev:api` | Worker local con Wrangler y D1 persistido en `.wrangler/`. |
| (auto) | El esquema se aplica solo en la primera petición sobre la base MySQL enlazada por Hyperdrive. |
| `npm run typecheck` | TypeScript estricto del frontend y del Worker. |
| `npm run build` | Typecheck + build de producción (`dist/`). |
| `node scripts/smoke-test.mjs` | Pruebas funcionales contra la API local. |

Para producción: `npm run build` y desplegar el Worker (`worker/index.ts`) con los assets de `dist/`
y un Hyperdrive enlazado al binding `DB` apuntando a la base MySQL. El esquema se inicializa
automáticamente en la primera petición.

---

## 2. Arquitectura

```
src/                    Aplicación React (Vite + TypeScript + Tailwind v4 + Recharts)
  pages/                Panel, Vender, Productos, Caja, Cierre, Ventas, Estadísticas, Ajustes
  components/           Sistema visual, layout responsive, gráficas, filtros de fecha
  lib/                  Cliente de API tipado, dinero en centavos, fechas de negocio, hooks
worker/                 API Hono sobre Cloudflare Workers
  routes/               products · sales · cash · analytics · auth · workspace
  lib/                  core (validación/fechas/dinero), db (D1 + lotes atómicos), auth (PIN)
migrations/0001_init.sql
scripts/smoke-test.mjs  Pruebas de funcionamiento de punta a punta
```

Decisiones clave:

- **Una sola fuente de verdad en el servidor.** La interfaz nunca calcula importes que se guarden:
  el Worker lee precio/costo vigentes, valida, calcula y persiste.
- **Lotes atómicos.** Cada venta se guarda con `db.batch` (venta + líneas + movimiento de caja):
  si algo falla, no queda nada a medias.
- **MySQL con restricciones.** `CHECK`, claves foráneas e índices únicos (algunos emulados con
columnas generadas) impiden estados imposibles (por ejemplo dos cajas abiertas a la vez).
- **Sin multiusuario todavía**, pero la separación rutas/servicios/UI permite añadirlo después.

### Modelo de datos

| Tabla | Para qué sirve |
| --- | --- |
| `products` | Catálogo: nombre, categoría, costo, precio, activo, marca de demo. |
| `sales` | Ticket: folio, fecha de negocio, método de pago, subtotal, descuento, total, costo, ganancia, devuelto, estado. |
| `sale_items` | Línea de venta con **fotografía** de precio y costo unitarios, descuento asignado y unidades devueltas. |
| `sale_returns` + `sale_return_items` | Devoluciones con importe, costo recuperado, motivo, método y sesión. |
| `cash_sessions` | Apertura y cierre de caja; sólo una `open` (índice único parcial). |
| `cash_movements` | Todo movimiento de dinero: ventas, ingresos, gastos, retiros, ajustes, devoluciones y cancelaciones. Importe firmado. |
| `settings` | Nombre del negocio y PIN opcional (hash PBKDF2 + sal). |

Relaciones: una venta tiene muchas líneas y movimientos; una sesión de caja agrupa movimientos;
producto → líneas de venta por `product_id` (opcional, el nombre queda copiado en la línea).

---

## 3. Reglas financieras implementadas

- **Dinero en centavos enteros** (`INTEGER`) de punta a punta. El frontend convierte lo que escribe
  el usuario (`"65"`, `"1,250.50"`) a centavos sin punto flotante. Los porcentajes se redondean a 2
  decimales sólo para mostrar.
- **Fotografía histórica.** La línea guarda `unit_price_cents` y `unit_cost_cents` al momento de
  cobrar. Cambiar el producto después no altera ventas ni estadísticas anteriores.
- **Descuentos** se reparten entre las líneas con el método del mayor residuo, así la suma de líneas
  siempre equivale al total exacto.
- **Efectivo ≠ otros medios.** Toda venta genera un movimiento con su método, pero el saldo de caja
  sólo suma movimientos `method = 'cash'`. Transferencias y tarjeta quedan registradas y visibles sin
  inflar el efectivo.
- **Saldo esperado** = fondo inicial + ventas en efectivo + ingresos − gastos − retiros ± ajustes −
  devoluciones − cancelaciones.
- **Cancelaciones** marcan la venta como `cancelled`, la excluyen de los agregados y devuelven el
  importe con un movimiento `void`. No se permite cancelar una venta con devoluciones (para conservar
  la trazabilidad): se registra una devolución por el resto.
- **Devoluciones parciales** por producto, con importe neto del descuento prorrateado, costo
  recuperado y movimiento `refund`. Los totales del periodo usan el neto.
- **Cierres inmutables.** El cierre recalcula el esperado desde los movimientos, guarda contado y
  diferencia, y no se puede repetir ni editar. Las correcciones posteriores se registran en la caja
  siguiente.
- **Caja única.** Un índice único parcial impide dos cajas abiertas al mismo tiempo.
- **Sin doble conteo.** Ingresos del periodo = ventas completadas − devoluciones. Los gastos se
  reportan aparte y no se restan de la ganancia bruta.
- **Ganancia bruta**, nunca "neta": ingresos − costo de producción. Los gastos operativos no se
  descuentan (se muestran como indicador independiente).

### Zona horaria y fechas

La "fecha de negocio" se calcula en `America/Mexico_City` tanto en el frontend como en el Worker y se
guarda en `business_date`. Así una venta de las 23:40 pertenece al día correcto aunque el servidor
esté en UTC, y los filtros por día/semana/mes no se corren.

---

## 4. Módulos

1. **Panel** — ingresos, ganancia bruta, ventas, ticket promedio, gastos y efectivo en caja, con
   comparación contra el periodo anterior; evolución de ventas/ganancias, ventas por día de la semana
   y distribución por producto; selector de fechas.
2. **Calculadora de ventas (POS)** — grid de productos con búsqueda y categorías, cantidades por
   stepper o teclado, ticket con subtotal/descuento/total/ganancia estimada, método de pago y cobro en
   un toque. En móvil el ticket se abre como hoja inferior con barra flotante.
3. **Productos** — alta/edición con ganancia y margen calculados en vivo, activar/desactivar, borrado
   seguro (si ya tiene ventas se desactiva para no romper el historial).
4. **Caja** — apertura con fondo inicial, ingresos, gastos, retiros y ajustes con motivo, lista de
   movimientos y saldo esperado en tiempo real.
5. **Cierre de caja** — resumen calculado, captura del efectivo contado, diferencia en vivo
   (sobrante/faltante), observaciones e historial de cortes con detalle de movimientos.
6. **Ventas** — historial filtrable por fecha, estado y búsqueda; detalle por ticket con costo y
   ganancia; cancelación y devolución controladas con motivo.
7. **Estadísticas** — unidades, ingresos, costos, ganancia y margen por producto; rankings (más
   vendido, mayores ingresos, mayor ganancia, mejor y peor margen); comparación de periodos;
   filtros Hoy/Ayer/7 días/30 días/Este mes/Mes anterior/Personalizado.
8. **Ajustes** — nombre del negocio, PIN opcional de acceso, datos de demostración y recordatorio de
   las reglas de cálculo.

### Diseño

Lienzo cálido claro, tarjetas blancas, barra lateral oscura y un acento terracota. Navegación lateral
en escritorio, barra inferior + menú deslizable en móvil, cifras tabulares, animaciones sutiles y
estados vacíos que explican qué hacer. Todo responsive (teléfono, tablet, escritorio).

---

## 5. Pruebas

`node scripts/smoke-test.mjs` ejecuta **98 comprobaciones** contra la API real (requiere
`npm run dev:api` y una base migrada). Cubre:

- alta de productos, ganancia 37.00 y margen 56.92 % para costo 28 / precio 65;
- venta de 2 hamburguesas + 1 refresco = $150 con costo histórico y ganancia correctos;
- descuentos, límites y validaciones (cantidad 0, venta vacía, producto inactivo, descuento excesivo);
- cambio de precio y costo sin alterar los ingresos históricos;
- venta por transferencia que **no** incrementa el efectivo;
- gastos, retiros, ingresos y saldo esperado exacto;
- devolución parcial (efecto en caja y en ingresos netos) y rechazo de devolución excedida;
- cancelación que descuenta el efectivo y no cuenta dos veces la venta;
- cierre cuadrado, faltante de $15.00, imposibilidad de cerrar dos veces y apertura de una caja nueva;
- filtros por fecha, búsqueda de ventas, desactivación de productos con ventas;
- datos de demostración (carga, no duplicación, borrado sin tocar datos reales);
- PIN: bloqueo de la API sin sesión, PIN incorrecto, desbloqueo y desactivación.

Resultado actual: **98/98 correctas**.

---

## 6. Datos de demostración

El sistema arranca vacío. En **Ajustes → Datos de demostración** se pueden cargar 28 días de ventas
ficticias para explorar gráficas y estadísticas. Todo queda marcado con la etiqueta `Demo` (banner
global, badges en productos y ventas, descripción en movimientos) y se elimina con un clic sin tocar
los datos reales. Los productos demo no chocan con los nombres del catálogo real.

---

## 7. Supuestos y pendientes conocidos

- **Acceso sólo por invitación.** No hay registro público: el superadministrador genera el enlace y el
  negocio envía una solicitud que caduca a los 10 minutos. Una cuenta por negocio (sin sucursales).
- **Costos manuales.** No hay recetas, ingredientes ni inventario (fuera de alcance de esta versión).
- **Sin impuestos, propinas ni facturación.** Los importes son el cobro directo.
- **Zona horaria fija** en Ciudad de México, centralizada en `worker/lib/core.ts` y `src/lib/dates.ts`.
- **Ventas sin caja abierta** se permiten para no frenar la operación; quedan marcadas como
  "movimientos sin caja abierta" en Caja y no entran a ningún corte.
- **Devolución de ventas con descuento:** el importe se prorratea y en la última unidad se ajusta el
  centavo restante, de modo que devolver todo devuelve exactamente lo cobrado.
- **Borrado de datos:** no existe una acción global de "borrar todo"; se eliminan productos y se
  desactivan los que tienen historial.
- **Exportaciones y respaldos automáticos** no están incluidos; el respaldo se hace sobre la base D1.
- Las gráficas se verificaron por build y respuesta de la API, no con pruebas visuales automatizadas.

---

## 8. Plataforma multiusuario (Acerca)

- **Roles:** `superadmin` (único, garantizado por el índice `users_single_superadmin`) y
  `business_admin`. Los permisos se validan siempre en el Worker con `requireAuth`, `requireTenant` y
  `requireSuperadmin`; el frontend nunca decide el rol.
- **Aislamiento multiempresa:** todas las tablas operativas llevan `business_id` y cada consulta lo
  toma de la sesión, no del cuerpo de la petición. No se acepta `business_id` enviado por el cliente.
- **Invitaciones:** código aleatorio de 40 caracteres, enlace `/invitacion/:code` y QR que apunta al
  mismo enlace, usos configurables y revocación inmediata.
- **Solicitudes:** estados pendiente, aprobada, rechazada y expirada. La expiración se valida y
  persiste en el servidor (`expireStaleRequests`) antes de listar, aprobar o rechazar.
- **Aprobación transaccional:** negocio, cuenta, vínculo, marca de la solicitud y uso de la invitación
  se escriben en un solo lote; si algo falla no queda nada a medias.
- **Auditoría:** `audit_logs` registra accesos, ventas, caja, invitaciones, solicitudes y cada consulta
  del superadministrador a un negocio (con el motivo indicado).
- **Suspensión:** bloquea el login (`403 business_suspended`), revoca sesiones y conserva el historial.
- **Superadministrador inicial:** se crea una sola vez desde `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`
  y `SUPERADMIN_NAME`. `LEGACY_ADMIN_*` sólo aplica si la base ya tenía datos de la versión anterior.

### Pruebas de seguridad

```bash
# API local en marcha (wrangler dev)
node scripts/security-check.mjs

# Contra el entorno desplegado
BASE_URL=https://<host> node scripts/security-check.mjs
```

Cubre invitaciones, solicitudes, aprobación, aislamiento entre dos negocios, intentos de modificar y
eliminar datos ajenos, `business_id` manipulado, analítica aislada, suspensión/reactivación, supervisión
auditada, mensajes de login que no revelan si la cuenta existe y rutas privadas sin sesión.

### Despliegue (Freebuff Sites)

El Worker se empaqueta con Wrangler y se sube junto con `dist/`:

```bash
npm run build                              # typecheck + vite build (prebuild genera el SQL embebido)
npx wrangler deploy --dry-run --outdir freebuff-sites-worker
# el manifiesto freebuff-sites.json apunta a freebuff-sites-worker/index.js y dist/
```

- **Base de datos:** el binding Hyperdrive se llama `DB`. Si la base está vacía, el Worker aplica
  las migraciones empaquetadas (`worker/lib/schema-sql.ts`) en la primera petición, así que un
  entorno nuevo queda operativo sin pasos manuales.
- **Secretos del Worker:** `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`, `SUPERADMIN_NAME`, `APP_ENV` y,
  sólo si hay datos heredados, `LEGACY_ADMIN_EMAIL` / `LEGACY_ADMIN_PASSWORD`. Nunca se exponen al
  frontend.
- **Preview actual:** https://acerca-ajizly-preview.freebuff.page
