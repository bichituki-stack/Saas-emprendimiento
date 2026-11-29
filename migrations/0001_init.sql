-- Esquema inicial de Caja · ventas, caja y rentabilidad.
-- Todo el dinero se guarda en centavos (INTEGER) para evitar errores de punto flotante.
-- Las ventas guardan una fotografía de precio y costo, por lo que cambiar un producto
-- nunca altera el historial.

CREATE TABLE settings (
  key   VARCHAR(128) PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE products (
  id          VARCHAR(36) PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT,
  category    VARCHAR(80) NOT NULL DEFAULT 'General',
  cost_cents  INTEGER NOT NULL CHECK (cost_cents >= 0),
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  is_demo     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  name_unique VARCHAR(255) GENERATED ALWAYS AS (CASE WHEN is_demo = 0 THEN LOWER(name) ELSE NULL END) STORED
);

CREATE UNIQUE INDEX products_name_unique ON products (name_unique);
CREATE INDEX products_active_idx ON products (active, category);

CREATE TABLE cash_sessions (
  id                   VARCHAR(36) PRIMARY KEY,
  opened_at            TEXT NOT NULL,
  opened_business_date TEXT NOT NULL,
  opening_cents        INTEGER NOT NULL CHECK (opening_cents >= 0),
  opening_notes        TEXT,
  closed_at            TEXT,
  closed_business_date TEXT,
  expected_cents       INTEGER,
  counted_cents        INTEGER,
  difference_cents     INTEGER,
  closing_notes        TEXT,
  status               TEXT NOT NULL CHECK (status IN ('open', 'closed')),
  is_demo              INTEGER NOT NULL DEFAULT 0,
  open_flag            VARCHAR(10) GENERATED ALWAYS AS (CASE WHEN status = 'open' THEN 'open' ELSE NULL END) STORED
);

CREATE UNIQUE INDEX cash_sessions_single_open ON cash_sessions (open_flag);
CREATE INDEX cash_sessions_opened_idx ON cash_sessions (opened_at DESC);

CREATE TABLE sales (
  id                 VARCHAR(36) PRIMARY KEY,
  number             INTEGER NOT NULL UNIQUE,
  created_at         TEXT NOT NULL,
  business_date      TEXT NOT NULL,
  session_id         VARCHAR(36) REFERENCES cash_sessions (id),
  payment_method     TEXT NOT NULL CHECK (payment_method IN ('cash', 'transfer', 'card', 'other')),
  subtotal_cents     INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  discount_cents     INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  total_cents        INTEGER NOT NULL CHECK (total_cents >= 0),
  cost_cents         INTEGER NOT NULL CHECK (cost_cents >= 0),
  profit_cents       INTEGER NOT NULL,
  refunded_cents     INTEGER NOT NULL DEFAULT 0 CHECK (refunded_cents >= 0),
  refunded_cost_cents INTEGER NOT NULL DEFAULT 0 CHECK (refunded_cost_cents >= 0),
  status             VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'cancelled')),
  cancelled_at       TEXT,
  cancel_reason      TEXT,
  notes              TEXT,
  is_demo            INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX sales_date_idx ON sales (business_date DESC, created_at DESC);
CREATE INDEX sales_status_idx ON sales (status, business_date);
CREATE INDEX sales_session_idx ON sales (session_id);

CREATE TABLE sale_items (
  id               VARCHAR(36) PRIMARY KEY,
  sale_id          VARCHAR(36) NOT NULL REFERENCES sales (id) ON DELETE CASCADE,
  product_id       VARCHAR(36),
  product_name     TEXT NOT NULL,
  category         TEXT NOT NULL,
  quantity         INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  unit_cost_cents  INTEGER NOT NULL CHECK (unit_cost_cents >= 0),
  discount_cents   INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  returned_qty     INTEGER NOT NULL DEFAULT 0 CHECK (returned_qty >= 0),
  refunded_amount_cents INTEGER NOT NULL DEFAULT 0 CHECK (refunded_amount_cents >= 0),
  CHECK (returned_qty <= quantity),
  CHECK (discount_cents <= quantity * unit_price_cents),
  CHECK (refunded_amount_cents <= quantity * unit_price_cents)
);

CREATE INDEX sale_items_sale_idx ON sale_items (sale_id);
CREATE INDEX sale_items_product_idx ON sale_items (product_id);

CREATE TABLE sale_returns (
  id            VARCHAR(36) PRIMARY KEY,
  sale_id       VARCHAR(36) NOT NULL REFERENCES sales (id) ON DELETE CASCADE,
  created_at    TEXT NOT NULL,
  business_date TEXT NOT NULL,
  amount_cents  INTEGER NOT NULL CHECK (amount_cents >= 0),
  cost_cents    INTEGER NOT NULL CHECK (cost_cents >= 0),
  method        TEXT NOT NULL CHECK (method IN ('cash', 'transfer', 'card', 'other')),
  reason        TEXT NOT NULL,
  session_id    VARCHAR(36) REFERENCES cash_sessions (id),
  is_demo       INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX sale_returns_sale_idx ON sale_returns (sale_id);

CREATE TABLE sale_return_items (
  id           VARCHAR(36) PRIMARY KEY,
  return_id    VARCHAR(36) NOT NULL REFERENCES sale_returns (id) ON DELETE CASCADE,
  sale_item_id VARCHAR(36) NOT NULL REFERENCES sale_items (id),
  quantity     INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE cash_movements (
  id            VARCHAR(36) PRIMARY KEY,
  session_id    VARCHAR(36) REFERENCES cash_sessions (id),
  sale_id       VARCHAR(36) REFERENCES sales (id),
  return_id     VARCHAR(36) REFERENCES sale_returns (id),
  type          TEXT NOT NULL CHECK (type IN ('sale', 'income', 'expense', 'withdrawal', 'adjustment', 'refund', 'void')),
  method        TEXT NOT NULL CHECK (method IN ('cash', 'transfer', 'card', 'other')),
  amount_cents  INTEGER NOT NULL,
  description   TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  business_date TEXT NOT NULL,
  is_demo       INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX cash_movements_session_idx ON cash_movements (session_id);
CREATE INDEX cash_movements_date_idx ON cash_movements (business_date);
