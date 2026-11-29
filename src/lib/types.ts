export type PaymentMethod = 'cash' | 'transfer' | 'card' | 'other';

export const PAYMENT_METHODS: { id: PaymentMethod; label: string; hint: string }[] = [
  { id: 'cash', label: 'Efectivo', hint: 'Entra a la caja' },
  { id: 'transfer', label: 'Transferencia', hint: 'No entra al efectivo' },
  { id: 'card', label: 'Tarjeta', hint: 'No entra al efectivo' },
  { id: 'other', label: 'Otro', hint: 'No entra al efectivo' },
];

export interface Product {
  id: string;
  name: string;
  description: string | null;
  category: string;
  costCents: number;
  priceCents: number;
  profitCents: number;
  marginPct: number;
  active: boolean;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SaleItem {
  id: string;
  productId: string | null;
  name: string;
  category: string;
  quantity: number;
  unitPriceCents: number;
  unitCostCents: number;
  lineTotalCents: number;
  discountCents: number;
  returnedQty: number;
  refundedAmountCents: number;
}

export interface Sale {
  id: string;
  number: number;
  createdAt: string;
  businessDate: string;
  paymentMethod: PaymentMethod;
  paymentLabel: string;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  costCents: number;
  profitCents: number;
  refundedCents: number;
  netRevenueCents: number;
  netCostCents: number;
  netProfitCents: number;
  status: 'completed' | 'cancelled';
  cancelledAt: string | null;
  cancelReason: string | null;
  notes: string | null;
  isDemo: boolean;
  units: number;
  returnedUnits: number;
  items: SaleItem[];
}

export interface SalesResponse {
  range: { from: string; to: string };
  items: Sale[];
  summary: {
    tickets: number;
    grossCents: number;
    revenueCents: number;
    costCents: number;
    profitCents: number;
    discountCents: number;
    refundedCents: number;
    cancelledCount: number;
    limit: number;
    offset: number;
  };
}

export interface Kpis {
  revenueCents: number;
  costCents: number;
  profitCents: number;
  marginPct: number;
  tickets: number;
  avgTicketCents: number;
  discountCents: number;
  refundedCents: number;
  expensesCents: number;
  cashSalesCents: number;
}

export interface ProductStat {
  productId: string | null;
  name: string;
  category: string;
  units: number;
  revenueCents: number;
  costCents: number;
  profitCents: number;
  marginPct: number;
}

export interface Analytics {
  today: string;
  range: { from: string; to: string };
  previousRange: { from: string; to: string };
  kpis: Kpis;
  previous: Kpis;
  series: {
    date: string;
    revenueCents: number;
    costCents: number;
    profitCents: number;
    expensesCents: number;
    tickets: number;
  }[];
  weekdays: { weekday: number; revenueCents: number; profitCents: number; tickets: number }[];
  products: ProductStat[];
  paymentMethods: { method: PaymentMethod; tickets: number; amountCents: number }[];
  cash: {
    open: boolean;
    sessionId: string | null;
    openedAt: string | null;
    openedBusinessDate: string | null;
    openingCents: number;
    expectedCents: number;
  };
}

export type CashMovementType =
  | 'sale'
  | 'income'
  | 'expense'
  | 'withdrawal'
  | 'adjustment'
  | 'refund'
  | 'void';

export interface CashMovement {
  id: string;
  type: CashMovementType;
  typeLabel: string;
  method: PaymentMethod;
  methodLabel: string;
  amountCents: number;
  description: string;
  createdAt: string;
  businessDate: string;
  saleId: string | null;
  isDemo: boolean;
}

export interface CashSummary {
  openingCents: number;
  salesCashCents: number;
  incomeCents: number;
  expenseCents: number;
  withdrawalCents: number;
  adjustmentCents: number;
  refundCents: number;
  voidCents: number;
  cashNetCents: number;
  expectedCents: number;
  nonCashSalesCents: number;
}

export interface CashState {
  session: {
    id: string;
    openedAt: string;
    openedBusinessDate: string;
    openingCents: number;
    openingNotes: string | null;
  } | null;
  summary: CashSummary;
  movements: CashMovement[];
  unattached: { items: CashMovement[]; cashNetCents: number };
  sessionSales: { count: number; netCents: number };
  lastClosing: {
    id: string;
    closedAt: string | null;
    expectedCents: number;
    countedCents: number;
    differenceCents: number;
  } | null;
}

export interface Closing {
  id: string;
  openedAt: string;
  closedAt: string | null;
  openedBusinessDate: string;
  closedBusinessDate: string | null;
  openingCents: number;
  expectedCents: number;
  countedCents: number;
  differenceCents: number;
  notes: string | null;
}

export interface ClosingDetail {
  closing: Closing & {
    openingNotes: string | null;
    summary: CashSummary;
  };
  movements: CashMovement[];
}

export interface BusinessProfile {
  id: string;
  name: string;
  ownerName: string;
  businessType: string;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface Settings {
  business: BusinessProfile;
  demoData: { products: number; sales: number };
  businessTypes: string[];
  today: string;
  account: { fullName: string; email: string | null; phone: string | null; role: string };
}

export interface AuthUser {
  id: string;
  role: 'superadmin' | 'business_admin';
  fullName: string;
  email: string | null;
  phone: string | null;
  business: {
    id: string;
    name: string;
    ownerName: string;
    businessType: string;
    status: 'active' | 'suspended';
  } | null;
}

export interface PublicInvitation {
  valid: boolean;
  status: 'active' | 'used' | 'revoked' | 'expired' | 'unknown';
  statusLabel: string;
  label: string | null;
  remainingUses: number;
  maxUses?: number;
  expiresAt: string | null;
}

export interface Invitation {
  id: string;
  code: string;
  path: string;
  label: string | null;
  note: string | null;
  createdAt: string;
  expiresAt: string | null;
  maxUses: number;
  uses: number;
  status: 'active' | 'used' | 'revoked' | 'expired';
  statusLabel: string;
  requestCount: number;
  approvedCount: number;
  revokedAt: string | null;
}

export interface AccessRequest {
  id: string;
  businessName: string;
  ownerName: string;
  businessType: string;
  email: string | null;
  phone: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  createdAt: string;
  expiresAt: string;
  remainingSeconds: number;
  reviewedAt: string | null;
  rejectionReason: string | null;
  invitationCode: string;
  businessId: string | null;
}

export interface AuditEvent {
  id: string;
  action: string;
  description: string;
  actorLabel: string | null;
  actorRole?: string | null;
  businessId: string | null;
  businessName: string | null;
  createdAt: string;
  entity?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface AdminOverview {
  serverTime: string;
  businesses: { total: number; active: number; suspended: number };
  requests: {
    pending: number;
    expired: number;
    approved: number;
    rejected: number;
    pendingPreview: {
      id: string;
      businessName: string;
      ownerName: string;
      createdAt: string;
      expiresAt: string;
      remainingSeconds: number;
    }[];
  };
  invitations: { total: number; active: number };
  users: { businessAdmins: number };
  sales: { total: number; last7Days: number };
  activity: AuditEvent[];
}

export interface AdminBusiness {
  id: string;
  name: string;
  ownerName: string;
  businessType: string;
  status: 'active' | 'suspended';
  suspendedReason: string | null;
  createdAt: string;
  admin: { name: string | null; email: string | null; phone: string | null };
  metrics: {
    sales: number;
    salesLast7Days: number;
    activeProducts: number;
    lastSaleAt: string | null;
    lastClosingAt: string | null;
    lastLoginAt: string | null;
    lastActivityAt: string | null;
  };
}

export interface AdminBusinessDetail {
  business: {
    id: string;
    name: string;
    ownerName: string;
    businessType: string;
    status: 'active' | 'suspended';
    createdAt: string;
    suspendedAt: string | null;
    suspendedReason: string | null;
  };
  admin: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    lastLoginAt: string | null;
    createdAt: string;
  } | null;
  metrics: {
    sales: number;
    revenueCents: number;
    costCents: number;
    profitCents: number;
    products: number;
    activeProducts: number;
    activeDaysLast7: number;
    salesLast7Days: number;
    revenueLast7DaysCents: number;
  };
  cash: { open: boolean; openedAt: string | null; openingCents: number; expectedCents: number };
  recentSales: {
    number: number;
    totalCents: number;
    createdAt: string;
    paymentMethod: PaymentMethod;
    status: string;
  }[];
  recentActivity: {
    id: string;
    action: string;
    description: string;
    actorLabel: string | null;
    createdAt: string;
  }[];
}
