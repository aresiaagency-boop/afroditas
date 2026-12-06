-- Redoor: «el Amado propone, la Amante dispone».
-- Las 33 Redside (prácticas de alta intensidad entre adultos), propuestas entre dos personas con match
-- y acuerdos firmados por ambas, con huella SHA-256. La plataforma no pone precio ni reserva nada.

-- Acceso ULTRAVIP: lo concede administración hasta una fecha. No hay cobro dentro de la app.
ALTER TABLE users ADD COLUMN ultravip_until timestamptz;

-- Las prácticas Redside son datos de la vida sexual (RGPD, art. 9): consentimiento propio, aparte del resto.
ALTER TABLE consents DROP CONSTRAINT IF EXISTS consents_kind_check;
ALTER TABLE consents ADD CONSTRAINT consents_kind_check
  CHECK (kind IN ('terms','adult_content','whatsapp','ai_assist','image_rights','intimate_preferences','redoor'));

-- Lo que un Amado desea y lo que una Amante está dispuesta a hablar. El id pertenece al catálogo de la app.
CREATE TABLE redside_choices (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  practice_id text NOT NULL CHECK (practice_id ~ '^[a-z0-9-]{3,40}$'),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, practice_id)
);

-- Propuesta: la escribe el Amado para una Amante con la que ya tiene match. Ella acepta todo, una parte o nada.
CREATE TABLE redoor_proposals (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idea         text NOT NULL DEFAULT '' CHECK (char_length(idea) <= 800),
  intensity    smallint NOT NULL CHECK (intensity BETWEEN 1 AND 5),
  practice_ids text[] NOT NULL CHECK (cardinality(practice_ids) BETWEEN 1 AND 6),
  accepted_ids text[] NOT NULL DEFAULT '{}',
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','withdrawn')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  decided_at   timestamptz,
  CHECK (member_id <> pro_id)
);
CREATE INDEX redoor_proposals_pro_idx ON redoor_proposals (pro_id, created_at DESC);
CREATE INDEX redoor_proposals_member_idx ON redoor_proposals (member_id, created_at DESC);
-- Una sola propuesta abierta por pareja: nada de insistir.
CREATE UNIQUE INDEX redoor_proposals_one_open_idx ON redoor_proposals (member_id, pro_id) WHERE status = 'pending';

-- Acuerdo: el texto exacto que firman los dos y su huella. Cualquiera de los dos puede retirarlo cuando quiera.
CREATE TABLE redoor_agreements (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id      uuid NOT NULL UNIQUE REFERENCES redoor_proposals(id) ON DELETE CASCADE,
  member_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pro_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document         text NOT NULL CHECK (char_length(document) BETWEEN 50 AND 8000),
  document_sha256  text NOT NULL CHECK (document_sha256 ~ '^[0-9a-f]{64}$'),
  member_signed_at timestamptz,
  member_signature text CHECK (member_signature IS NULL OR member_signature ~ '^[0-9a-f]{64}$'),
  pro_signed_at    timestamptz,
  pro_signature    text CHECK (pro_signature IS NULL OR pro_signature ~ '^[0-9a-f]{64}$'),
  seal             text CHECK (seal IS NULL OR seal ~ '^[0-9a-f]{64}$'),
  revoked_at       timestamptz,
  revoked_by       uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX redoor_agreements_member_idx ON redoor_agreements (member_id, created_at DESC);
CREATE INDEX redoor_agreements_pro_idx ON redoor_agreements (pro_id, created_at DESC);
