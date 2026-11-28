ALTER TABLE archivos ADD COLUMN actividad_id text;
ALTER TABLE archivos ADD COLUMN instancia_id uuid;
ALTER TABLE archivos ADD COLUMN retirada_en timestamptz;
