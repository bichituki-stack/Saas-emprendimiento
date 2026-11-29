/**
 * Pruebas de funcionamiento contra la API local (wrangler dev).
 * Uso: API_BASE=http://127.0.0.1:8787 node scripts/smoke-test.mjs
 */
const BASE = process.env.API_BASE ?? 'http://127.0.0.1:8787';

let failures = 0;
let checks = 0;

function check(name, condition, detail = '') {
  checks += 1;
  if (condition) {
    console.log(`  ✓ ${name}`);
  } else {
    failures += 1;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function eq(name, actual, expected) {
  check(name, actual === expected, `esperado ${JSON.stringify(expected)}, recibido ${JSON.stringify(actual)}`);
}

function section(title) {
  console.log(`\n${title}`);
}

// La fecha de negocio la define la zona horaria de Ciudad de México, no UTC.
function addDays(iso, days) {
  const date = new Date(`${iso}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function req(path, init = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body };
}

const post = (path, body) => req(path, { method: 'POST', body: JSON.stringify(body ?? {}) });

async function main() {
  section('Salud y estado inicial');
  const health = await req('/api/health');
  eq('health responde 200', health.status, 200);

  await req('/api/demo', { method: 'DELETE' });
  const settings = await req('/api/settings');
  eq('la API expone la fecha de negocio', typeof settings.body.today, 'string');
  const today = settings.body.today;

  const clean = await req('/api/products?all=1');
  for (const product of clean.body.items) {
    await req(`/api/products/${product.id}`, { method: 'DELETE' });
  }

  section('Productos: ganancia y margen');
  const burger = await post('/api/products', {
    name: 'Hamburguesa clásica',
    category: 'Hamburguesas',
    costCents: 2800,
    priceCents: 6500,
  });
  eq('crear producto responde 201', burger.status, 201);
  eq('ganancia por unidad = $37.00', burger.body.product.profitCents, 3700);
  eq('margen = 56.92%', burger.body.product.marginPct, 56.92);

  const soda = await post('/api/products', {
    name: 'Refresco',
    category: 'Bebidas',
    costCents: 800,
    priceCents: 2000,
  });
  eq('segundo producto creado', soda.status, 201);

  const duplicate = await post('/api/products', { name: 'Hamburguesa clásica', costCents: 100, priceCents: 200 });
  eq('nombre duplicado rechazado (409)', duplicate.status, 409);

  const invalidProduct = await post('/api/products', { name: 'Precio cero', costCents: 100, priceCents: 0 });
  eq('precio de venta 0 rechazado (400)', invalidProduct.status, 400);

  const inactive = await post('/api/products', {
    name: 'Producto pausado',
    category: 'Otros',
    costCents: 1000,
    priceCents: 2000,
    active: false,
  });
  eq('producto inactivo creado', inactive.body.product.active, false);

  section('Apertura de caja');
  const open = await post('/api/cash/open', { openingCents: 30000, notes: 'Fondo de cambio' });
  eq('abrir caja responde 201', open.status, 201);
  const doubleOpen = await post('/api/cash/open', { openingCents: 1000 });
  eq('no se permite una segunda caja abierta (409)', doubleOpen.status, 409);

  section('Venta de varios productos');
  const sale1 = await post('/api/sales', {
    items: [
      { productId: burger.body.product.id, quantity: 2 },
      { productId: soda.body.product.id, quantity: 1 },
    ],
    paymentMethod: 'cash',
    discountCents: 0,
  });
  eq('venta creada (201)', sale1.status, 201);
  eq('subtotal 2×65 + 1×20 = 150.00', sale1.body.sale.subtotalCents, 15000);
  eq('total = 150.00', sale1.body.sale.totalCents, 15000);
  eq('costo histórico = 64.00', sale1.body.sale.costCents, 6400);
  eq('ganancia bruta = 86.00', sale1.body.sale.profitCents, 8600);
  eq('venta con caja abierta', sale1.body.cashOpen, true);

  const sale2 = await post('/api/sales', {
    items: [{ productId: burger.body.product.id, quantity: 1 }],
    paymentMethod: 'cash',
    discountCents: 1000,
  });
  eq('venta con descuento: total 55.00', sale2.body.sale.totalCents, 5500);
  eq('venta con descuento: ganancia 27.00', sale2.body.sale.profitCents, 2700);
  eq('el descuento queda registrado', sale2.body.sale.discountCents, 1000);

  const badDiscount = await post('/api/sales', {
    items: [{ productId: soda.body.product.id, quantity: 1 }],
    paymentMethod: 'cash',
    discountCents: 5000,
  });
  eq('descuento mayor al subtotal rechazado (400)', badDiscount.status, 400);

  const emptySale = await post('/api/sales', { items: [], paymentMethod: 'cash', discountCents: 0 });
  eq('venta sin productos rechazada (400)', emptySale.status, 400);

  const inactiveSale = await post('/api/sales', {
    items: [{ productId: inactive.body.product.id, quantity: 1 }],
    paymentMethod: 'cash',
    discountCents: 0,
  });
  eq('venta de producto inactivo rechazada (400)', inactiveSale.status, 400);

  const badQty = await post('/api/sales', {
    items: [{ productId: soda.body.product.id, quantity: 0 }],
    paymentMethod: 'cash',
    discountCents: 0,
  });
  eq('cantidad 0 rechazada (400)', badQty.status, 400);

  section('Indicadores del panel');
  const dash1 = await req(`/api/analytics?from=${today}&to=${today}`);
  eq('ingresos 205.00', dash1.body.kpis.revenueCents, 20500);
  eq('ganancia 113.00', dash1.body.kpis.profitCents, 11300);
  eq('2 ventas', dash1.body.kpis.tickets, 2);
  eq('ticket promedio 102.50', dash1.body.kpis.avgTicketCents, 10250);
  eq('efectivo esperado 505.00', dash1.body.cash.expectedCents, 50500);
  eq('efectivo esperado en caja (300 + 205)', dash1.body.cash.expectedCents, 30000 + 20500);

  section('Cambio de precios no altera el historial');
  const updated = await req(`/api/products/${burger.body.product.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ priceCents: 7000, costCents: 3000 }),
  });
  eq('precio actualizado', updated.body.product.priceCents, 7000);
  eq('nuevo margen = 57.14%', updated.body.product.marginPct, 57.14);

  const dash2 = await req(`/api/analytics?from=${today}&to=${today}`);
  eq('ingresos históricos siguen en 205.00', dash2.body.kpis.revenueCents, 20500);
  eq('ganancia histórica sigue en 113.00', dash2.body.kpis.profitCents, 11300);
  const burgerStat = dash2.body.products.find((p) => p.productId === burger.body.product.id);
  eq('2 hamburguesas vendidas en el periodo', burgerStat.units, 3);
  eq('ingresos de hamburguesa usan precio histórico', burgerStat.revenueCents, 6500 * 2 + 5500);

  section('Nuevas ventas usan el precio vigente');
  const sale3 = await post('/api/sales', {
    items: [{ productId: burger.body.product.id, quantity: 1 }],
    paymentMethod: 'cash',
    discountCents: 0,
  });
  eq('nueva venta cobra 70.00', sale3.body.sale.totalCents, 7000);
  eq('nueva venta usa costo 30.00', sale3.body.sale.costCents, 3000);

  const sale4 = await post('/api/sales', {
    items: [{ productId: soda.body.product.id, quantity: 1 }],
    paymentMethod: 'transfer',
    discountCents: 0,
  });
  eq('venta por transferencia registrada', sale4.body.sale.totalCents, 2000);
  const cashAfterTransfer = await req('/api/cash');
  eq(
    'la transferencia no aumenta el efectivo (300 + 205 + 70)',
    cashAfterTransfer.body.summary.expectedCents,
    30000 + 20500 + 7000,
  );
  eq('venta por transferencia contabilizada aparte', cashAfterTransfer.body.summary.nonCashSalesCents, 2000);

  section('Gastos, retiros e ingresos');
  const expense = await post('/api/cash/movements', {
    type: 'expense',
    method: 'cash',
    amountCents: 5000,
    description: 'Compra de pan y verduras',
  });
  eq('gasto registrado (201)', expense.status, 201);
  const withdrawal = await post('/api/cash/movements', {
    type: 'withdrawal',
    method: 'cash',
    amountCents: 2000,
    description: 'Retiro para casa',
  });
  eq('retiro registrado', withdrawal.status, 201);
  const income = await post('/api/cash/movements', {
    type: 'income',
    method: 'cash',
    amountCents: 1000,
    description: 'Cambio de un cliente',
  });
  eq('ingreso registrado', income.status, 201);
  const badMovement = await post('/api/cash/movements', {
    type: 'expense',
    method: 'cash',
    amountCents: -500,
    description: 'Monto inválido',
  });
  eq('gasto con monto negativo rechazado (400)', badMovement.status, 400);

  const cashNow = await req('/api/cash');
  eq(
    'saldo esperado 300 + 275 - 50 - 20 + 10 = 515.00',
    cashNow.body.summary.expectedCents,
    51500,
  );
  eq('gastos del día se reflejan', cashNow.body.summary.expenseCents, 5000);
  eq('retiros del día se reflejan', cashNow.body.summary.withdrawalCents, 2000);

  section('Devolución parcial');
  const sale1ItemBurger = sale1.body.sale.items.find((item) => item.name === 'Hamburguesa clásica');
  const returnResponse = await post(`/api/sales/${sale1.body.sale.id}/returns`, {
    items: [{ saleItemId: sale1ItemBurger.id, quantity: 1 }],
    reason: 'Producto en mal estado',
    method: 'cash',
  });
  eq('devolución registrada (200)', returnResponse.status, 200);
  eq('importe devuelto 65.00', returnResponse.body.sale.refundedCents, 6500);
  eq('ingreso neto de la venta = 85.00', returnResponse.body.sale.netRevenueCents, 8500);
  eq('unidades devueltas', returnResponse.body.sale.returnedUnits, 1);

  const cashAfterReturn = await req('/api/cash');
  eq('devolución en efectivo sale de la caja (450.00)', cashAfterReturn.body.summary.expectedCents, 45000);

  const overReturn = await post(`/api/sales/${sale1.body.sale.id}/returns`, {
    items: [{ saleItemId: sale1ItemBurger.id, quantity: 5 }],
    reason: 'Devolución excedida',
  });
  eq('devolución mayor a lo vendido rechazada (400)', overReturn.status, 400);

  const cancelWithReturn = await post(`/api/sales/${sale1.body.sale.id}/cancel`, { reason: 'Intento inválido' });
  eq('no se cancela una venta con devoluciones (409)', cancelWithReturn.status, 409);

  section('Cancelación de venta');
  const cancel = await post(`/api/sales/${sale2.body.sale.id}/cancel`, { reason: 'Cliente canceló el pedido' });
  eq('venta cancelada (200)', cancel.status, 200);
  eq('estado cancelada', cancel.body.sale.status, 'cancelled');
  const cashAfterCancel = await req('/api/cash');
  eq('la cancelación devuelve el efectivo (395.00)', cashAfterCancel.body.summary.expectedCents, 39500);

  const dash3 = await req(`/api/analytics?from=${today}&to=${today}`);
  eq('ingresos netos = 85 + 70 + 20 = 175.00', dash3.body.kpis.revenueCents, 17500);
  eq('ninguna venta se cuenta dos veces', dash3.body.kpis.tickets, 3);
  eq('gastos registrados 50.00', dash3.body.kpis.expensesCents, 5000);

  section('Cierre de caja');
  const countedExactly = 39500;
  const close1 = await post('/api/cash/close', { countedCents: countedExactly, notes: 'Cierre de prueba' });
  eq('cierre creado (200)', close1.status, 200);
  eq('diferencia 0 (caja cuadrada)', close1.body.closing.differenceCents, 0);
  eq('esperado guardado 395.00', close1.body.closing.expectedCents, 39500);

  const closeAgain = await post('/api/cash/close', { countedCents: 1000 });
  eq('no se puede cerrar dos veces (409)', closeAgain.status, 409);
  const openAgain = await post('/api/cash/open', { openingCents: 10000 });
  eq('se puede abrir una caja nueva', openAgain.status, 201);

  const cashFresh = await req('/api/cash');
  eq('la caja nueva inicia con el efectivo reabierto', cashFresh.body.summary.expectedCents, 10000);

  const closeShort = await post('/api/cash/close', { countedCents: 8500, notes: 'Faltante detectado' });
  eq('segundo cierre con faltante', closeShort.body.closing.differenceCents, -1500);

  const closings = await req('/api/cash/closings');
  eq('historial con dos cierres', closings.body.items.length, 2);
  const detail = await req(`/api/cash/closings/${closings.body.items[0].id}`);
  eq('detalle de cierre disponible', detail.status, 200);
  eq('detalle coincide con lo contado', detail.body.closing.countedCents, 8500);

  section('Filtros por fecha');
  const yesterdayDate = addDays(today, -1);
  const yesterday = await req(`/api/analytics?from=${yesterdayDate}&to=${yesterdayDate}`);
  eq('ayer sin ventas', yesterday.body.kpis.tickets, 0);
  eq('ayer con gastos en cero', yesterday.body.kpis.expensesCents, 0);
  const range = await req(`/api/analytics?from=${yesterdayDate}&to=${today}`);
  eq('rango de dos días incluye las ventas de hoy', range.body.kpis.tickets, 3);
  const invalidRange = await req(`/api/analytics?from=${today}&to=${yesterdayDate}`);
  eq('rango invertido rechazado (400)', invalidRange.status, 400);

  section('Listado de ventas y búsqueda');
  const salesList = await req(`/api/sales?from=${today}&to=${today}`);
  eq('tres ventas listadas', salesList.body.items.length, 4);
  eq('suma de ingresos netos', salesList.body.summary.revenueCents, 17500);
  eq('una venta cancelada', salesList.body.summary.cancelledCount, 1);
  const filtered = await req(`/api/sales?from=${today}&to=${today}&status=cancelled`);
  eq('filtro por canceladas', filtered.body.items.length, 1);
  const search = await req(`/api/sales?from=${today}&to=${today}&q=refresco`);
  eq('búsqueda por producto', search.body.items.length, 2);

  section('Productos con ventas no se borran');
  const deleteUsed = await req(`/api/products/${soda.body.product.id}`, { method: 'DELETE' });
  eq('producto con ventas se desactiva', deleteUsed.body.deactivated, true);
  const listAfterDelete = await req('/api/products?all=1');
  const sodaAfter = listAfterDelete.body.items.find((item) => item.id === soda.body.product.id);
  eq('el producto sigue existiendo inactivo', sodaAfter.active, false);

  section('Datos de demostración');
  const seed = await post('/api/demo/seed', { days: 14 });
  eq('demostración cargada (201)', seed.status, 201);
  check('genera ventas de ejemplo', seed.body.sales > 50, `ventas: ${seed.body.sales}`);
  const seededProducts = await req('/api/products?all=1');
  check('productos demo marcados', seededProducts.body.items.some((item) => item.isDemo));
  const seedAgain = await post('/api/demo/seed', { days: 14 });
  eq('no se duplica la demostración (409)', seedAgain.status, 409);
  const demoStats = await req(`/api/analytics?from=${yesterdayDate}&to=${today}`);
  check('la demostración alimenta las gráficas', demoStats.body.products.length > 0);
  const clearDemo = await req('/api/demo', { method: 'DELETE' });
  eq('demostración eliminada', clearDemo.status, 200);
  const afterClear = await req('/api/products?all=1');
  check('no quedan productos demo', !afterClear.body.items.some((item) => item.isDemo));

  section('Seguridad opcional con PIN');
  const pinSetup = await post('/api/auth/setup', { pin: '2468' });
  eq('configurar PIN (200)', pinSetup.status, 200);
  const status = await req('/api/auth/status');
  eq('PIN activo', status.body.pinEnabled, true);
  const lock = await post('/api/auth/lock');
  eq('bloquear sesión', lock.status, 200);
  const blocked = await req('/api/products');
  eq('sin sesión la API responde 401', blocked.status, 401);
  const wrongPin = await post('/api/auth/unlock', { pin: '0000' });
  eq('PIN incorrecto rechazado (401)', wrongPin.status, 401);

  // Node no guarda cookies por defecto: se reenvía la cookie de sesión manualmente.
  const loginResponse = await fetch(`${BASE}/api/auth/unlock`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pin: '2468' }),
  });
  const cookie = loginResponse.headers.get('set-cookie')?.split(';')[0] ?? '';
  eq('desbloqueo correcto', loginResponse.status, 200);
  check('cookie de sesión emitida', cookie.startsWith('caja_sesion='));
  const unlocked = await req('/api/products', { headers: { cookie } });
  eq('con sesión la API responde 200', unlocked.status, 200);
  const disable = await req('/api/auth/disable', {
    method: 'POST',
    headers: { cookie },
    body: JSON.stringify({ pin: '2468' }),
  });
  eq('PIN desactivado', disable.status, 200);

  console.log(`\n${checks - failures}/${checks} comprobaciones correctas`);
  if (failures > 0) {
    console.error(`\n${failures} comprobaciones fallaron.`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('\nError inesperado en las pruebas:', error);
  process.exit(1);
});
