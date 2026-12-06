-- Índices para las consultas que se repiten en cada pantalla. No cambian ningún dato ni ningún resultado:
-- solo evitan recorrer tablas enteras cuando crezcan. Probados en PGlite y en PostgreSQL 16.

-- Avisos sin leer: se cuentan en cada página con sesión (cabecera). Índices parciales, solo lo pendiente.
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON notifications (user_id) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS messages_unread_idx ON messages (conversation_id, sender_id) WHERE read_at IS NULL;

-- Conversaciones de un Amado: la clave única (pro_id, member_id) solo sirve para buscar por la Amante.
CREATE INDEX IF NOT EXISTS conversations_member_idx ON conversations (member_id, last_message_at DESC);

-- Historias vivas del feed: solo las publicadas, por caducidad; las caducadas dejan de recorrerse.
CREATE INDEX IF NOT EXISTS posts_story_live_idx ON posts (expires_at) WHERE kind = 'story' AND status = 'published';

-- Suscriptores activos de una Amante (panel y visibilidad de publicaciones): la clave primaria empieza por el Amado.
CREATE INDEX IF NOT EXISTS subscriptions_pro_idx ON subscriptions (pro_id) WHERE status = 'active';

-- Listas de Amantes (Explorar, Llamas): son pocas frente al total de cuentas.
CREATE INDEX IF NOT EXISTS users_professional_idx ON users (id) WHERE role = 'professional' AND status = 'active';
