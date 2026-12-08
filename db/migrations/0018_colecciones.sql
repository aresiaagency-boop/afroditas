-- Colecciones de una Amante: lo abierto (el gancho, que ve cualquiera) y dos colecciones de pago.
--   abierto   → el gancho gratis: insinúa, no enseña.
--   sexual    → Colección Sexual, solo para sus suscriptores.
--   explicito → Colección Explícita, solo para sus suscriptores.
-- La regla está en la base, no solo en la pantalla: nada sexual ni explícito puede publicarse en abierto.
ALTER TABLE posts ADD COLUMN rating text NOT NULL DEFAULT 'abierto' CHECK (rating IN ('abierto','sexual','explicito'));
ALTER TABLE posts ADD CONSTRAINT posts_rating_solo_suscriptores CHECK (rating = 'abierto' OR visibility = 'subscribers');
