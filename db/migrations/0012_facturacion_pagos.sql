-- Facturación, contrato, domiciliación SEPA y pagos.
--
--  - Las facturas se preparan como borrador y, al emitirse, reciben número correlativo dentro de su serie y año,
--    quedan congeladas y se encadenan por huella (cada una lleva la huella de la anterior de su serie).
--  - Una factura emitida no se edita ni se borra: se corrige con una rectificativa.
--  - Los datos del emisor y del cliente se copian dentro de la factura: si alguien cambia de domicilio, la factura no cambia.
--  - El IBAN de un mandato se guarda cifrado; en claro solo quedan los cuatro últimos dígitos.

-- Datos fiscales de cada persona, para sus facturas. Los escribe ella.
CREATE TABLE billing_profiles (
  user_id     uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  legal_name  text NOT NULL CHECK (char_length(legal_name) BETWEEN 2 AND 120),
  tax_id      text NOT NULL DEFAULT '' CHECK (char_length(tax_id) <= 20),
  address     text NOT NULL DEFAULT '' CHECK (char_length(address) <= 200),
  postal_code text NOT NULL DEFAULT '' CHECK (char_length(postal_code) <= 12),
  city        text NOT NULL DEFAULT '' CHECK (char_length(city) <= 80),
  country     text NOT NULL DEFAULT 'ES' CHECK (country ~ '^[A-Z]{2}$'),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Último número dado en cada serie y año. Se incrementa dentro de la misma operación que emite la factura.
CREATE TABLE invoice_counters (
  series      text NOT NULL CHECK (series ~ '^[A-Z]{1,3}$'),
  year        integer NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  last_number integer NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  PRIMARY KEY (series, year)
);

CREATE TABLE invoices (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Si la persona borra su cuenta la factura se conserva (obligación fiscal): sus datos están copiados en `customer`.
  user_id        uuid REFERENCES users(id) ON DELETE SET NULL,
  kind           text NOT NULL CHECK (kind IN ('completa','simplificada','rectificativa')),
  status         text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued')),
  series         text CHECK (series IS NULL OR series ~ '^[A-Z]{1,3}$'),
  year           integer,
  number         integer CHECK (number IS NULL OR number > 0),
  code           text UNIQUE,
  rectifies_id   uuid REFERENCES invoices(id) ON DELETE RESTRICT,
  rectify_reason text CHECK (rectify_reason IS NULL OR char_length(rectify_reason) <= 300),
  source         text NOT NULL DEFAULT 'libre' CHECK (source IN ('paquete','plan','libre')),
  source_ref     text CHECK (source_ref IS NULL OR char_length(source_ref) <= 80),
  issuer         jsonb NOT NULL,
  customer       jsonb NOT NULL,
  lines          jsonb NOT NULL,
  base_cents     integer NOT NULL,
  vat_cents      integer NOT NULL,
  total_cents    integer NOT NULL,
  operation_date date NOT NULL,
  issued_at      timestamptz,
  prev_hash      text CHECK (prev_hash IS NULL OR prev_hash ~ '^[0-9a-f]{64}$'),
  hash           text CHECK (hash IS NULL OR hash ~ '^[0-9a-f]{64}$'),
  payment_method text NOT NULL DEFAULT '' CHECK (char_length(payment_method) <= 40),
  payment_ref    text NOT NULL DEFAULT '' CHECK (char_length(payment_ref) <= 120),
  created_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (base_cents + vat_cents = total_cents),
  -- Emitida: con número, fecha y huella. Borrador: sin nada de eso.
  CHECK ((status = 'issued') = (number IS NOT NULL AND code IS NOT NULL AND issued_at IS NOT NULL AND hash IS NOT NULL)),
  CHECK ((kind = 'rectificativa') = (rectifies_id IS NOT NULL))
);
CREATE UNIQUE INDEX invoices_number_idx ON invoices (series, year, number) WHERE number IS NOT NULL;
CREATE INDEX invoices_user_idx ON invoices (user_id, issued_at DESC);
CREATE INDEX invoices_status_idx ON invoices (status, created_at DESC);
-- La misma operación no se factura dos veces (las rectificativas van aparte).
CREATE UNIQUE INDEX invoices_source_idx ON invoices (source, source_ref) WHERE source_ref IS NOT NULL AND kind <> 'rectificativa';

-- Contrato de la plataforma: cada persona acepta el texto exacto de su versión, con huella y sello.
CREATE TABLE contract_acceptances (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version         text NOT NULL CHECK (char_length(version) <= 40),
  role            text NOT NULL CHECK (role IN ('member','professional')),
  document_sha256 text NOT NULL CHECK (document_sha256 ~ '^[0-9a-f]{64}$'),
  accepted_at     timestamptz NOT NULL,
  signature       text NOT NULL CHECK (signature ~ '^[0-9a-f]{64}$'),
  seal            text NOT NULL CHECK (seal ~ '^[0-9a-f]{64}$'),
  UNIQUE (user_id, version)
);

-- Orden de domiciliación de adeudo directo SEPA (mandato). Una viva por persona; se revoca cuando quiera.
CREATE TABLE sepa_mandates (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reference       text NOT NULL UNIQUE CHECK (reference ~ '^[A-Z0-9-]{6,35}$'),
  holder          text NOT NULL CHECK (char_length(holder) BETWEEN 2 AND 120),
  iban_enc        text NOT NULL,
  iban_last4      text NOT NULL CHECK (iban_last4 ~ '^[0-9A-Z]{4}$'),
  country         text NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
  recurrent       boolean NOT NULL DEFAULT true,
  document        text NOT NULL CHECK (char_length(document) BETWEEN 50 AND 6000),
  document_sha256 text NOT NULL CHECK (document_sha256 ~ '^[0-9a-f]{64}$'),
  signed_at       timestamptz NOT NULL,
  signature       text NOT NULL CHECK (signature ~ '^[0-9a-f]{64}$'),
  seal            text NOT NULL CHECK (seal ~ '^[0-9a-f]{64}$'),
  revoked_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sepa_mandates_one_active_idx ON sepa_mandates (user_id) WHERE revoked_at IS NULL;

-- Un cobro: lo que alguien debe pagar a la casa y por dónde. El importe es el total, con IVA.
-- `code` es la referencia única del pago: va en el concepto de la transferencia y es el número de pedido del TPV.
CREATE TABLE payments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose       text NOT NULL CHECK (purpose IN ('paquete','plan')),
  plan_id       text CHECK (plan_id IS NULL OR plan_id ~ '^[a-z0-9-]{2,40}$'),
  order_id      uuid REFERENCES pleasure_orders(id) ON DELETE SET NULL,
  amount_cents  integer NOT NULL CHECK (amount_cents > 0),
  method        text NOT NULL CHECK (method IN ('transferencia','bizum','tarjeta','domiciliacion')),
  code          text NOT NULL UNIQUE CHECK (code ~ '^[0-9]{4}[0-9A-Z]{8}$'),
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','cancelled')),
  -- Cómo se dio por cobrado: a mano, por el extracto del banco o por el TPV.
  settled_via   text CHECK (settled_via IS NULL OR settled_via IN ('manual','extracto','tpv')),
  settled_ref   text CHECK (settled_ref IS NULL OR char_length(settled_ref) <= 120),
  response_code text CHECK (response_code IS NULL OR char_length(response_code) <= 8),
  created_at    timestamptz NOT NULL DEFAULT now(),
  paid_at       timestamptz,
  CHECK ((purpose = 'paquete') = (plan_id IS NOT NULL)),
  CHECK ((status = 'paid') = (paid_at IS NOT NULL))
);
CREATE INDEX payments_user_idx ON payments (user_id, created_at DESC);
CREATE INDEX payments_status_idx ON payments (status, created_at DESC);
-- Un solo cobro abierto por cosa: el mismo paquete o el mismo pedido no se cobra dos veces a la vez.
CREATE UNIQUE INDEX payments_one_open_plan_idx ON payments (user_id, plan_id) WHERE status = 'pending' AND purpose = 'paquete';
CREATE UNIQUE INDEX payments_one_open_order_idx ON payments (order_id) WHERE status = 'pending' AND purpose = 'plan';
