-- Las elecciones sobre las 33 son datos relativos a la vida sexual (RGPD, art. 9):
-- se guardan solo con consentimiento explícito, registrado aparte del resto.
ALTER TABLE consents DROP CONSTRAINT IF EXISTS consents_kind_check;
ALTER TABLE consents ADD CONSTRAINT consents_kind_check
  CHECK (kind IN ('terms','adult_content','whatsapp','ai_assist','image_rights','intimate_preferences'));
