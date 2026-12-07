-- Templos con cuenta propia.
-- Un club entra con su propia cuenta, organiza su ficha (logotipo y datos de contacto, bajo su responsabilidad)
-- y lleva la lista de las Amantes que han aceptado figurar en su casa. Cada Amante sigue teniendo su propia cuenta.
-- Aquí no hay porcentajes, ni caja, ni nada que el club cobre a una Amante: no existe columna para ello.

ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin','professional','member','temple'));

ALTER TABLE temples
  -- La cuenta que lleva el Templo. Una cuenta, un Templo.
  ADD COLUMN owner_id            uuid UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  -- Quién responde del local: razón social o nombre de la persona titular.
  ADD COLUMN legal_name          text NOT NULL DEFAULT '' CHECK (char_length(legal_name) <= 120),
  -- Datos públicos de contacto del local. Los escribe el Templo y responde de ellos.
  ADD COLUMN address             text NOT NULL DEFAULT '' CHECK (char_length(address) <= 200),
  ADD COLUMN phone               text NOT NULL DEFAULT '' CHECK (phone ~ '^[0-9 +()-]{0,24}$'),
  ADD COLUMN website             text NOT NULL DEFAULT '' CHECK (website = '' OR (website ~ '^https://[^[:space:]]+$' AND char_length(website) <= 180)),
  -- Logotipo: una imagen pequeña guardada en la propia base (no hay almacén de medios). Solo PNG, JPEG o WebP.
  ADD COLUMN logo_mime           text CHECK (logo_mime IS NULL OR logo_mime IN ('image/png','image/jpeg','image/webp')),
  ADD COLUMN logo_b64            text CHECK (logo_b64 IS NULL OR char_length(logo_b64) <= 280000),
  ADD COLUMN logo_sha256         text CHECK (logo_sha256 IS NULL OR logo_sha256 ~ '^[0-9a-f]{64}$'),
  -- Compromiso de la casa, aceptado por la cuenta del Templo: versión, quién firma, cuándo y huella del texto exacto.
  ADD COLUMN house_terms_version text CHECK (house_terms_version IS NULL OR char_length(house_terms_version) <= 40),
  ADD COLUMN house_terms_signer  text CHECK (house_terms_signer IS NULL OR char_length(house_terms_signer) BETWEEN 3 AND 120),
  ADD COLUMN house_terms_sha256  text CHECK (house_terms_sha256 IS NULL OR house_terms_sha256 ~ '^[0-9a-f]{64}$'),
  ADD COLUMN house_terms_at      timestamptz,
  ADD CONSTRAINT temples_logo_whole CHECK ((logo_b64 IS NULL) = (logo_mime IS NULL) AND (logo_b64 IS NULL) = (logo_sha256 IS NULL)),
  ADD CONSTRAINT temples_terms_whole CHECK ((house_terms_at IS NULL) = (house_terms_sha256 IS NULL));

-- Amantes de la casa. El Templo invita; solo ella acepta. Cualquiera de las dos partes lo termina, y ella sin dar motivos.
-- `show_on_profile` es de ella: decide si los datos de la casa salen en su perfil.
CREATE TABLE temple_members (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  temple_id       uuid NOT NULL REFERENCES temples(id) ON DELETE CASCADE,
  pro_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status          text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','declined','ended')),
  show_on_profile boolean NOT NULL DEFAULT true,
  invited_at      timestamptz NOT NULL DEFAULT now(),
  answered_at     timestamptz,
  ended_at        timestamptz,
  ended_by        text CHECK (ended_by IS NULL OR ended_by IN ('pro','temple','admin')),
  CHECK ((status = 'ended') = (ended_at IS NOT NULL)),
  CHECK (status <> 'invited' OR answered_at IS NULL),
  CHECK (status NOT IN ('active','declined') OR answered_at IS NOT NULL)
);
-- Una sola invitación o pertenencia viva por Templo y Amante.
CREATE UNIQUE INDEX temple_members_live_idx ON temple_members (temple_id, pro_id) WHERE status IN ('invited','active');
CREATE INDEX temple_members_pro_idx ON temple_members (pro_id, status);
CREATE INDEX temple_members_temple_idx ON temple_members (temple_id, status);
