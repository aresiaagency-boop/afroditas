-- Reintentos del outbox de eventos: el worker de EasyPanel reentrega a n8n con espera creciente
-- y aparta (`dead`) lo que agota sus intentos para revisión humana.
ALTER TABLE events_outbox
  ADD COLUMN next_attempt_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN delivered_at timestamptz,
  ADD COLUMN last_error text;

ALTER TABLE events_outbox DROP CONSTRAINT events_outbox_status_check;
ALTER TABLE events_outbox
  ADD CONSTRAINT events_outbox_status_check CHECK (status IN ('pending','delivered','failed','simulated','dead'));

CREATE INDEX events_outbox_retry_idx ON events_outbox (next_attempt_at) WHERE status IN ('pending','failed');
