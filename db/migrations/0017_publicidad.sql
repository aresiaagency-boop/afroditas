-- Publicidad en el modo gratis.
-- La ven solo los Amados sin paquete activo. Una cuenta de pago no ve ninguna.
-- La campaña la pide una empresa y la revisa Dirección: nada sale sin que una persona de la casa la active.
-- Para elegir qué anuncio se enseña solo se usa la sección de la pantalla y los intereses que la propia persona
-- ha marcado en Ajustes. Nunca sus 33 experiencias, sus Redside, sus llamas, sus mensajes ni nada íntimo.
CREATE TABLE ad_campaigns (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advertiser     text NOT NULL CHECK (char_length(advertiser) BETWEEN 2 AND 120),
  -- Cómo contestar a la empresa. Solo lo lee Dirección.
  contact        text NOT NULL CHECK (char_length(contact) BETWEEN 5 AND 200),
  category       text NOT NULL CHECK (category IN ('moda','perfumeria','gastronomia','hoteles','viajes','bienestar','motor','relojeria','tecnologia','ocio','boutique')),
  headline       text NOT NULL CHECK (char_length(headline) BETWEEN 4 AND 70),
  body           text NOT NULL CHECK (char_length(body) BETWEEN 10 AND 180),
  cta            text NOT NULL DEFAULT 'Ver más' CHECK (char_length(cta) BETWEEN 2 AND 24),
  url            text NOT NULL CHECK (url ~ '^https://[^[:space:]]+$' AND char_length(url) BETWEEN 12 AND 300),
  status         text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','active','paused','ended','rejected')),
  starts_at      timestamptz,
  ends_at        timestamptz,
  -- Lo acordado con la empresa, sin IVA. Lo fija Dirección; la app no cobra nada por su cuenta.
  price_cents    integer NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  -- Tope de veces que se enseña. Sin tope, hasta que termine.
  impression_cap integer CHECK (impression_cap IS NULL OR impression_cap > 0),
  review_note    text CHECK (review_note IS NULL OR char_length(review_note) <= 300),
  reviewed_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  -- Una campaña que se enseña tiene fechas y la ha revisado alguien de Dirección.
  CHECK (status NOT IN ('active','paused') OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at AND reviewed_at IS NOT NULL))
);
CREATE INDEX ad_campaigns_status_idx ON ad_campaigns (status, ends_at);

-- Cuántas veces se ha enseñado y pulsado cada campaña, por día. A propósito NO hay registro por persona:
-- ni la casa ni la empresa pueden saber quién vio o pulsó un anuncio.
CREATE TABLE ad_stats (
  campaign_id uuid NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
  day         date NOT NULL,
  impressions integer NOT NULL DEFAULT 0 CHECK (impressions >= 0),
  clicks      integer NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  PRIMARY KEY (campaign_id, day)
);

-- Lo que una persona dice que le interesa, para la publicidad. Lo marca ella en Ajustes y lo quita cuando quiere.
-- La lista de categorías es cerrada y ninguna habla de su vida íntima («boutique» no se puede marcar).
CREATE TABLE ad_interests (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category   text NOT NULL CHECK (category IN ('moda','perfumeria','gastronomia','hoteles','viajes','bienestar','motor','relojeria','tecnologia','ocio')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category)
);
