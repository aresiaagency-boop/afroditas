-- El palacio de El Portal Rojo: convenio de material, permisos de cámara y La Bóveda Roja.
--
-- Reglas que este esquema sostiene:
--  - Una Amante no guarda material sin haber firmado antes su convenio con la casa (red_conventions).
--  - Nadie graba con otra persona sin un permiso de cámara que la Amante concede antes (red_camera_permits),
--    y el Amado deja constancia de que acepta aparecer al pedirlo.
--  - Una pieza solo la ve quien tiene un acceso vivo, con fecha de fin (red_media_grants).
--  - Quien aparece en una pieza puede retirarla cuando quiera: deja de verse y su archivo se borra.
--    Queda el apunte de que existió y se retiró, sin el archivo.
--  - No hay columna de precio: ni grabar ni ver una pieza se cobra aparte.

-- Convenio de material entre la Amante y la casa. Texto exacto, huella SHA-256, firma y sello.
CREATE TABLE red_conventions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document        text NOT NULL CHECK (char_length(document) BETWEEN 50 AND 8000),
  document_sha256 text NOT NULL CHECK (document_sha256 ~ '^[0-9a-f]{64}$'),
  signed_at       timestamptz NOT NULL,
  signature       text NOT NULL CHECK (signature ~ '^[0-9a-f]{64}$'),
  seal            text NOT NULL CHECK (seal ~ '^[0-9a-f]{64}$'),
  revoked_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
-- Un solo convenio vivo por Amante.
CREATE UNIQUE INDEX red_conventions_one_active_idx ON red_conventions (pro_id) WHERE revoked_at IS NULL;

-- Permiso de cámara: lo pide el Amado (y con eso acepta aparecer) y lo concede la Amante por unas horas.
CREATE TABLE red_camera_permits (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pro_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','granted','declined','ended')),
  hours             smallint NOT NULL DEFAULT 6 CHECK (hours BETWEEN 1 AND 24),
  member_consent_at timestamptz NOT NULL DEFAULT now(),
  decided_at        timestamptz,
  expires_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (member_id <> pro_id)
);
CREATE INDEX red_camera_permits_pro_idx ON red_camera_permits (pro_id, created_at DESC);
CREATE INDEX red_camera_permits_member_idx ON red_camera_permits (member_id, created_at DESC);
-- Uno abierto por pareja: nada de insistir.
CREATE UNIQUE INDEX red_camera_permits_one_open_idx ON red_camera_permits (member_id, pro_id) WHERE status IN ('pending','granted');

-- Pieza de La Bóveda Roja. Siempre es de la Amante; `member_id` es el Amado que aparece, si aparece alguien.
CREATE TABLE red_media (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id     uuid REFERENCES users(id) ON DELETE CASCADE,
  permit_id     uuid REFERENCES red_camera_permits(id) ON DELETE SET NULL,
  recorded_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  title         text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  persona       text NOT NULL DEFAULT '' CHECK (char_length(persona) <= 80),
  practice_id   text CHECK (practice_id IS NULL OR practice_id ~ '^[a-z0-9-]{3,40}$'),
  duration_s    integer NOT NULL CHECK (duration_s BETWEEN 1 AND 3600),
  bytes         bigint NOT NULL DEFAULT 0 CHECK (bytes >= 0),
  mime          text NOT NULL DEFAULT 'video/webm' CHECK (mime ~ '^video/[a-z0-9.+-]{2,40}$'),
  sha256        text CHECK (sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$'),
  -- NULL mientras la casa no tenga almacén privado: existe la ficha y la huella, no el archivo.
  storage_key   text,
  media_seed    text NOT NULL,
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active','hidden','withdrawn')),
  hidden_reason text NOT NULL DEFAULT '' CHECK (char_length(hidden_reason) <= 300),
  withdrawn_at  timestamptz,
  withdrawn_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (member_id IS NULL OR member_id <> pro_id)
);
CREATE INDEX red_media_pro_idx ON red_media (pro_id, created_at DESC);
CREATE INDEX red_media_member_idx ON red_media (member_id, created_at DESC) WHERE member_id IS NOT NULL;

-- Quién ve una pieza y hasta cuándo. `gifted_at`: la Amante se la ha regalado a esa persona.
CREATE TABLE red_media_grants (
  media_id   uuid NOT NULL REFERENCES red_media(id) ON DELETE CASCADE,
  viewer_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  gifted_at  timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (media_id, viewer_id)
);
CREATE INDEX red_media_grants_viewer_idx ON red_media_grants (viewer_id, expires_at);

-- El Amado pide que le regalen todo lo que han creado juntos. Decide ella.
CREATE TABLE red_media_requests (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pro_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','granted','declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  CHECK (member_id <> pro_id)
);
CREATE INDEX red_media_requests_pro_idx ON red_media_requests (pro_id, created_at DESC);
CREATE UNIQUE INDEX red_media_requests_one_open_idx ON red_media_requests (member_id, pro_id) WHERE status = 'pending';
