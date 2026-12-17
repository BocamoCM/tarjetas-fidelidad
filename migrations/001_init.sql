-- Esquema inicial de Fideliza
CREATE TABLE businesses (
  id              SERIAL PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  stamps_required INTEGER NOT NULL DEFAULT 10 CHECK (stamps_required BETWEEN 3 AND 20),
  reward_text     TEXT NOT NULL DEFAULT 'Premio gratis',
  welcome_stamps  INTEGER NOT NULL DEFAULT 0 CHECK (welcome_stamps >= 0),
  logo_path       TEXT,
  bg_image_path   TEXT,
  design          JSONB NOT NULL DEFAULT '{}'::jsonb,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
  business_id   INTEGER REFERENCES businesses(id) ON DELETE CASCADE,
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (role = 'admin' OR business_id IS NOT NULL)
);

CREATE TABLE customers (
  id               SERIAL PRIMARY KEY,
  business_id      INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  token            TEXT NOT NULL UNIQUE,      -- enlace secreto de la tarjeta
  code             TEXT NOT NULL,             -- código corto para teclear en caja
  name             TEXT NOT NULL,
  phone            TEXT,
  email            TEXT,
  stamps           INTEGER NOT NULL DEFAULT 0 CHECK (stamps >= 0),
  total_stamps     INTEGER NOT NULL DEFAULT 0,
  rewards_redeemed INTEGER NOT NULL DEFAULT 0,
  last_visit_at    TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, code)
);
CREATE UNIQUE INDEX customers_business_phone ON customers (business_id, phone) WHERE phone IS NOT NULL;
CREATE INDEX customers_business_name ON customers (business_id, lower(name));

CREATE TABLE events (
  id          BIGSERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type        TEXT NOT NULL CHECK (type IN ('join', 'stamp', 'redeem', 'undo')),
  amount      INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX events_business_created ON events (business_id, created_at DESC);
CREATE INDEX events_customer_created ON events (customer_id, created_at DESC);

-- Tabla de sesiones (connect-pg-simple)
CREATE TABLE "session" (
  "sid"    VARCHAR NOT NULL PRIMARY KEY,
  "sess"   JSON NOT NULL,
  "expire" TIMESTAMP(6) NOT NULL
);
CREATE INDEX "IDX_session_expire" ON "session" ("expire");
