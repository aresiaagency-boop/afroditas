-- Amantes y Amados: afinidades sobre las 33 experiencias, llamas (match),
-- memoria de encuentros y contenido reservado con permiso por persona y por tiempo.

-- Alta guiada: quien entra por primera vez elige si es Amante o Amado.
ALTER TABLE users ADD COLUMN onboarded_at timestamptz;
UPDATE users SET onboarded_at = created_at;

-- Lo que una Amante ofrece y lo que un Amado desea. El id pertenece al catálogo de la app.
CREATE TABLE experience_choices (
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  experience_id text NOT NULL CHECK (experience_id ~ '^[a-z0-9-]{3,40}$'),
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, experience_id)
);
CREATE INDEX experience_choices_exp_idx ON experience_choices (experience_id);

-- Una llama la enciende el Amado; hay match cuando la Amante corresponde.
CREATE TABLE flames (
  member_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pro_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  matched_at  timestamptz,
  PRIMARY KEY (member_id, pro_id),
  CHECK (member_id <> pro_id)
);
CREATE INDEX flames_pro_idx ON flames (pro_id, created_at DESC);

-- Memoria de encuentros: la crea la Amante; cada parte guarda su propia nota privada.
CREATE TABLE encounters (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  experience_id text CHECK (experience_id IS NULL OR experience_id ~ '^[a-z0-9-]{3,40}$'),
  title         text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  happened_on   date NOT NULL,
  pro_note      text NOT NULL DEFAULT '' CHECK (char_length(pro_note) <= 1200),
  member_note   text NOT NULL DEFAULT '' CHECK (char_length(member_note) <= 1200),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX encounters_pair_idx ON encounters (pro_id, member_id, happened_on DESC);

-- Reservado: piezas privadas de la Amante. Nadie las ve sin un permiso suyo, vigente.
CREATE TABLE vault_items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('photo','video')),
  title       text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  media_seed  text NOT NULL,
  media_url   text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vault_items_owner_idx ON vault_items (owner_id, created_at DESC);

CREATE TABLE vault_grants (
  item_id     uuid NOT NULL REFERENCES vault_items(id) ON DELETE CASCADE,
  viewer_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starts_at   timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_id, viewer_id),
  CHECK (expires_at IS NULL OR expires_at > starts_at)
);
CREATE INDEX vault_grants_viewer_idx ON vault_grants (viewer_id);
