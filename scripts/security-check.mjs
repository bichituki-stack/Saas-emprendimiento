import { readFileSync } from 'node:fs';

/**
 * Verificación de seguridad multiempresa contra una API en ejecución.
 * Uso: BASE_URL=https://... node scripts/security-check.mjs
 * Las credenciales del superadministrador se leen de variables de entorno o .dev.vars.
 */
const BASE = (process.env.BASE_URL ?? 'http://127.0.0.1:8790').replace(/\/$/, '');

function setting(key) {
  if (process.env[key]) return process.env[key];
  try {
    const line = readFileSync('.dev.vars', 'utf8')
      .split('\n')
      .find((entry) => entry.startsWith(`${key}=`));
    return line ? line.slice(key.length + 1) : '';
  } catch {
    return '';
  }
}

let passed = 0;
let failed = 0;
function check(condition, label, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${label}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${label}${detail ? ` -> ${detail}` : ''}`);
  }
}

async function call(path, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: BASE,
      ...(cookie ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  const rawCookie = response.headers.getSetCookie?.()[0] ?? response.headers.get('set-cookie');
  return { status: response.status, data, cookie: rawCookie ? rawCookie.split(';')[0] : null };
}

const suffix = Date.now().toString(36).slice(-5);
const password = 'Prueba.Segura2026';

const superLogin = await call('/auth/login', {
  method: 'POST',
  body: { identifier: setting('SUPERADMIN_EMAIL'), password: setting('SUPERADMIN_PASSWORD') },
});
check(superLogin.status === 200 && superLogin.data?.user?.role === 'superadmin', 'Login del superadministrador');
const superCookie = superLogin.cookie;

const invitation = await call('/admin/invitations', {
  method: 'POST',
  cookie: superCookie,
  body: { label: `Prueba ${suffix}`, maxUses: 10, expiresInDays: 1 },
});
check(invitation.status === 201 && invitation.data?.invitation?.code, 'Generación de invitación');
const code = invitation.data?.invitation?.code;

const publicInvitation = await call(`/invitations/${code}`);
check(publicInvitation.status === 200 && publicInvitation.data?.valid === true, 'La invitación es válida por enlace público');

async function createBusiness(name, identifier) {
  const submitted = await call('/requests', {
    method: 'POST',
    body: {
      invitationCode: code,
      identifier,
      password,
      passwordConfirm: password,
      businessName: name,
      ownerName: `Dueño ${suffix}`,
      businessType: 'Comida rápida',
    },
  });
  if (submitted.status !== 201) return { error: submitted };
  const approved = await call(`/admin/requests/${submitted.data.request.id}/approve`, {
    method: 'POST',
    cookie: superCookie,
  });
  return { submitted, approved };
}

const alphaIdentifier = `alfa.${suffix}@acerca.mx`;
const alpha = await createBusiness(`Alfa ${suffix}`, alphaIdentifier);
check(alpha.submitted?.status === 201, 'Envío de solicitud de acceso');
check(alpha.approved?.status === 200 && alpha.approved.data?.business?.id, 'Aprobación transaccional de la solicitud');
const alphaBusinessId = alpha.approved?.data?.business?.id;

const alphaLogin = await call('/auth/login', { method: 'POST', body: { identifier: alphaIdentifier, password } });
check(alphaLogin.status === 200 && alphaLogin.data?.user?.role === 'business_admin', 'Login del administrador de negocio');
const alphaCookie = alphaLogin.cookie;

const alphaProduct = await call('/products', {
  method: 'POST',
  cookie: alphaCookie,
  body: { name: `Producto Alfa ${suffix}`, category: 'Pruebas', costCents: 1000, priceCents: 2500 },
});
check(alphaProduct.status === 201 && alphaProduct.data?.product?.id, 'Alta de producto en el negocio Alfa');
const alphaProductId = alphaProduct.data?.product?.id;

const betaIdentifier = `beta.${suffix}@acerca.mx`;
const beta = await createBusiness(`Beta ${suffix}`, betaIdentifier);
check(beta.approved?.status === 200 && beta.approved.data?.business?.id, 'Segunda solicitud aprobada');
const betaBusinessId = beta.approved?.data?.business?.id;

const betaLogin = await call('/auth/login', { method: 'POST', body: { identifier: betaIdentifier, password } });
check(betaLogin.status === 200, 'Login del segundo negocio');
const betaCookie = betaLogin.cookie;

const betaProducts = await call('/products', { cookie: betaCookie });
check(betaProducts.status === 200, 'El negocio Beta puede listar sus productos');
check(
  (betaProducts.data?.items ?? []).every((item) => item.id !== alphaProductId),
  'Aislamiento: Beta no ve los productos de Alfa',
);

const crossUpdate = await call(`/products/${alphaProductId}`, {
  method: 'PATCH',
  cookie: betaCookie,
  body: { name: 'Intruso' },
});
check(crossUpdate.status === 404, 'Protección horizontal: Beta no puede modificar un producto de Alfa', `status ${crossUpdate.status}`);

const crossDelete = await call(`/products/${alphaProductId}`, { method: 'DELETE', cookie: betaCookie });
check(crossDelete.status === 404, 'Protección horizontal: Beta no puede eliminar un producto de Alfa', `status ${crossDelete.status}`);

const alphaStillThere = await call('/products', { cookie: alphaCookie });
check(
  (alphaStillThere.data?.items ?? []).some((item) => item.id === alphaProductId),
  'El producto de Alfa sigue intacto tras los intentos cruzados',
);

const betaAnalytics = await call('/analytics', { cookie: betaCookie });
check(
  betaAnalytics.status === 200 && betaAnalytics.data?.kpis?.revenueCents === 0,
  'Analítica aislada: Beta no hereda ventas de otros negocios',
  `status ${betaAnalytics.status}`,
);

const spoofProduct = await call('/products', {
  method: 'POST',
  cookie: betaCookie,
  body: {
    name: `Producto Beta ${suffix}`,
    category: 'Pruebas',
    costCents: 500,
    priceCents: 1500,
    businessId: alphaBusinessId,
    business_id: alphaBusinessId,
  },
});
check(spoofProduct.status === 201, 'Alta de producto ignorando el business_id enviado por el cliente');

const alphaAfterSpoof = await call('/products', { cookie: alphaCookie });
check(
  (alphaAfterSpoof.data?.items ?? []).every((item) => item.id !== spoofProduct.data?.product?.id),
  'El business_id manipulado no asigna el producto a otro negocio',
);

const superTenant = await call('/products', { cookie: superCookie });
check(superTenant.status === 403, 'El superadministrador no usa endpoints de negocio', `status ${superTenant.status}`);

const unknownLogin = await call('/auth/login', {
  method: 'POST',
  body: { identifier: `nadie.${suffix}@acerca.mx`, password: 'NoExiste.2026' },
});
const wrongPassword = await call('/auth/login', { method: 'POST', body: { identifier: alphaIdentifier, password: 'Incorrecta.2026' } });
check(unknownLogin.status === 401 && unknownLogin.data?.error === wrongPassword.data?.error, 'No se revela si una cuenta existe');

const suspend = await call(`/admin/businesses/${betaBusinessId}/suspend`, {
  method: 'POST',
  cookie: superCookie,
  body: { reason: 'Prueba de suspensión automatizada' },
});
check(suspend.status === 200, 'Suspensión de un negocio');

const suspendedAccess = await call('/settings', { cookie: betaCookie });
check(suspendedAccess.status === 401, 'La sesión del negocio suspendido queda revocada', `status ${suspendedAccess.status}`);

const suspendedLogin = await call('/auth/login', { method: 'POST', body: { identifier: betaIdentifier, password } });
check(suspendedLogin.status === 403 && suspendedLogin.data?.code === 'business_suspended', 'El negocio suspendido no puede iniciar sesión');

const auditedView = await call(`/admin/businesses/${betaBusinessId}?reason=Revisi%C3%B3n%20automatizada`, {
  cookie: superCookie,
});
check(auditedView.status === 200 && auditedView.data?.business?.status === 'suspended', 'Supervisión auditada del negocio suspendido');

const auditTrail = await call(`/admin/activity?businessId=${betaBusinessId}`, { cookie: superCookie });
check(
  (auditTrail.data?.items ?? []).some((item) => item.action === 'business.viewed'),
  'La consulta del superadministrador queda registrada en auditoría',
);

const reactivate = await call(`/admin/businesses/${betaBusinessId}/reactivate`, { method: 'POST', cookie: superCookie });
check(reactivate.status === 200, 'Reactivación del negocio');

const betaLoginAgain = await call('/auth/login', { method: 'POST', body: { identifier: betaIdentifier, password } });
check(betaLoginAgain.status === 200, 'El negocio reactivado vuelve a entrar');

const unauthenticated = await call('/sales?from=2026-01-01&to=2026-12-31');
check(unauthenticated.status === 401, 'Las rutas privadas exigen sesión');

console.log(`\n${passed} comprobaciones correctas, ${failed} fallidas.`);
if (failed > 0) process.exit(1);
