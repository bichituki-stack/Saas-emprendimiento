-- Acerca · multiempresa, autenticación, invitaciones y auditoría.
-- Migración aditiva: conserva todos los datos existentes y los asigna al negocio
-- heredado (la instalación de un solo negocio que ya existía).

/* ------------------------------- Plataforma -------------------------------- */

CREATE TABLE businesses (
  id               VARCHAR(36) PRIMARY KEY,
  name             TEXT NOT NULL,
  owner_name       TEXT NOT NULL,
  business_type    VARCHAR(80) NOT NULL DEFAULT 'Otro',
  status           VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  suspended_at     TEXT,
  suspended_reason TEXT,
  is_demo          INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX businesses_status_idx ON businesses (status, created_at DESC);

CREATE TABLE users (
  id                  VARCHAR(36) PRIMARY KEY,
  business_id         VARCHAR(36) REFERENCES businesses (id) ON DELETE CASCADE,
  email               TEXT,
  phone               TEXT,
  password_hash       TEXT NOT NULL,
  password_salt       TEXT NOT NULL,
  role                TEXT NOT NULL CHECK (role IN ('superadmin', 'business_admin')),
  full_name           TEXT NOT NULL,
  status              VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  last_login_at       TEXT,
  password_changed_at TEXT,
  email_unique        VARCHAR(255) GENERATED ALWAYS AS (CASE WHEN email IS NOT NULL THEN LOWER(email) ELSE NULL END) STORED,
  phone_unique        VARCHAR(32) GENERATED ALWAYS AS (CASE WHEN phone IS NOT NULL THEN phone ELSE NULL END) STORED,
  superadmin_flag     VARCHAR(16) GENERATED ALWAYS AS (CASE WHEN role = 'superadmin' THEN role ELSE NULL END) STORED,
  CHECK (email IS NOT NULL OR phone IS NOT NULL),
  CHECK (
    (role = 'superadmin' AND business_id IS NULL)
    OR (role = 'business_admin' AND business_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX users_email_unique ON users (email_unique);
CREATE UNIQUE INDEX users_phone_unique ON users (phone_unique);
CREATE INDEX users_business_idx ON users (business_id);
CREATE UNIQUE INDEX users_single_superadmin ON users (superadmin_flag);

CREATE TABLE sessions (
  id           VARCHAR(36) PRIMARY KEY,
  user_id      VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL UNIQUE,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  revoked_at   TEXT,
  ip           TEXT,
  user_agent   TEXT
);

CREATE INDEX sessions_user_idx ON sessions (user_id, expires_at DESC);

CREATE TABLE invitations (
  id         VARCHAR(36) PRIMARY KEY,
  code       TEXT NOT NULL UNIQUE,
  label      TEXT,
  created_by VARCHAR(36) NOT NULL REFERENCES users (id),
  created_at TEXT NOT NULL,
  expires_at TEXT,
  max_uses   INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1),
  uses       INTEGER NOT NULL DEFAULT 0,
  revoked_at TEXT,
  revoked_by VARCHAR(36) REFERENCES users (id),
  note       TEXT
);

CREATE INDEX invitations_created_idx ON invitations (created_at DESC);
CREATE INDEX invitations_code_idx ON invitations (code);

CREATE TABLE access_requests (
  id               VARCHAR(36) PRIMARY KEY,
  invitation_id    VARCHAR(36) REFERENCES invitations (id),
  invitation_code  TEXT NOT NULL,
  business_name    TEXT NOT NULL,
  owner_name       TEXT NOT NULL,
  business_type    TEXT NOT NULL,
  email            TEXT,
  phone            TEXT,
  password_hash    TEXT NOT NULL,
  password_salt    TEXT NOT NULL,
  status           VARCHAR(20) NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  created_at       TEXT NOT NULL,
  expires_at       TEXT NOT NULL,
  reviewed_at      TEXT,
  reviewed_by      VARCHAR(36) REFERENCES users (id),
  rejection_reason TEXT,
  business_id      VARCHAR(36) REFERENCES businesses (id),
  user_id          VARCHAR(36) REFERENCES users (id),
  ip               TEXT,
  pending_email    VARCHAR(255) GENERATED ALWAYS AS (CASE WHEN status = 'pending' AND email IS NOT NULL THEN LOWER(email) ELSE NULL END) STORED,
  pending_phone    VARCHAR(32) GENERATED ALWAYS AS (CASE WHEN status = 'pending' AND phone IS NOT NULL THEN phone ELSE NULL END) STORED
);

CREATE INDEX access_requests_status_idx ON access_requests (status, created_at DESC);
CREATE INDEX access_requests_expiry_idx ON access_requests (status, expires_at);
CREATE UNIQUE INDEX access_requests_pending_email ON access_requests (pending_email);
CREATE UNIQUE INDEX access_requests_pending_phone ON access_requests (pending_phone);

CREATE TABLE password_resets (
  id           VARCHAR(36) PRIMARY KEY,
  user_id      VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL UNIQUE,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  used_at      TEXT,
  requested_ip TEXT
);

CREATE INDEX password_resets_user_idx ON password_resets (user_id, created_at DESC);

CREATE TABLE login_attempts (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  identifier TEXT NOT NULL,
  ip         TEXT,
  success    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX login_attempts_idx ON login_attempts (identifier, created_at DESC);

CREATE TABLE audit_logs (
  id            VARCHAR(36) PRIMARY KEY,
  business_id   VARCHAR(36),
  actor_user_id VARCHAR(36),
  actor_role    TEXT,
  actor_label   TEXT,
  action        TEXT NOT NULL,
  entity        TEXT,
  entity_id     VARCHAR(36),
  description   TEXT NOT NULL,
  metadata      TEXT,
  ip            TEXT,
  created_at    TEXT NOT NULL
);

CREATE INDEX audit_business_idx ON audit_logs (business_id, created_at DESC);
CREATE INDEX audit_created_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_action_idx ON audit_logs (action, created_at DESC);

/* --------------------------- Negocio heredado ------------------------------ */

INSERT INTO businesses (id, name, owner_name, business_type, status, created_at, updated_at)
SELECT
  'legacy-business-0001',
  COALESCE((SELECT value FROM settings WHERE key = 'business_name'), 'Mi negocio'),
  'Propietario',
  'Otro',
  'active',
  '2026-01-01T00:00:00.000Z',
  '2026-01-01T00:00:00.000Z'
WHERE EXISTS (SELECT 1 FROM products)
   OR EXISTS (SELECT 1 FROM sales)
   OR EXISTS (SELECT 1 FROM cash_sessions);

/* --------------------- Identificador de negocio por fila -------------------- */

ALTER TABLE products ADD COLUMN business_id VARCHAR(36) NOT NULL DEFAULT 'legacy-business-0001';
ALTER TABLE sales ADD COLUMN business_id VARCHAR(36) NOT NULL DEFAULT 'legacy-business-0001';
ALTER TABLE sales ADD COLUMN ticket_number INTEGER;
ALTER TABLE sale_items ADD COLUMN business_id VARCHAR(36) NOT NULL DEFAULT 'legacy-business-0001';
ALTER TABLE sale_returns ADD COLUMN business_id VARCHAR(36) NOT NULL DEFAULT 'legacy-business-0001';
ALTER TABLE cash_sessions ADD COLUMN business_id VARCHAR(36) NOT NULL DEFAULT 'legacy-business-0001';
ALTER TABLE cash_movements ADD COLUMN business_id VARCHAR(36) NOT NULL DEFAULT 'legacy-business-0001';

UPDATE sale_items
SET business_id = COALESCE((SELECT s.business_id FROM sales s WHERE s.id = sale_items.sale_id), business_id);

UPDATE sale_returns
SET business_id = COALESCE((SELECT s.business_id FROM sales s WHERE s.id = sale_returns.sale_id), business_id);

UPDATE cash_movements
SET business_id = COALESCE(
  (SELECT cs.business_id FROM cash_sessions cs WHERE cs.id = cash_movements.session_id),
  business_id
);

-- Folio visible por negocio (el folio interno `number` se conserva para no
-- reconstruir la tabla y no perder datos).
CREATE TABLE sales_numbering_tmp AS
SELECT id, ROW_NUMBER() OVER (PARTITION BY business_id ORDER BY created_at ASC, number ASC) AS rn
FROM sales;

UPDATE sales SET ticket_number = (SELECT rn FROM sales_numbering_tmp WHERE sales_numbering_tmp.id = sales.id);
DROP TABLE sales_numbering_tmp;

/* --------------------------------- Índices --------------------------------- */

DROP INDEX products_name_unique ON products;
ALTER TABLE products ADD COLUMN name_unique_business VARCHAR(255) GENERATED ALWAYS AS (CASE WHEN is_demo = 0 THEN CONCAT(business_id, ':', LOWER(name)) ELSE NULL END) STORED;
CREATE UNIQUE INDEX products_name_unique ON products (name_unique_business);

CREATE INDEX products_business_idx ON products (business_id, active, category);
CREATE INDEX sales_business_idx ON sales (business_id, business_date DESC);
CREATE INDEX sales_business_status_idx ON sales (business_id, status, business_date);
CREATE INDEX sales_ticket_unique ON sales (business_id, ticket_number);
CREATE INDEX sale_items_business_idx ON sale_items (business_id, product_id);
CREATE INDEX sale_returns_business_idx ON sale_returns (business_id, business_date);
CREATE INDEX cash_sessions_business_idx ON cash_sessions (business_id, opened_at DESC);
CREATE INDEX cash_movements_business_idx ON cash_movements (business_id, business_date);

DROP INDEX cash_sessions_single_open ON cash_sessions;
ALTER TABLE cash_sessions ADD COLUMN open_business_id VARCHAR(36) GENERATED ALWAYS AS (CASE WHEN status = 'open' THEN business_id ELSE NULL END) STORED;
CREATE UNIQUE INDEX cash_sessions_single_open ON cash_sessions (open_business_id);

DELETE FROM settings WHERE key IN ('pin_hash', 'pin_salt');
EOF