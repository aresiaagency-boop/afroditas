-- AFRODITAS SOCIAL OS · esquema base (PostgreSQL 15+)
-- Reglas: la identidad privada (users) nunca se une al perfil público (profiles)
-- en consultas expuestas al cliente; los importes van en céntimos (integer).

CREATE TABLE users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub      text UNIQUE,
  email           text,
  role            text NOT NULL CHECK (role IN ('admin','professional','member')),
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted')),
  adult_declared_at timestamptz,
  age_verified_at timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE profiles (
  user_id      uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  alias        text NOT NULL UNIQUE CHECK (alias ~ '^[a-z0-9_.]{3,24}$'),
  display_name text NOT NULL,
  bio          text NOT NULL DEFAULT '',
  city         text NOT NULL DEFAULT '',
  universe     text CHECK (universe IN ('venus','hathor','ishtar','aphrodite')),
  tags         text[] NOT NULL DEFAULT '{}',
  languages    text[] NOT NULL DEFAULT '{}',
  verified     boolean NOT NULL DEFAULT false,
  is_private   boolean NOT NULL DEFAULT false,
  available_now boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX profiles_city_idx ON profiles (lower(city));

-- Carta de servicios que cada profesional publica bajo su propia responsabilidad.
CREATE TABLE services (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         text NOT NULL,
  description  text NOT NULL DEFAULT '',
  duration_min integer NOT NULL CHECK (duration_min > 0),
  price_cents  integer NOT NULL CHECK (price_cents >= 0),
  currency     text NOT NULL DEFAULT 'EUR',
  position     integer NOT NULL DEFAULT 0
);
CREATE INDEX services_pro_idx ON services (pro_id, position);

CREATE TABLE follows (
  follower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);
CREATE INDEX follows_followee_idx ON follows (followee_id);

CREATE TABLE subscriptions (
  member_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pro_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     text NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')),
  price_cents integer NOT NULL DEFAULT 0,
  since      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member_id, pro_id)
);

CREATE TABLE posts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('photo','reel','story')),
  caption     text NOT NULL DEFAULT '',
  visibility  text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','followers','subscribers')),
  media_seed  text NOT NULL,
  media_url   text,
  status      text NOT NULL DEFAULT 'published' CHECK (status IN ('published','pending_review','rejected')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz
);
-- Paginación por cursor (created_at, id).
CREATE INDEX posts_feed_idx ON posts (created_at DESC, id DESC) WHERE status = 'published';
CREATE INDEX posts_author_idx ON posts (author_id, created_at DESC);

CREATE TABLE reactions (
  post_id    uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 600),
  status     text NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','held','hidden')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comments_post_idx ON comments (post_id, created_at);

CREATE TABLE collections (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, name)
);
CREATE TABLE collection_items (
  collection_id uuid NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  post_id       uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (collection_id, post_id)
);

CREATE TABLE conversations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pro_id, member_id)
);
CREATE TABLE messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body            text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  -- true cuando el texto lo redactó un agente de IA y la profesional lo aprobó.
  ai_drafted      boolean NOT NULL DEFAULT false,
  read_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_conv_idx ON messages (conversation_id, created_at);

-- Solicitud de contacto de un miembro a una profesional. Solo ella responde.
CREATE TABLE contact_requests (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service_id   uuid REFERENCES services(id) ON DELETE SET NULL,
  preferred_at timestamptz,
  note         text NOT NULL DEFAULT '' CHECK (char_length(note) <= 600),
  status       text NOT NULL DEFAULT 'new' CHECK (status IN ('new','accepted','declined')),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contact_requests_pro_idx ON contact_requests (pro_id, created_at DESC);

-- Agenda privada de la profesional.
CREATE TABLE appointments (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contact_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  title        text NOT NULL,
  starts_at    timestamptz NOT NULL,
  ends_at      timestamptz NOT NULL,
  place_note   text NOT NULL DEFAULT '',
  status       text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending','confirmed','done','cancelled')),
  amount_cents integer NOT NULL DEFAULT 0,
  CHECK (ends_at > starts_at)
);
CREATE INDEX appointments_pro_idx ON appointments (pro_id, starts_at);

CREATE TABLE earnings (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source       text NOT NULL CHECK (source IN ('subscription','tip','content','appointment')),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  currency     text NOT NULL DEFAULT 'EUR',
  occurred_at  timestamptz NOT NULL DEFAULT now(),
  note         text NOT NULL DEFAULT ''
);
CREATE INDEX earnings_pro_idx ON earnings (pro_id, occurred_at DESC);

CREATE TABLE notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL,
  title      text NOT NULL,
  body       text NOT NULL DEFAULT '',
  href       text,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

CREATE TABLE blocks (
  blocker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id)
);

CREATE TABLE reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('post','comment','profile','message')),
  target_id   uuid NOT NULL,
  reason      text NOT NULL CHECK (reason IN ('minor_suspected','coercion','non_consensual','spam','impersonation','other')),
  detail      text NOT NULL DEFAULT '',
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','actioned','dismissed')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reports_status_idx ON reports (status, created_at DESC);

CREATE TABLE consents (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('terms','adult_content','whatsapp','ai_assist','image_rights')),
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  PRIMARY KEY (user_id, kind)
);

-- Cuentas sociales conectadas por OAuth. Nunca se guardan contraseñas.
CREATE TABLE social_connections (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider         text NOT NULL CHECK (provider IN ('instagram','tiktok','pinterest','facebook')),
  status           text NOT NULL DEFAULT 'disconnected' CHECK (status IN ('connected','expired','revoked','disconnected')),
  handle           text,
  scopes           text[] NOT NULL DEFAULT '{}',
  token_ciphertext text,
  expires_at       timestamptz,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);

CREATE TABLE media_jobs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('image','video','storyboard','cover')),
  prompt        text NOT NULL CHECK (char_length(prompt) BETWEEN 3 AND 1200),
  provider      text NOT NULL,
  provider_request_id text,
  status        text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','failed','rejected','canceled')),
  result_url    text,
  result_seed   text,
  error         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_jobs_owner_idx ON media_jobs (owner_id, created_at DESC);

-- Trabajo de los agentes de IA por cuenta profesional.
CREATE TABLE agent_tasks (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agent      text NOT NULL CHECK (agent IN ('musa','caliope','hermes','argos','midas')),
  title      text NOT NULL,
  output     text NOT NULL DEFAULT '',
  status     text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','dismissed')),
  provider   text NOT NULL DEFAULT 'simulation',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agent_tasks_pro_idx ON agent_tasks (pro_id, created_at DESC);

CREATE TABLE ai_usage (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agent          text NOT NULL,
  model          text NOT NULL,
  prompt_version text NOT NULL,
  input_tokens   integer NOT NULL DEFAULT 0,
  output_tokens  integer NOT NULL DEFAULT 0,
  cost_microusd  integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_usage_user_idx ON ai_usage (user_id, created_at DESC);

-- Outbox de eventos hacia n8n e idempotencia de webhooks entrantes.
CREATE TABLE events_outbox (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type       text NOT NULL,
  version    integer NOT NULL DEFAULT 1,
  owner_id   uuid,
  payload    jsonb NOT NULL DEFAULT '{}',
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','delivered','failed','simulated')),
  attempts   integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_outbox_status_idx ON events_outbox (status, created_at);

CREATE TABLE webhook_receipts (
  event_id    text PRIMARY KEY,
  source      text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id   uuid,
  action     text NOT NULL,
  target     text NOT NULL DEFAULT '',
  meta       jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);

CREATE TABLE data_requests (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('export','deletion')),
  status     text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','processing','done')),
  created_at timestamptz NOT NULL DEFAULT now()
);
