-- Morgan: el reparto del beneficio neto de la casa.
-- Los porcentajes viven AQUÍ, en una fila que solo escribe el Director General desde su panel. No están en el
-- código ni en el repositorio (que es público): la fila nace a cero y a cero no reparte nada.
-- El reparto sale siempre de la parte de la casa. A una Amante no se le descuenta nada de lo que cobra por sus planes.
CREATE TABLE morgan_settings (
  one           boolean PRIMARY KEY DEFAULT true CHECK (one),
  -- Reserva del Director General, sobre el neto de todo el ecosistema.
  ceo_bps       integer NOT NULL DEFAULT 0 CHECK (ceo_bps BETWEEN 0 AND 5000),
  -- Sobre el resto: la Amante que llegó sola; la que llegó por un colaborador y su colaborador; el socio; la sociedad.
  solo_bps      integer NOT NULL DEFAULT 0 CHECK (solo_bps BETWEEN 0 AND 10000),
  team_bps      integer NOT NULL DEFAULT 0 CHECK (team_bps BETWEEN 0 AND 10000),
  collab_bps    integer NOT NULL DEFAULT 0 CHECK (collab_bps BETWEEN 0 AND 10000),
  partner_bps   integer NOT NULL DEFAULT 0 CHECK (partner_bps BETWEEN 0 AND 10000),
  company_bps   integer NOT NULL DEFAULT 0 CHECK (company_bps BETWEEN 0 AND 10000),
  -- Costes directos y comisiones de cobro, como porcentaje estimado del ingreso. Lo fija Dirección con la gestoría.
  cost_bps      integer NOT NULL DEFAULT 0 CHECK (cost_bps BETWEEN 0 AND 9000),
  partner_label text NOT NULL DEFAULT 'Socio' CHECK (char_length(partner_label) BETWEEN 2 AND 40),
  -- Desde cuándo reparte Morgan. Vacío = no reparte: solo enseña la vista previa.
  active_since  timestamptz,
  updated_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  -- Ninguna de las dos formas de llegar puede repartir más de lo que hay.
  CHECK (solo_bps + partner_bps + company_bps <= 10000),
  CHECK (team_bps + collab_bps + partner_bps + company_bps <= 10000)
);
INSERT INTO morgan_settings DEFAULT VALUES;

-- Lo que el reparto deja a una persona: a la Amante por su gestión y, si figuraba en una casa, a su colaborador.
-- Solo nace de ingresos de la plataforma: la parte de la casa en un plan de placer liquidado (contenido a distancia)
-- o un paquete que ella recomendó y el Amado confirmó. Nunca de un encuentro.
CREATE TABLE morgan_shares (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role         text NOT NULL CHECK (role IN ('amante','colaborador')),
  -- De quién fue la gestión.
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- El colaborador (un Templo con cuenta), cuando el apunte es suyo.
  temple_id    uuid REFERENCES temples(id) ON DELETE CASCADE,
  source       text NOT NULL CHECK (source IN ('plan','paquete')),
  source_ref   text NOT NULL CHECK (char_length(source_ref) BETWEEN 6 AND 80),
  -- Lo que ingresó la casa en esa operación (sin IVA) y lo que quedó para repartir tras costes y reserva.
  house_cents  integer NOT NULL CHECK (house_cents >= 0),
  net_cents    integer NOT NULL CHECK (net_cents >= 0),
  bps          integer NOT NULL CHECK (bps BETWEEN 0 AND 10000),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  earned_at    timestamptz NOT NULL,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','void')),
  paid_at      timestamptz,
  paid_ref     text CHECK (paid_ref IS NULL OR char_length(paid_ref) <= 120),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role, source, source_ref),
  CHECK (net_cents <= house_cents AND amount_cents <= net_cents),
  CHECK ((role = 'colaborador') = (temple_id IS NOT NULL)),
  CHECK ((status = 'paid') = (paid_at IS NOT NULL))
);
CREATE INDEX morgan_shares_pro_idx ON morgan_shares (pro_id, role, earned_at DESC);
CREATE INDEX morgan_shares_temple_idx ON morgan_shares (temple_id, earned_at DESC);
