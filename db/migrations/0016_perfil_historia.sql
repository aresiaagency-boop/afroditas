-- El perfil de una Amante gana voz propia: una frase suya y su historia, contadas por ella.
-- Las escribe y las cambia solo la dueña de la cuenta, y pasan el filtro de la casa antes de guardarse.
ALTER TABLE profiles
  ADD COLUMN motto text NOT NULL DEFAULT '' CHECK (char_length(motto) <= 120),
  ADD COLUMN story text NOT NULL DEFAULT '' CHECK (char_length(story) <= 2000);
