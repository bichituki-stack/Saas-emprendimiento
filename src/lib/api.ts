import type {
  AccessRequest,
  AdminBusiness,
  AdminBusinessDetail,
  AdminOverview,
  Analytics,
  AuditEvent,
  AuthUser,
  CashState,
  Closing,
  ClosingDetail,
  Invitation,
  PaymentMethod,
  Product,
  PublicInvitation,
  Sale,
  SalesResponse,
  Settings,
} from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/me', '/auth/forgot-password', '/auth/reset-password'];

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor. Revisa tu conexión.');
  }

  const raw = await response.text();
  let data: unknown = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const body = (data ?? {}) as { error?: string; code?: string };
    if (response.status === 401 && !PUBLIC_AUTH_PATHS.includes(path.split('?')[0])) {
      window.dispatchEvent(new Event('acerca:session-expired'));
    }
    throw new ApiError(response.status, body.error ?? 'No se pudo completar la operación.', body.code);
  }

  return data as T;
}

const json = (body: unknown, method = 'POST'): RequestInit => ({ method, body: JSON.stringify(body) });
const query = (params: Record<string, string | number | undefined>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const api = {
  /* --------------------------------- Sesión -------------------------------- */
  me: () => request<{ user: AuthUser }>('/auth/me'),
  platform: () => request<{ name: string; initialized: boolean }>('/platform'),
  login: (identifier: string, password: string) =>
    request<{ user: AuthUser }>('/auth/login', json({ identifier, password })),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  forgotPassword: (identifier: string) =>
    request<{ ok: boolean; message: string; devResetUrl?: string }>(
      '/auth/forgot-password',
      json({ identifier }),
    ),
  resetPassword: (token: string, password: string) =>
    request<{ ok: boolean }>('/auth/reset-password', json({ token, password })),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/auth/change-password', json({ currentPassword, newPassword })),
  updateProfile: (fullName: string) =>
    request<{ ok: boolean }>('/auth/profile', json({ fullName }, 'PATCH')),

  /* ------------------------- Invitaciones y solicitudes -------------------- */
  invitationPublic: (code: string) => request<PublicInvitation>(`/invitations/${encodeURIComponent(code)}`),
  submitRequest: (body: {
    invitationCode: string;
    identifier: string;
    password: string;
    passwordConfirm: string;
    businessName: string;
    ownerName: string;
    businessType: string;
  }) =>
    request<{
      request: {
        id: string;
        status: string;
        businessName: string;
        identifier: string;
        createdAt: string;
        expiresAt: string;
        remainingSeconds: number;
      };
    }>('/requests', json(body)),

  /* --------------------------- Consola de Acerca --------------------------- */
  adminOverview: () => request<AdminOverview>('/admin/overview'),
  adminRequests: (status: 'pending' | 'history' | 'approved' | 'rejected' | 'expired' = 'pending') =>
    request<{ items: AccessRequest[]; serverTime: string; counts?: Record<string, number> }>(
      `/admin/requests${query({ status })}`,
    ),
  approveRequest: (id: string) =>
    request<{ ok: boolean; business: { id: string; name: string } }>(`/admin/requests/${id}/approve`, {
      method: 'POST',
    }),
  rejectRequest: (id: string, reason: string) =>
    request<{ ok: boolean }>(`/admin/requests/${id}/reject`, json({ reason })),

  adminInvitations: () =>
    request<{ items: Invitation[]; counts: Record<string, number> }>('/admin/invitations'),
  createInvitation: (body: { label?: string; maxUses: number; expiresInDays: number; note?: string }) =>
    request<{ invitation: Invitation }>('/admin/invitations', json(body)),
  revokeInvitation: (id: string, reason?: string) =>
    request<{ ok: boolean }>(`/admin/invitations/${id}/revoke`, json({ reason })),

  adminBusinesses: (params: { status?: string; q?: string } = {}) =>
    request<{ items: AdminBusiness[] }>(`/admin/businesses${query(params)}`),
  adminBusiness: (id: string, reason?: string) =>
    request<AdminBusinessDetail>(`/admin/businesses/${id}${query({ reason })}`),
  suspendBusiness: (id: string, reason: string) =>
    request<{ ok: boolean }>(`/admin/businesses/${id}/suspend`, json({ reason })),
  reactivateBusiness: (id: string) =>
    request<{ ok: boolean }>(`/admin/businesses/${id}/reactivate`, { method: 'POST' }),

  adminActivity: (params: {
    businessId?: string;
    from?: string;
    to?: string;
    action?: string;
    limit?: number;
  } = {}) =>
    request<{ items: AuditEvent[]; businesses: { id: string; name: string }[]; today: string }>(
      `/admin/activity${query(params)}`,
    ),

  /* --------------------------- Negocio (tenant) ---------------------------- */
  settings: () => request<Settings>('/settings'),
  updateBusiness: (body: { name?: string; ownerName?: string; businessType?: string }) =>
    request<Settings>('/business', json(body, 'PATCH')),
  seedDemo: (days = 28) => request<{ ok: boolean; sales: number }>('/demo/seed', json({ days })),
  clearDemo: () => request<{ ok: boolean }>('/demo', { method: 'DELETE' }),

  /* -------------------------------- Finanzas ------------------------------- */
  products: (includeInactive = true) =>
    request<{ items: Product[] }>(`/products${includeInactive ? '?all=1' : ''}`),
  createProduct: (body: {
    name: string;
    description?: string | null;
    category: string;
    costCents: number;
    priceCents: number;
    active?: boolean;
  }) => request<{ product: Product }>('/products', json(body)),
  updateProduct: (
    id: string,
    body: Partial<{
      name: string;
      description: string | null;
      category: string;
      costCents: number;
      priceCents: number;
      active: boolean;
    }>,
  ) => request<{ product: Product }>(`/products/${id}`, json(body, 'PATCH')),
  deleteProduct: (id: string) =>
    request<{ deleted: boolean; deactivated: boolean }>(`/products/${id}`, { method: 'DELETE' }),

  sales: (params: { from: string; to: string; status?: string; q?: string; limit?: number }) =>
    request<SalesResponse>(
      `/sales${query({
        from: params.from,
        to: params.to,
        status: params.status ?? 'all',
        q: params.q,
        limit: params.limit,
      })}`,
    ),
  createSale: (body: {
    items: { productId: string; quantity: number }[];
    paymentMethod: PaymentMethod;
    discountCents: number;
    notes?: string | null;
    businessDate: string;
  }) => request<{ sale: Sale; cashOpen: boolean }>('/sales', json(body)),
  cancelSale: (id: string, reason: string) =>
    request<{ sale: Sale }>(`/sales/${id}/cancel`, json({ reason })),
  returnSale: (
    id: string,
    body: { items: { saleItemId: string; quantity: number }[]; reason: string; method?: PaymentMethod },
  ) => request<{ sale: Sale }>(`/sales/${id}/returns`, json(body)),

  analytics: (from: string, to: string) =>
    request<Analytics>(`/analytics${query({ from, to })}`),

  cash: () => request<CashState>('/cash'),
  openCash: (openingCents: number, notes: string) =>
    request<{ ok: boolean }>('/cash/open', json({ openingCents, notes })),
  addMovement: (body: {
    type: 'income' | 'expense' | 'withdrawal' | 'adjustment';
    method: PaymentMethod;
    amountCents: number;
    description: string;
    direction?: 'in' | 'out';
  }) => request<{ movement: unknown }>('/cash/movements', json(body)),
  closeCash: (countedCents: number, notes: string) =>
    request<{ closing: Closing & { differenceCents: number } }>('/cash/close', json({ countedCents, notes })),
  closings: () => request<{ items: Closing[] }>('/cash/closings'),
  closingDetail: (id: string) => request<ClosingDetail>(`/cash/closings/${id}`),
};
