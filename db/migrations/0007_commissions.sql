-- Comisiones: una Amante recomienda un paquete a un Amado con el que ya tiene match; si él lo confirma y
-- el paquete se activa, ella cobra una comisión (hasta el 10 %) sobre ese producto. Nunca sobre un encuentro.

-- Recomendación: la crea ella, la confirma él. Sin su confirmación no hay comisión.
CREATE TABLE referrals (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan         text NOT NULL CHECK (plan IN ('oro','ultra','macho-alfa','portal-rojo')),
  status       text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','confirmed','converted','declined','expired')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  expires_at   timestamptz NOT NULL,
  CHECK (pro_id <> member_id)
);
CREATE INDEX referrals_member_idx ON referrals (member_id, created_at DESC);
CREATE INDEX referrals_pro_idx ON referrals (pro_id, created_at DESC);
-- Una recomendación viva por pareja y paquete; y un solo «fue ella» confirmado por Amado y paquete.
CREATE UNIQUE INDEX referrals_one_live_idx ON referrals (pro_id, member_id, plan) WHERE status IN ('proposed','confirmed');
CREATE UNIQUE INDEX referrals_one_confirmed_idx ON referrals (member_id, plan) WHERE status = 'confirmed';

-- Comisión: nace cuando el paquete recomendado se activa. Lleva la prueba de sus propios datos.
CREATE TABLE commissions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id  uuid NOT NULL UNIQUE REFERENCES referrals(id) ON DELETE CASCADE,
  pro_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan         text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('new','upgrade')),
  base_cents   integer NOT NULL CHECK (base_cents > 0),
  rate_bps     integer NOT NULL CHECK (rate_bps BETWEEN 1 AND 1000),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  status       text NOT NULL DEFAULT 'verified' CHECK (status IN ('verified','paid','void')),
  proof_sha256 text NOT NULL CHECK (proof_sha256 ~ '^[0-9a-f]{64}$'),
  seal         text NOT NULL CHECK (seal ~ '^[0-9a-f]{64}$'),
  verified_at  timestamptz NOT NULL,
  payable_at   timestamptz NOT NULL,
  paid_at      timestamptz,
  paid_ref     text CHECK (paid_ref IS NULL OR char_length(paid_ref) <= 120),
  void_reason  text
);
CREATE INDEX commissions_pro_idx ON commissions (pro_id, verified_at DESC);
CREATE INDEX commissions_status_idx ON commissions (status, payable_at);
