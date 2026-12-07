-- Comisión de Templo: lo que AFRODITAS paga a un club por la actividad EN LA PLATAFORMA de las Amantes de su casa.
-- Sale siempre de la parte de la casa (AFRODITAS). A la Amante no se le descuenta nada: su liquidación no cambia,
-- y por eso `amount_cents` nunca puede pasar de `house_cents`.
-- Solo hay dos orígenes: un plan de placer liquidado (contenido a distancia) y la cuota mensual de la Amante.
-- No hay, ni puede haber, comisión sobre un encuentro.
CREATE TABLE temple_commissions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  temple_id    uuid NOT NULL REFERENCES temples(id) ON DELETE CASCADE,
  -- De quién era la actividad. Lo lee Dirección; a la cuenta del Templo solo le llegan totales por mes.
  pro_id       uuid REFERENCES users(id) ON DELETE SET NULL,
  source       text NOT NULL CHECK (source IN ('plan','cuota')),
  -- El identificador de la liquidación, o «cuenta:AAAA-MM» para una cuota.
  source_ref   text NOT NULL CHECK (char_length(source_ref) BETWEEN 6 AND 80),
  base_cents   integer NOT NULL CHECK (base_cents > 0),
  -- La parte de la casa en esa operación: el tope de la comisión.
  house_cents  integer NOT NULL CHECK (house_cents >= 0),
  bps          integer NOT NULL CHECK (bps BETWEEN 1 AND 1000),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  earned_at    timestamptz NOT NULL,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','void')),
  paid_at      timestamptz,
  paid_ref     text CHECK (paid_ref IS NULL OR char_length(paid_ref) <= 120),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_ref),
  CHECK (amount_cents <= house_cents),
  CHECK ((status = 'paid') = (paid_at IS NOT NULL))
);
CREATE INDEX temple_commissions_temple_idx ON temple_commissions (temple_id, status, earned_at DESC);
