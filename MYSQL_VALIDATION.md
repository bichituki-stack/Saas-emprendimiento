# Validación MySQL (bloqueador actual)

## Estado
No fue posible provisionar ni iniciar una instancia MySQL/MariaDB en este entorno:
- No existe `mysqld`/`mariadbd`/`mysql` en `PATH` ni en el sistema de archivos.
- No hay WSL, Docker ni un servicio MySQL instalado.
- Los intentos de descargar MariaDB para Windows se interrumpieron por tamaño/tiempo.

## Lo que sí se verificó
- `npm run typecheck`: OK.
- `npm run build`: OK.
- `npx wrangler deploy --dry-run`: OK, binding Hyperdrive reconocido.
- Revisión estática de `migrations/0001_init.sql` y `migrations/0002_acerca_platform.sql`.

## Pasos manuales para validar contra MySQL real
1. Crear una base MySQL 8.0+ y un Hyperdrive en Cloudflare que apunte a ella.
2. Sustituir `replace-with-hyperdrive-id` en `wrangler.jsonc` por el id real.
3. Ejecutar `npm run dev:api` (el Worker aplica `INIT_SQL` y `PLATFORM_SQL` en la primera petición).
4. Verificar que no haya errores en la consola de Wrangler.
5. Ejecutar `node scripts/smoke-test.mjs` con la API local en marcha.
6. Ejecutar `node scripts/security-check.mjs`.
7. Revisar violaciones únicas: nombre duplicado de producto, caja abierta duplicada, superadmin único, solicitudes pendientes duplicadas.
8. Revisar transacciones atómicas: venta + líneas + movimiento de caja.
9. Revisar orden de `sale_items` y movimientos de caja.

## Riesgos pendientes de validar en MySQL real
- Sintaxis de columnas generadas y índices únicos sobre ellas.
- Compatibilidad de `CREATE TABLE ... AS SELECT` y `ROW_NUMBER()`.
- Comportamiento de `NULL` múltiple en índices únicos.
- Mensajes de error para detectar violaciones únicas.
- `CHECK` constraints (requieren MySQL 8.0.16+).
EOF