-- Finanzas de las Amantes: «planes de placer», pedidos, liquidaciones, gastos y objetivo del mes.
--
-- Un plan de placer es CONTENIDO o un SERVICIO A DISTANCIA (una pieza a medida, un audio, un relato, un rol por
-- mensajes…) que ofrece la Amante y que un Amado con match puede pedir. Nunca un encuentro en persona: por eso aquí
-- no hay fecha de cita, lugar, duración ni agenda, y ninguna de estas tablas se une a las de encuentros o agenda.
-- La casa se queda como mucho el 20 % del precio sin IVA; el tope está en el código y en estas tablas.

-- Lo que ofrece cada Amante: un tipo del catálogo de la casa (src/lib/finance/services.ts), con su título y su precio.
CREATE TABLE pleasure_plans (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind ~ '^[a-z0-9-]{3,40}$'),
  title       text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 400),
  -- Céntimos, sin IVA. De 5 € a 5.000 €.
  price_cents integer NOT NULL CHECK (price_cents BETWEEN 500 AND 500000),
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','retired')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pleasure_plans_pro_idx ON pleasure_plans (pro_id, status);
-- Un plan vivo por Amante y tipo.
CREATE UNIQUE INDEX pleasure_plans_one_live_idx ON pleasure_plans (pro_id, kind) WHERE status <> 'retired';

-- Pedido: lo pide él, lo acepta ella, la casa confirma el cobro, ella entrega y él confirma que lo recibió.
-- El precio, la parte de la casa y el neto de ella quedan congelados en el pedido. El IVA va aparte y no se reparte.
CREATE TABLE pleasure_orders (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id      uuid REFERENCES pleasure_plans(id) ON DELETE SET NULL,
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind ~ '^[a-z0-9-]{3,40}$'),
  title        text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 80),
  note         text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  base_cents   integer NOT NULL CHECK (base_cents BETWEEN 500 AND 500000),
  fee_bps      integer NOT NULL CHECK (fee_bps BETWEEN 0 AND 2000),
  fee_cents    integer NOT NULL CHECK (fee_cents >= 0),
  net_cents    integer NOT NULL CHECK (net_cents >= 0),
  vat_cents    integer NOT NULL CHECK (vat_cents >= 0),
  status       text NOT NULL DEFAULT 'requested'
               CHECK (status IN ('requested','accepted','declined','paid','delivered','confirmed','cancelled','refunded')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  accepted_at  timestamptz,
  paid_at      timestamptz,
  paid_ref     text CHECK (paid_ref IS NULL OR char_length(paid_ref) <= 120),
  delivered_at timestamptz,
  confirmed_at timestamptz,
  -- Quién lo confirmó: él, o el sistema al pasar el plazo sin respuesta.
  confirmed_by text CHECK (confirmed_by IS NULL OR confirmed_by IN ('member','system')),
  closed_at    timestamptz,
  closed_by    text CHECK (closed_by IS NULL OR closed_by IN ('member','pro','admin')),
  close_note   text CHECK (close_note IS NULL OR char_length(close_note) <= 200),
  CHECK (pro_id <> member_id),
  CHECK (fee_cents + net_cents = base_cents),
  CHECK (fee_cents * 10000 <= base_cents::bigint * 2000)
);
CREATE INDEX pleasure_orders_pro_idx ON pleasure_orders (pro_id, requested_at DESC);
CREATE INDEX pleasure_orders_member_idx ON pleasure_orders (member_id, requested_at DESC);
CREATE INDEX pleasure_orders_status_idx ON pleasure_orders (status, delivered_at);
-- Sin insistir: un pedido abierto por pareja y tipo.
CREATE UNIQUE INDEX pleasure_orders_one_open_idx ON pleasure_orders (pro_id, member_id, kind)
  WHERE status IN ('requested','accepted','paid','delivered');

-- Liquidación: nace cuando el pedido queda confirmado. Lleva la prueba de sus propios datos (huella y sello),
-- espera unos días por si hay que devolver el dinero y la paga la casa apuntando la referencia.
CREATE TABLE pleasure_settlements (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id     uuid NOT NULL UNIQUE REFERENCES pleasure_orders(id) ON DELETE CASCADE,
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind         text NOT NULL,
  base_cents   integer NOT NULL CHECK (base_cents > 0),
  fee_bps      integer NOT NULL CHECK (fee_bps BETWEEN 0 AND 2000),
  fee_cents    integer NOT NULL CHECK (fee_cents >= 0),
  net_cents    integer NOT NULL CHECK (net_cents >= 0),
  status       text NOT NULL DEFAULT 'verified' CHECK (status IN ('verified','paid','void')),
  proof_sha256 text NOT NULL CHECK (proof_sha256 ~ '^[0-9a-f]{64}$'),
  seal         text NOT NULL CHECK (seal ~ '^[0-9a-f]{64}$'),
  confirmed_at timestamptz NOT NULL,
  payable_at   timestamptz NOT NULL,
  paid_at      timestamptz,
  paid_ref     text CHECK (paid_ref IS NULL OR char_length(paid_ref) <= 120),
  void_reason  text CHECK (void_reason IS NULL OR char_length(void_reason) <= 200),
  CHECK (fee_cents + net_cents = base_cents)
);
CREATE INDEX pleasure_settlements_pro_idx ON pleasure_settlements (pro_id, confirmed_at DESC);
CREATE INDEX pleasure_settlements_status_idx ON pleasure_settlements (status, payable_at);

-- Gastos: los apunta ella y solo los lee ella. Ninguna consulta de administración toca esta tabla.
CREATE TABLE finance_expenses (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concept      text NOT NULL CHECK (char_length(concept) BETWEEN 2 AND 120),
  category     text NOT NULL CHECK (category IN ('equipo','vestuario','atrezo','herramientas','plataforma','gestoria','formacion','otros')),
  amount_cents integer NOT NULL CHECK (amount_cents BETWEEN 1 AND 10000000),
  spent_on     date NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX finance_expenses_pro_idx ON finance_expenses (pro_id, spent_on DESC);

-- Objetivo del mes: una cifra que fija ella. También es solo suya.
CREATE TABLE finance_goals (
  pro_id             uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  monthly_goal_cents integer NOT NULL CHECK (monthly_goal_cents BETWEEN 100 AND 100000000),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
