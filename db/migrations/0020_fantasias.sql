-- El muro de fantasías: lo que un Amado quiere contar, con su apodo.
-- Una fantasía es un dato sobre la vida sexual de quien la escribe: solo se publica con su consentimiento expreso
-- para publicarla (queda la fecha), después de que Dirección la revise, y la retira cuando quiere.
-- El apodo no es el alias de la cuenta: lo elige la persona y es lo único suyo que se enseña en el muro.
ALTER TABLE profiles ADD COLUMN nickname text CHECK (nickname IS NULL OR nickname ~ '^[A-Za-z0-9_.áéíóúüñÁÉÍÓÚÜÑ-]{3,24}$');
CREATE UNIQUE INDEX profiles_nickname_idx ON profiles (lower(nickname)) WHERE nickname IS NOT NULL;

CREATE TABLE fantasies (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body        text NOT NULL CHECK (char_length(body) BETWEEN 10 AND 280),
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','rejected','withdrawn')),
  -- Cuándo dijo «sí, publicadla con mi apodo». Sin esto no existe la fila.
  consent_at  timestamptz NOT NULL DEFAULT now(),
  review_note text CHECK (review_note IS NULL OR char_length(review_note) <= 200),
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (status NOT IN ('published','rejected') OR reviewed_at IS NOT NULL)
);
CREATE INDEX fantasies_wall_idx ON fantasies (status, reviewed_at DESC);
CREATE INDEX fantasies_member_idx ON fantasies (member_id, created_at DESC);
