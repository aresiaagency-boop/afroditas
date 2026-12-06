-- Membresías: el paquete que tiene cada cuenta y hasta cuándo.
-- El cobro no está aquí: lo confirma la casa (proveedor «manual») o, cuando lo haya, el procesador de pagos.
CREATE TABLE memberships (
  user_id            uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan               text NOT NULL CHECK (plan IN ('oro','ultra','macho-alfa','portal-rojo','diosa-gestion')),
  status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active','past_due','cancelled')),
  current_period_end timestamptz NOT NULL,
  provider           text NOT NULL DEFAULT 'manual' CHECK (char_length(provider) BETWEEN 2 AND 40),
  provider_ref       text CHECK (provider_ref IS NULL OR char_length(provider_ref) <= 200),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX memberships_plan_idx ON memberships (plan, current_period_end);

-- Solicitudes: quien quiere un paquete lo pide; la casa lo activa cuando confirma el pago.
CREATE TABLE membership_requests (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan       text NOT NULL CHECK (plan IN ('oro','ultra','macho-alfa','portal-rojo','diosa-gestion')),
  status     text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Una solicitud abierta por cuenta.
CREATE UNIQUE INDEX membership_requests_one_open_idx ON membership_requests (user_id) WHERE status = 'open';
