CREATE TABLE organizaciones (org_id uuid PRIMARY KEY, nombre text NOT NULL DEFAULT '', direccion text NOT NULL DEFAULT '', logo_archivo_id uuid, FOREIGN KEY(org_id,logo_archivo_id) REFERENCES archivos(org_id,id));
ALTER TABLE ordenes ADD cliente text NOT NULL DEFAULT '', ADD planta text NOT NULL DEFAULT '', ADD equipos text NOT NULL DEFAULT '', ADD responsable_revision text NOT NULL DEFAULT '';
ALTER TABLE informes ADD version integer, ADD elaboro text NOT NULL DEFAULT '', ADD reviso text NOT NULL DEFAULT '', ADD aprobo text, ADD aprobado_en timestamptz;
WITH numerados AS (SELECT id,row_number() OVER(PARTITION BY orden_id ORDER BY generado_en,id) n FROM informes) UPDATE informes SET version=n FROM numerados WHERE informes.id=numerados.id;
ALTER TABLE informes ALTER version SET NOT NULL;
CREATE UNIQUE INDEX informes_version ON informes(org_id,orden_id,version);
UPDATE informes SET elaboro=u.nombre FROM ordenes o JOIN usuarios u ON u.org_id=o.org_id AND u.id=o.tecnico_id WHERE informes.org_id=o.org_id AND informes.orden_id=o.id;
UPDATE informes SET reviso=u.nombre FROM usuarios u WHERE informes.org_id=u.org_id AND informes.generado_por=u.id;
