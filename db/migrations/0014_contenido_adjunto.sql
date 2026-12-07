-- Estudio de contenido: una pieza puede partir de un archivo de la Amante (foto, vídeo, audio, texto u otro).
-- Aquí se guarda solo la FICHA del archivo: nombre, tipo, tamaño, medidas, duración y huella. El archivo no se sube:
-- no hay almacén de medios aprobado. Si era un texto corto, viaja dentro de la descripción de la pieza.
ALTER TABLE media_jobs
  ADD COLUMN source_kind   text CHECK (source_kind IS NULL OR source_kind IN ('foto','video','audio','texto','archivo')),
  ADD COLUMN source_name   text CHECK (source_name IS NULL OR char_length(source_name) BETWEEN 1 AND 160),
  ADD COLUMN source_mime   text CHECK (source_mime IS NULL OR char_length(source_mime) <= 120),
  ADD COLUMN source_bytes  bigint CHECK (source_bytes IS NULL OR source_bytes BETWEEN 1 AND 4294967296),
  ADD COLUMN source_sha256 text CHECK (source_sha256 IS NULL OR source_sha256 ~ '^[0-9a-f]{64}$'),
  ADD COLUMN source_width  integer CHECK (source_width IS NULL OR source_width BETWEEN 1 AND 20000),
  ADD COLUMN source_height integer CHECK (source_height IS NULL OR source_height BETWEEN 1 AND 20000),
  ADD COLUMN source_seconds integer CHECK (source_seconds IS NULL OR source_seconds BETWEEN 0 AND 86400),
  ADD CONSTRAINT media_jobs_source_whole CHECK ((source_kind IS NULL) = (source_name IS NULL));
-- La descripción puede llevar ahora el texto de un guion adjunto.
ALTER TABLE media_jobs DROP CONSTRAINT media_jobs_prompt_check;
ALTER TABLE media_jobs ADD CONSTRAINT media_jobs_prompt_check CHECK (char_length(prompt) BETWEEN 3 AND 4000);
