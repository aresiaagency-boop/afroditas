-- Templos de Placer: espacios afiliados. Un Templo pone el sitio, la hostelería y la seguridad.
-- Cada Amante sigue siendo independiente: decide dónde está, cuándo y con quién.
--
-- Lo que este esquema NO tiene, a propósito: turnos, asignaciones, cuenta de servicios, caja, cuotas ni multas;
-- ninguna columna que una un encuentro con un Templo; ningún precio ni reserva. No se añaden.

-- Ficha del Templo. En esta fase la da de alta y la mantiene administración.
CREATE TABLE temples (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug             text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 3 AND 48),
  name             text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  city             text NOT NULL CHECK (char_length(city) BETWEEN 2 AND 60),
  zone             text NOT NULL DEFAULT '' CHECK (char_length(zone) <= 80),
  description      text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1200),
  hours            text NOT NULL DEFAULT '' CHECK (char_length(hours) <= 200),
  spaces           text[] NOT NULL DEFAULT '{}' CHECK (cardinality(spaces) <= 12),
  house_rules      text NOT NULL DEFAULT '' CHECK (char_length(house_rules) <= 1200),
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','affiliated','suspended')),
  -- Responsable: texto de contacto de quien responde por el local. Solo lo ve administración.
  contact          text NOT NULL DEFAULT '' CHECK (char_length(contact) <= 200),
  -- Código de afiliación aceptado: versión, quién lo aceptó, cuándo y la huella SHA-256 del texto exacto.
  code_version     text,
  code_signer      text CHECK (code_signer IS NULL OR char_length(code_signer) <= 200),
  code_sha256      text CHECK (code_sha256 IS NULL OR code_sha256 ~ '^[0-9a-f]{64}$'),
  code_accepted_at timestamptz,
  -- Código que la recepción dice al Amado para sellar su pasaporte. Solo lo ve administración.
  reception_code   text NOT NULL CHECK (char_length(reception_code) BETWEEN 6 AND 40),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  -- Un Templo afiliado siempre tiene su código aceptado.
  CHECK (status <> 'affiliated' OR (code_sha256 IS NOT NULL AND code_accepted_at IS NOT NULL))
);
CREATE INDEX temples_city_idx ON temples (lower(city)) WHERE status = 'affiliated';

-- «Estoy en…»: la presencia la anuncia la propia Amante, con fechas, y la quita cuando quiere.
-- Ninguna otra cuenta, ni el Templo ni administración, crea o mueve una presencia.
CREATE TABLE temple_presence (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  temple_id  uuid NOT NULL REFERENCES temples(id) ON DELETE CASCADE,
  pro_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starts_on  date NOT NULL,
  ends_on    date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on AND ends_on - starts_on <= 60)
);
CREATE INDEX temple_presence_temple_idx ON temple_presence (temple_id, ends_on);
CREATE INDEX temple_presence_pro_idx ON temple_presence (pro_id, ends_on);

-- Pasaporte del Amado: un sello por Templo y día, validado con el código de recepción.
CREATE TABLE temple_stamps (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  temple_id  uuid NOT NULL REFERENCES temples(id) ON DELETE CASCADE,
  member_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stamped_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (temple_id, member_id, stamped_on)
);
CREATE INDEX temple_stamps_member_idx ON temple_stamps (member_id, stamped_on DESC);

-- Eventos de un Templo. `min_rank` es el rango mínimo de paquete que lo ve (2 Ultra, 3 Macho Alfa, 4 El Portal Rojo).
-- Un evento es un anuncio: no lleva precio, ni reserva, ni lista de asistentes.
CREATE TABLE temple_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  temple_id   uuid NOT NULL REFERENCES temples(id) ON DELETE CASCADE,
  title       text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 800),
  starts_at   timestamptz NOT NULL,
  min_rank    smallint NOT NULL DEFAULT 2 CHECK (min_rank BETWEEN 2 AND 4),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX temple_events_temple_idx ON temple_events (temple_id, starts_at);

-- Conformidad: tras un encuentro apuntado en la Memoria, cada una de sus dos partes confirma una sola vez.
-- Son tres respuestas de sí o no. No hay importe, ni duración, ni lugar.
CREATE TABLE conformities (
  encounter_id uuid NOT NULL REFERENCES encounters(id) ON DELETE CASCADE,
  author_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  as_agreed    boolean NOT NULL,
  respectful   boolean NOT NULL,
  punctual     boolean NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (encounter_id, author_id),
  CHECK (author_id <> subject_id)
);
CREATE INDEX conformities_subject_idx ON conformities (subject_id);

-- Reseña de un Templo: higiene, discreción y trato, de 1 a 5. Una por persona y Templo.
CREATE TABLE temple_reviews (
  temple_id  uuid NOT NULL REFERENCES temples(id) ON DELETE CASCADE,
  author_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hygiene    smallint NOT NULL CHECK (hygiene BETWEEN 1 AND 5),
  discretion smallint NOT NULL CHECK (discretion BETWEEN 1 AND 5),
  treatment  smallint NOT NULL CHECK (treatment BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (temple_id, author_id)
);

-- Canal de ayuda confidencial: de una Amante a moderación. Solo lo lee administración.
-- Si ella borra su cuenta o el Templo desaparece, la petición se conserva.
CREATE TABLE help_requests (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  temple_id  uuid REFERENCES temples(id) ON DELETE SET NULL,
  message    text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  -- El filtro de seguridad no bloquea este texto: lo que detecta sube la prioridad.
  urgent     boolean NOT NULL DEFAULT false,
  status     text NOT NULL DEFAULT 'open' CHECK (status IN ('open','attended','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz,
  handled_by uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX help_requests_status_idx ON help_requests (status, created_at DESC);
CREATE INDEX help_requests_temple_idx ON help_requests (temple_id) WHERE status = 'attended';
